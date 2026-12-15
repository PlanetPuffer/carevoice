import { useMutation } from "@tanstack/react-query";
import { Check, FileUp, Loader2 } from "lucide-react";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UploadProgress } from "@/features/recording/UploadProgress";
import { ApiError, upload } from "@/lib/api";
import { plural } from "@/lib/format";
import type { ExtractedTemplate, Template } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fromEditable, hasErrors, toEditable, validateFields, type EditableField } from "./fieldList";
import { FieldListEditor } from "./FieldListEditor";
import { saveErrorMessage, useSaveTemplate } from "./useTemplates";

// Mirrors what POST /api/templates/extract accepts; the API stays the source of truth.
const ACCEPT = ".docx,.pdf,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_BYTES = 5 * 1024 * 1024;

function fileProblem(file: File) {
  if (!/\.(docx|pdf|txt)$/i.test(file.name)) return "Choose a Word document (.docx), a PDF or a text file.";
  if (file.size > MAX_BYTES) return "That file is larger than 5 MB.";
  if (file.size === 0) return "That file is empty.";
  return null;
}

type Step = "choose" | "review" | "name";

const STEPS: { id: Step; label: string }[] = [
  { id: "choose", label: "Choose file" },
  { id: "review", label: "Review fields" },
  { id: "name", label: "Name and save" },
];

type TemplateUploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (template: Template) => void;
};

