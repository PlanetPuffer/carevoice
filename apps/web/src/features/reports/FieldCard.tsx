import { AlertTriangle, Loader2, PenLine, Quote, RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sameUtterance } from "@/features/transcripts/utteranceAnchor";
import { ApiError } from "@/lib/api";
import type { EvidenceRef, Report, TemplateField, Transcript } from "@/lib/types";
import { cn } from "@/lib/utils";
import { describeCitation, fieldAnchor, isUncited, textBlocks, type DraftState } from "./fieldStatus";
import { isLockedError, useFieldMutations } from "./useReport";

type FieldCardProps = {
  report: Report;
  field: TemplateField;
  transcripts: Transcript[];
  selected?: boolean;
  /** The transcript line the doctor picked is one of this field's sources. */
  citesSelection?: boolean;
  /** The citation currently shown in the transcript. */
  activeRef?: EvidenceRef | null;
  onSelect?: (key: string) => void;
  onCite?: (key: string, ref: EvidenceRef) => void;
  /** Reports whether this field's editor is open, and whether its text differs from the saved text. */
  onDraftChange?: (key: string, draft: DraftState) => void;
  onLocked?: () => void;
};

function errorMessage(error: unknown, fallback: string) {
  if (isLockedError(error)) return "This report has been signed, so it can no longer be changed.";
  return error instanceof ApiError && error.detail ? error.detail : fallback;
}

