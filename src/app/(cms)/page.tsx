import { Suspense } from "react";
import { OverviewScreen } from "@/components/OverviewScreen";
import { LoadingState } from "@/components/ui";

export default function OverviewPage() {
  // The address may open one of the overview's lists (?list=…), read inside Suspense.
  return (
    <Suspense fallback={<LoadingState />}>
      <OverviewScreen />
    </Suspense>
  );
}
