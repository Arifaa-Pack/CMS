import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Team review (19 Dec): one page for every "can't show this" case (404 not found, 403 no access, 500 something broke):
 * the code large, one short line, and a way back. Our own black and white look.
 */
export function StatusPage({ code, title, text, children }: { code: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="grid min-h-[70vh] place-items-center px-4 py-10">
      <div className="max-w-md text-center">
        <p className="text-[7rem] leading-none font-extralight tracking-tighter text-black sm:text-[9rem]">{code}</p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-neutral-600">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {children}
          <Link href="/" className="press inline-flex h-10 items-center rounded-full bg-black px-5 text-sm font-medium text-white hover:bg-neutral-800">
            Go to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
