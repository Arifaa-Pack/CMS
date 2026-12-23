"use client";

import { Info } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";
import { TOAST_SPRING } from "@/config/motion";

const TOAST_DURATION_MS = 2800;

interface Toast {
  id: number;
  message: string;
}

let toasts: Toast[] = [];
let toastSequence = 0;
const listeners = new Set<() => void>();

function setToasts(next: Toast[]) {
  toasts = next;
  listeners.forEach((notify) => notify());
}

/** Shows a short message at the bottom of the screen. Callable from anywhere on the client. */
export function showToast(message: string) {
  const id = ++toastSequence;
  setToasts([...toasts, { id, message }]);
  setTimeout(() => setToasts(toasts.filter((toast) => toast.id !== id)), TOAST_DURATION_MS);
}

const NO_TOASTS: Toast[] = [];

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function Toaster() {
  const visibleToasts = useSyncExternalStore(subscribe, () => toasts, () => NO_TOASTS);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 max-lg:bottom-4" aria-live="polite">
      <AnimatePresence>
        {visibleToasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={TOAST_SPRING}
            // Phone and tablet (team, 23 Dec): a neat card inside the screen: a small info mark, then the message read from the
            // left in a lighter size, instead of a big centred block.
            className="rounded-full bg-black px-4 py-2.5 text-sm font-medium text-white shadow-lg max-lg:mx-4 max-lg:flex max-lg:max-w-[calc(100vw-2rem)] max-lg:items-start max-lg:gap-3 max-lg:rounded-2xl max-lg:py-3 max-lg:text-[13px] max-lg:leading-relaxed max-lg:font-normal max-lg:shadow-xl"
          >
            <span aria-hidden className="mt-0.5 hidden size-5 shrink-0 place-items-center rounded-full bg-white/15 max-lg:grid">
              <Info className="size-3" />
            </span>
            <p>{toast.message}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
