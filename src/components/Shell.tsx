"use client";

import {
  Award, BadgeCheck, Building2, CircleHelp, Clapperboard, FileText, Image as ImageIcon, LayoutDashboard, LayoutGrid, LogOut, MessageSquareQuote, Package, Settings, Factory, Trash2, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ROLE_LABEL, canRestore } from "@/config/roles";
import { collectionHref, useCollections } from "@/lib/api/cms";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { useSession } from "@/store/session";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { BrandMark } from "@/components/BrandMark";
import { PAGE_TITLE_SLOT } from "@/components/PageTitle";
import { initialsOf } from "@/components/ui";

/** An icon per known content type; a new type from the backend gets a plain page icon. */
const ICONS: Record<string, LucideIcon> = {
  site: Settings, pages: FileText, families: LayoutGrid, products: Package, tour_chapters: Clapperboard, stations: Factory,
  faqs: CircleHelp, certificates: BadgeCheck, clients: Building2, industries: Award, stories: MessageSquareQuote, leadership: Users,
};
/** Shorter names in the sidebar, so each fits on one line. */
const NAV_LABELS: Record<string, string> = { tour_chapters: "Factory Tour" };

// No grow on hover inside the scrolling sidebar (it was clipped and jumped); only the colours fade (usability review, 18 Dec).
const LINK = "flex shrink-0 items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 md:rounded-xl md:py-2";

function NavLink({ href, label, icon: Icon, isActive, showLabel = false, onPick }: { href: string; label: string; icon: LucideIcon; isActive: boolean; showLabel?: boolean; onPick?: () => void }) {
  return (
    <Link href={href} onClick={onPick} aria-label={label} aria-current={isActive ? "page" : undefined} className={`${LINK} ${isActive ? "bg-black text-white shadow-md" : "text-neutral-500 hover:bg-neutral-200 hover:text-black"}`}>
      <Icon className="size-4" strokeWidth={1.75} />
      <span className={`whitespace-nowrap ${showLabel ? "" : "hidden md:inline"}`}>{label}</span>
    </Link>
  );
}

const SECTION = "px-4 pt-4 pb-1 text-[11px] font-semibold tracking-widest text-neutral-400 uppercase";

