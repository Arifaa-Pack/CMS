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
 */
export function Dropdown({
  value,
  options,
  onChange,
  label,
  className = "",
  disabled = false,
  autoFocus = false,
}: {
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  label: string;
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({});
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  useDismiss(boxRef, isOpen, () => setIsOpen(false), listRef);

  // Scrolling or resizing anything but the list itself closes it, so it never floats away from its button.
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: Event) => !listRef.current?.contains(event.target as Node) && setIsOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen]);
  const selectedIndex = options.findIndex((option) => option.value === value);

  // The row the keys are on stays in view in a long list.
  useEffect(() => {
    if (isOpen) listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const open = () => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (box) setPlace({ top: box.bottom + 8, left: box.left, minWidth: box.width });
    setActiveIndex(Math.max(0, selectedIndex));
    setIsOpen(true);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setIsOpen(false);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    const keys: Record<string, () => void> = isOpen
      ? {
          ArrowDown: () => setActiveIndex((index) => Math.min(options.length - 1, index + 1)),
          ArrowUp: () => setActiveIndex((index) => Math.max(0, index - 1)),
          Home: () => setActiveIndex(0),
          End: () => setActiveIndex(options.length - 1),
          Enter: () => choose(activeIndex),
          " ": () => choose(activeIndex),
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
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          style={place}
          className="animate-enter scroll-thin fixed z-[60] max-h-64 w-max max-w-[min(22rem,90vw)] overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-xl"
        >
          {options.map((option, index) => (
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
        </ul>,
        document.body,
      )}
    </div>
  );
}
