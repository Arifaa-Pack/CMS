"use client";

import { Check, ChevronDown } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismiss } from "@/hooks/useDismiss";

export interface DropdownOption {
  value: string;
  label: string;
}

/**
 * Every dropdown in the app (usability review, 18 Dec), drawn like the search results list instead of the browser's
 * own menu: a white card of rounded rows, every row the same size and weight, the chosen one ticked. Arrow keys, Home / End and Enter pick; Escape, Tab
 * or a click outside close it. `className` styles the button the way the old select was styled. The list is drawn on
 * top of the page, under the button, so a table or a scrolling panel never cuts it off; scrolling the page closes it.
 * `searchable` (a long list of deals or buyers) adds a box at the top: typing narrows the list (usability review, 18 Dec).
 */
export function Dropdown({
  value,
  options,
  onChange,
  label,
  className = "",
  disabled = false,
  autoFocus = false,
  searchable = false,
}: {
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  label: string;
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  searchable?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({});
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  useDismiss(boxRef, isOpen, () => setIsOpen(false), popoverRef);

  // Scrolling or resizing anything but the list itself closes it, so it never floats away from its button.
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: Event) => !popoverRef.current?.contains(event.target as Node) && setIsOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen]);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const needle = query.trim().toLowerCase();
  const shown = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options;

  // The row the keys are on stays in view in a long list.
  useEffect(() => {
    if (isOpen) listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const open = () => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (box) setPlace({ top: box.bottom + 8, left: box.left, minWidth: box.width });
    setQuery("");
    setActiveIndex(Math.max(0, selectedIndex));
    setIsOpen(true);
  };
  const choose = (index: number) => {
    const option = shown[index];
    if (option && option.value !== value) onChange(option.value);
    setIsOpen(false);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const keys: Record<string, () => void> = isOpen
      ? {
          ArrowDown: () => setActiveIndex((index) => Math.min(shown.length - 1, index + 1)),
          ArrowUp: () => setActiveIndex((index) => Math.max(0, index - 1)),
          Enter: () => choose(activeIndex),
          // In the search box these keys type; Escape closes and goes back to the button.
          ...(searchable ? { Escape: () => (setIsOpen(false), buttonRef.current?.focus()) } : { Home: () => setActiveIndex(0), End: () => setActiveIndex(shown.length - 1), " ": () => choose(activeIndex) }),
        }
      : { ArrowDown: open, ArrowUp: open, Enter: open, " ": open };
    if (event.key === "Tab") setIsOpen(false);
    const action = keys[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  };
  // A dropdown inside a <label> (a form field): stop the label from re-opening it when a row is clicked.
  const pick = (event: MouseEvent, index: number) => {
    event.preventDefault();
    choose(index);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={isOpen ? `${listId}-${activeIndex}` : undefined}
        className={`flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        <span className="min-w-0 truncate">{options[selectedIndex]?.label ?? ""}</span>
        <ChevronDown className={`size-4 shrink-0 text-neutral-500 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen &&
        createPortal(
        <div ref={popoverRef} data-popover style={place} className="animate-enter fixed z-[60] w-max max-w-[min(22rem,90vw)] rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-xl">
        {searchable && (
          <input
            autoFocus
            value={query}
            onChange={(event) => (setQuery(event.target.value), setActiveIndex(0))}
            onKeyDown={handleKeyDown}
            placeholder="Search"
            aria-label={`Search ${label.toLowerCase()}`}
            aria-controls={listId}
            className="mb-1.5 h-9 w-full min-w-56 rounded-xl border border-neutral-200 px-3 text-sm outline-none placeholder:font-semibold placeholder:tracking-wide placeholder:text-neutral-600 focus:border-black"
          />
        )}
        <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="scroll-thin max-h-64 overflow-y-auto">
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-neutral-500">No matches</li>}
          {shown.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={(event) => pick(event, index)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-normal transition-colors ${index === activeIndex ? "bg-neutral-100" : ""}`}
            >
              <span className="min-w-0 truncate">{option.label}</span>
              {option.value === value && <Check className="size-4 shrink-0" />}
            </li>
          ))}
        </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
