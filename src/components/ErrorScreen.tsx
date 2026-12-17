"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui";

/** Shown instead of a broken screen when something on a page crashes (used by the app's error.tsx files). */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="panel mx-auto my-10 max-w-md p-8 text-center">
      <h1 className="text-2xl font-light tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-sm text-neutral-600">This screen hit a problem. Try again, or go back to Overview.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href="/" className="press inline-flex h-10 items-center rounded-full border border-neutral-300 bg-white/70 px-5 text-sm font-medium hover:border-black">
          Go to Overview
        </Link>
      </div>
    </div>
  );
}
