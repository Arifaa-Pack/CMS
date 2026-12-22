"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Team review (18 Dec): a page keeps its chosen tab and filters after a refresh.
 * - The tab lives in the address (?tab=…), so a copied link opens the same tab.
 * - Filters live in the browser (localStorage), per page.
 * - A list's search and page live in this tab only (sessionStorage): back from an item finds the list as it was, and a
 *   new tab starts clean.
 */

/** "local": kept in this browser; "session": kept while this tab is open. */
type Store = "local" | "session";
const storeOf = (store: Store) => (store === "local" ? window.localStorage : window.sessionStorage);

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
    window.removeEventListener("storage", listener);
  };
}

/** A tab kept in the address as ?name=value. The default tab leaves the address clean. Unknown values fall back. */
export function useUrlTab<T extends string>(name: string, fallback: T, allowed?: readonly T[]): [T, (next: T) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
  const setTab = useCallback(
    (next: T) => {
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete(name);
      else url.searchParams.set(name, next);
      window.history.replaceState(window.history.state, "", url);
      notify();
    },
    [name, fallback],
  );
  const value = raw === null || (allowed && !allowed.includes(raw as T)) ? fallback : (raw as T);
  return [value, setTab];
}

const storageKey = (key: string) => `arifaa.${key}`;
/** The parsed value per raw text, so the same stored text always gives the same object (a stable snapshot). */
const parsed = new Map<string, unknown>();

function readStored<T>(key: string, fallback: T, store: Store): T {
  let raw: string | null = null;
  try {
    raw = storeOf(store).getItem(storageKey(key));
  } catch {
    return fallback;
  }
  if (raw === null) return fallback;
  if (!parsed.has(raw)) {
    try {
      parsed.set(raw, JSON.parse(raw));
    } catch {
      return fallback;
    }
  }
  return parsed.get(raw) as T;
}

/** A filter kept in the browser under `key`; the fallback must be a constant (not a new object on every render). */
export function useStoredState<T>(key: string, fallback: T, store: Store = "local"): [T, (next: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readStored(key, fallback, store),
    () => fallback,
  );
  const setValue = useCallback(
    (next: T) => {
      try {
        storeOf(store).setItem(storageKey(key), JSON.stringify(next));
      } catch {
        // Private mode or a full store: the filter still works until the refresh.
      }
      notify();
    },
    [key, store],
  );
  return [value, setValue];
}

/** Sets a stored filter from outside its page (e.g. a dashboard click that opens a filtered list). */
export function storeValue<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    // Private mode: the list opens unfiltered.
  }
  notify();
}
