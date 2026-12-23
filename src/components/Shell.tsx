"use client";

import {
  Award, BadgeCheck, Building2, CircleHelp, Clapperboard, FileText, Image as ImageIcon, LayoutDashboard, LayoutGrid, LogOut, MessageSquareQuote, Package, Search, Settings, Factory, Trash2, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ROLE_LABEL, canRestore } from "@/config/roles";
import { collectionHref, useCollections } from "@/lib/api/cms";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { useSession } from "@/store/session";
import { useDismiss } from "@/hooks/useDismiss";
import { useSmoothScroll } from "@/hooks/useSmoothScroll";
import { BrandMark } from "@/components/BrandMark";
import { PAGE_ACTION_SLOT, PAGE_TITLE_SLOT } from "@/components/PageTitle";
import { openCommandPalette } from "@/components/search/paletteStore";
import { initialsOf } from "@/components/ui";

/** An icon per known content type; a new type from the backend gets a plain page icon. */
const ICONS: Record<string, LucideIcon> = {
  site: Settings, pages: FileText, families: LayoutGrid, products: Package, tour_chapters: Clapperboard, stations: Factory,
  faqs: CircleHelp, certificates: BadgeCheck, clients: Building2, industries: Award, stories: MessageSquareQuote, leadership: Users,
};
/** Shorter names in the sidebar, so each fits on one line. */
const NAV_LABELS: Record<string, string> = { tour_chapters: "Factory Tour" };
/** A content type's icon and short name, as in the menu (the phone overview's tiles use them too). */
export const iconOf = (name: string) => ICONS[name] ?? FileText;
export const shortTitleOf = (collection: { name: string; title: string }) => NAV_LABELS[collection.name] ?? collection.title;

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

/** The overview's two lists, by their address (/?list=…), as OverviewScreen names them. */
const OVERVIEW_LISTS: Record<string, string> = { waiting: "Waiting To Publish", recent: "Recent Changes" };

/** Phone: the page's name beside the logo; on a list page it stands in for the page's big title (globals.css). */
function PhoneTitle({ title, isPageNamed }: { title: string; isPageNamed: boolean }) {
  return (
    <span data-page-named={isPageNamed && title ? "" : undefined} className={`min-w-0 flex-1 line-clamp-2 leading-tight font-semibold tracking-tight md:hidden ${title.length > 12 ? "text-base" : "text-lg"}`}>
      {title}
    </span>
  );
}

function OverviewListTitle({ title, isPageNamed, isOverview }: { title: string; isPageNamed: boolean; isOverview: boolean }) {
  const list = useSearchParams().get("list") ?? "";
  const listTitle = isOverview ? OVERVIEW_LISTS[list] : undefined;
  return <PhoneTitle title={listTitle ?? title} isPageNamed={isPageNamed} />;
}

/** The global search (as in the CRM): a round icon on a phone and tablet, "Global Search" on a laptop; Ctrl+K / ⌘K opens it too. */
function GlobalSearchButton({ className }: { className: string }) {
  return (
    <button
      onClick={openCommandPalette}
      aria-label="Global search: pages, content, fields and media"
      title="Search pages, content, fields and media (Ctrl+K)"
      className={`group press h-11 shrink-0 items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 text-sm lg:glass lg:shadow-sm lg:hover-white max-lg:size-11 max-lg:justify-center max-lg:p-0 lg:w-72 ${className}`}
    >
      <span className="grid size-8 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90">
        <Search className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-left font-semibold tracking-wide text-neutral-600 group-hover:text-black max-lg:hidden">Global Search</span>
    </button>
  );
}

