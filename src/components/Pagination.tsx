"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const PAGE_SIZE = 20;
/** How many page numbers show at once (usability review, 18 Dec: "1 2 3" tabs). */
const VISIBLE_PAGES = 3;

/**
 * Splits a list into pages. Going back to page 1 when the list changes size (a search or a filter), so a
 * shorter list never opens on an empty page.
 */
export function usePaging<Item>(items: Item[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const [seenLength, setSeenLength] = useState(items.length);
  if (seenLength !== items.length) {
    setSeenLength(items.length);
    setPage(1);
  }
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = (current - 1) * pageSize;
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
