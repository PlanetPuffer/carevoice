import type { PatientSummary } from "@/lib/types";

export const PATIENTS: PatientSummary[] = [
  {
    id: 3,
    name: "Maria Santos",
    dateOfBirth: "1984-06-02",
    sex: "FEMALE",
    healthNumber: "FM-482913",
    lastEncounterAt: "2026-03-02T15:30:00Z",
    encounterCount: 2,
    draftReportCount: 1,
  },
  {
    id: 4,
    name: "Tom Okafor",
    dateOfBirth: "1971-11-19",
    sex: "MALE",
    healthNumber: "FM-300155",
    lastEncounterAt: null,
    encounterCount: 0,
    draftReportCount: 0,
  },
];

export function filterPatients(query: string | null) {
  const q = (query ?? "").toLowerCase();
  return PATIENTS.filter((p) => p.name.toLowerCase().includes(q) || p.healthNumber.toLowerCase().includes(q));
}
