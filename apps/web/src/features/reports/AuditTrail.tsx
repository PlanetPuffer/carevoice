import { Download, FilePlus2, Lock, PenLine, RefreshCw, type LucideIcon } from "lucide-react";
import { ErrorState } from "@/components/ErrorState";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { dateTime, relativeDay, timeOfDay } from "@/lib/format";
import type { AuditEvent, Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useReportAudit } from "./useReport";

const ICONS: Record<AuditEvent["action"], LucideIcon> = {
  CREATED: FilePlus2,
  FIELD_EDITED: PenLine,
  FIELD_REGENERATED: RefreshCw,
  REGENERATED: RefreshCw,
  SIGNED: Lock,
  EXPORTED: Download,
};

function describe(event: AuditEvent, report: Report) {
  const label = report.fields.find((f) => f.key === event.fieldKey)?.label ?? event.fieldKey ?? "a field";
  switch (event.action) {
    case "CREATED":
      return "Created the draft from the transcript";
    case "FIELD_EDITED":
      return `Edited ${label}`;
    case "FIELD_REGENERATED":
      return `Regenerated ${label}`;
    case "REGENERATED":
      return "Regenerated the whole report";
    case "SIGNED":
      return "Signed the report";
    case "EXPORTED":
      return `Exported as ${event.detail ? event.detail.toUpperCase() : "a file"}`;
  }
}

type AuditTrailProps = {
  report: Report;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function AuditTrail({ report, open, onOpenChange }: AuditTrailProps) {
  const audit = useReportAudit(report.id, open);
  const events = audit.data ? [...audit.data].reverse() : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="max-w-sm">
        <div className="border-b px-6 py-5 pr-12">
          <SheetTitle className="text-lg font-semibold text-ink">History</SheetTitle>
          <SheetDescription className="mt-1 text-sm text-muted">Every change to this report, newest first.</SheetDescription>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {audit.isPending ? (
            <div role="status" aria-label="Loading history" className="space-y-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : audit.isError ? (
            <ErrorState error={audit.error} onRetry={() => audit.refetch()} />
          ) : events.length === 0 ? (
            <p className="text-sm text-muted">Nothing recorded yet.</p>
          ) : (
            <ol aria-label="Report history" className="relative">
              {events.map((event, i) => {
                const Icon = ICONS[event.action];
                const signed = event.action === "SIGNED";
                return (
                  <li key={event.id} className="relative flex gap-3 pb-6 last:pb-0">
                    {i < events.length - 1 && (
                      <span aria-hidden="true" className="absolute bottom-0 left-4 top-9 w-px bg-border" />
                    )}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full",
                        signed ? "bg-primary text-white" : "bg-ink/[0.05] text-ink/70",
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 pt-1">
                      <p className="text-sm font-medium text-ink">{describe(event, report)}</p>
                      <p className="tabular mt-0.5 text-[13px] text-muted">
                        {event.doctorName}
                        <span aria-hidden="true" className="px-1.5">·</span>
                        <time dateTime={event.at} title={dateTime(event.at)}>
                          {relativeDay(event.at)}, {timeOfDay(event.at)}
                        </time>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
