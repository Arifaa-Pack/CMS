"use client";

import Lenis from "lenis";
import { type RefObject, useEffect } from "react";

/**
 * Smooth (gliding) mouse-wheel scrolling inside one box, the sidebar (usability review, 18 Dec), with Lenis, the
 * website's smooth-scroll library. Only on a laptop or desktop, and never for people who asked for reduced motion.
 * The box scrolls; its first child is the content that moves.
 */
export function useSmoothScroll(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const wrapper = ref.current;
    const content = wrapper?.firstElementChild;
    const isOff = window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 767px)").matches;
    if (!wrapper || !(content instanceof HTMLElement) || isOff) return;
    const lenis = new Lenis({ wrapper, content, autoRaf: true, lerp: 0.12 });
    return () => lenis.destroy();
  }, [ref]);
}
