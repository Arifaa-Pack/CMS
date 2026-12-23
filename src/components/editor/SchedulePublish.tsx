"use client";

import { CalendarClock } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { DatePicker } from "@/components/DatePicker";
import { Dropdown } from "@/components/Dropdown";
import { FIELD_LABEL, INPUT } from "@/components/forms";
import { showToast } from "@/components/Toaster";
import { Button } from "@/components/ui";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { cancelSchedule, publishDueSchedules, schedulePublish, useSchedule } from "@/lib/demo/demo-schedule";
import { formatWhen } from "@/lib/format";

/** Scheduled publish (like a planned post): sample content only until the backend schedules (23 Dec). */
const useIsSample = () => useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);

const pad = (value: number) => String(value).padStart(2, "0");
const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** Every half hour of the day, "09:30" shown as "9:30 AM". */
const TIMES = Array.from({ length: 48 }, (_, index) => {
  const [hour, minute] = [Math.floor(index / 2), index % 2 ? 30 : 0];
  return { value: `${pad(hour)}:${pad(minute)}`, label: `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}` };
});

/** The next half hour that is at least 30 minutes away: the starting pick. */
function firstPick() {
  const next = new Date(Date.now() + 30 * 60_000);
  next.setMinutes(next.getMinutes() < 30 ? 30 : 60, 0, 0);
  return { day: dayOf(next), time: `${pad(next.getHours())}:${pad(next.getMinutes())}` };
}

function ScheduleDialog({ onSchedule, onCancel }: { onSchedule: (at: Date) => void; onCancel: () => void }) {
  const [pick, setPick] = useState(firstPick);
  // "Now" as the box opened (render stays pure); Schedule checks the clock again.
  const [openedAt] = useState(Date.now);
  const at = new Date(`${pick.day}T${pick.time}`);
  const isPast = !pick.day || at.getTime() <= openedAt;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div data-popover className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onPointerDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div role="dialog" aria-modal="true" aria-label="Schedule publish" className="animate-enter w-full max-w-sm rounded-3xl bg-white p-5 text-black shadow-xl">
        <p className="text-base font-semibold">Schedule publish</p>
        <p className="mt-1 text-sm text-neutral-500">It goes live on the website at this time.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="grid gap-1.5">
            <span className={FIELD_LABEL}>Date</span>
            <DatePicker label="Date" value={pick.day} min={dayOf(new Date())} onChange={(day) => setPick((current) => ({ ...current, day }))} className={INPUT} />
          </div>
          <div className="grid gap-1.5">
            <span className={FIELD_LABEL}>Time</span>
            <Dropdown label="Time" value={pick.time} options={TIMES} onChange={(time) => setPick((current) => ({ ...current, time }))} className={INPUT} />
          </div>
        </div>
        {isPast && pick.day && <p className="mt-2 text-xs font-medium">Pick a time later than now</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={isPast} onClick={() => (at.getTime() > Date.now() ? onSchedule(at) : showToast("Pick a time later than now"))}>
            Schedule
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface ScheduleButtonProps {
  collection: string;
  docKey: string;
  note: string;
  disabled: boolean;
  /** Saves unsaved edits first (as Publish does); false stops the schedule. */
  beforeSchedule: () => Promise<boolean>;
  onScheduled: () => void;
}

/** Beside Publish: a clock icon on a phone and tablet, "Schedule" on a laptop. Hidden with the real backend for now. */
export function ScheduleButton({ collection, docKey, note, disabled, beforeSchedule, onScheduled }: ScheduleButtonProps) {
  const isSample = useIsSample();
  const [isOpen, setIsOpen] = useState(false);
  if (!isSample) return null;
  const schedule = async (at: Date) => {
    setIsOpen(false);
    if (!(await beforeSchedule())) return;
    schedulePublish(collection, docKey, { at: at.toISOString(), note });
    onScheduled();
    showToast(`Scheduled for ${formatWhen(at.toISOString())}`);
  };
  return (
    <>
      <Button variant="secondary" disabled={disabled} onClick={() => setIsOpen(true)} aria-label="Schedule publish" title="Schedule publish" className="max-lg:size-10 max-lg:px-0!">
        <CalendarClock className="size-4 lg:hidden" />
        <span className="max-lg:hidden">Schedule</span>
      </Button>
      {isOpen && <ScheduleDialog onSchedule={(at) => void schedule(at)} onCancel={() => setIsOpen(false)} />}
    </>
  );
}

/** Under the editor's bar while a publish is planned: when, and a way to cancel it. */
export function ScheduledNote({ collection, docKey }: { collection: string; docKey: string }) {
  const schedule = useSchedule(collection, docKey);
  if (!schedule) return null;
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-2 px-1 text-sm font-medium">
      <CalendarClock className="size-4 shrink-0" />
      Scheduled for {formatWhen(schedule.at)}
      <button type="button" onClick={() => (cancelSchedule(collection, docKey), showToast("Schedule cancelled"))} className="text-neutral-500 underline underline-offset-2 hover:text-black">
        Cancel schedule
      </button>
    </p>
  );
}

/** Publishes planned items when their time comes (sample content: while the CMS is open). */
export function ScheduledPublisher() {
  const isSample = useIsSample();
  useEffect(() => {
    if (!isSample) return;
    const timer = setInterval(() => void publishDueSchedules(), 5000);
    return () => clearInterval(timer);
  }, [isSample]);
  return null;
}
