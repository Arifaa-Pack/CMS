"use client";

import { type ButtonHTMLAttributes, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button, type ButtonVariant } from "@/components/ui";

interface ConfirmDialogProps {
  /** The question, e.g. "Take over this chat?". */
  question: string;
  /** One line on what happens next. */
  detail?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The ask-first box (team review, 18 Dec): black and white, Cancel and the action. Escape or a click outside
 * cancels. Marked as a popover so an open drawer behind it stays open.
 */
export function ConfirmDialog({ question, detail, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div data-popover className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4" onPointerDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div role="alertdialog" aria-modal="true" aria-label={question} className="animate-enter w-full max-w-sm rounded-3xl bg-white p-5 text-black shadow-xl">
        <p className="text-base font-semibold">{question}</p>
        {detail && <p className="mt-1 text-sm text-neutral-500">{detail}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button autoFocus onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
  question: string;
  detail?: string;
  confirmLabel: string;
  onConfirm: () => void;
  /** The app's Button look, or "plain" for a small button styled by className. */
  variant?: ButtonVariant | "plain";
  children: ReactNode;
}

/** A button that asks first: actions that change a deal or a user at once (take over, reject, unlock…). */
export function ConfirmButton({ question, detail, confirmLabel, onConfirm, variant = "secondary", children, type = "button", ...buttonProps }: ConfirmButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const open = () => setIsOpen(true);
  return (
    <>
      {variant === "plain" ? (
        <button type={type} {...buttonProps} onClick={open}>
          {children}
        </button>
      ) : (
        <Button type={type} variant={variant} {...buttonProps} onClick={open}>
          {children}
        </Button>
      )}
      {isOpen && (
        <ConfirmDialog
          question={question}
          detail={detail}
          confirmLabel={confirmLabel}
          onCancel={() => setIsOpen(false)}
          onConfirm={() => {
            setIsOpen(false);
            onConfirm();
          }}
        />
      )}
    </>
  );
}
