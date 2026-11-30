"use client";

import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays, ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { isAllowedReceiptMime } from "@/utils/validation";

/** PRD FR-LOG-04 boundaries. */
export const MAX_NOTE_CHARS = 500;
export const MAX_TAGS = 5;
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export type RecurrenceChoice = "none" | "weekly" | "monthly" | "yearly";

export interface DetailsState {
  date: string; // YYYY-MM-DD (override target)
  note: string;
  tags: string[];
  recurrence: RecurrenceChoice;
}

interface TransactionDetailsFieldsProps {
  state: DetailsState;
  onChange: (next: Partial<DetailsState>) => void;
  /** Attached-but-unsaved photo (File), if any. */
  receiptFile: File | null;
  onReceiptFileChange: (file: File | null) => void;
  /** Surfaced intake/validation error lines. */
  onError?: () => void;
  /** The edit sheet keeps the date outside its optional-details disclosure. */
  showDate?: boolean;
}

/** Date override shared by Quick-Log and the edit sheet's context strip. */
export function TransactionDateField({
  value,
  onChange,
}: {
  value: string;
  onChange: (date: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-body text-text-secondary">
      Date
      <input
        type="date"
        value={value}
        onChange={(event) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) {
            onChange(event.target.value);
          }
        }}
        data-testid="details-date"
        className="min-h-9 rounded-lg border border-hairline bg-canvas px-2 text-body tabular text-text-primary"
      />
    </label>
  );
}

export function TransactionDateChip({
  value,
  onChange,
}: {
  value: string;
  onChange: (date: string) => void;
}) {
  const label = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? format(parseISO(value), "d MMM yyyy")
    : "Pick date";

  return (
    <label className="relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 text-body text-text-primary transition-colors focus-within:ring-2 focus-within:ring-accent/60">
      <CalendarDays
        size={14}
        strokeWidth={1.5}
        aria-hidden="true"
        className="text-text-secondary"
      />
      <span aria-hidden="true" className="tabular">
        {label}
      </span>
      <input
        type="date"
        value={value}
        onChange={(event) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) {
            onChange(event.target.value);
          }
        }}
        aria-label="Date"
        data-testid="details-date"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

