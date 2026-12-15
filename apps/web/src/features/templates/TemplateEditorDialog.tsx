import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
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
import type { Template } from "@/lib/types";
import { blankField, fromEditable, hasErrors, toEditable, validateFields, type EditableField } from "./fieldList";
import { FieldListEditor } from "./FieldListEditor";
import { saveErrorMessage, useSaveTemplate } from "./useTemplates";

export type EditorStart =
  | { mode: "scratch" }
  | { mode: "edit"; template: Template }
  | { mode: "copy"; template: Template };

const TITLES = { scratch: "New template", edit: "Edit template", copy: "Copy template" };

function initialRows(start: EditorStart): EditableField[] {
  return start.mode === "scratch" ? [blankField([])] : toEditable(start.template.fields);
}

type TemplateEditorDialogProps = {
  start: EditorStart;
  onClose: () => void;
  onSaved?: (template: Template) => void;
};

/** Mount it per use (with a key): its form starts from `start` and is thrown away on close. */
export function TemplateEditorDialog({ start, onClose, onSaved }: TemplateEditorDialogProps) {
  const source = start.mode === "scratch" ? null : start.template;
  const [name, setName] = useState(source ? (start.mode === "copy" ? `${source.name} (copy)` : source.name) : "");
  const [description, setDescription] = useState(source?.description ?? "");
  const [rows, setRows] = useState<EditableField[]>(() => initialRows(start));
  const [initial] = useState(() => JSON.stringify({ name, description, fields: fromEditable(rows) }));
  const [tried, setTried] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const save = useSaveTemplate(start.mode === "edit" ? start.template.id : undefined);
  const changed = JSON.stringify({ name, description, fields: fromEditable(rows) }) !== initial;

  function requestClose() {
    if (changed && !save.isPending) setConfirmClose(true);
    else onClose();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (!name.trim() || hasErrors(validateFields(rows, true))) return;
    save.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        fields: fromEditable(rows),
        sourceFilename: start.mode === "edit" ? start.template.sourceFilename : null,
      },
      {
        onSuccess: (template) => {
          onSaved?.(template);
          onClose();
        },
      },
    );
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && requestClose()}>
        <DialogContent className="max-w-3xl gap-6">
          <DialogHeader>
            <DialogTitle>{TITLES[start.mode]}</DialogTitle>
            <DialogDescription>
              Each field becomes a section of the report, filled from what was said in the visit.
            </DialogDescription>
          </DialogHeader>

          <form id="template-editor" onSubmit={onSubmit} noValidate className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="editor-name" label="Name" error={tried && !name.trim() ? "Give the template a name." : undefined}>
                {(props) => <Input {...props} value={name} onChange={(e) => setName(e.target.value)} />}
              </Field>
              <Field id="editor-description" label="Description" optional>
                {(props) => (
                  <Textarea {...props} rows={1} value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-10" />
                )}
              </Field>
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-medium text-ink">Fields</h3>
              <div className="-mx-6 max-h-[50vh] overflow-y-auto border-y bg-surface px-6 py-4">
                <FieldListEditor value={rows} onChange={setRows} showAllErrors={tried} />
              </div>
            </div>
            {save.isError && (
              <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
                {saveErrorMessage(save.error)}
              </p>
            )}
          </form>

          <DialogFooter>
            <Button variant="secondary" onClick={requestClose}>
              Cancel
            </Button>
            <Button type="submit" form="template-editor" disabled={save.isPending}>
              {save.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
              {save.isPending ? "Saving…" : start.mode === "edit" ? "Save changes" : "Save template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Discard your changes?"
        description="This template has changes that have not been saved."
        cancelLabel="Keep working"
        confirmLabel="Discard"
        destructive
        onConfirm={onClose}
      />
    </>
  );
}
