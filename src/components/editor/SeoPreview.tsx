import { FIELD_LABEL } from "@/components/forms";

/** Team review (19 Dec): how the item may look in Google's results (about 60 characters of title and 160 of description show). */
export function SeoPreview({ address, title, description }: { address: string; title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4">
      <p className={`mb-2 ${FIELD_LABEL}`}>Google preview</p>
      {address && <p className="truncate text-xs text-neutral-500">{address}</p>}
      <p className="max-w-[600px] truncate text-lg leading-snug">{title || "Search title"}</p>
      <p className="line-clamp-2 max-w-[600px] text-sm text-neutral-600">{description || "Search description"}</p>
    </div>
  );
}
