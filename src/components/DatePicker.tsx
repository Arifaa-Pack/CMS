"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDate } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const CALENDAR_HEIGHT = 360;
const CALENDAR_WIDTH = 296;

const pad = (value: number) => String(value).padStart(2, "0");
/** "2026-12-18" in local time: the same value the browser's date box gave. */
const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseDay = (value: string) => (value ? new Date(`${value}T00:00:00`) : null);

/** The 42 days (6 weeks, Monday first) the month's grid shows, with the days of the months around it. */
function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => new Date(year, month, 1 - offset + index));
}

/**
 * Every date box of the app (usability review, 18 Dec): our own calendar instead of the browser's. The box shows the
 * picked date ("18 Dec 2026") or the placeholder; a click opens a white card under it (above it near the bottom of
 * the screen) with the month, arrows to move between months, Today and Clear. The picked day is black, today has a
 * ring. Dates are picked, never typed. The value stays "YYYY-MM-DD" ("" = none), exactly what the old date box gave.
 */
export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  /** Earliest / latest day that can be picked ("YYYY-MM-DD"); the days outside are greyed out. */
  min?: string;
  max?: string;
}

export function DatePicker({ value, onChange, label, placeholder = "Pick a date", className = "", min, max }: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [shown, setShown] = useState(() => parseDay(value) ?? new Date());
  const [place, setPlace] = useState<CSSProperties>({});
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  useDismiss(boxRef, isOpen, () => setIsOpen(false), calendarRef);

  // Scrolling or resizing the page closes it, so it never floats away from its box.
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: Event) => !calendarRef.current?.contains(event.target as Node) && setIsOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [isOpen]);

  const open = () => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (box) {
      const fitsBelow = box.bottom + 8 + CALENDAR_HEIGHT <= window.innerHeight;
      setPlace({
        top: fitsBelow ? box.bottom + 8 : Math.max(8, box.top - 8 - CALENDAR_HEIGHT),
        left: Math.max(8, Math.min(box.left, window.innerWidth - CALENDAR_WIDTH - 8)),
      });
    }
    setShown(parseDay(value) ?? new Date());
    setIsOpen(true);
  };
  const pick = (day: string) => {
    onChange(day);
    setIsOpen(false);
    buttonRef.current?.focus();
  };
  const moveMonth = (step: number) => setShown((current) => new Date(current.getFullYear(), current.getMonth() + step, 1));

  const today = isoDay(new Date());
  const year = shown.getFullYear();
  const month = shown.getMonth();

  return (
    <div ref={boxRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`flex cursor-pointer items-center justify-between gap-2 text-left ${className}`}
      >
        <span className={`min-w-0 truncate ${value ? "" : "text-neutral-400"}`}>{value ? formatDate(`${value}T00:00:00`) : placeholder}</span>
        <CalendarDays className="size-4 shrink-0 text-neutral-500" />
      </button>
      {isOpen &&
        createPortal(
          <div
            ref={calendarRef}
            data-popover
            role="dialog"
            aria-label={label}
            style={{ ...place, width: CALENDAR_WIDTH }}
            className="animate-enter fixed z-[60] rounded-3xl border border-neutral-200 bg-white p-3 shadow-xl"
          >
            <div className="flex items-center justify-between px-1 pb-2">
              <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month" className="press grid size-8 place-items-center rounded-full hover:bg-neutral-100">
                <ChevronLeft className="size-4" />
              </button>
              <p className="text-sm font-bold">{shown.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
              <button type="button" onClick={() => moveMonth(1)} aria-label="Next month" className="press grid size-8 place-items-center rounded-full hover:bg-neutral-100">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center text-xs font-bold tracking-wide text-black uppercase">
              {WEEKDAYS.map((weekday) => (
                <span key={weekday} className="py-1.5">
                  {weekday}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {monthGrid(year, month).map((date) => {
                const day = isoDay(date);
                const isPicked = day === value;
                const isOtherMonth = date.getMonth() !== month;
                const isOutside = Boolean((min && day < min) || (max && day > max));
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => pick(day)}
                    disabled={isOutside}
                    aria-label={formatDate(`${day}T00:00:00`)}
                    aria-pressed={isPicked}
                    className={`grid h-9 place-items-center rounded-full text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through ${
                      isPicked ? "bg-black font-bold text-white" : `hover:bg-neutral-100 ${isOtherMonth ? "text-neutral-300" : "font-medium"} ${day === today ? "ring-1 ring-black" : ""}`
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between border-t border-dashed border-neutral-200 px-1 pt-2">
              <button type="button" onClick={() => pick("")} className="press rounded-full px-3 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-100 hover:text-black">
                Clear
              </button>
              <button type="button" onClick={() => pick(today)} className="press rounded-full px-3 py-1.5 text-xs font-bold hover:bg-neutral-100">
                Today
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
