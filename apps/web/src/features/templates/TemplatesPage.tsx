import { Copy, FilePlus2, LayoutTemplate, PenLine, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { useFullAppOnly } from "@/components/FullAppOnly";
import { PageHeader } from "@/components/PageHeader";
import { RefreshNotice } from "@/components/RefreshNotice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { plural } from "@/lib/format";
import { capabilities } from "@/lib/runtime";
import type { Template } from "@/lib/types";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { TemplateEditorDialog, type EditorStart } from "./TemplateEditorDialog";
import { TemplateUploadDialog } from "./TemplateUploadDialog";
import { useDeleteTemplate, useTemplates } from "./useTemplates";

const PREVIEW_FIELDS = 4;

function origin(template: Template) {
  if (template.builtIn) return "Built-in";
  return template.sourceFilename ? `From ${template.sourceFilename}` : "Yours";
}

export function TemplatesPage() {
  useDocumentTitle("Templates");
  const templates = useTemplates();
  const [uploading, setUploading] = useState(false);
  const [editor, setEditor] = useState<{ start: EditorStart; key: number } | null>(null);
  const [viewing, setViewing] = useState<Template | null>(null);

  const openEditor = (start: EditorStart) => {
    setViewing(null);
    setEditor({ start, key: Date.now() });
  };

  const data = templates.data;
  const own = data?.filter((t) => !t.builtIn) ?? [];
  const builtIn = data?.filter((t) => t.builtIn) ?? [];

  const fullAppOnly = useFullAppOnly();
  const uploadAction = capabilities.templateImport ? { onClick: () => setUploading(true) } : fullAppOnly.props;

  return (
    <>
      <PageHeader
        title="Templates"
        description="The sections a report fills in. Use a built-in, or bring the forms you already use."
        actions={
          <>
            <Button variant="secondary" onClick={() => openEditor({ mode: "scratch" })}>
              <FilePlus2 aria-hidden="true" />
              Start from scratch
            </Button>
            <Button {...uploadAction}>
              <Upload aria-hidden="true" />
              Upload template
            </Button>
          </>
        }
      />

      {!data ? (
        templates.isError ? (
          <Card>
            <ErrorState error={templates.error} onRetry={() => templates.refetch()} />
          </Card>
        ) : (
          <TemplatesSkeleton />
        )
      ) : (
        <>
          {templates.isError && <RefreshNotice onRetry={() => templates.refetch()} retrying={templates.isFetching} />}
          <section aria-labelledby="own-templates">
            <h2 id="own-templates" className="mb-3 text-[15px] font-semibold text-ink">
              Your templates
            </h2>
            {own.length === 0 ? (
              <Card className="border-dashed shadow-none">
                <EmptyState
                  icon={LayoutTemplate}
                  message="Upload a form you already use, such as a Word or PDF intake sheet, and CareVoice turns its sections into a template."
                  action={
                    <Button variant="secondary" size="sm" {...uploadAction}>
                      <Upload aria-hidden="true" />
                      Upload template
                    </Button>
                  }
                />
              </Card>
            ) : (
              <TemplateGrid templates={own} onOpen={setViewing} />
            )}
          </section>

          <section aria-labelledby="built-in-templates" className="mt-10">
            <h2 id="built-in-templates" className="mb-3 text-[15px] font-semibold text-ink">
              Built-in
            </h2>
            <TemplateGrid templates={builtIn} onOpen={setViewing} />
          </section>
        </>
      )}

      <TemplateUploadDialog open={uploading} onOpenChange={setUploading} />
      {!capabilities.templateImport && fullAppOnly.explanation}
      {editor && <TemplateEditorDialog key={editor.key} start={editor.start} onClose={() => setEditor(null)} />}
      {viewing && (
        <TemplateDetailsDialog
          template={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => openEditor({ mode: "edit", template: viewing })}
          onCopy={() => openEditor({ mode: "copy", template: viewing })}
        />
      )}
    </>
  );
}

function TemplateGrid({ templates, onOpen }: { templates: Template[]; onOpen: (template: Template) => void }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {templates.map((template) => {
        const shown = template.fields.slice(0, PREVIEW_FIELDS);
        const more = template.fields.length - shown.length;
        return (
          <li key={template.id}>
            <button
              type="button"
              onClick={() => onOpen(template)}
              className="group flex h-full w-full flex-col rounded-lg border bg-card px-5 py-4 text-left shadow-card transition-colors hover:border-ink/20"
            >
              <span className="text-[15px] font-semibold text-ink group-hover:text-primary-strong">{template.name}</span>
              <span className="mt-0.5 text-[12px] text-muted">
                {origin(template)} · {plural(template.fields.length, "field")}
              </span>
              {template.description && (
                <span className="mt-2 line-clamp-2 text-[13px] text-muted">{template.description}</span>
              )}
              <span className="mt-auto pt-4">
                <span className="block border-t pt-3 text-[13px] leading-relaxed text-ink/80">
                  {shown.map((f) => f.label).join(" · ")}
                  {more > 0 && <span className="text-muted"> · +{more} more</span>}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type DetailsProps = {
  template: Template;
  onClose: () => void;
  onEdit: () => void;
  onCopy: () => void;
};

function TemplateDetailsDialog({ template, onClose, onEdit, onCopy }: DetailsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useDeleteTemplate();

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{template.name}</DialogTitle>
            <DialogDescription>
              {origin(template)} · {plural(template.fields.length, "field")}
              {template.description && <span className="mt-1 block">{template.description}</span>}
            </DialogDescription>
          </DialogHeader>

          <ol className="-mx-6 max-h-[50vh] divide-y overflow-y-auto border-y">
            {template.fields.map((field) => (
              <li key={field.key} className="px-6 py-3">
                <p className="flex items-baseline justify-between gap-3 text-sm font-medium text-ink">
                  {field.label}
                  <span className="text-[12px] font-normal text-muted">{field.kind === "LIST" ? "List" : "Text"}</span>
                </p>
                {field.instructions && <p className="mt-0.5 text-[13px] text-muted">{field.instructions}</p>}
              </li>
            ))}
          </ol>

          {remove.isError && (
            <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
              {remove.error instanceof ApiError && remove.error.detail ? remove.error.detail : "Could not delete the template."}
            </p>
          )}

          <DialogFooter className="items-center sm:justify-between">
            {template.builtIn ? (
              <p className="text-[13px] text-muted">Built-in templates can't be changed.</p>
            ) : (
              <Button variant="ghost" className="text-warn-ink hover:bg-warn-soft" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden="true" />
                Delete
              </Button>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" onClick={onCopy}>
                <Copy aria-hidden="true" />
                Make a copy
              </Button>
              {!template.builtIn && (
                <Button onClick={onEdit}>
                  <PenLine aria-hidden="true" />
                  Edit
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${template.name}?`}
        description="Reports already written from it keep their sections. You can't undo this."
        cancelLabel="Keep it"
        confirmLabel="Delete template"
        destructive
        onConfirm={() => {
          setConfirmDelete(false);
          remove.mutate(template.id, { onSuccess: onClose });
        }}
      />
    </>
  );
}

function TemplatesSkeleton() {
  return (
    <div role="status" aria-label="Loading templates" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-40 rounded-lg" />
      ))}
    </div>
  );
}
