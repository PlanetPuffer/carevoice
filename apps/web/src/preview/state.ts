import type {
  AuditAction,
  AuditEvent,
  Doctor,
  EncounterDetail,
  FieldValue,
  Patient,
  PatientDetail,
  Recording,
  Report,
  ReportStatus,
  Template,
  TemplateField,
  Transcript,
  Utterance,
} from "@/lib/types";

/** One demo doctor as the API served them to the export script (scripts/preview-fixtures/export.mjs). */
export type SeedDoctor = {
  doctor: Doctor;
  passwordSha256: string;
  templates: Template[];
  patients: PatientDetail[];
  encounters: EncounterDetail[];
  reports: Report[];
  audit: Record<string, AuditEvent[]>;
  /** The demo audio file each recording plays, by recording id. */
  audio: Record<string, string>;
};

export type Seed = { anchor: string; doctors: SeedDoctor[] };

/** A note the API wrote for one field; evidence holds utterance indexes into the sample's transcript. */
export type SampleNote = Omit<FieldValue, "evidence"> & { evidence: number[] };

/** A demo recording with the transcript the API made of it and the report it filled with each built-in template. */
export type Sample = {
  id: string;
  title: string;
  audio: string;
  mimeType: string;
  durationSec: number;
  utterances: Utterance[];
  notes: Record<string, Record<string, SampleNote>>;
};

export type StoredDoctor = Doctor & { passwordSha256: string };
export type StoredPatient = Patient & { doctorId: number };
export type StoredEncounter = { id: number; doctorId: number; patientId: number; reason: string; startedAt: string };
export type StoredRecording = Recording & { doctorId: number; audio: string | null };
export type StoredTranscript = Transcript;
export type StoredTemplate = Template & { doctorId: number | null };
export type StoredReport = {
  id: number;
  doctorId: number;
  patientId: number;
  encounterId: number;
  /** Null once the template is deleted, as in the API. */
  templateId: number | null;
  templateName: string;
  fields: TemplateField[];
  values: Record<string, FieldValue>;
  status: ReportStatus;
  generatedAt: string;
  signedAt: string | null;
  signedById: number | null;
};
export type StoredAudit = {
  id: number;
  reportId: number;
  doctorId: number;
  action: AuditAction;
  fieldKey: string | null;
  detail: string | null;
  at: string;
};

export type Session = { doctorId: number; expiresAt: string };

export type Table = "doctors" | "patients" | "encounters" | "recordings" | "transcripts" | "templates" | "reports" | "audit";

export type State = {
  doctors: StoredDoctor[];
  /** Signed-in tokens, their doctor and when they stop working. */
  sessions: Record<string, Session>;
  patients: StoredPatient[];
  encounters: StoredEncounter[];
  recordings: StoredRecording[];
  transcripts: StoredTranscript[];
  templates: StoredTemplate[];
  reports: StoredReport[];
  audit: StoredAudit[];
  /** The last id handed out per table; ids are never reused, as with the API's auto-increment keys. */
  seq: Record<Table, number>;
};

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function moveInstants<T>(value: T, delta: number): T {
  if (typeof value === "string" && ISO_INSTANT.test(value)) {
    return new Date(Date.parse(value) + delta).toISOString() as T;
  }
  if (Array.isArray(value)) return value.map((v) => moveInstants(v, delta)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, moveInstants(v, delta)])) as T;
  }
  return value;
}

function uniqueById<T extends { id: number }>(items: T[]) {
  return [...new Map(items.map((item) => [item.id, item])).values()].sort((a, b) => a.id - b.id);
}

const maxId = (items: { id: number }[]) => items.reduce((max, item) => Math.max(max, item.id), 0);

/** The seeded records with every timestamp moved so the seed's anchor falls at `now`. */
export function createState(seed: Seed, now: number): State {
  const doctors = moveInstants(seed.doctors, now - Date.parse(seed.anchor));
  const templates = uniqueById(
    doctors.flatMap(({ doctor, templates }) => templates.map((t) => ({ ...t, doctorId: t.builtIn ? null : doctor.id }))),
  );

  const state: State = {
    doctors: doctors.map(({ doctor, passwordSha256 }) => ({ ...doctor, passwordSha256 })),
    sessions: {},
    patients: doctors.flatMap(({ doctor, patients }) =>
      patients.map(({ id, name, dateOfBirth, sex, healthNumber, allergies, notes }) => ({
        id,
        name,
        dateOfBirth,
        sex,
        healthNumber,
        allergies,
        notes,
        doctorId: doctor.id,
      })),
    ),
    encounters: doctors.flatMap(({ doctor, encounters }) =>
      encounters.map(({ id, patientId, reason, startedAt }) => ({ id, doctorId: doctor.id, patientId, reason, startedAt })),
    ),
    recordings: doctors.flatMap(({ doctor, encounters, audio }) =>
      encounters.flatMap((e) => e.recordings.map((r) => ({ ...r, doctorId: doctor.id, audio: audio[r.id] ?? null }))),
    ),
    transcripts: doctors.flatMap(({ encounters }) => encounters.flatMap((e) => e.transcripts)),
    templates,
    reports: doctors.flatMap(({ doctor, reports }) =>
      reports.map((report) => ({
        id: report.id,
        doctorId: doctor.id,
        patientId: report.patientId,
        encounterId: report.encounterId,
        // The seed fills reports from built-in templates, whose names are unique.
        templateId: templates.find((t) => t.builtIn && t.name === report.templateName)?.id ?? null,
        templateName: report.templateName,
        fields: report.fields,
        values: report.values,
        status: report.status,
        generatedAt: report.generatedAt,
        signedAt: report.signedAt,
        signedById: report.signedBy?.id ?? null,
      })),
    ),
    audit: doctors.flatMap(({ doctor, audit }) =>
      Object.entries(audit).flatMap(([reportId, events]) =>
        events.map(({ id, action, fieldKey, detail, at }) => ({
          id,
          reportId: Number(reportId),
          doctorId: doctor.id,
          action,
          fieldKey,
          detail,
          at,
        })),
      ),
    ),
    seq: {} as Record<Table, number>,
  };
  for (const table of Object.keys(state).filter((key): key is Table => Array.isArray(state[key as keyof State]))) {
    state.seq[table] = maxId(state[table]);
  }
  return state;
}

export function nextId(state: State, table: Table) {
  state.seq[table] += 1;
  return state.seq[table];
}
