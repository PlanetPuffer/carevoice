import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, ChevronRight, FileText, History, Mic, Pencil, TextSearch } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { NotFoundPage } from "@/app/NotFoundPage";
import { BackLink } from "@/components/BackLink";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { RefreshNotice } from "@/components/RefreshNotice";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NewVisitDialog } from "@/features/encounters/NewVisitDialog";
import { TranscriptSearch } from "@/features/transcripts/TranscriptSearch";
import { api, ApiError } from "@/lib/api";
import { ageFrom, initials, plural, relativeDay, sexLabel, timeOfDay } from "@/lib/format";
import type { EncounterSummary, PatientDetail } from "@/lib/types";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { cn } from "@/lib/utils";
import { PatientFormDialog } from "./PatientFormDialog";

type Tab = "timeline" | "search";

export function PatientProfilePage() {
  const id = Number(useParams().id);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [newVisit, setNewVisit] = useState(false);
  const tab: Tab = params.get("tab") === "search" ? "search" : "timeline";
  const search = params.get("q") ?? "";

  const patient = useQuery({
    queryKey: ["patient", id],
    queryFn: () => api<PatientDetail>(`/patients/${id}`),
  });
  useDocumentTitle(patient.data?.name ?? "Patient");

  // Kept in the URL so coming back from a visit restores the tab and the search.
  function update(next: { tab?: Tab; q?: string }) {
    setParams(
      (current) => {
        const merged = new URLSearchParams(current);
        if (next.tab) {
          if (next.tab === "timeline") merged.delete("tab");
          else merged.set("tab", next.tab);
        }
        if (next.q !== undefined) {
          if (next.q) merged.set("q", next.q);
          else merged.delete("q");
        }
        return merged;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  const data = patient.data;

  if (!data && patient.error instanceof ApiError && patient.error.status === 404) return <NotFoundPage />;

  return (
    <>
      <BackLink to="/patients">Patients</BackLink>

      {!data ? (
        patient.isError ? (
          <Card>
            <ErrorState error={patient.error} onRetry={() => patient.refetch()} />
          </Card>
        ) : (
          <ProfileSkeleton />
        )
      ) : (
        <>
          {patient.isError && <RefreshNotice onRetry={() => patient.refetch()} retrying={patient.isFetching} />}
          <PageHeader
            title={
              <span className="flex items-center gap-4">
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft font-sans text-base font-semibold tracking-normal text-primary-strong"
                >
                  {initials(data.name)}
                </span>
                {data.name}
              </span>
            }
            description={
              <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="tabular">
                  {ageFrom(data.dateOfBirth)} years
                  <span aria-hidden="true" className="px-1.5">·</span>
                  {sexLabel(data.sex)}
                  <span aria-hidden="true" className="px-1.5">·</span>
                  {data.healthNumber}
                </span>
                <AllergyBadge allergies={data.allergies} />
              </span>
            }
            actions={
              <>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Button>
                <Button onClick={() => setNewVisit(true)}>
                  <Mic aria-hidden="true" />
                  New visit
                </Button>
              </>
            }
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start">
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <dl className="grid gap-4 px-5 py-4 text-sm sm:grid-cols-2 lg:grid-cols-1">
                <Detail label="Date of birth">
                  <span className="tabular">{longDob(data.dateOfBirth)}</span>
                </Detail>
                <Detail label="Sex">{sexLabel(data.sex)}</Detail>
                <Detail label="Health number">
                  <span className="tabular">{data.healthNumber}</span>
                </Detail>
                <Detail label="Allergies">
                  {data.allergies ? (
                    <span className="font-medium text-warn-ink">{data.allergies}</span>
                  ) : (
                    <span className="text-muted">None known</span>
                  )}
                </Detail>
                <Detail label="Notes" className="sm:col-span-2 lg:col-span-1">
                  {data.notes ? (
                    <span className="whitespace-pre-line">{data.notes}</span>
                  ) : (
                    <span className="text-muted">None</span>
                  )}
                </Detail>
              </dl>
            </Card>

            <Card className="min-w-0">
              <Tabs value={tab} onValueChange={(value) => update({ tab: value as Tab })}>
                <TabsList aria-label="Patient record">
                  <TabsTrigger value="timeline">
                    <History aria-hidden="true" />
                    Timeline
                    <span className="tabular rounded-full bg-ink/[0.06] px-1.5 text-[12px] text-muted">
                      {data.encounters.length}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="search">
                    <TextSearch aria-hidden="true" />
                    Search transcripts
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="timeline">
                  {data.encounters.length === 0 ? (
                    <EmptyState
                      icon={CalendarClock}
                      message="No visits yet. Start one to record the conversation."
                      action={
                        <Button size="sm" onClick={() => setNewVisit(true)}>
                          <Mic aria-hidden="true" />
                          New visit
                        </Button>
                      }
                    />
                  ) : (
                    <Timeline encounters={data.encounters} />
                  )}
                </TabsContent>
                <TabsContent value="search">
                  <TranscriptSearch patientId={id} value={search} onChange={(q) => update({ q })} />
                </TabsContent>
              </Tabs>
            </Card>
          </div>

          {editing && <PatientFormDialog open patient={data} onOpenChange={setEditing} />}
          <NewVisitDialog open={newVisit} onOpenChange={setNewVisit} patient={data} />
        </>
      )}
    </>
  );
}

function AllergyBadge({ allergies }: { allergies: string }) {
  if (!allergies) return <span className="text-[13px]">No known allergies</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-warn-soft px-2 py-0.5 text-[13px] font-medium text-warn-ink">
      <AlertTriangle aria-hidden="true" className="size-3.5" />
      Allergies: {allergies}
    </span>
  );
}

function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-[12px] font-medium uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 text-ink">{children}</dd>
    </div>
  );
}

