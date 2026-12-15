import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { AuditEvent, Report } from "@/lib/types";

export const reportKey = (id: number) => ["report", id];
export const auditKey = (id: number) => ["report-audit", id];

export function useReport(id: number) {
  return useQuery({ queryKey: reportKey(id), queryFn: () => api<Report>(`/reports/${id}`) });
}

export function useReportAudit(id: number, enabled: boolean) {
  return useQuery({
    queryKey: auditKey(id),
    queryFn: () => api<AuditEvent[]>(`/reports/${id}/audit`),
    enabled,
  });
}

/**
 * Applies a server response to the cached report, cancelling any refetch already in flight first so its older
 * answer cannot land on top. A field response only replaces that field: two saves can finish out of order, and
 * the earlier response still holds the old text of the field saved second.
 */
async function applyReport(queryClient: QueryClient, updated: Report, fieldKey?: string) {
  const queryKey = reportKey(updated.id);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Report>(queryKey, (current) =>
    current && fieldKey
      ? { ...current, status: updated.status, values: { ...current.values, [fieldKey]: updated.values[fieldKey] } }
      : updated,
  );
  void queryClient.invalidateQueries({ queryKey: auditKey(updated.id) });
  await queryClient.invalidateQueries({ queryKey });
}

function refreshSummaries(queryClient: QueryClient, report: Report) {
  for (const queryKey of [
    ["encounter", report.encounterId],
    ["patient", report.patientId],
    ["patients"],
    ["reports"],
    ["dashboard"],
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function isLockedError(error: unknown) {
  return error instanceof ApiError && error.status === 409;
}

/** A 409 means the report was signed elsewhere (another tab); reload it so the page shows the signed state. */
function onMutationError(queryClient: QueryClient, reportId: number, onLocked?: () => void) {
  return (error: unknown) => {
    if (!isLockedError(error)) return;
    void queryClient.invalidateQueries({ queryKey: reportKey(reportId) });
    onLocked?.();
  };
}

export function useFieldMutations(reportId: number, fieldKey: string, onLocked?: () => void) {
  const queryClient = useQueryClient();
  const path = `/reports/${reportId}/fields/${encodeURIComponent(fieldKey)}`;
  const onError = onMutationError(queryClient, reportId, onLocked);

  const save = useMutation({
    mutationFn: (text: string) => api<Report>(path, { method: "PATCH", json: { text } }),
    onSuccess: (report) => applyReport(queryClient, report, fieldKey),
    onError,
  });
  const regenerate = useMutation({
    mutationFn: () => api<Report>(`${path}/regenerate`, { method: "POST" }),
    onSuccess: (report) => applyReport(queryClient, report, fieldKey),
    onError,
  });
  return { save, regenerate };
}

export function useRegenerateReport(reportId: number, onLocked?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<Report>(`/reports/${reportId}/regenerate`, { method: "POST" }),
    onSuccess: (report) => {
      refreshSummaries(queryClient, report);
      return applyReport(queryClient, report);
    },
    onError: onMutationError(queryClient, reportId, onLocked),
  });
}

export function useSignReport(reportId: number, onLocked?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<Report>(`/reports/${reportId}/sign`, { method: "POST" }),
    onSuccess: (report) => {
      refreshSummaries(queryClient, report);
      return applyReport(queryClient, report);
    },
    onError: onMutationError(queryClient, reportId, onLocked),
  });
}
