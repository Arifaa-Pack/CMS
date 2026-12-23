import { SlidersHorizontal } from "lucide-react";

/** Phone and tablet (as the CRM, 23 Dec): the round filter icon that opens a list's filters; black while one is set. */
export function FiltersButton({ isOpen, count, onToggle }: { isOpen: boolean; count: number; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      aria-label="Filters"
      className={`press grid size-10 shrink-0 place-items-center rounded-full shadow-sm transition-colors ${count ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}
    >
      <SlidersHorizontal className="size-4" />
    </button>
  );
}
