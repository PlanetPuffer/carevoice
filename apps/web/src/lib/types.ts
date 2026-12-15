export type Doctor = {
  id: number;
  name: string;
  email: string;
  specialty: string;
};

export type AuthResponse = {
  token: string;
  doctor: Doctor;
};

export type RegisterRequest = {
  name: string;
  email: string;
  password: string;
  specialty: string;
};

export type Sex = "FEMALE" | "MALE" | "OTHER";

export type Patient = {
  id: number;
  name: string;
  /** YYYY-MM-DD */
  dateOfBirth: string;
  sex: Sex;
  healthNumber: string;
  allergies: string;
  notes: string;
};

export type PatientInput = Omit<Patient, "id">;

export type PatientSummary = {
  id: number;
  name: string;
  dateOfBirth: string;
  sex: Sex;
  healthNumber: string;
  lastEncounterAt: string | null;
  encounterCount: number;
  draftReportCount: number;
};

export type EncounterSummary = {
  id: number;
  reason: string;
  startedAt: string;
  recordingCount: number;
  reportCount: number;
  signedReportCount: number;
};

export type PatientDetail = Patient & {
  encounters: EncounterSummary[];
};

export type RecordingStatus = "PROCESSING" | "READY" | "FAILED";

export type Recording = {
  id: number;
  encounterId: number;
  status: RecordingStatus;
  error: string | null;
  durationSec: number | null;
  mimeType: string;
  createdAt: string;
  transcriptId: number | null;
};

export type Speaker = "DOCTOR" | "PATIENT";

export type Utterance = {
  index: number;
  speaker: Speaker;
  start: number;
  end: number;
  text: string;
};

export type Transcript = {
  id: number;
  recordingId: number;
  encounterId: number;
  utterances: Utterance[];
  createdAt: string;
};

export type SearchHit = {
  transcriptId: number;
  encounterId: number;
  encounterStartedAt: string;
  utteranceIndex: number;
  speaker: Speaker;
  snippet: string;
};

export type ReportStatus = "DRAFT" | "SIGNED";

export type ReportSummary = {
  id: number;
  encounterId: number;
  patientId: number;
  patientName: string;
  templateName: string;
  status: ReportStatus;
  generatedAt: string;
  signedAt: string | null;
};

export type EncounterDetail = {
  id: number;
  patientId: number;
  patientName: string;
  reason: string;
  startedAt: string;
  recordings: Recording[];
  transcripts: Transcript[];
  reports: ReportSummary[];
};

export type TemplateFieldKind = "TEXT" | "LIST";

export type TemplateField = {
  key: string;
  label: string;
  instructions: string;
  kind: TemplateFieldKind;
};

export type Template = {
  id: number;
  name: string;
  description: string;
  builtIn: boolean;
  fields: TemplateField[];
  sourceFilename: string | null;
};

export type ExtractedTemplate = {
  name: string;
  description: string;
  fields: TemplateField[];
};

export type EvidenceRef = {
  transcriptId: number;
  utteranceIndex: number;
};

export type FieldValue = {
  text: string;
  evidence: EvidenceRef[];
  notMentioned: boolean;
  edited: boolean;
};

export type Report = {
  id: number;
  encounterId: number;
  patientId: number;
  patientName: string;
  templateName: string;
  fields: TemplateField[];
  values: Record<string, FieldValue>;
  status: ReportStatus;
  generatedAt: string;
  signedAt: string | null;
  signedBy: Doctor | null;
  hasNewerRecordings: boolean;
};

export type AuditAction =
  | "CREATED"
  | "FIELD_EDITED"
  | "FIELD_REGENERATED"
  | "REGENERATED"
  | "SIGNED"
  | "EXPORTED";

export type AuditEvent = {
  id: number;
  action: AuditAction;
  fieldKey: string | null;
  detail: string | null;
  doctorName: string;
  at: string;
};

export type RecentEncounter = EncounterSummary & {
  patientId: number;
  patientName: string;
};

export type Dashboard = {
  patientCount: number;
  draftCount: number;
  signedThisWeek: number;
  recentEncounters: RecentEncounter[];
  drafts: ReportSummary[];
};

export type ProblemDetail = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  /** Present on 400 validation failures, keyed by field name. */
  errors?: Record<string, string>;
};
