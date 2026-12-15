import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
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
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import type { Patient, PatientInput, Sex } from "@/lib/types";

type Form = Omit<PatientInput, "sex"> & { sex: Sex | "" };
type Errors = Partial<Record<keyof Form, string>>;

const EMPTY: Form = { name: "", dateOfBirth: "", sex: "", healthNumber: "", allergies: "", notes: "" };

function todayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function validate(form: Form): Errors {
  const errors: Errors = {};
  if (!form.name.trim()) errors.name = "Enter the patient's name.";
  if (!form.dateOfBirth) errors.dateOfBirth = "Enter the date of birth.";
  else if (form.dateOfBirth >= todayIso()) errors.dateOfBirth = "The date of birth must be in the past.";
  if (!form.sex) errors.sex = "Choose one.";
  if (!form.healthNumber.trim()) errors.healthNumber = "Enter the health number.";
  return errors;
}

function toForm(patient: Patient): Form {
  const { name, dateOfBirth, sex, healthNumber, allergies, notes } = patient;
  return { name, dateOfBirth, sex, healthNumber, allergies, notes };
}

type PatientFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this patient instead of adding a new one. */
  patient?: Patient;
  onCreated?: (patient: Patient) => void;
};

export function PatientFormDialog({ open, onOpenChange, patient, onCreated }: PatientFormDialogProps) {
  const queryClient = useQueryClient();
  const initial = patient ? toForm(patient) : EMPTY;
  const [form, setForm] = useState<Form>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: PatientInput) =>
      patient
        ? api<Patient>(`/patients/${patient.id}`, { method: "PATCH", json: input })
        : api<Patient>("/patients", { method: "POST", json: input }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if (patient) queryClient.invalidateQueries({ queryKey: ["patient", patient.id] });
      else onCreated?.(saved);
      close(false);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ healthNumber: error.detail });
      } else if (error instanceof ApiError && Object.keys(error.errors).length > 0) {
        setErrors(error.errors as Errors);
      } else {
        setFormError(error instanceof ApiError && error.detail ? error.detail : "Could not save the patient.");
      }
    },
  });

  function close(next: boolean) {
    if (!next) {
      setForm(initial);
      setErrors({});
      setFormError(null);
      save.reset();
    }
    onOpenChange(next);
  }

  const set = (key: keyof Form) => (event: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: event.target.value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    save.mutate({
      ...form,
      sex: form.sex as Sex,
      name: form.name.trim(),
      healthNumber: form.healthNumber.trim(),
      allergies: form.allergies.trim(),
      notes: form.notes.trim(),
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{patient ? "Edit patient" : "Add patient"}</DialogTitle>
          <DialogDescription>
            {patient ? "Changes show on reports you export from now on." : "Only you can see the patients you add."}
          </DialogDescription>
        </DialogHeader>

        <form id="patient-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field id="patient-name" label="Full name" error={errors.name}>
            {(props) => <Input {...props} value={form.name} onChange={set("name")} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="patient-dob" label="Date of birth" error={errors.dateOfBirth}>
              {(props) => (
                <Input {...props} type="date" max={todayIso()} value={form.dateOfBirth} onChange={set("dateOfBirth")} />
              )}
            </Field>
            <Field id="patient-sex" label="Sex" error={errors.sex}>
              {(props) => (
                <Select {...props} value={form.sex} onChange={set("sex")}>
                  <option value="" disabled>
                    Choose…
                  </option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </Select>
              )}
            </Field>
          </div>
          <Field id="patient-health-number" label="Health number" error={errors.healthNumber}>
            {(props) => (
              <Input {...props} value={form.healthNumber} onChange={set("healthNumber")} />
            )}
          </Field>
          <Field id="patient-allergies" label="Allergies" optional error={errors.allergies}>
            {(props) => (
              <Input {...props} placeholder="None known" value={form.allergies} onChange={set("allergies")} />
            )}
          </Field>
          <Field id="patient-notes" label="Notes" optional error={errors.notes}>
            {(props) => <Textarea {...props} rows={3} value={form.notes} onChange={set("notes")} />}
          </Field>

          {formError && (
            <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
              {formError}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="patient-form" disabled={save.isPending}>
            {save.isPending ? "Saving…" : patient ? "Save changes" : "Add patient"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
