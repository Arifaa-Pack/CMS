"use client";

import {
  Award, BadgeCheck, Building2, CircleHelp, Clapperboard, FileText, Image as ImageIcon, LayoutDashboard, LayoutGrid, LogOut, Menu, MessageSquareQuote, Package, Settings, Factory, Trash2, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { ROLE_LABEL, canRestore } from "@/config/roles";
import { collectionHref, useCollections } from "@/lib/api/cms";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { useSession } from "@/store/session";
import { BrandMark } from "@/components/BrandMark";
import { initialsOf } from "@/components/ui";

/** An icon per known content type; a new type from the backend gets a plain page icon. */
const ICONS: Record<string, LucideIcon> = {
  site: Settings, pages: FileText, families: LayoutGrid, products: Package, tour_chapters: Clapperboard, stations: Factory,
  faqs: CircleHelp, certificates: BadgeCheck, clients: Building2, industries: Award, stories: MessageSquareQuote, leadership: Users,
};

const LINK = "press flex shrink-0 items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium md:px-4";

function NavLink({ href, label, icon: Icon, isActive, showLabel = false, onPick }: { href: string; label: string; icon: LucideIcon; isActive: boolean; showLabel?: boolean; onPick?: () => void }) {
  return (
    <Link href={href} onClick={onPick} aria-label={label} aria-current={isActive ? "page" : undefined} className={`${LINK} ${isActive ? "bg-black text-white shadow-md" : "text-neutral-500 hover:bg-neutral-100 hover:text-black"}`}>
      <Icon className="size-4" strokeWidth={1.75} />
      <span className={showLabel ? "" : "hidden md:inline"}>{label}</span>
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
  const name = user?.full_name ?? "";
  const isUnder = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  // On a phone the bar names the page you are on; the full list opens from the Menu button.
  const currentTitle = pathname === "/" ? "Overview" : pathname.startsWith("/media") ? "Media library" : pathname.startsWith("/deleted") ? "Deleted items" : (collections?.find((collection) => isUnder(`/content/${collection.name}`))?.title ?? "");

  /** The links, as icons + names on a laptop, and with names in the phone menu (showLabel). */
  const links = (showLabel: boolean, onPick?: () => void) => (
    <>
      <NavLink href="/" label="Overview" icon={LayoutDashboard} isActive={pathname === "/"} showLabel={showLabel} onPick={onPick} />
      <p className={`${SECTION} ${showLabel ? "" : "hidden md:block"}`}>Content</p>
      {collections?.map((collection) => (
        <NavLink key={collection.name} href={collectionHref(collection)} label={collection.title} icon={ICONS[collection.name] ?? FileText} isActive={isUnder(`/content/${collection.name}`)} showLabel={showLabel} onPick={onPick} />
      ))}
      <p className={`${SECTION} ${showLabel ? "" : "hidden md:block"}`}>Files</p>
      <NavLink href="/media" label="Media library" icon={ImageIcon} isActive={pathname.startsWith("/media")} showLabel={showLabel} onPick={onPick} />
      {/* 4 Dec: the deleted documents, for the manager and the MD (they restore them). */}
      {canRestore(role) && <NavLink href="/deleted" label="Deleted items" icon={Trash2} isActive={pathname.startsWith("/deleted")} showLabel={showLabel} onPick={onPick} />}
    </>
  );

  return (
    <aside className="panel relative z-50 flex items-center justify-between gap-3 px-3 py-2.5 md:sticky md:top-4 md:h-[calc(100vh-2rem)] md:w-60 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:p-4 md:pt-6">
      <Link href="/" className="group flex shrink-0 items-center gap-2.5 md:px-3">
        <BrandMark size={32} className="transition-transform duration-500 group-hover:-rotate-6" />
        <span className="hidden text-base font-semibold tracking-tight md:inline">Arifa CMS</span>
      </Link>

      {/* Phone: the page you are on, and the Menu button. */}
      <span className="min-w-0 flex-1 truncate text-sm font-medium md:hidden">{currentTitle}</span>
      <button onClick={() => setMenuOpen((open) => !open)} aria-expanded={isMenuOpen} aria-label="Menu" className="press flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium hover:bg-black/5 md:hidden">
        {isMenuOpen ? <X className="size-4" /> : <Menu className="size-4" />} Menu
      </button>
      {isMenuOpen && (
        <nav className="panel scroll-thin animate-enter bg-white! absolute inset-x-0 top-full mt-2 flex max-h-[75vh] flex-col gap-1 overflow-y-auto p-2 md:hidden">
          {links(true, () => setMenuOpen(false))}
        </nav>
      )}

      {/* Laptop: the full menu down the side. On short screens the links scroll, so the person card (with Log out) stays in view. */}
      <nav className="scroll-thin hidden min-w-0 flex-1 gap-1 md:-mx-1 md:mt-8 md:flex md:min-h-0 md:flex-col md:overflow-y-auto md:px-1 md:py-1">{links(false)}</nav>

      <div className="flex shrink-0 items-center gap-2 md:border-t md:border-dashed md:border-neutral-200 md:pt-4">
        {/* Initials only on a laptop: on a phone the bar already has the mark and the menu. */}
        <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-black text-xs font-semibold text-white md:grid">{initialsOf(name) || "A"}</span>
        <span className="hidden min-w-0 flex-1 md:block">
          <span className="block truncate text-sm font-semibold">{name || " "}</span>
          <span className="block text-xs text-neutral-500">{user ? ROLE_LABEL[role] : " "}</span>
        </span>
        <button onClick={() => void logOut()} aria-label="Log out" title="Log out" className="press grid size-9 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-black/5 hover:text-black">
          <LogOut className="size-4" />
        </button>
      </div>
    </aside>
  );
}

/** The "Sample content" badge while the backend isn't reachable, and how publishing reaches the website. */
export function TopBar() {
  const isDemo = useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
  return (
    <header className="flex items-center justify-between gap-2 px-1 pt-1 pb-5 md:px-4 md:pb-7">
      {isDemo ? <span className="shrink-0 whitespace-nowrap rounded-full bg-black px-3 py-1 text-xs font-medium text-white">Sample content</span> : <span />}
      <p className="text-xs text-neutral-500">Changes go live about a minute after you publish.</p>
    </header>
  );
}
