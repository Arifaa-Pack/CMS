/**
 * Scheduled publish, sample content only (23 Dec): the backend doesn't schedule yet (its team has it), so the planned
 * time is kept here and the normal Publish runs when it comes. Like every sample change, it lasts until a reload.
 * When the backend adds scheduling, this store gives way to its API.
 */
import { useSyncExternalStore } from "react";
import { publishDocument } from "@/lib/api/cms";

export interface Schedule {
  /** When it goes live (ISO time). */
  at: string;
  note: string;
}

const schedules = new Map<string, Schedule>();
const listeners = new Set<() => void>();
const idOf = (collection: string, key: string) => `${collection}/${key}`;

function changed() {
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function schedulePublish(collection: string, key: string, schedule: Schedule) {
  schedules.set(idOf(collection, key), schedule);
  changed();
}

export function cancelSchedule(collection: string, key: string) {
  schedules.delete(idOf(collection, key));
  changed();
}

/** The document's planned publish, or undefined. */
export const useSchedule = (collection: string, key: string) =>
  useSyncExternalStore(subscribe, () => schedules.get(idOf(collection, key)), () => undefined);

/** Publishes every schedule whose time has come (the app checks this every few seconds). */
export async function publishDueSchedules() {
  const due = [...schedules].filter(([, schedule]) => new Date(schedule.at).getTime() <= Date.now());
  for (const [id, schedule] of due) {
    schedules.delete(id);
    const cut = id.indexOf("/");
    const [collection, key] = [id.slice(0, cut), id.slice(cut + 1)];
    await publishDocument(collection, key, schedule.note);
  }
  if (due.length) changed();
}
