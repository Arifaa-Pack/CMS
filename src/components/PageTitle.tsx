"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/** The id of the top bar's empty left side, where the page's title is drawn. */
export const PAGE_TITLE_SLOT = "page-title";

const noSubscribe = () => () => {};
const findSlot = () => document.getElementById(PAGE_TITLE_SLOT);

/**
 * The page's title, shown in the top bar instead of a row of its own (usability review, 18 Dec): the bar's left side
 * was empty once the date left it, and the page's content now starts higher.
 */
export function PageTitle({ children }: { children: ReactNode }) {
  const slot = useSyncExternalStore(noSubscribe, findSlot, () => null);
  if (!slot) return null;
  return createPortal(<h1 className="animate-enter line-clamp-2 text-xl leading-tight font-light tracking-tight sm:truncate sm:text-3xl md:text-4xl">{children}</h1>, slot);
}