const RECURRENCE_OPTIONS: Array<{ value: RecurrenceChoice; label: string }> = [
  { value: "none", label: "One-time" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

/**
 * Optional metadata block (PRD FR-LOG-04 · stitch screen 5) shared by the
 * Quick-Log expander AND Sprint 03-T11's edit sheet — one implementation,
 * one set of EXACT boundaries (note 500/501, tags 5/6, receipt 5 MB).
 *
 * Receipt intake guards run CLIENT-SIDE BEFORE any write (DEVOPS §8.1):
 * wrong mime / oversize files surface a friendly message and nothing is
 * persisted. The preview objectURL is revoked on replacement/unmount (P1-5).
 */
export function TransactionDetailsFields({
  state,
  onChange,
  receiptFile,
  onReceiptFileChange,
  onError,
  showDate = true,
}: TransactionDetailsFieldsProps) {
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const previewRef = useRef<string | null>(null);

  // Object-URL lifecycle: revoke the previous preview whenever it changes
  // or the field unmounts — no leaked blob URLs (P1-5 leak check).
  useEffect(() => {
    const previous = previewRef.current;
    if (previous !== null && previous !== previewUrl) {
      URL.revokeObjectURL(previous);
      previewRef.current = null;
    }
    return () => {
      if (previewRef.current !== null) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiptFile]);

  const previewUrl =
    receiptFile !== null ? URL.createObjectURL(receiptFile) : null;
  if (previewUrl !== null && previewRef.current === null) {
    previewRef.current = previewUrl;
  }

  function commitTagDraft() {
    const candidate = tagDraft.trim();
    if (candidate.length === 0) return;
    if (state.tags.length >= MAX_TAGS) {
      setTagError(`At most ${MAX_TAGS} tags.`);
      onError?.();
      return;
    }
    if (
      state.tags.some((tag) => tag.toLowerCase() === candidate.toLowerCase())
    ) {
      setTagError("Tags must be unique.");
      onError?.();
      return;
    }
    setTagError(null);
    onChange({ tags: [...state.tags, candidate] });
    setTagDraft("");
  }

  function handleReceiptSelection(file: File | null) {
    if (file === null) return;
    if (!isAllowedReceiptMime(file.type)) {
      setReceiptError("Only JPEG, PNG, WebP or HEIC images are supported.");
      onReceiptFileChange(null);
      onError?.();
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceiptError(
        `Photo is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 5 MB.`
      );
      onReceiptFileChange(null);
      onError?.();
      return;
    }
    setReceiptError(null);
    onReceiptFileChange(file);
  }

  const noteOverflow = state.note.length > MAX_NOTE_CHARS;

  return (
    <div className="flex flex-col gap-stack-gap rounded-card border border-hairline bg-card p-card-padding">
      {/* Date override */}
      {showDate && (
        <TransactionDateField
          value={state.date}
          onChange={(date) => onChange({ date })}
        />
      )}

      {/* Note */}
      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-[12px] font-semibold uppercase text-text-secondary">
            Note
          </span>
          <span
            className={cn(
              "text-[11px] tabular",
              noteOverflow ? "text-coral" : "text-text-secondary"
            )}
            data-testid="note-counter"
          >
            {state.note.length}/{MAX_NOTE_CHARS}
          </span>
        </div>
        <textarea
          value={state.note}
          onChange={(event) => onChange({ note: event.target.value })}
          rows={2}
          placeholder="Add a note…"
          data-testid="details-note"
          className={cn(
            "mt-1 w-full resize-none rounded-lg border border-hairline bg-canvas px-2 py-1.5 text-body text-text-primary",
            noteOverflow && "border-coral"
          )}
        />
        {noteOverflow && (
          <p className="mt-0.5 text-[12px] text-coral" role="alert">
            Note exceeds {MAX_NOTE_CHARS} characters — shorten it to save.
          </p>
        )}
      </div>

      {/* Tags */}
      <div>
        <div className="flex flex-wrap items-center gap-1">
          {state.tags.map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-1 rounded-full border border-hairline px-2 py-0.5 text-[12px] text-text-primary"
            >
              #{tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => onChange({ tags: state.tags.filter((t) => t !== tag) })}
                className="text-text-secondary hover:text-coral"
              >
                <X size={12} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </span>
          ))}
          <input
            value={tagDraft}
            onChange={(event) => {
              setTagError(null);
              setTagDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitTagDraft();
              }
            }}
            onBlur={commitTagDraft}
            placeholder={state.tags.length >= MAX_TAGS ? "Tag limit reached" : "Add tag…"}
            disabled={state.tags.length >= MAX_TAGS}
            data-testid="details-tag-input"
            className="min-h-8 w-24 flex-1 border-b border-hairline bg-transparent px-1 text-body text-text-primary"
          />
        </div>
        {/* Quick 1-tap tag suggestions */}
        {state.tags.length < MAX_TAGS && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <span className="text-[10px] uppercase font-semibold text-text-secondary mr-1">
              Suggestions:
            </span>
            {["Coffee", "Groceries", "Dining", "Transport", "Work", "Personal", "Bills"]
              .filter((suggestion) => !state.tags.some((t) => t.toLowerCase() === suggestion.toLowerCase()))
              .slice(0, 4)
              .map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    if (state.tags.length < MAX_TAGS) {
                      setTagError(null);
                      onChange({ tags: [...state.tags, suggestion] });
                    }
                  }}
                  className="rounded-full border border-hairline/80 bg-canvas px-2 py-0.5 text-[11px] text-text-secondary hover:border-accent hover:text-accent transition-colors"
                >
                  +{suggestion}
                </button>
              ))}
          </div>
        )}
        {tagError !== null && (
          <p className="mt-0.5 text-[12px] text-coral" role="alert">
            {tagError}
          </p>
        )}
      </div>

      {/* Recurrence */}
      <div>
        <span className="text-[12px] font-semibold uppercase text-text-secondary">
          Repeat
        </span>
        <div
          role="radiogroup"
          aria-label="Recurrence"
          className="mt-1 grid grid-cols-4 gap-1"
        >
          {RECURRENCE_OPTIONS.map((option) => {
            const active = state.recurrence === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`recurrence-${option.value}`}
                onClick={() => onChange({ recurrence: option.value })}
                className={cn(
                  "min-h-11 min-w-0 whitespace-nowrap rounded-lg border px-1 text-[11px] font-semibold transition-colors",
                  active
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-hairline text-text-secondary hover:text-text-primary"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Receipt attach */}
      <div>
        <span className="text-[12px] font-semibold uppercase text-text-secondary">
          Receipt
        </span>
        <div className="mt-1 flex items-center gap-3">
          <label
            data-testid="receipt-attach"
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-hairline px-3 text-body text-accent transition-colors hover:bg-hairline"
          >
            <ImagePlus size={16} strokeWidth={1.5} aria-hidden="true" />
            {receiptFile === null ? "Attach photo" : "Replace photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              className="sr-only"
              data-testid="receipt-input"
              onChange={(event) => {
                handleReceiptSelection(
                  event.target.files !== null ? event.target.files[0] ?? null : null
                );
                event.target.value = "";
              }}
            />
          </label>

          {previewUrl !== null && (
            <span className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Receipt preview"
                data-testid="receipt-preview"
                className="h-14 w-14 rounded-lg border border-hairline object-cover"
              />
              <button
                type="button"
                aria-label="Remove receipt"
                data-testid="receipt-remove"
                onClick={() => {
                  onReceiptFileChange(null);
                  setReceiptError(null);
                }}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-hairline bg-card text-text-secondary hover:text-coral"
              >
                <X size={11} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
        {receiptError !== null && (
          <p className="mt-0.5 text-[12px] text-coral" role="alert">
            {receiptError}
          </p>
        )}
      </div>
    </div>
  );
}