export function TemplateUploadDialog({ open, onOpenChange, onSaved }: TemplateUploadDialogProps) {
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("choose");
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [filename, setFilename] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableField[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [triedNext, setTriedNext] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const save = useSaveTemplate();

  const extract = useMutation({
    mutationFn: (file: File) => {
      setProgress(0);
      const form = new FormData();
      form.append("file", file, file.name);
      return upload<ExtractedTemplate>("/templates/extract", form, { onProgress: setProgress });
    },
  });

  function reset() {
    setStep("choose");
    setProblem(null);
    setFilename(null);
    setRows([]);
    setName("");
    setDescription("");
    setTriedNext(false);
    setNameError(null);
    extract.reset();
    save.reset();
  }

  function close() {
    reset();
    onOpenChange(false);
  }

  function requestClose(next: boolean) {
    if (next) return onOpenChange(true);
    if (step === "choose" && !extract.isPending) close();
    else setConfirmClose(true);
  }

  function choose(file: File | undefined) {
    if (!file || extract.isPending) return;
    extract.reset();
    const found = fileProblem(file);
    setProblem(found);
    // Passed to mutate rather than useMutation so a reading that finishes after Cancel (reset) is ignored.
    if (!found) {
      extract.mutate(file, {
        onSuccess: (extracted) => {
          setFilename(file.name);
          setRows(toEditable(extracted.fields));
          setName(extracted.name);
          setDescription(extracted.description ?? "");
          setTriedNext(false);
          setStep("review");
        },
      });
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  }

  function next() {
    setTriedNext(true);
    if (hasErrors(validateFields(rows, true))) return;
    setStep("name");
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Give the template a name.");
      return;
    }
    save.mutate(
      { name: name.trim(), description: description.trim(), fields: fromEditable(rows), sourceFilename: filename },
      {
        onSuccess: (template) => {
          onSaved?.(template);
          close();
        },
      },
    );
  }

  const extractError =
    problem ??
    (extract.isError
      ? extract.error instanceof ApiError && extract.error.detail
        ? extract.error.detail
        : "Could not read that file. Try again."
      : null);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent className={cn("gap-6", step === "review" ? "max-w-3xl" : "max-w-xl")}>
          <DialogHeader>
            <DialogTitle>Upload a template</DialogTitle>
            <DialogDescription>
              {step === "choose"
                ? "Start from a form you already use. CareVoice finds its sections and turns them into fields."
                : step === "review"
                  ? `${plural(rows.length, "field")} found in ${filename}. Check the labels, order and instructions; each field is filled from the visit.`
                  : "Name the template so you can pick it when you create a report."}
            </DialogDescription>
          </DialogHeader>

          <ol aria-label="Steps" className="flex items-center gap-2 text-[13px]">
            {STEPS.map((s, i) => {
              const done = i < stepIndex;
              const current = i === stepIndex;
              return (
                <li key={s.id} className="flex items-center gap-2" aria-current={current ? "step" : undefined}>
                  {i > 0 && <span aria-hidden="true" className={cn("h-px w-6", done || current ? "bg-primary" : "bg-border")} />}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-[12px] font-semibold",
                      done && "bg-primary text-white",
                      current && "bg-primary-soft text-primary-strong ring-1 ring-primary/40",
                      !done && !current && "bg-ink/[0.05] text-muted",
                    )}
                  >
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className={cn(current ? "font-medium text-ink" : "text-muted")}>
                    {s.label}
                    {done && <span className="sr-only"> (done)</span>}
                  </span>
                </li>
              );
            })}
          </ol>

          {step === "choose" && (
            <div>
              <input
                ref={input}
                type="file"
                accept={ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="template-file"
                onChange={(e) => {
                  choose(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {extract.isPending ? (
                <div className="rounded-lg border px-5 py-6">
                  <UploadProgress progress={progress} sentLabel="Reading the document…" />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  aria-describedby={extractError ? "template-file-error" : "template-file-hint"}
                  className={cn(
                    "flex w-full flex-col items-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors",
                    dragging ? "border-primary bg-primary-soft" : "hover:border-ink/25 hover:bg-surface",
                  )}
                >
                  <span className="grid size-11 place-items-center rounded-full bg-primary-soft text-primary-strong">
                    <FileUp aria-hidden="true" className="size-5" />
                  </span>
                  <span className="mt-3 text-sm font-medium text-ink">{dragging ? "Drop to upload" : "Choose a document"}</span>
                  <span id="template-file-hint" className="mt-1 text-[13px] text-muted">
                    Drop it here or browse. Word (.docx), PDF or text, up to 5 MB.
                  </span>
                </button>
              )}
              {extractError && (
                <p id="template-file-error" role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
                  {extractError}
                </p>
              )}
            </div>
          )}

          {step === "review" && (
            <div className="-mx-6 max-h-[55vh] overflow-y-auto border-y bg-surface px-6 py-4">
              <FieldListEditor value={rows} onChange={setRows} showAllErrors={triedNext} />
            </div>
          )}

          {step === "name" && (
            <form id="template-name-form" onSubmit={onSubmit} noValidate className="grid gap-4">
              <Field id="template-name" label="Name" error={nameError ?? undefined}>
                {(props) => (
                  <Input
                    {...props}
                    value={name}
                    autoFocus
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError(null);
                    }}
                  />
                )}
              </Field>
              <Field id="template-description" label="Description" optional>
                {(props) => (
                  <Textarea {...props} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
                )}
              </Field>
              <p className="text-[13px] text-muted">
                {plural(rows.length, "field")}: {rows.map((r) => r.label.trim()).join(", ")}
              </p>
              {save.isError && (
                <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
                  {saveErrorMessage(save.error)}
                </p>
              )}
            </form>
          )}

          <DialogFooter className="sm:justify-between">
            {step === "choose" ? (
              <span />
            ) : (
              <Button variant="ghost" onClick={() => setStep(step === "name" ? "review" : "choose")} disabled={save.isPending}>
                Back
              </Button>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" onClick={() => requestClose(false)}>
                Cancel
              </Button>
              {step === "review" && <Button onClick={next}>Next</Button>}
              {step === "name" && (
                <Button type="submit" form="template-name-form" disabled={save.isPending}>
                  {save.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
                  {save.isPending ? "Saving…" : "Save template"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Discard this template?"
        description="The fields you reviewed have not been saved."
        cancelLabel="Keep working"
        confirmLabel="Discard"
        destructive
        onConfirm={() => {
          setConfirmClose(false);
          close();
        }}
      />
    </>
  );
}
