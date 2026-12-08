"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { LayoutGrid, List } from "lucide-react";

type View = "grid" | "list";

const STORAGE_KEY = "tl-artist-view";
const CONTAINER_ID = "artist-view-container";

const LAYOUT: Record<View, string> = {
  grid: "gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5",
  list: "gap-x-6 gap-y-0 grid-cols-1 sm:grid-cols-2",
};

/**
 * Grid/list switch for the homepage artist block. The artist items are
 * server-rendered children; this only toggles a `data-view` attribute and the
 * container's columns, and items restyle themselves with
 * `group-data-[view=list]:` classes (list view hides the photo and shows the
 * song count beside the name; hidden lazy images aren't downloaded). The header sits on the left of
 * the same row as the buttons. The choice is remembered per browser.
 */
export default function ArtistViewToggle({
  header,
  children,
}: {
  header: ReactNode;
  children: ReactNode;
}) {
  const [view, setView] = useState<View>("grid");

  // Layout effect, not a plain effect: on client-side navigation the saved
  // view is applied before the browser paints, so the grid never flashes.
  useLayoutEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "grid" || saved === "list") setView(saved);
    } catch {
      // Storage unavailable (private mode, blocked): keep the default.
    }
  }, []);

  const choose = (next: View) => {
    setView(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore: the choice just won't be remembered.
    }
  };

  const buttonClass = (active: boolean) =>
    `inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md transition-colors ${
      active
        ? "bg-primary text-primary-foreground shadow"
        : "text-muted-foreground hover:bg-background hover:text-foreground"
    }`;

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">{header}</div>
        <div
          className="inline-flex shrink-0 gap-1 rounded-lg bg-background/60 p-1"
          role="group"
          aria-label="Artist layout"
        >
          <button
            type="button"
            onClick={() => choose("grid")}
            className={buttonClass(view === "grid")}
            aria-pressed={view === "grid"}
            aria-label="Grid view"
            title="Grid view"
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => choose("list")}
            className={buttonClass(view === "list")}
            aria-pressed={view === "list"}
            aria-label="List view"
            title="List view"
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        id={CONTAINER_ID}
        data-view={view}
        className={`group mt-6 grid ${LAYOUT[view]}`}
        // The inline script below may switch this to list view before
        // React hydrates; React then catches up from localStorage.
        suppressHydrationWarning
      >
        {children}
      </div>
      {/* On a full page load the server HTML always shows the grid. Apply a
          saved list choice while the HTML is still being parsed, before the
          first paint, so switching after hydration can't shift the layout
          (it was most of the homepage's Cumulative Layout Shift). */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem(${JSON.stringify(
            STORAGE_KEY,
          )})==="list"){var e=document.getElementById(${JSON.stringify(
            CONTAINER_ID,
          )});if(e){e.setAttribute("data-view","list");e.className=${JSON.stringify(
            `group mt-6 grid ${LAYOUT.list}`,
          )}}}}catch(_){}`,
        }}
      />
    </>
  );
}
