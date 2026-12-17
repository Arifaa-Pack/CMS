import { type RefObject, useEffect } from "react";

/** Closes a popover when the user clicks outside it or presses Escape. `popoverRef` is for a popover drawn outside the container (a portal). */
export function useDismiss(containerRef: RefObject<HTMLElement | null>, isOpen: boolean, onClose: () => void, popoverRef?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !popoverRef?.current?.contains(target)) onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [containerRef, isOpen, onClose, popoverRef]);
}