/** The menu: Overview, every content type the backend sends (in its order), and the media library. */
export function Sidebar() {
  const pathname = usePathname();
  const { data: collections } = useCollections();
  const { user, role, logOut } = useSession();
  const [isMenuOpen, setMenuOpen] = useState(false);
  const menuPanel = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismiss(menuPanel, isMenuOpen, closeMenu);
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

  /** The person (initials, name, role) and Log out: at the foot of the laptop sidebar and of the phone menu. */
  const profile = (
    <div className="flex shrink-0 items-center gap-2 border-t border-dashed border-neutral-200 pt-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-black text-xs font-semibold text-white">{initialsOf(name) || "A"}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name || " "}</span>
        <span className="block text-xs text-neutral-500">{user ? ROLE_LABEL[role] : " "}</span>
      </span>
      <button onClick={() => void logOut()} aria-label="Log Out" title="Log Out" className="press grid size-9 shrink-0 place-items-center rounded-full text-neutral-500 hover-white hover:text-black">
        <LogOut className="size-4" />
      </button>
    </div>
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
      {/* The overview's lists (/?list=…) are named after the list; the address is read inside Suspense (a build needs it). */}
      <Suspense fallback={<PhoneTitle title={currentTitle} isPageNamed={isListPage} />}>
        <OverviewListTitle title={currentTitle} isPageNamed={isListPage} isOverview={pathname === "/"} />
      </Suspense>
      <GlobalSearchButton className="flex md:hidden" />
      {/* Phone: the menu slides in from the left, with the person and Log out at the bottom (as in the CRM); it scrolls
          without a scroll line (team, 24 Dec). Drawn on
          the page body: inside the glass bar (backdrop-filter) a fixed panel would be trapped in the bar. */}
      {isMenuOpen &&
        createPortal(
          <div className="fixed inset-0 z-[60] bg-black/25 backdrop-blur-[2px] md:hidden">
            <div ref={menuPanel} role="dialog" aria-label="Menu" className="animate-enter flex h-full w-72 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-[85vw] flex-col overflow-y-auto rounded-r-[2rem] bg-white p-4 pt-5 shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-neutral-200 px-2 pb-4">
                <span className="flex items-center gap-2.5">
                  <BrandMark size={36} />
                  <span className="text-xl leading-none font-bold tracking-tight">Arifaa</span>
                </span>
                <button type="button" onClick={closeMenu} aria-label="Close the menu" className="press grid size-9 place-items-center rounded-full hover:bg-neutral-100">
                  <X className="size-4" />
                </button>
              </div>
              <nav className="flex flex-col gap-1">{links(true, closeMenu)}</nav>
              <div className="mt-auto pt-6">{profile}</div>
            </div>
          </div>,
          document.body,
        )}

      {/* Laptop: the full menu down the side. On short screens the links scroll, so the person card (with Log out) stays in view. */}
      <nav ref={scroller} className="sidebar-scroll hidden min-w-0 flex-1 md:-mx-1 md:mt-6 md:block md:min-h-0 md:overflow-y-auto md:px-1 md:py-3">
        {/* One steady box for the smooth scroll to move. */}
        <div className="flex flex-col gap-1">{links(false)}</div>
      </nav>

      {/* Laptop: the person card at the bottom of the side menu. On a phone it is in the menu instead. */}
      <div className="hidden shrink-0 md:block">{profile}</div>
    </aside>
  );
}

/** The page's title (drawn here by PageTitle, as in the CRM), and the "Sample content" badge while the backend isn't reachable. */
export function TopBar() {
  const isDemo = useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
  return (
    <header id="top-bar" className="flex items-center justify-between gap-2 px-1 pt-1 pb-4 md:px-4 md:pb-5">
      {/* Phone and tablet (team, 24 Dec): a long name takes the room left and wraps, so View On Website stays in view. */}
      <div id={PAGE_TITLE_SLOT} className="max-w-[70%] min-w-0 shrink-0 max-lg:max-w-none max-lg:flex-1 max-lg:shrink" />
      <div id={PAGE_ACTION_SLOT} className="ml-auto shrink-0 self-center empty:hidden lg:hidden" />
      <span className="hidden items-center gap-4 md:flex">
        {isDemo && <span className="shrink-0 whitespace-nowrap text-xs font-medium max-lg:hidden">Sample Content</span>}
        <GlobalSearchButton className="flex" />
      </span>
    </header>
  );
}
