import type {
  EncounterDetail,
  PatientDetail,
  PatientSummary,
  Recording,
  Report,
  Template,
  Transcript,
} from "@/lib/types";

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

export const MARIA: PatientDetail = {
  id: 3,
  name: "Maria Santos",
  dateOfBirth: "1984-06-02",
  sex: "FEMALE",
  healthNumber: "FM-482913",
  allergies: "Penicillin",
  notes: "Prefers morning appointments",
  encounters: [
    { id: 8, reason: "Cough and wheezing", startedAt: "2026-03-02T15:30:00Z", recordingCount: 1, reportCount: 2, signedReportCount: 1 },
    { id: 5, reason: "Annual check-up", startedAt: "2026-01-12T09:00:00Z", recordingCount: 0, reportCount: 0, signedReportCount: 0 },
  ],
};

export const READY_RECORDING: Recording = {
  id: 21,
  encounterId: 8,
  status: "READY",
  error: null,
  durationSec: 42,
  mimeType: "audio/webm",
  createdAt: "2026-03-02T15:35:00Z",
  transcriptId: 12,
};

export const TRANSCRIPT: Transcript = {
  id: 12,
  recordingId: 21,
  encounterId: 8,
  createdAt: "2026-03-02T15:36:00Z",
  utterances: [
    { index: 0, speaker: "DOCTOR", start: 0.5, end: 4, text: "What brings you in today?" },
    { index: 1, speaker: "PATIENT", start: 4.2, end: 9.8, text: "This cough has been going on for about two weeks." },
    { index: 2, speaker: "DOCTOR", start: 10, end: 13, text: "Is the cough worse at night?" },
  ],
};

export const ENCOUNTER: EncounterDetail = {
  id: 8,
  patientId: 3,
  patientName: "Maria Santos",
  reason: "Cough and wheezing",
  startedAt: "2026-03-02T15:30:00Z",
  recordings: [READY_RECORDING],
  transcripts: [TRANSCRIPT],
  reports: [
    {
      id: 30,
      encounterId: 8,
      patientId: 3,
      patientName: "Maria Santos",
      templateName: "SOAP",
      status: "SIGNED",
      generatedAt: "2026-03-02T16:00:00Z",
      signedAt: "2026-03-02T16:20:00Z",
    },
  ],
};

/** The same visit before its report was signed. */
export const DRAFT_ENCOUNTER: EncounterDetail = {
  ...ENCOUNTER,
  reports: ENCOUNTER.reports.map((report) => ({ ...report, status: "DRAFT", signedAt: null })),
};

export const TEMPLATES: Template[] = [
  { id: 1, name: "General note", description: "A general clinical note.", builtIn: true, fields: [], sourceFilename: null },
  { id: 2, name: "SOAP", description: "Subjective, Objective, Assessment, Plan.", builtIn: true, fields: [], sourceFilename: null },
  { id: 9, name: "Clinic intake", description: "", builtIn: false, fields: [], sourceFilename: "intake.docx" },
];

export const REPORT: Report = {
  id: 30,
  encounterId: 8,
  patientId: 3,
  patientName: "Maria Santos",
  templateName: "SOAP",
  fields: [
    { key: "subjective", label: "Subjective", instructions: "What the patient reported.", kind: "TEXT" },
    { key: "objective", label: "Objective", instructions: "Examination findings.", kind: "TEXT" },
    { key: "assessment", label: "Assessment", instructions: "The impression.", kind: "TEXT" },
    { key: "plan", label: "Plan", instructions: "What was agreed.", kind: "LIST" },
  ],
  values: {
    subjective: {
      text: "Two weeks of cough, worse at night.",
      evidence: [
        { transcriptId: 12, utteranceIndex: 1 },
        { transcriptId: 12, utteranceIndex: 2 },
      ],
      notMentioned: false,
      edited: false,
    },
    objective: { text: "", evidence: [], notMentioned: true, edited: false },
    assessment: { text: "Likely post-viral cough.", evidence: [], notMentioned: false, edited: false },
    plan: { text: "- Chest X-ray\n- Review in one week", evidence: [{ transcriptId: 12, utteranceIndex: 0 }], notMentioned: false, edited: true },
  },
  status: "DRAFT",
  generatedAt: "2026-03-02T16:00:00Z",
  signedAt: null,
  signedBy: null,
  hasNewerRecordings: false,
};

export const SIGNED_REPORT: Report = {
  ...REPORT,
  status: "SIGNED",
  signedAt: "2026-03-02T16:20:00Z",
  signedBy: { id: 1, name: "Dr. Avery Chen", email: "dr.a@carevoice.dev", specialty: "Family Medicine" },
};
