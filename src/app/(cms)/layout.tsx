import { CommandPalette } from "@/components/CommandPalette";
import { ScheduledPublisher } from "@/components/editor/SchedulePublish";
import { GlassBackdrop } from "@/components/GlassBackdrop";
import { NavigationSpinner } from "@/components/PageSpinner";
import { Sidebar, TopBar } from "@/components/Shell";
import { Suspense } from "react";
import { CmsOnly, SessionProvider } from "@/store/session";

/** The CMS screens: glass backdrop, the content menu and the top bar around every page. */
export default function CmsLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <GlassBackdrop />
      <CmsOnly>
        <div className="app-shell flex min-h-screen flex-col gap-3 p-3 md:flex-row md:gap-4 md:p-4">
          <Sidebar />
          <div className="min-w-0 flex-1">
            <TopBar />
            <main className="px-1 pb-10 md:px-4">{children}</main>
          </div>
        </div>
        <CommandPalette />
        <ScheduledPublisher />
      </CmsOnly>
      {/* Reads the URL, so it waits inside Suspense (item pages are made at runtime). */}
      <Suspense fallback={null}>
        <NavigationSpinner />
      </Suspense>
    </SessionProvider>
  );
}
