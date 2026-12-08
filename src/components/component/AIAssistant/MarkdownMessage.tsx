"use client";

import { Fragment, type ReactNode } from "react";

// Lightweight markdown renderer for AI chat replies.
// Supports: headings, bullet/numbered lists (one nesting level), horizontal
// rules, paragraphs, **bold**, *italic*, `code`, [links](url), bare URLs/emails.

const LINK_CLASS =
  "font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary transition-colors";

// Order matters: links first so URLs inside (...) are never re-parsed.
const INLINE_REGEX =
  /\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|(?<![*\w])\*(?![\s*])([^*]+?)\*(?!\*)|(https?:\/\/[^\s<]+[^\s<.,;:!?)'"])|([\w.+-]+@[\w-]+\.[\w.-]*\w)/g;

function renderLink(href: string, children: ReactNode, key: string) {
  const isInternal = href.startsWith("/");
  return (
    <a
      key={key}
      href={href}
      className={LINK_CLASS}
      target={isInternal || href.startsWith("mailto:") ? undefined : "_blank"}
      rel={isInternal ? undefined : "noopener noreferrer"}
    >
      {children}
    </a>
  );
}

function renderInline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  const regex = new RegExp(INLINE_REGEX.source, "g");

  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyPrefix}-${m.index}`;
    const [, linkText, linkUrl, bold1, bold2, code, italic, url, email] = m;

    if (linkText !== undefined) {
      out.push(renderLink(linkUrl, renderInline(linkText, key), key));
    } else if (bold1 !== undefined || bold2 !== undefined) {
      out.push(
        <strong key={key} className="font-semibold text-foreground">
          {renderInline(bold1 ?? bold2, key)}
        </strong>,
      );
    } else if (code !== undefined) {
      out.push(
        <code
          key={key}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]"
        >
          {code}
        </code>,
      );
    } else if (italic !== undefined) {
      out.push(
        <em key={key} className="italic">
          {renderInline(italic, key)}
        </em>,
      );
    } else if (url !== undefined) {
      out.push(renderLink(url, url, key));
    } else if (email !== undefined) {
      out.push(renderLink(`mailto:${email}`, email, key));
    }

    last = m.index + m[0].length;
  }

  if (last < text.length) out.push(text.slice(last));
  return out;
}

type ListItem = { content: string; children: ListItem[] };
type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "hr" }
  | { type: "paragraph"; lines: string[] }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] };

const LIST_ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading[1].length,
        text: heading[2].replace(/\s*#+\s*$/, ""),
      });
      i++;
      continue;
    }

    const firstItem = line.match(LIST_ITEM);
    if (firstItem) {
      const ordered = /\d/.test(firstItem[2]);
      const baseIndent = firstItem[1].length;
      const items: ListItem[] = [];

      while (i < lines.length) {
        const current = lines[i];
        if (!current.trim()) {
          // A blank line ends the list unless another item follows it.
          const next = lines[i + 1];
          if (next && LIST_ITEM.test(next)) {
            i++;
            continue;
          }
          break;
        }
        const item = current.match(LIST_ITEM);
        if (item) {
          const indent = item[1].length;
          const isNested = indent > baseIndent && items.length > 0;
          // A top-level item of the other list type starts a new list.
          if (!isNested && /\d/.test(item[2]) !== ordered) break;
          if (isNested) {
            items[items.length - 1].children.push({
              content: item[3],
              children: [],
            });
          } else {
            items.push({ content: item[3], children: [] });
          }
        } else if (/^\s+\S/.test(current) && items.length > 0) {
          // Indented continuation line belongs to the previous item.
          const target = items[items.length - 1];
          const lastChild = target.children[target.children.length - 1];
          (lastChild ?? target).content += " " + current.trim();
        } else {
          break;
        }
        i++;
      }

      blocks.push({
        type: "list",
        ordered,
        start: ordered ? parseInt(firstItem[2], 10) || 1 : 1,
        items,
      });
      continue;
    }

    // Paragraph: consecutive non-special lines.
    const paragraph: string[] = [];
    while (i < lines.length) {
      const current = lines[i];
      const t = current.trim();
      if (
        !t ||
        LIST_ITEM.test(current) ||
        /^#{1,6}\s/.test(t) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(t)
      ) {
        break;
      }
      paragraph.push(t);
      i++;
    }
    blocks.push({ type: "paragraph", lines: paragraph });
  }

  return blocks;
}

function renderList(
  items: ListItem[],
  ordered: boolean,
  start: number,
  key: string,
  nested = false,
): ReactNode {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag
      key={key}
      start={ordered && start !== 1 ? start : undefined}
      className={`space-y-1.5 ${nested ? "mt-1.5" : ""} ${
        ordered
          ? "list-decimal pl-5 marker:font-semibold marker:text-primary"
          : ""
      }`}
    >
      {items.map((item, idx) => (
        <li
          key={`${key}-${idx}`}
          className={ordered ? "pl-1" : "relative pl-4"}
        >
          {!ordered && (
            <span
              aria-hidden
              className={`absolute left-0 top-[0.6em] h-1.5 w-1.5 rounded-full ${
                nested ? "border border-primary/70" : "bg-primary/70"
              }`}
            />
          )}
          {renderInline(item.content, `${key}-${idx}`)}
          {item.children.length > 0 &&
            renderList(item.children, false, 1, `${key}-${idx}-sub`, true)}
        </li>
      ))}
    </Tag>
  );
}

export default function MarkdownMessage({ content }: { content: string }) {
  const blocks = parseBlocks(content);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed break-words">
      {blocks.map((block, idx) => {
        const key = `b-${idx}`;
        switch (block.type) {
          case "heading":
            return (
              <p
                key={key}
                className={`font-semibold text-foreground ${
                  block.level <= 2 ? "text-base" : "text-sm"
                } ${idx > 0 ? "pt-1" : ""}`}
              >
                {renderInline(block.text, key)}
              </p>
            );
          case "hr":
            return <hr key={key} className="border-border/60" />;
          case "list":
            return renderList(block.items, block.ordered, block.start, key);
          case "paragraph":
            return (
              <p key={key}>
                {block.lines.map((line, li) => (
                  <Fragment key={li}>
                    {li > 0 && <br />}
                    {renderInline(line, `${key}-${li}`)}
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
