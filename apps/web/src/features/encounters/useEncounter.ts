import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { EncounterDetail } from "@/lib/types";

export const POLL_INTERVAL_MS = 2000;

/** The visit, polled while any of its recordings is still being transcribed. */
export function useEncounter(id: number) {
  return useQuery({
    queryKey: ["encounter", id],
    queryFn: () => api<EncounterDetail>(`/encounters/${id}`),
    refetchInterval: (query) =>
      query.state.data?.recordings.some((r) => r.status === "PROCESSING") ? POLL_INTERVAL_MS : false,
  });
}
