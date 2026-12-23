"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Shown at least this long, so a fast page doesn't make the spinner flash. */
const MIN_SHOWN_MS = 500;
/** A page that never arrives (no connection) doesn't keep the spinner up for ever. */
const GIVE_UP_MS = 15_000;

/** The one spinner of the app: a thin black ring turning on a grey one. */
export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span role="status" aria-label={label} className="inline-block size-9 animate-spin rounded-full border-[3px] border-neutral-300 border-t-black" />;
}

/** A page's loading screen (loading.tsx): the spinner in the middle of the content area. */
export function PageLoading() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <Spinner />
    </div>
  );
}

/** A part of a screen that is still loading (a quote, a history, a list in a panel): a small spinner in its place, as
 * everywhere else (team, 24 Dec: spinners, not grey boxes). */
export function InlineLoading() {
  return (
    <div className="grid place-items-center py-6">
      <span role="status" aria-label="Loading" className="inline-block size-6 animate-spin rounded-full border-[3px] border-neutral-300 border-t-black" />
    </div>
  );
}

/**
 * Team review (19 Dec, option A): a click on a link to another page shows the spinner over the page until the new page
 * is there, for at least half a second; the sidebar stays above it. Listens in the capture phase, before the link's
 * own handler takes the click over.
 */
export function NavigationSpinner() {
  const pathname = usePathname();
  const [isShown, setIsShown] = useState(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      startedAt.current = Date.now();
      setIsShown(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new page is there: hide once the spinner has been up for the minimum time.
  useEffect(() => {
    if (startedAt.current === null) return;
    const timer = setTimeout(() => {
      startedAt.current = null;
      setIsShown(false);
    }, Math.max(0, MIN_SHOWN_MS - (Date.now() - startedAt.current)));
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!isShown) return;
    const timer = setTimeout(() => setIsShown(false), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [isShown]);

  if (!isShown) return null;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-neutral-100/60 backdrop-blur-[2px]">
      <Spinner />
    </div>
  );
}
