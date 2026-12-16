import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, FileCheck2, FilePen, Loader2, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { relativeDay, timeOfDay } from "@/lib/format";
import { capabilities, SAMPLE_NOTE } from "@/lib/runtime";
import type { EncounterDetail, Report, Template } from "@/lib/types";
import { cn } from "@/lib/utils";

function when(iso: string) {
  const day = relativeDay(iso);
  return `${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day}, ${timeOfDay(iso)}`;
}

export function EncounterReports({ encounter }: { encounter: EncounterDetail }) {
  return (
    <>
      {encounter.reports.length > 0 && (
        <ul aria-label="Reports for this visit" className="border-b">
          {encounter.reports.map((report) => {
            const signed = report.status === "SIGNED";
            return (
              <li key={report.id} className="border-t first:border-t-0">
                <Link
                  to={`/reports/${report.id}`}
                  className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-primary-soft/40 focus-visible:ring-inset focus-visible:ring-offset-0"
                >
                  {signed ? (
                    <FileCheck2 aria-hidden="true" className="size-[18px] shrink-0 text-primary" />
                  ) : (
                    <FilePen aria-hidden="true" className="size-[18px] shrink-0 text-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{report.templateName}</p>
                    <p className="tabular text-[13px] text-muted">
                      {signed && report.signedAt
                        ? `Signed ${when(report.signedAt)}`
                        : `Drafted ${when(report.generatedAt)}`}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-[12px] font-semibold uppercase tracking-wider",
                      signed ? "text-primary-strong" : "text-muted",
                    )}
                  >
                    {signed ? "Signed" : "Draft"}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <CreateReport encounter={encounter} />
    </>
  );
}

function CreateReport({ encounter }: { encounter: EncounterDetail }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<number | null>(null);
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => api<Template[]>("/templates") });
  const hasTranscript = encounter.transcripts.length > 0;
  const selected = chosen ?? templates.data?.[0]?.id ?? null;

  const generate = useMutation({
    mutationFn: (templateId: number) =>
      api<Report>(`/encounters/${encounter.id}/reports`, { method: "POST", json: { templateId } }),
    onSuccess: (report) => {
      queryClient.invalidateQueries({ queryKey: ["encounter", encounter.id] });
      queryClient.invalidateQueries({ queryKey: ["patient", encounter.patientId] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/reports/${report.id}`);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (selected !== null) generate.mutate(selected);
  }

  return (
    <form onSubmit={onSubmit} className="px-5 py-4">
      <fieldset disabled={generate.isPending} className="min-w-0">
        <legend className="text-[13px] font-medium text-ink">
          {encounter.reports.length > 0 ? "New report from a template" : "Create a report from a template"}
        </legend>
        {templates.isPending ? (
          <div className="mt-3 space-y-2" role="status" aria-label="Loading templates">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : templates.isError ? (
          <p role="alert" className="mt-2 text-[13px] text-warn-ink">
            Could not load templates.{" "}
            <button type="button" onClick={() => templates.refetch()} className="rounded-sm font-medium underline">
              Try again
            </button>
          </p>
        ) : (
          <div role="radiogroup" aria-label="Template" className="mt-2 max-h-64 overflow-y-auto rounded-md border">
            {templates.data.map((template) => {
              const isSelected = template.id === selected;
              return (
                <label
                  key={template.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 border-t px-3 py-2.5 transition-colors first:border-t-0 has-[:focus-visible]:bg-primary-soft/50",
                    isSelected ? "bg-primary-soft" : "hover:bg-surface",
                  )}
                >
                  <input
                    type="radio"
                    name="template"
                    value={template.id}
                    checked={isSelected}
                    onChange={() => setChosen(template.id)}
                    className="sr-only"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium text-ink">
                      {template.name}
                      {!template.builtIn && <span className="text-[12px] font-normal text-muted">Yours</span>}
                    </span>
                    {template.description && (
                      <span className="mt-0.5 block truncate text-[12px] text-muted">{template.description}</span>
                    )}
                  </span>
                  <Check
                    aria-hidden="true"
                    className={cn("mt-0.5 size-4 shrink-0 text-primary-strong", isSelected ? "opacity-100" : "opacity-0")}
                  />
                </label>
              );
            })}
          </div>
        )}

        <Button type="submit" className="mt-3 w-full" disabled={!hasTranscript || selected === null || generate.isPending}>
          {generate.isPending ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <Sparkles aria-hidden="true" />
          )}
          {generate.isPending ? "Generating report…" : "Generate report"}
        </Button>
        {!hasTranscript && (
          <p className="mt-2 text-center text-[13px] text-muted">
            {capabilities.transcription ? "Record or upload audio first" : "Add a sample visit first"}; the report is written
            from the transcript.
          </p>
        )}
        {hasTranscript && !capabilities.liveNotes && (
          <p className="mt-2 text-center text-[13px] text-muted">{SAMPLE_NOTE}</p>
        )}
        {generate.isError && (
          <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
            {generate.error instanceof ApiError && generate.error.detail
              ? generate.error.detail
              : "Could not generate the report. Try again."}
          </p>
        )}
      </fieldset>
    </form>
  );
}
