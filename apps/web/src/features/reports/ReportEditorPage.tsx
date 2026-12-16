import { FileClock, Lock, PanelRight, RefreshCw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { useBlocker, useParams } from "react-router-dom";
import { NotFoundPage } from "@/app/NotFoundPage";
import { BackLink } from "@/components/BackLink";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { RefreshNotice } from "@/components/RefreshNotice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useEncounter } from "@/features/encounters/useEncounter";
import { sameUtterance } from "@/features/transcripts/utteranceAnchor";
import { ApiError } from "@/lib/api";
import { dateTime, plural } from "@/lib/format";
import { capabilities, SAMPLE_NOTE } from "@/lib/runtime";
import type { EvidenceRef, Report } from "@/lib/types";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { AuditTrail } from "./AuditTrail";
import { EvidencePanel } from "./EvidencePanel";
import { ExportMenu } from "./ExportMenu";
import { FieldCard } from "./FieldCard";
import { cites, fieldAnchor, type DraftState } from "./fieldStatus";
import { SectionNav } from "./SectionNav";
import { SignDialog } from "./SignDialog";
import { useRegenerateReport, useReport } from "./useReport";

/** Three panes need this much room; below it the transcript opens in a slide-over. */
const WIDE = "(min-width: 1280px)";

export function ReportEditorPage() {
  const id = Number(useParams().id);
  const report = useReport(id);
  const data = report.data;
  useDocumentTitle(data ? `${data.templateName} · ${data.patientName}` : "Report");

  if (!data) {
    if (report.error instanceof ApiError && report.error.status === 404) return <NotFoundPage />;
    if (report.isError) {
      return (
        <Card>
          <ErrorState error={report.error} onRetry={() => report.refetch()} />
        </Card>
      );
    }
    return <ReportSkeleton />;
  }

  return (
    <>
      {report.isError && <RefreshNotice onRetry={() => report.refetch()} retrying={report.isFetching} />}
      <ReportEditor report={data} />
    </>
  );
}

type Line = { ref: EvidenceRef; from: "field" | "transcript" };

function ReportEditor({ report }: { report: Report }) {
  const encounter = useEncounter(report.encounterId);
  const transcripts = encounter.data?.transcripts ?? [];
  const wide = useMediaQuery(WIDE);
  const locked = report.status === "SIGNED";
  const firstKey = report.fields[0]?.key ?? null;

  const [activeKey, setActiveKey] = useState<string | null>(firstKey);
  const [line, setLine] = useState<Line | null>(() => {
    const first = firstKey ? report.values[firstKey]?.evidence[0] : undefined;
    return first ? { ref: first, from: "field" } : null;
  });
  const [revealKey, setRevealKey] = useState(0);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [lockedNotice, setLockedNotice] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});

  const onLocked = useCallback(() => setLockedNotice(true), []);
  const regenerateAll = useRegenerateReport(report.id, onLocked);
  const onDraftChange = useCallback(
    (key: string, draft: DraftState) => setDrafts((d) => ((d[key] ?? null) === draft ? d : { ...d, [key]: draft })),
    [],
  );

  const unsaved = locked ? [] : report.fields.filter((f) => drafts[f.key] === "changed").map((f) => f.label);
  // An open editor would later save its text over the regenerated one, so finish it first.
  const openEditors = locked ? [] : report.fields.filter((f) => drafts[f.key]).map((f) => f.label);
  const regenerateBlockedReason =
    openEditors.length > 0 ? `Save or cancel your edits to ${openEditors.join(", ")} before regenerating.` : null;
  const blockedReasonId = useId();
  // aria-disabled rather than disabled, so the reason stays reachable by hover and keyboard focus.
  const regenerateGuard = regenerateBlockedReason
    ? {
        "aria-disabled": true,
        "aria-describedby": blockedReasonId,
        title: regenerateBlockedReason,
        className: "cursor-not-allowed opacity-60",
      }
    : {};
  const editedCount = report.fields.filter((f) => report.values[f.key]?.edited).length;

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => unsaved.length > 0 && currentLocation.pathname !== nextLocation.pathname,
  );
  const hasUnsaved = unsaved.length > 0;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  const activeField = report.fields.find((f) => f.key === activeKey) ?? null;
  const activeEvidence = (activeKey && report.values[activeKey]?.evidence) || [];
  const fromTranscript = line?.from === "transcript";
  const citeIndex = line && !fromTranscript ? activeEvidence.findIndex((e) => sameUtterance(e, line.ref)) : -1;
  const selectedLine = fromTranscript ? line.ref : null;

  function show(ref: EvidenceRef) {
    setLine({ ref, from: "field" });
    setRevealKey((k) => k + 1);
  }

  function selectField(key: string) {
    if (key === activeKey && !fromTranscript) return;
    setActiveKey(key);
    const first = report.values[key]?.evidence[0];
    if (first) show(first);
    else setLine(null);
  }

  function cite(key: string, ref: EvidenceRef) {
    setActiveKey(key);
    show(ref);
    if (!wide) setEvidenceOpen(true);
  }

  function step(delta: number) {
    const count = activeEvidence.length;
    if (count === 0) return;
    const from = citeIndex < 0 ? (delta > 0 ? -1 : 0) : citeIndex;
    show(activeEvidence[(from + delta + count) % count]);
  }

  function jump(key: string) {
    selectField(key);
    const card = document.getElementById(fieldAnchor(key));
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView?.({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    card?.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
  }

  function requestRegenerateAll() {
    if (regenerateBlockedReason) return;
    if (editedCount > 0) setConfirmRegenerate(true);
    else regenerateAll.mutate();
  }

  const citing = selectedLine ? report.fields.filter((f) => cites(report.values[f.key], selectedLine)) : [];
  const activeValue = activeKey ? report.values[activeKey] : undefined;
  const summary = selectedLine
    ? citing.length > 0
      ? `Cited by ${citing.map((f) => f.label).join(", ")}`
      : "No section cites this line"
    : activeField && activeValue
      ? activeEvidence.length > 0
        ? `${activeField.label} · ${plural(activeEvidence.length, "cited line")}`
        : activeValue.notMentioned
          ? `${activeField.label} was not mentioned in the visit`
          : `${activeField.label} has no cited lines`
      : "Select a section to see where it came from";

  const evidence = (headerClassName?: string) => (
    <EvidencePanel
      encounter={encounter.data}
      loading={encounter.isPending}
      error={encounter.error}
      onRetry={() => encounter.refetch()}
      highlighted={selectedLine ? [selectedLine] : activeEvidence}
      current={line?.ref ?? null}
      reveal={fromTranscript ? null : (line?.ref ?? null)}
      revealKey={revealKey}
      summary={summary}
      readOnly={locked}
      stepper={fromTranscript ? null : { index: Math.max(citeIndex, 0), count: activeEvidence.length, onStep: step }}
      onSelectUtterance={(ref) => setLine({ ref, from: "transcript" })}
      className="h-full"
      headerClassName={headerClassName}
    />
  );

  return (
    <>
      <BackLink to={`/encounters/${report.encounterId}`}>Visit with {report.patientName}</BackLink>
      <PageHeader
        title={report.templateName}
        description={
          <span className="tabular">
            {report.patientName}
            <span aria-hidden="true" className="px-1.5">·</span>
            {locked && report.signedAt ? `Signed ${dateTime(report.signedAt)}` : `Drafted ${dateTime(report.generatedAt)}`}
            <span aria-hidden="true" className="px-1.5">·</span>
            <span className={locked ? "font-medium text-primary-strong" : "font-medium text-ink"}>
              {locked ? "Signed" : "Draft"}
            </span>
          </span>
        }
        actions={
          <>
            {!wide && (
              <Button variant="ghost" onClick={() => setEvidenceOpen(true)}>
                <PanelRight aria-hidden="true" />
                Transcript
              </Button>
            )}
            <Button variant="ghost" onClick={() => setAuditOpen(true)}>
              <FileClock aria-hidden="true" />
              History
            </Button>
            {!locked && (
              <Button variant="ghost" onClick={requestRegenerateAll} disabled={regenerateAll.isPending} {...regenerateGuard}>
                <RefreshCw aria-hidden="true" className={regenerateAll.isPending ? "animate-spin" : undefined} />
                {regenerateAll.isPending ? "Regenerating…" : "Regenerate all"}
              </Button>
            )}
            {regenerateBlockedReason && (
              <span id={blockedReasonId} className="sr-only">
                {regenerateBlockedReason}
              </span>
            )}
            <ExportMenu reportId={report.id} />
            {!locked && (
              <Button onClick={() => setSignOpen(true)}>
                <Lock aria-hidden="true" />
                Sign report
              </Button>
            )}
          </>
        }
      />

      <div className="-mt-3 mb-6 grid gap-3 empty:hidden">
        {!capabilities.liveNotes && (
          <p role="note" className="rounded-lg border border-primary/15 bg-primary-soft px-4 py-3 text-sm text-ink">
            {SAMPLE_NOTE}
          </p>
        )}
        {lockedNotice && locked && (
          <p role="alert" className="rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn-ink">
            This report was signed elsewhere, so your last change was not saved.
          </p>
        )}
        {locked ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-primary/25 bg-primary-soft px-4 py-3 text-sm text-primary-strong"
          >
            <Lock aria-hidden="true" className="size-4 shrink-0" />
            <span>
              Signed by <span className="font-semibold">{report.signedBy?.name ?? "a doctor"}</span>
              {report.signedAt && <> on {dateTime(report.signedAt)}</>} — locked
            </span>
            <span className="text-[13px] text-primary-strong/80 sm:ml-auto">You can still export it.</span>
          </div>
        ) : (
          report.hasNewerRecordings && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/60 bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] px-4 py-2.5 text-sm text-ink">
              <span className="flex items-center gap-2.5">
                <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
                New recording since this draft
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={requestRegenerateAll}
                disabled={regenerateAll.isPending}
                {...regenerateGuard}
              >
                <RefreshCw aria-hidden="true" className={regenerateAll.isPending ? "animate-spin" : undefined} />
                Regenerate
              </Button>
            </div>
          )
        )}
        {regenerateAll.isError && !lockedNotice && (
          <p role="alert" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn-ink">
            {regenerateAll.error instanceof ApiError && regenerateAll.error.detail
              ? regenerateAll.error.detail
              : "Could not regenerate the report. Try again."}
          </p>
        )}
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[11rem_minmax(0,1fr)] xl:grid-cols-[11rem_minmax(0,1fr)_minmax(20rem,24rem)]">
        <div className="sticky top-6 hidden md:block">
          <SectionNav report={report} activeKey={activeKey} selectedLine={selectedLine} onJump={jump} />
        </div>

        <div className="grid gap-4" aria-busy={regenerateAll.isPending}>
          {report.fields.map((field) => (
            <FieldCard
              key={field.key}
              report={report}
              field={field}
              transcripts={transcripts}
              selected={field.key === activeKey && !fromTranscript}
              citesSelection={cites(report.values[field.key], selectedLine)}
              activeRef={line?.ref ?? null}
              onSelect={selectField}
              onCite={cite}
              onDraftChange={onDraftChange}
              onLocked={onLocked}
            />
          ))}
        </div>

        {wide && (
          <Card className="sticky top-6 h-[calc(100vh-3rem)] overflow-hidden">{evidence()}</Card>
        )}
      </div>

      {!wide && (
        <Sheet open={evidenceOpen} onOpenChange={setEvidenceOpen}>
          <SheetContent className="max-w-lg">
            <SheetTitle className="sr-only">Transcript evidence</SheetTitle>
            <SheetDescription className="sr-only">The visit transcript with the lines each section cites.</SheetDescription>
            {/* Room for the sheet's close button beside the stepper. */}
            {evidence("pr-14")}
          </SheetContent>
        </Sheet>
      )}

      <AuditTrail report={report} open={auditOpen} onOpenChange={setAuditOpen} />
      {!locked && (
        <SignDialog report={report} open={signOpen} onOpenChange={setSignOpen} unsaved={unsaved} onLocked={onLocked} />
      )}
      <ConfirmDialog
        open={confirmRegenerate}
        onOpenChange={setConfirmRegenerate}
        title="Regenerate the whole report?"
        description={`Every section is rewritten from the transcript, and your edits to ${plural(editedCount, "section")} are lost.`}
        cancelLabel="Keep my edits"
        confirmLabel="Regenerate all"
        destructive
        onConfirm={() => {
          setConfirmRegenerate(false);
          regenerateAll.mutate();
        }}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
        title="Leave without saving?"
        description={`Your changes to ${unsaved.join(", ")} have not been saved.`}
        cancelLabel="Keep editing"
        confirmLabel="Discard and leave"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}

function ReportSkeleton() {
  return (
    <div role="status" aria-label="Loading report">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-6 h-8 w-72" />
      <Skeleton className="mt-3 h-4 w-80" />
      <div className="mt-10 grid gap-6 md:grid-cols-[11rem_1fr] xl:grid-cols-[12rem_1fr_24rem]">
        <div className="hidden space-y-2 md:block">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-lg" />
          ))}
        </div>
        <Skeleton className="hidden h-[28rem] rounded-lg xl:block" />
      </div>
    </div>
  );
}
