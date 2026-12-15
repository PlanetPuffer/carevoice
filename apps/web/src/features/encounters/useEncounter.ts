import { useQuery, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { EncounterDetail } from "@/lib/types";

const POLL_INTERVAL_MS = 2000;

/** The visit, polled while any of its recordings is still being transcribed. */
export function useEncounter(id: number) {
  return useQuery({
    queryKey: ["encounter", id],
    queryFn: () => api<EncounterDetail>(`/encounters/${id}`),
    refetchInterval: (query) =>
      query.state.data?.recordings.some((r) => r.status === "PROCESSING") ? POLL_INTERVAL_MS : false,
  });
}

/** Signed reports cite transcript lines by position, so the API refuses speaker swaps once any report is signed. */
export function transcriptsLocked(encounter: EncounterDetail) {
  return encounter.reports.some((report) => report.status === "SIGNED");
}

/**
 * Applies a server response to the cached visit. A poll already in flight was sent before the change,
 * so it is cancelled first or its older answer would overwrite this one; a fresh fetch follows.
 */
export async function updateEncounter(
  queryClient: QueryClient,
  id: number,
  update: (encounter: EncounterDetail) => EncounterDetail,
) {
  const queryKey = ["encounter", id];
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<EncounterDetail>(queryKey, (encounter) => encounter && update(encounter));
  await queryClient.invalidateQueries({ queryKey });
}
