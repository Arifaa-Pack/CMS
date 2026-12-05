"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteDocument } from "@/lib/api/cms";
import { FormCard, TextInput } from "@/components/forms";
import { Button } from "@/components/ui";

/** 4 Dec: delete with an optional reason. Always soft: every version is kept and the manager or the MD can restore it. */
export function DeleteDocument({ collection, docKey, isLive }: { collection: string; docKey: string; isLive: boolean }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  if (!isOpen) {
    return (
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        <Trash2 className="size-4" /> Delete…
      </Button>
    );
  }
  const submit = async () => {
    setIsBusy(true);
    const isDeleted = await deleteDocument(collection, docKey, reason);
    setIsBusy(false);
    if (isDeleted) router.push(`/content/${collection}`);
  };
  return (
    <div className="w-full">
      <FormCard title="Delete this item?" submitLabel={isBusy ? "Deleting…" : "Delete"} canSubmit={!isBusy} onSubmit={() => void submit()} onCancel={() => setIsOpen(false)}>
        <p className="text-sm text-neutral-600">
          {isLive ? "It comes off the website first. " : ""}Every version is kept: the manager or the MD can restore it as a draft.
        </p>
        <TextInput label="Reason (optional)" autoFocus value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} />
      </FormCard>
    </div>
  );
}
