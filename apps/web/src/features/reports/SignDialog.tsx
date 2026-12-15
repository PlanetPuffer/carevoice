import { AlertTriangle, Loader2, Lock } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api";
import { plural } from "@/lib/format";
import type { Report } from "@/lib/types";
import { isUncited } from "./fieldStatus";
import { isLockedError, useSignReport } from "./useReport";

type SignDialogProps = {
  report: Report;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Labels of fields with edits that have not been saved; signing waits until they are. */
  unsaved?: string[];
  onLocked?: () => void;
};

export function SignDialog({ report, open, onOpenChange, unsaved = [], onLocked }: SignDialogProps) {
  const [reviewed, setReviewed] = useState(false);
  const checkboxId = useId();
  const sign = useSignReport(report.id, onLocked);

  const values = report.fields.map((f) => report.values[f.key]).filter(Boolean);
  const notMentioned = values.filter((v) => v.notMentioned).length;
  const uncited = values.filter(isUncited).length;
  const edited = values.filter((v) => v.edited).length;

  function close(next: boolean) {
    if (!next) {
      setReviewed(false);
      sign.reset();
    }
    onOpenChange(next);
  }

  function confirm() {
    sign.mutate(undefined, {
      onSuccess: () => close(false),
      onError: (error) => {
        if (isLockedError(error)) close(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Sign this report?</DialogTitle>
          <DialogDescription>
            Signing locks the {report.templateName} for {report.patientName}. It can still be exported, but no one can
            edit or regenerate it afterwards.
          </DialogDescription>
        </DialogHeader>

        <ul className="grid gap-1.5 rounded-md border bg-surface px-4 py-3 text-[13px] text-ink">
          <li>{plural(report.fields.length, "section")}</li>
          {edited > 0 && <li>{plural(edited, "section")} edited by you</li>}
          {notMentioned > 0 && <li className="text-muted">{plural(notMentioned, "section")} not mentioned in the visit</li>}
          {uncited > 0 && (
            <li className="flex items-center gap-1.5 font-medium text-warn-ink">
              <AlertTriangle aria-hidden="true" className="size-3.5" />
              {plural(uncited, "section")} with no source cited
            </li>
          )}
        </ul>

        {unsaved.length > 0 ? (
          <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
            Save or cancel your changes to {unsaved.join(", ")} before signing.
          </p>
        ) : (
          <label
            htmlFor={checkboxId}
            className="flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3 transition-colors has-[:checked]:border-primary/50 has-[:checked]:bg-primary-soft/60"
          >
            <input
              id={checkboxId}
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
            />
            <span className="text-sm text-ink">
              <span className="font-medium">I have reviewed this report</span>
              <span className="mt-0.5 block text-[13px] text-muted">and confirm it reflects the visit.</span>
            </span>
          </label>
        )}

        {sign.isError && !isLockedError(sign.error) && (
          <p role="alert" className="rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
            {sign.error instanceof ApiError && sign.error.detail ? sign.error.detail : "Could not sign the report. Try again."}
          </p>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={!reviewed || unsaved.length > 0 || sign.isPending}>
            {sign.isPending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Lock aria-hidden="true" />}
            {sign.isPending ? "Signing…" : "Sign report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