function longDob(dateOfBirth: string) {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function reportStatus({ reportCount, signedReportCount }: EncounterSummary) {
  if (reportCount === 0) return <span className="text-muted">No report yet</span>;
  const drafts = reportCount - signedReportCount;
  return (
    <>
      {drafts > 0 && <span className="font-medium text-primary-strong">{plural(drafts, "draft")} to sign</span>}
      {drafts > 0 && signedReportCount > 0 && <span aria-hidden="true"> · </span>}
      {signedReportCount > 0 && <span className="text-muted">{signedReportCount} signed</span>}
    </>
  );
}

function Timeline({ encounters }: { encounters: EncounterSummary[] }) {
  return (
    <ol aria-label="Visits, newest first" className="px-3 py-3">
      {encounters.map((encounter, i) => (
        <li key={encounter.id} className="relative">
          <span
            aria-hidden="true"
            className={cn(
              "absolute left-[18px] w-px bg-border",
              i === 0 ? "top-6" : "top-0",
              i === encounters.length - 1 ? "h-6" : "bottom-0",
            )}
          />
          <Link
            to={`/encounters/${encounter.id}`}
            className="group relative flex items-start gap-4 rounded-md px-2 py-3 transition-colors hover:bg-primary-soft/40"
          >
            <span aria-hidden="true" className="mt-[7px] grid size-[22px] shrink-0 place-items-center">
              <span className={cn("size-2.5 rounded-full ring-4 ring-card", i === 0 ? "bg-primary" : "bg-ink/25")} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="tabular text-[13px] text-muted">
                {relativeDay(encounter.startedAt)}, {timeOfDay(encounter.startedAt)}
              </p>
              <p className="mt-0.5 font-medium text-ink group-hover:text-primary-strong">{encounter.reason}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Mic aria-hidden="true" className="size-3.5" />
                  <span className="tabular">{plural(encounter.recordingCount, "recording")}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText aria-hidden="true" className="size-3.5" />
                  <span className="tabular">{reportStatus(encounter)}</span>
                </span>
              </p>
            </div>
            <ChevronRight aria-hidden="true" className="mt-5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        </li>
      ))}
    </ol>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading patient">
      <div className="flex items-center gap-4 pb-8">
        <Skeleton className="size-12 rounded-full" />
        <div>
          <Skeleton className="h-7 w-56" />
          <Skeleton className="mt-2.5 h-4 w-72" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
        <Skeleton className="h-72 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
    </div>
  );
}
