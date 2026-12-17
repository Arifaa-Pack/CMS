"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Animations follow the device's "Reduce motion" setting: no sliding or growing for people who asked for less motion. */
export function MotionPreferences({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
