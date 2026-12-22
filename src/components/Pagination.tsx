"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useStoredState } from "@/hooks/useRemembered";

export const PAGE_SIZE = 20;
/** How many page numbers show at once (usability review, 18 Dec: "1 2 3" tabs). */
const VISIBLE_PAGES = 3;

/** A chosen page with the list length it was chosen for. */
interface PageSpot {
  page: number;
  length: number;
}
const FIRST_PAGE: PageSpot = { page: 1, length: -1 };

/**
 * Splits a list into pages. Going back to page 1 when the list changes size (a search or a filter), so a
 * shorter list never opens on an empty page. With `rememberAs`, the page is kept in this tab, so back from an item
 * opens the same page.
 */
export function usePaging<Item>(items: Item[], pageSize = PAGE_SIZE, rememberAs?: string) {
  const [ownSpot, setOwnSpot] = useState(FIRST_PAGE);
  const [storedSpot, setStoredSpot] = useStoredState(`page:${rememberAs}`, FIRST_PAGE, "session");
  const [spot, setSpot] = rememberAs ? [storedSpot, setStoredSpot] : [ownSpot, setOwnSpot];
  const page = spot.length === items.length ? spot.page : 1;
  const setPage = (next: number) => setSpot({ page: next, length: items.length });
  // pageSize Infinity (a short list shown whole): one page. Its start must stay 0, as 0 × Infinity is not a number
  // and would cut every row.
  const isOnePage = !Number.isFinite(pageSize);
  const pageCount = isOnePage ? 1 : Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = isOnePage ? 0 : (current - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    page: current,
    pageCount,
    setPage,
    first: items.length === 0 ? 0 : start + 1,
    last: Math.min(start + pageSize, items.length),
    total: items.length,
  };
}

interface PaginationProps {
  page: number;
  pageCount: number;
  setPage: (page: number) => void;
  first: number;
  last: number;
  total: number;
}

const PAGE_BUTTON = "press grid size-9 place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors disabled:pointer-events-none disabled:opacity-30";

/** "21–40 of 132" and ‹ 1 2 3 › page tabs under a list, black and white. Hidden when everything fits on one page. */
export function Pagination({ page, pageCount, setPage, first, last, total }: PaginationProps) {
  if (pageCount <= 1) return null;
  const windowStart = Math.max(1, Math.min(page - 1, pageCount - VISIBLE_PAGES + 1));
  const pages = Array.from({ length: Math.min(VISIBLE_PAGES, pageCount) }, (_, index) => windowStart + index);
  return (
    <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <p className="text-xs font-medium text-neutral-500 tabular-nums">
        {first}–{last} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)} className={`${PAGE_BUTTON} hover-white`}>
          <ChevronLeft className="size-4" />
        </button>
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            aria-label={`Page ${number}`}
            aria-current={number === page ? "page" : undefined}
            onClick={() => setPage(number)}
            className={`${PAGE_BUTTON} ${number === page ? "bg-black text-white" : "hover-white"}`}
          >
            {number}
          </button>
        ))}
        <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => setPage(page + 1)} className={`${PAGE_BUTTON} hover-white`}>
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}
