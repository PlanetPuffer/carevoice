import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileAudio, Loader2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { clock } from "@/lib/format";
import type { Recording } from "@/lib/types";
import { recordingAdded } from "./useUploadRecording";

type SampleVisit = { id: string; title: string; durationSec: number };

/** Adds a ready-made demo conversation and its transcript to the visit, for builds that cannot transcribe. */
export function SampleVisits({ encounterId }: { encounterId: number }) {
  const queryClient = useQueryClient();
  const samples = useQuery({ queryKey: ["sample-visits"], queryFn: () => api<SampleVisit[]>("/sample-visits") });
  const add = useMutation({
    mutationFn: (sampleId: string) =>
      api<Recording>(`/encounters/${encounterId}/sample-visits`, { method: "POST", json: { sampleId } }),
    onSuccess: (recording) => recordingAdded(queryClient, encounterId, recording),
  });

  return (
    <div className="px-5 pb-5">
      <p className="text-sm font-medium text-ink">Use a sample visit</p>
      <p className="mt-0.5 text-[12px] text-muted">Adds a recorded demo conversation with its transcript.</p>
      <ul className="mt-3 grid gap-2" aria-busy={add.isPending}>
        {samples.data?.map((sample) => {
          const adding = add.isPending && add.variables === sample.id;
          return (
            <li key={sample.id}>
              <button
                type="button"
                disabled={add.isPending}
                onClick={() => add.mutate(sample.id)}
                className="flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors hover:border-ink/25 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.05] text-ink/70">
                  {adding ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <FileAudio aria-hidden="true" className="size-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-sm text-ink">{sample.title}</span>
                <span className="tabular text-[12px] text-muted">{clock(sample.durationSec)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">
        {add.isPending ? "Adding the sample visit" : ""}
      </p>
      {(samples.isError || add.isError) && (
        <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">
          {add.error instanceof ApiError && add.error.detail
            ? add.error.detail
            : add.isError
              ? "Could not add the sample visit. Try again."
              : "Could not load the sample visits. Try again."}
        </p>
      )}
    </div>
  );
}
