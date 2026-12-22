"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/StatusPage";
import { Button } from "@/components/ui";

/** Shown instead of a broken screen when something on a page crashes (used by the app's error.tsx files). */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage code="500" title="Something Went Wrong" text="This screen hit a problem. Try again, or go back to Overview.">
      <Button variant="secondary" onClick={() => retry()}>
        Try Again
      </Button>
    </StatusPage>
  );
}