/** The menu: Overview, every content type the backend sends (in its order), and the media library. */
export function Sidebar() {
  const pathname = usePathname();
  const { data: collections } = useCollections();
  const { user, role, logOut } = useSession();
  const [isMenuOpen, setMenuOpen] = useState(false);
  const scroller = useRef<HTMLElement>(null);
  useSmoothScroll(scroller);
  const name = user?.full_name ?? "";
  // The page's item stays in view when the sidebar has scrolled (usability review, 18 Dec).
  useEffect(() => {
    document.querySelector('aside nav [aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, collections]);
  const isUnder = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  // On a phone the bar names the page you are on; the full list opens from the logo.
  const currentCollection = collections?.find((collection) => isUnder(`/content/${collection.name}`));
  const currentTitle = pathname === "/" ? "Overview" : pathname.startsWith("/media") ? "Media Library" : pathname.startsWith("/deleted") ? "Deleted Items" : (currentCollection ? (NAV_LABELS[currentCollection.name] ?? currentCollection.title) : "");
  // A list page (not one item): the name beside the logo replaces the page's big title on a phone (globals.css).
  const isListPage = !pathname.startsWith("/content/") || (currentCollection !== undefined && pathname === collectionHref(currentCollection));

  /** The links, as icons + names on a laptop, and with names in the phone menu (showLabel). */
  const links = (showLabel: boolean, onPick?: () => void) => (
    <>
      <NavLink href="/" label="Overview" icon={LayoutDashboard} isActive={pathname === "/"} showLabel={showLabel} onPick={onPick} />
      <p className={`${SECTION} ${showLabel ? "" : "hidden md:block"}`}>Content</p>
      {collections?.map((collection) => (
        <NavLink key={collection.name} href={collectionHref(collection)} label={NAV_LABELS[collection.name] ?? collection.title} icon={ICONS[collection.name] ?? FileText} isActive={isUnder(`/content/${collection.name}`)} showLabel={showLabel} onPick={onPick} />
      ))}
      <p className={`${SECTION} ${showLabel ? "" : "hidden md:block"}`}>Files</p>
      <NavLink href="/media" label="Media Library" icon={ImageIcon} isActive={pathname.startsWith("/media")} showLabel={showLabel} onPick={onPick} />
      {canRestore(role) && <NavLink href="/deleted" label="Deleted Items" icon={Trash2} isActive={pathname.startsWith("/deleted")} showLabel={showLabel} onPick={onPick} />}
    </>
  );

  return (
    <aside className="panel relative z-50 flex items-center justify-between gap-3 px-3 py-2.5 md:sticky md:top-4 md:h-[calc(100vh-2rem)] md:w-60 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:p-4 md:pt-6">
      <Link href="/" className="group hidden shrink-0 items-center gap-3 md:flex md:items-end md:border-b md:border-neutral-200 md:px-3 md:pb-5">
        <BrandMark size={40} className="transition-transform duration-500 group-hover:-rotate-6" />
        <span className="text-xl leading-none font-bold tracking-tight">Arifaa</span>
      </Link>

      {/* Phone: the logo opens the menu (as in the CRM), and the page you are on sits beside it. */}
      <button onClick={() => setMenuOpen((open) => !open)} aria-expanded={isMenuOpen} aria-label={isMenuOpen ? "Close the menu" : "Open the menu"} className="press shrink-0 rounded-full md:hidden">
        <BrandMark size={32} />
      </button>
      <span data-page-named={isListPage && currentTitle ? "" : undefined} className={`min-w-0 flex-1 line-clamp-2 leading-tight font-semibold tracking-tight md:hidden ${currentTitle.length > 12 ? "text-base" : "text-lg"}`}>
        {currentTitle}
      </span>
      {isMenuOpen && (
        <nav className="panel scroll-thin animate-enter bg-white! absolute inset-x-0 top-full mt-2 flex max-h-[75vh] flex-col gap-1 overflow-y-auto p-2 md:hidden">
          {links(true, () => setMenuOpen(false))}
        </nav>
      )}

      {/* Laptop: the full menu down the side. On short screens the links scroll, so the person card (with Log out) stays in view. */}
      <nav ref={scroller} className="sidebar-scroll hidden min-w-0 flex-1 md:-mx-1 md:mt-6 md:block md:min-h-0 md:overflow-y-auto md:px-1 md:py-3">
        {/* One steady box for the smooth scroll to move. */}
        <div className="flex flex-col gap-1">{links(false)}</div>
      </nav>

      <div className="flex shrink-0 items-center gap-2 md:border-t md:border-dashed md:border-neutral-200 md:pt-4">
        {/* Initials only on a laptop: on a phone the bar already has the mark and the menu. */}
        <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-black text-xs font-semibold text-white md:grid">{initialsOf(name) || "A"}</span>
        <span className="hidden min-w-0 flex-1 md:block">
          <span className="block truncate text-sm font-semibold">{name || " "}</span>
          <span className="block text-xs text-neutral-500">{user ? ROLE_LABEL[role] : " "}</span>
        </span>
        <button onClick={() => void logOut()} aria-label="Log Out" title="Log Out" className="press grid size-9 shrink-0 place-items-center rounded-full text-neutral-500 hover-white hover:text-black">
          <LogOut className="size-4" />
        </button>
      </div>
    </aside>
  );
}

/** The page's title (drawn here by PageTitle, as in the CRM), and the "Sample content" badge while the backend isn't reachable. */
export function TopBar() {
  const isDemo = useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
  return (
    <header id="top-bar" className="flex items-center justify-between gap-2 px-1 pt-1 pb-4 md:px-4 md:pb-5">
      <div id={PAGE_TITLE_SLOT} className="max-w-[70%] min-w-0 shrink-0" />
      {isDemo && <span className="shrink-0 whitespace-nowrap text-xs font-medium">Sample Content</span>}
    </header>
  );
}
