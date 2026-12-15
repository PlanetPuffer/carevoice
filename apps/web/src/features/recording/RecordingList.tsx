import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { clock, timeOfDay } from "@/lib/format";
import type { EncounterDetail, Recording } from "@/lib/types";

export function RecordingList({ encounterId, recordings }: { encounterId: number; recordings: Recording[] }) {
  return (
    <ul aria-label="Recordings">
      {recordings.map((recording, i) => (
        <RecordingRow key={recording.id} encounterId={encounterId} recording={recording} label={`Recording ${i + 1}`} />
      ))}
    </ul>
  );
}

function RecordingRow({ encounterId, recording, label }: { encounterId: number; recording: Recording; label: string }) {
  const queryClient = useQueryClient();
  const retry = useMutation({
    mutationFn: () => api<Recording>(`/recordings/${recording.id}/retry`, { method: "POST" }),
    onSuccess: (updated) => {
      queryClient.setQueryData<EncounterDetail>(["encounter", encounterId], (encounter) =>
        encounter && {
          ...encounter,
          recordings: encounter.recordings.map((r) => (r.id === updated.id ? updated : r)),
        },
      );
    },
  });

  return (
    <li className="border-t px-5 py-3.5 first:border-t-0">
      <div className="flex items-center gap-3">
        <StatusIcon status={recording.status} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">{label}</p>
          <p className="tabular text-[13px] text-muted">
            {timeOfDay(recording.createdAt)}
            {recording.durationSec !== null && (
              <>
                <span aria-hidden="true" className="px-1.5">·</span>
                {clock(recording.durationSec)}
              </>
            )}
          </p>
        </div>
        <p className="shrink-0 text-[13px]">
          {recording.status === "PROCESSING" && <span className="text-muted">Transcribing…</span>}
          {recording.status === "READY" && <span className="text-primary-strong">Transcribed</span>}
          {recording.status === "FAILED" && <span className="font-medium text-warn-ink">Failed</span>}
        </p>
      </div>

      {recording.status === "FAILED" && (
        <div className="ml-8 mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-0 flex-1 text-[13px] text-warn-ink">{recording.error ?? "Transcription failed."}</p>
          <Button variant="secondary" size="sm" onClick={() => retry.mutate()} disabled={retry.isPending}>
            <RotateCw aria-hidden="true" className={retry.isPending ? "animate-spin" : undefined} />
            Retry
            <span className="sr-only"> {label}</span>
          </Button>
        </div>
      )}
      {retry.isError && (
        <p role="alert" className="ml-8 mt-2 text-[13px] text-warn-ink">
          {retry.error instanceof ApiError && retry.error.detail ? retry.error.detail : "Could not retry. Try again."}
        </p>
      )}
    </li>
  );
}

function StatusIcon({ status }: { status: Recording["status"] }) {
  if (status === "PROCESSING") return <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin text-muted" />;
  if (status === "FAILED") return <AlertCircle aria-hidden="true" className="size-5 shrink-0 text-warn-ink" />;
  return <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-primary" />;
}
