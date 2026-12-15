import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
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
import { Skeleton } from "@/components/ui/skeleton";
import { PatientFormDialog } from "@/features/patients/PatientFormDialog";
import { api, ApiError } from "@/lib/api";
import { ageFrom, sexLabel } from "@/lib/format";
import type { EncounterSummary, Patient, PatientSummary } from "@/lib/types";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { cn } from "@/lib/utils";

type Picked = Pick<PatientSummary, "id" | "name" | "dateOfBirth" | "sex">;

type NewVisitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start the visit for this patient, without the picker. */
  patient?: Picked;
};

export function NewVisitDialog({ open, onOpenChange, patient }: NewVisitDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Picked | null>(patient ?? null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ patient?: string; reason?: string }>({});
  const [addingPatient, setAddingPatient] = useState(false);
  const query = useDebouncedValue(search.trim());

  const patients = useQuery({
    queryKey: ["patients", query],
    queryFn: () => api<PatientSummary[]>(`/patients?query=${encodeURIComponent(query)}`),
    enabled: open && !patient,
  });

  const start = useMutation({
    mutationFn: ({ patientId, reason }: { patientId: number; reason: string }) =>
      api<EncounterSummary>(`/patients/${patientId}/encounters`, { method: "POST", json: { reason } }),
    onSuccess: (encounter) => {
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      if (patient) queryClient.invalidateQueries({ queryKey: ["patient", patient.id] });
      close(false);
      navigate(`/encounters/${encounter.id}`);
    },
  });

  function close(next: boolean) {
    if (!next) {
      setSearch("");
      setPicked(patient ?? null);
      setReason("");
      setErrors({});
      start.reset();
    }
    onOpenChange(next);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = {
      patient: picked ? undefined : "Choose a patient.",
      reason: reason.trim() ? undefined : "Enter the reason for the visit.",
    };
    setErrors(found);
    if (!picked || found.reason) return;
    start.mutate({ patientId: picked.id, reason: reason.trim() });
  }

  function onPatientCreated(patient: Patient) {
    setPicked(patient);
    setSearch("");
    setErrors((e) => ({ ...e, patient: undefined }));
  }

  const list = patients.data ?? [];
  const showPicked = picked && !list.some((p) => p.id === picked.id) ? [picked, ...list] : list;

  return (
    <>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>New visit</DialogTitle>
            <DialogDescription>
              {patient
                ? `Note why ${patient.name} came in. You can record next.`
                : "Choose the patient and note why they came in. You can record next."}
            </DialogDescription>
          </DialogHeader>

          <form id="new-visit-form" onSubmit={onSubmit} noValidate className="grid gap-5">
            {!patient && (
              <fieldset className="grid gap-2">
                <div className="flex items-center justify-between">
                  <legend className="text-[13px] font-medium">Patient</legend>
                  <Button type="button" variant="link" size="sm" onClick={() => setAddingPatient(true)}>
                    <UserPlus aria-hidden="true" />
                    New patient
                  </Button>
                </div>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    type="search"
                    aria-label="Search patients"
                    placeholder="Search by name or health number"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div
                  role="radiogroup"
                  aria-label="Patient"
                  aria-invalid={Boolean(errors.patient)}
                  aria-describedby={errors.patient ? "visit-patient-error" : undefined}
                  className="max-h-56 overflow-y-auto rounded-md border"
                >
                  {patients.isPending ? (
                    <div className="space-y-3 p-3">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-4 w-3/5" />
                    </div>
                  ) : showPicked.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-muted">
                      {query ? <>No patients match &ldquo;{query}&rdquo;.</> : "No patients yet. Add one to start."}
                    </p>
                  ) : (
                    showPicked.map((patient) => {
                      const selected = picked?.id === patient.id;
                      return (
                        <label
                          key={patient.id}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 border-t px-3 py-2.5 text-sm transition-colors first:border-t-0 has-[:focus-visible]:bg-primary-soft/50",
                            selected ? "bg-primary-soft" : "hover:bg-surface",
                          )}
                        >
                          <input
                            type="radio"
                            name="patient"
                            value={patient.id}
                            checked={selected}
                            onChange={() => {
                              setPicked(patient);
                              setErrors((e) => ({ ...e, patient: undefined }));
                            }}
                            className="sr-only"
                          />
                          <span className="flex-1 font-medium">{patient.name}</span>
                          <span className="tabular text-[13px] text-muted">
                            {ageFrom(patient.dateOfBirth)} · {sexLabel(patient.sex)}
                          </span>
                          <Check
                            aria-hidden="true"
                            className={cn("size-4 text-primary-strong", selected ? "opacity-100" : "opacity-0")}
                          />
                        </label>
                      );
                    })
                  )}
                </div>
                {errors.patient && (
                  <p id="visit-patient-error" className="text-[13px] text-warn-ink">
                    {errors.patient}
                  </p>
                )}
              </fieldset>
            )}

            <Field id="visit-reason" label="Reason for visit" error={errors.reason}>
              {(props) => (
                <Input
                  {...props}
                  placeholder="Follow-up for blood pressure"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setErrors((er) => ({ ...er, reason: undefined }));
                  }}
                />
              )}
            </Field>

            {start.isError && (
              <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
                {start.error instanceof ApiError && start.error.detail
                  ? start.error.detail
                  : "Could not start the visit. Try again."}
              </p>
            )}
          </form>

          <DialogFooter>
            <Button variant="secondary" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-visit-form" disabled={start.isPending}>
              {start.isPending ? "Starting…" : "Start visit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PatientFormDialog open={addingPatient} onOpenChange={setAddingPatient} onCreated={onPatientCreated} />
    </>
  );
}
