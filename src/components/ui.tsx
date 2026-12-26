import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { PageTitle } from "@/components/PageTitle";
import { PageLoading } from "@/components/PageSpinner";

export type ButtonVariant = "primary" | "secondary";

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: "bg-black text-white shadow-md hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 disabled:shadow-none",
  secondary: "border border-neutral-300 bg-white/70 text-black backdrop-blur hover:border-black disabled:text-neutral-400",
};

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`press inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
      {...props}
    />
  );
}

/** Icon-only buttons (remove, delete, move, close; team, 26 Dec): round, the same border and height as the secondary buttons beside them. */
export const ICON_BUTTON = "press grid size-10 shrink-0 place-items-center rounded-full border border-neutral-300 bg-white/70 text-black backdrop-blur hover:border-black disabled:cursor-not-allowed disabled:opacity-30";

/** Stagger index for the `animate-enter` utility. */
export const enterDelay = (index: number) => ({ "--enter-index": index }) as CSSProperties;

/** Card headings and table headings (usability review, 18 Dec): black, bold capitals, one style everywhere. */
export const CAPS_LABEL = "text-xs font-bold tracking-wide text-black uppercase";

/** The page's hero, as the CRM's: the title in the top bar, then one row with the short line and the main actions. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      {(subtitle || children) && (
        // Above the content below, so a menu opened from the header isn't hidden behind it.
        <header className="animate-enter relative z-20 mb-4 flex flex-wrap items-center justify-between gap-4">
          {/* As the CRM: no subtitle on a phone or tablet (the bar beside the logo names the page). */}
          <div className="max-lg:hidden">{subtitle && <p className="text-sm text-neutral-500">{subtitle}</p>}</div>
          {children}
        </header>
      )}
    </>
  );
}

/** Pill-shaped switch between a few options, like English / Arabic. */
/** Usability review (18 Dec): every tab switch reads the same: 12 px, semibold, CAPITALS, dark grey (black when chosen). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  fill = false,
}: {
  options: readonly { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** The tabs share the whole width equally, each label centred. */
  fill?: boolean;
}) {
  return (
    // Phone: tabs that don't fit wrap onto a second line instead of hiding; from a tablet up they sit on one line (as the CRM).
    <div className={`flex max-w-full bg-black/5 ${fill ? "w-full gap-1 overflow-hidden rounded-full p-1.5" : "scroll-thin flex-wrap gap-y-1 rounded-3xl p-1 sm:flex-nowrap sm:overflow-x-auto sm:rounded-full"}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          aria-pressed={value === option.id}
          className={`press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${fill ? "min-w-0 flex-1 basis-0 justify-center" : "shrink-0"} text-xs font-semibold tracking-wide whitespace-nowrap uppercase ${value === option.id ? "bg-white text-black shadow-sm" : "text-neutral-700 hover:text-black"}`}
        >
          {option.icon && <option.icon className="size-3.5 shrink-0" />} <span className="truncate">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export function initialsOf(name: string): string {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

/** A card with a heading in black bold capitals, as the CRM's. */
export function Section({ title, action, children, index = 0, className = "" }: { title: string; action?: ReactNode; children: ReactNode; index?: number; className?: string }) {
  return (
    <section className={`animate-enter lift panel flex flex-col p-5 ${className}`} style={enterDelay(index)}>
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h2 className={CAPS_LABEL}>{title}</h2>
        {action}
      </div>
      <div className="scroll-thin -mx-2 flex min-h-0 flex-1 flex-col px-2">{children}</div>
    </section>
  );
}

/**
 * Label / value pairs as the CRM shows them: one row per fact, the label in black bold capitals, the value beside it,
 * dashed lines between rows and the white row hover. In a narrow card (or on a phone) the label sits above the value.
 * Empty values are skipped.
 */
export function DetailList({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="@container divide-y divide-dashed divide-neutral-200">
      {items
        .filter(([, value]) => value !== undefined && value !== null && value !== false && value !== "")
        .map(([label, value]) => (
          <div key={label} className="grid min-w-0 grid-cols-1 gap-1 rounded-2xl px-4 py-3 transition-colors hover-white @md:grid-cols-[11rem_1fr] @md:items-center @md:gap-4">
            <dt className={CAPS_LABEL}>{label}</dt>
            <dd className="min-w-0 text-sm font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Draft / Published / Live (live with unpublished edits), as plain text (team review, 19 Dec). */
export function StatusPill({ status }: { status: string }) {
  const label = status === "changed" ? "Live" : status === "published" ? "Published" : status === "draft" ? "Draft" : status;
  return <span className={`shrink-0 text-xs font-medium ${status === "draft" ? "text-neutral-500" : "text-black"}`}>{label}</span>;
}

/** A read that failed: the backend's own message. */
export function ErrorState({ message }: { message: string }) {
  return (
    <div className="animate-enter panel py-16 text-center">
      <p className="font-medium">Couldn&apos;t load this</p>
      <p className="mt-1 text-sm text-neutral-500">{message}</p>
    </div>
  );
}

/** While a screen's data loads: the spinner, as in the CRM (team, 24 Dec: no grey blurred boxes with real data). */
export function LoadingState() {
  return <PageLoading />;
}
