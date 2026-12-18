"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type LocalizedData, saveDraft, useDocuments } from "@/lib/api/cms";
import { FormCard, TextInput } from "@/components/forms";
import { Button } from "@/components/ui";
import { prune } from "@/components/editor/SchemaForm";

const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;

/**
 * The copy's content: its name marked "(copy)", its page path the new address, and no ERP match words or old-site
 * paths (two items can't claim the same ERP items or redirects).
 */
function copyOf(data: LocalizedData, key: string): LocalizedData {
  const en = { ...((prune(data.en) ?? {}) as Record<string, unknown>) };
  const nameField = ["title", "name", "question", "company_name"].find((field) => typeof en[field] === "string");
  if (nameField) en[nameField] = `${en[nameField]} (copy)`;
  if (typeof en.path === "string") en.path = `/${key}`;
  delete en.erp_match;
  delete en.legacy_paths;
  return { en, ar: (prune(data.ar) ?? {}) as Record<string, unknown> };
}

/** Team review (19 Dec): a new draft from this item's content, under a new web address name. */
export function DuplicateDocument({ collection, data }: { collection: string; data: LocalizedData }) {
  const router = useRouter();
  const { data: documents } = useDocuments(collection);
  const [key, setKey] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  if (key === null) {
    return (
      <Button variant="secondary" onClick={() => setKey("")}>
        <Copy className="size-4" /> Duplicate
      </Button>
    );
  }
  const isTaken = Boolean(documents?.some((document) => document.key === key));
  const create = async () => {
    setIsBusy(true);
    const saved = await saveDraft(collection, key, copyOf(data, key), null);
    setIsBusy(false);
    if (saved) router.push(`/content/${collection}/${key}`);
  };
  return (
    <div className="w-full">
      <FormCard title="Duplicate" submitLabel={isBusy ? "Creating…" : "Create copy"} canSubmit={!isBusy && KEY_PATTERN.test(key) && !isTaken} onSubmit={() => void create()} onCancel={() => setKey(null)}>
        <TextInput label="Web address name" autoFocus placeholder="e.g. foil-container-8326" value={key} onChange={(event) => setKey(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="max-w-sm" />
        <p className="px-1 text-xs text-neutral-500">{isTaken ? "This name is already used" : "The copy is saved as a draft."}</p>
      </FormCard>
    </div>
  );
}
