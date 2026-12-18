import { type RefObject, useEffect } from "react";

/** Marks a floating popover drawn in a portal (a calendar, a dropdown list), so the panels under it stay open. */
export const POPOVER_ATTRIBUTE = "data-popover";

/** Another component's open popover: clicks in it and Escape belong to that popover, not to this container (18 Dec). */
const otherPopover = (own: HTMLElement | null | undefined) => [...document.querySelectorAll<HTMLElement>(`[${POPOVER_ATTRIBUTE}]`)].find((popover) => popover !== own);

/** Closes a popover when the user clicks outside it or presses Escape. `popoverRef` is for a popover drawn outside the container (a portal). */
export function useDismiss(containerRef: RefObject<HTMLElement | null>, isOpen: boolean, onClose: () => void, popoverRef?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || popoverRef?.current?.contains(target)) return;
      if (otherPopover(popoverRef?.current)?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !otherPopover(popoverRef?.current) && onClose();
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [containerRef, isOpen, onClose, popoverRef]);
}