export function FieldCard({
  report,
  field,
  transcripts,
  selected = false,
  citesSelection = false,
  activeRef = null,
  onSelect,
  onCite,
  onDraftChange,
  onLocked,
}: FieldCardProps) {
  const value = report.values[field.key] ?? { text: "", evidence: [], notMentioned: true, edited: false };
  const locked = report.status === "SIGNED";
  const { save, regenerate } = useFieldMutations(report.id, field.key, onLocked);
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const hintId = useId();
  const editing = draft !== null && !locked;
  const dirty = editing && draft !== value.text;
  const uncited = isUncited(value);
  const busy = save.isPending || regenerate.isPending;
  const { key } = field;

  const draftState: DraftState = dirty ? "changed" : editing ? "open" : null;
  useEffect(() => {
    onDraftChange?.(key, draftState);
  }, [key, draftState, onDraftChange]);

  useEffect(() => {
    if (editing) textarea.current?.focus();
  }, [editing]);

  function startEditing() {
    save.reset();
    regenerate.reset();
    setDraft(value.text);
    onSelect?.(key);
  }

  function stopEditing() {
    setDraft(null);
    save.reset();
    requestAnimationFrame(() => editButton.current?.focus());
  }

  function submit() {
    if (draft === null || busy) return;
    if (!dirty) return stopEditing();
    save.mutate(draft, { onSuccess: stopEditing });
  }

  function onTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    } else if (event.key === "Escape" && !dirty) {
      event.preventDefault();
      stopEditing();
    }
  }

  function requestRegenerate() {
    save.reset();
    if (value.edited) setConfirmRegenerate(true);
    else regenerate.mutate();
  }

  const error = save.isError
    ? errorMessage(save.error, "Could not save this field. Your text is still here; try again.")
    : regenerate.isError
      ? errorMessage(regenerate.error, "Could not regenerate this field. Try again.")
      : null;

  return (
    <article
      id={fieldAnchor(key)}
      aria-labelledby={headingId}
      onClick={() => onSelect?.(key)}
      onFocus={() => onSelect?.(key)}
      className={cn(
        "relative scroll-mt-6 rounded-lg border bg-card px-5 pb-4 pt-4 shadow-card transition-[border-color,box-shadow,background-color] duration-200",
        selected && "border-primary/50 shadow-[0_0_0_3px_color-mix(in_srgb,var(--primary)_12%,transparent)]",
        citesSelection && "border-accent bg-[color-mix(in_srgb,var(--accent)_7%,var(--card))]",
      )}
    >
      {selected && (
        <span aria-hidden="true" className="absolute -left-px bottom-4 top-4 w-[3px] rounded-r-full bg-primary" />
      )}

      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3 id={headingId} tabIndex={-1} className="rounded-sm text-[15px] font-semibold text-ink">
            {field.label}
          </h3>
          {value.edited && (
            <span className="text-[12px] font-medium text-muted">
              <PenLine aria-hidden="true" className="mr-1 inline size-3 -translate-y-px" />
              Edited
            </span>
          )}
          {citesSelection && <span className="text-[12px] font-medium text-primary-strong">Cites the selected line</span>}
        </div>

        {!locked && !editing && (
          <div className="-mr-2 -mt-1 flex shrink-0 items-center">
            <Button ref={editButton} variant="ghost" size="sm" onClick={startEditing} disabled={busy}>
              <PenLine aria-hidden="true" />
              Edit
              <span className="sr-only"> {field.label}</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={requestRegenerate} disabled={busy}>
              <RefreshCw aria-hidden="true" className={cn(regenerate.isPending && "animate-spin")} />
              Regenerate
              <span className="sr-only"> {field.label}</span>
            </Button>
          </div>
        )}
      </header>

      {editing ? (
        <div className="mt-3">
          <Textarea
            ref={textarea}
            aria-label={field.label}
            aria-describedby={hintId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onTextareaKeyDown}
            rows={Math.min(14, Math.max(4, draft.split("\n").length + 1))}
            disabled={save.isPending}
            className="text-[15px]"
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p id={hintId} className="text-[12px] text-muted">
              {field.kind === "LIST" ? "One item per line, starting with “- ”. " : ""}
              Leave it empty to mark it not mentioned. Ctrl+Enter saves.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={stopEditing} disabled={save.isPending}>
                Cancel
              </Button>
              <Button size="sm" onClick={submit} disabled={save.isPending}>
                {save.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
                {save.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className={cn("mt-2", regenerate.isPending && "opacity-50")} aria-busy={regenerate.isPending}>
          <FieldText text={value.notMentioned ? "" : value.text} />
        </div>
      )}

      {regenerate.isPending && (
        <p role="status" className="mt-2 flex items-center gap-2 text-[13px] text-muted">
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
          Rewriting from the transcript…
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-[13px] text-warn-ink">
          {error}
        </p>
      )}

      {!editing && (value.evidence.length > 0 || uncited) && (
        <footer className="mt-3 flex flex-wrap items-center gap-1.5">
          {uncited ? (
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-warn-soft px-2 py-1 text-[12px] font-medium text-warn-ink">
              <AlertTriangle aria-hidden="true" className="size-3.5" />
              No source cited
            </span>
          ) : (
            <>
              <span className="mr-1 text-[12px] font-medium text-muted">Sources</span>
              {value.evidence.map((ref, i) => {
                const citation = describeCitation(ref, transcripts);
                const active = selected && sameUtterance(activeRef, ref);
                return (
                  <button
                    key={`${ref.transcriptId}-${ref.utteranceIndex}`}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onCite?.(key, ref);
                    }}
                    aria-pressed={active}
                    aria-label={`Source ${i + 1} of ${value.evidence.length}: ${citation.label}${citation.quote ? `, “${citation.quote}”` : ""}. Show in transcript`}
                    title={citation.quote ?? undefined}
                    className={cn(
                      "tabular inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[12px] font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-white"
                        : "border-primary/20 bg-primary-soft text-primary-strong hover:border-primary/50",
                    )}
                  >
                    <Quote aria-hidden="true" className="size-3" />
                    {citation.label}
                  </button>
                );
              })}
            </>
          )}
        </footer>
      )}

      <ConfirmDialog
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title={`Replace your edits to ${field.label}?`}
        description="Regenerating rewrites this field from the transcript. The text you edited will be lost."
        cancelLabel="Keep my edits"
        confirmLabel="Regenerate"
        destructive
        onConfirm={() => {
          setConfirmRegenerate(false);
          regenerate.mutate();
        }}
      />
    </article>
  );
}

export function FieldText({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-[15px] italic text-muted">Not mentioned in the visit</p>;
  return (
    <div className="space-y-2 text-[15px] leading-relaxed text-ink">
      {textBlocks(text).map((block, i) =>
        block.kind === "list" ? (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted">
            {block.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{block.text}</p>
        ),
      )}
    </div>
  );
}
