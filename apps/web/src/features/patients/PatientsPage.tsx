import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, Search, UserPlus, Users, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { ageFrom, initials, plural, relativeDay, sexLabel } from "@/lib/format";
import type { PatientSummary } from "@/lib/types";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { PatientFormDialog } from "./PatientFormDialog";

export function PatientsPage() {
  useDocumentTitle("Patients");
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const query = useDebouncedValue(search.trim());

  const patients = useQuery({
    queryKey: ["patients", query],
    queryFn: () => api<PatientSummary[]>(`/patients?query=${encodeURIComponent(query)}`),
    placeholderData: keepPreviousData,
  });

  const rows = patients.data ?? [];
  const searching = query.length > 0;

  return (
    <>
      <PageHeader
        title="Patients"
        description="Everyone you have seen, with their latest visit and open drafts."
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus aria-hidden="true" />
            Add patient
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <div className="relative w-full max-w-sm">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              type="search"
              aria-label="Search patients"
              placeholder="Search by name or health number"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 shadow-none [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
          {patients.isSuccess && (
            <p className="ml-auto hidden text-[13px] text-muted sm:block" aria-live="polite">
              <span className="tabular">{plural(rows.length, "patient")}</span>
            </p>
          )}
        </div>

        {patients.isPending ? (
          <TableSkeleton />
        ) : patients.isError ? (
          <ErrorState error={patients.error} onRetry={() => patients.refetch()} />
        ) : rows.length === 0 ? (
          searching ? (
            <EmptyState
              icon={Search}
              message={<>No patients match &ldquo;{query}&rdquo;.</>}
              action={
                <Button variant="secondary" size="sm" onClick={() => setSearch("")}>
                  <X aria-hidden="true" />
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Users}
              message="No patients yet. Add your first patient to start a visit."
              action={
                <Button size="sm" onClick={() => setAdding(true)}>
                  <UserPlus aria-hidden="true" />
                  Add patient
                </Button>
              }
            />
          )
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-surface/60 text-[12px] font-medium uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">Name</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Age · sex</th>
                <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">Health number</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Last visit</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Open drafts</th>
                <th scope="col" className="w-10 px-3 py-2.5"><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody className={patients.isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
              {rows.map((patient) => (
                <tr
                  key={patient.id}
                  onClick={() => navigate(`/patients/${patient.id}`)}
                  className="group cursor-pointer border-t transition-colors hover:bg-primary-soft/40"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-xs font-semibold text-ink/80">
                        {initials(patient.name)}
                      </span>
                      <Link
                        to={`/patients/${patient.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="rounded-sm font-medium text-ink hover:text-primary-strong"
                      >
                        {patient.name}
                      </Link>
                    </div>
                  </td>
                  <td className="tabular px-3 py-3 text-muted">
                    {ageFrom(patient.dateOfBirth)} · {sexLabel(patient.sex)}
                  </td>
                  <td className="hidden px-3 py-3 text-muted lg:table-cell">{patient.healthNumber}</td>
                  <td className="px-3 py-3 text-muted">
                    {patient.lastEncounterAt ? relativeDay(patient.lastEncounterAt) : "No visits"}
                  </td>
                  <td className="tabular px-3 py-3">
                    {patient.draftReportCount > 0 ? (
                      <span className="font-medium text-primary-strong">{patient.draftReportCount}</span>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-muted">
                    <ChevronRight aria-hidden="true" className="size-4 opacity-0 transition-opacity group-hover:opacity-100" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <PatientFormDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}

function TableSkeleton() {
  return (
    <div role="status" aria-label="Loading patients">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-t px-5 py-3.5 first:border-t-0">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="ml-auto h-3.5 w-20" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 w-10" />
        </div>
      ))}
    </div>
  );
}
