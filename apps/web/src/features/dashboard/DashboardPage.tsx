import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, FilePen, FileCheck2, Mic, Users, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { NewVisitDialog } from "@/features/encounters/NewVisitDialog";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formalName, greeting, longDate, plural, relativeDay, timeOfDay } from "@/lib/format";
import type { Dashboard } from "@/lib/types";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

export function DashboardPage() {
  useDocumentTitle("Dashboard");
  const { doctor } = useAuth();
  const [newVisit, setNewVisit] = useState(false);
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard") });
  const data = dashboard.data;

  const startVisit = (
    <Button variant="secondary" size="sm" onClick={() => setNewVisit(true)}>
      <Mic aria-hidden="true" />
      New visit
    </Button>
  );

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${doctor ? formalName(doctor.name) : "doctor"}`}
        description={longDate()}
        actions={
          <Button size="lg" onClick={() => setNewVisit(true)}>
            <Mic aria-hidden="true" />
            New visit
          </Button>
        }
      />

      {dashboard.isError ? (
        <Card>
          <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />
        </Card>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-3">
            <Stat icon={Users} label="Patients" value={data?.patientCount} note="in your practice" />
            <Stat
              icon={FilePen}
              label="Awaiting sign-off"
              value={data?.draftCount}
              note="draft reports to review"
              highlight={Boolean(data && data.draftCount > 0)}
            />
            <Stat icon={FileCheck2} label="Signed this week" value={data?.signedThisWeek} note="in the last 7 days" />
          </section>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
            <Card>
              <CardHeader>
                <CardTitle>Drafts awaiting sign-off</CardTitle>
                {data && data.draftCount > data.drafts.length && (
                  <span className="tabular text-[13px] text-muted">
                    {data.drafts.length} of {data.draftCount}
                  </span>
                )}
              </CardHeader>
              {!data ? (
                <ListSkeleton />
              ) : data.drafts.length === 0 ? (
                <EmptyState
                  icon={FileCheck2}
                  message="You're all caught up. New reports wait here until you sign them."
                  action={
                    <Button asChild variant="secondary" size="sm">
                      <Link to="/patients">
                        <Users aria-hidden="true" />
                        View patients
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <ul>
                  {data.drafts.map((draft) => (
                    <Row
                      key={draft.id}
                      to={`/reports/${draft.id}`}
                      title={draft.patientName}
                      subtitle={draft.templateName}
                      meta={`${relativeDay(draft.generatedAt)}, ${timeOfDay(draft.generatedAt)}`}
                      cta="Review"
                    />
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent visits</CardTitle>
                <Link to="/patients" className="rounded-sm text-[13px] font-medium text-primary hover:underline">
                  All patients
                </Link>
              </CardHeader>
              {!data ? (
                <ListSkeleton />
              ) : data.recentEncounters.length === 0 ? (
                <EmptyState icon={CalendarClock} message="No visits yet. Start one to record your first conversation." action={startVisit} />
              ) : (
                <ul>
                  {data.recentEncounters.map((visit) => (
                    <Row
                      key={visit.id}
                      to={`/encounters/${visit.id}`}
                      title={visit.patientName}
                      subtitle={visit.reason}
                      meta={`${relativeDay(visit.startedAt)}, ${timeOfDay(visit.startedAt)}`}
                      cta={visit.reportCount > 0 ? plural(visit.reportCount, "report") : "No report yet"}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      <NewVisitDialog open={newVisit} onOpenChange={setNewVisit} />
    </>
  );
}

type StatProps = {
  icon: LucideIcon;
  label: string;
  value: number | undefined;
  note: string;
  highlight?: boolean;
};

function Stat({ icon: Icon, label, value, note, highlight }: StatProps) {
  return (
    <Card className="relative overflow-hidden p-5">
      {highlight && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <Icon aria-hidden="true" className="size-[18px] text-primary-strong/70" />
      </div>
      {value === undefined ? (
        <Skeleton className="mt-3 h-9 w-14" />
      ) : (
        <p className="tabular mt-2 text-[34px] font-semibold leading-none tracking-tight text-ink">{value}</p>
      )}
      <p className="mt-2 text-[13px] text-muted">{note}</p>
    </Card>
  );
}

function Row({ to, title, subtitle, meta, cta }: { to: string; title: string; subtitle: string; meta: string; cta: ReactNode }) {
  return (
    <li className="border-t first:border-t-0">
      <Link
        to={to}
        className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-primary-soft/40 focus-visible:ring-inset focus-visible:ring-offset-0"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{title}</p>
          <p className="mt-0.5 truncate text-[13px] text-muted">
            {subtitle}
            <span aria-hidden="true" className="px-1.5">·</span>
            {meta}
          </p>
        </div>
        <span className="hidden shrink-0 text-[13px] text-muted sm:inline group-hover:text-primary-strong">{cta}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="border-t px-5 py-4 first:border-t-0">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="mt-2 h-3 w-52" />
        </div>
      ))}
    </div>
  );
}
