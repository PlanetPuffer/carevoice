import type {
  AuditEvent,
  Dashboard,
  Doctor,
  EncounterDetail,
  EncounterSummary,
  FieldValue,
  Patient,
  PatientDetail,
  PatientSummary,
  RecentEncounter,
  Recording,
  Report,
  ReportStatus,
  ReportSummary,
  SearchHit,
  Template,
  Transcript,
} from "@/lib/types";
import { FillUnavailable, fillFromSamples } from "./fill";
import {
  nextId,
  type Sample,
  type State,
  type StoredDoctor,
  type StoredEncounter,
  type StoredPatient,
  type StoredRecording,
  type StoredReport,
  type StoredTemplate,
} from "./state";

export type FakeRequest = {
  method: string;
  /** The path after /api, without the query string. */
  path: string;
  query: URLSearchParams;
  token: string | null;
  /** Parsed JSON, or the form of a multipart request. */
  body: unknown;
};

export type FakeResponse = { status: number; body?: unknown } | { status: 200; audio: string; contentType: string };

export type Backend = { handle: (request: FakeRequest) => Promise<FakeResponse> };

const REASONS: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity",
  501: "Not Implemented",
};

/** Mirrors the API's RFC 7807 problem responses. */
class Problem extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
    readonly errors?: Record<string, string>,
  ) {
    super(detail);
  }
}

const NOT_IN_PREVIEW = "This needs the CareVoice server, so it is available in the full app.";
const NO_SAMPLE_NOTE =
  "The preview fills reports from sample notes for the built-in templates. The full app fills any template.";
const SIGNED = "This report is signed and can no longer be changed";
const SIGNED_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// The API's default JWT lifetime (JWT_TTL_HOURS). It has no refresh, so a session ends with a 401 and a new sign-in.
const SESSION_MS = 12 * 60 * 60 * 1000;

// Validation, worded like the API's Bean Validation messages.
type Errors = Record<string, string>;
const isBlank = (value: unknown) => typeof value !== "string" || value.trim() === "";

function requireValid(errors: Errors) {
  if (Object.keys(errors).length > 0) throw new Problem(400, "Validation failed", errors);
}

function check(errors: Errors, field: string, failed: boolean, message: string) {
  if (failed && !(field in errors)) errors[field] = message;
}

function maxLength(errors: Errors, field: string, value: unknown, max: number) {
  check(errors, field, typeof value === "string" && value.length > max, `size must be between 0 and ${max}`);
}

const isoDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const SEXES = ["FEMALE", "MALE", "OTHER"];
const KINDS = ["TEXT", "LIST"];
const EMAIL = /^[^\s@]+@[^\s@]+$/;

const collator = new Intl.Collator("en", { sensitivity: "base" });
const byNewest = <T extends { id: number }>(at: (item: T) => string) => (a: T, b: T) =>
  at(b).localeCompare(at(a)) || b.id - a.id;

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomToken() {
  return `preview.${crypto.randomUUID()}`;
}

type Body = Record<string, unknown>;
const asBody = (body: unknown): Body => (body && typeof body === "object" && !(body instanceof FormData) ? (body as Body) : {});

/** An in-memory CareVoice API: the same endpoints, status codes and JSON shapes, scoped per doctor. */
export function createBackend(state: State, samples: Sample[], { now, save }: { now: () => number; save: () => void }): Backend {
  const iso = () => new Date(now()).toISOString();
  const doctorDto = ({ id, name, email, specialty }: StoredDoctor): Doctor => ({ id, name, email, specialty });

  // Ownership: another doctor's record is a 404, exactly like a missing one.
  const patientOf = (doctorId: number, id: number) => {
    const patient = state.patients.find((p) => p.id === id && p.doctorId === doctorId);
    if (!patient) throw new Problem(404, "Patient not found");
    return patient;
  };
  const encounterOf = (doctorId: number, id: number) => {
    const encounter = state.encounters.find((e) => e.id === id && e.doctorId === doctorId);
    if (!encounter) throw new Problem(404, "Encounter not found");
    return encounter;
  };
  const recordingOf = (doctorId: number, id: number) => {
    const recording = state.recordings.find((r) => r.id === id && r.doctorId === doctorId);
    if (!recording) throw new Problem(404, "Recording not found");
    return recording;
  };
  const transcriptOf = (doctorId: number, id: number) => {
    const transcript = state.transcripts.find((t) => t.id === id);
    if (!transcript || !state.encounters.some((e) => e.id === transcript.encounterId && e.doctorId === doctorId)) {
      throw new Problem(404, "Transcript not found");
    }
    return transcript;
  };
  const templateOf = (doctorId: number, id: number) => {
    const template = state.templates.find((t) => t.id === id && (t.doctorId === null || t.doctorId === doctorId));
    if (!template) throw new Problem(404, "Template not found");
    return template;
  };
  const reportOf = (doctorId: number, id: number) => {
    const report = state.reports.find((r) => r.id === id && r.doctorId === doctorId);
    if (!report) throw new Problem(404, "Report not found");
    return report;
  };
  const draftOf = (doctorId: number, id: number) => {
    const report = reportOf(doctorId, id);
    if (report.status === "SIGNED") throw new Problem(409, SIGNED);
    return report;
  };

  const readyTranscripts = (encounterId: number) =>
    state.transcripts.filter((t) => t.encounterId === encounterId).sort((a, b) => a.id - b.id);

  function fill(report: Pick<StoredReport, "fields" | "encounterId" | "templateId">) {
    const transcripts = readyTranscripts(report.encounterId);
    if (transcripts.length === 0) throw new Problem(422, "Add a sample visit first");
    try {
      return fillFromSamples(samples, report.fields, transcripts, report.templateId);
    } catch (error) {
      if (error instanceof FillUnavailable) throw new Problem(422, NO_SAMPLE_NOTE);
      throw error;
    }
  }

  function record(report: StoredReport, doctorId: number, action: AuditEvent["action"], fieldKey: string | null = null) {
    state.audit.push({ id: nextId(state, "audit"), reportId: report.id, doctorId, action, fieldKey, detail: null, at: iso() });
  }

  // Views, built the way the API's queries build them.
  const encounterSummary = (e: StoredEncounter): EncounterSummary => {
    const reports = state.reports.filter((r) => r.encounterId === e.id);
    return {
      id: e.id,
      reason: e.reason,
      startedAt: e.startedAt,
      recordingCount: state.recordings.filter((r) => r.encounterId === e.id).length,
      reportCount: reports.length,
      signedReportCount: reports.filter((r) => r.status === "SIGNED").length,
    };
  };
  const patientName = (id: number) => state.patients.find((p) => p.id === id)?.name ?? "";
  const reportSummary = (r: StoredReport): ReportSummary => ({
    id: r.id,
    encounterId: r.encounterId,
    patientId: r.patientId,
    patientName: patientName(r.patientId),
    templateName: r.templateName,
    status: r.status,
    generatedAt: r.generatedAt,
    signedAt: r.signedAt,
  });
  const reportSummaries = (filter: (r: StoredReport) => boolean) =>
    state.reports
      .filter(filter)
      .sort(byNewest((r) => r.generatedAt))
      .map(reportSummary);
  const reportDto = (r: StoredReport): Report => {
    const signer = state.doctors.find((d) => d.id === r.signedById);
    return {
      id: r.id,
      encounterId: r.encounterId,
      patientId: r.patientId,
      patientName: patientName(r.patientId),
      templateName: r.templateName,
      fields: r.fields,
      values: r.values,
      status: r.status,
      generatedAt: r.generatedAt,
      signedAt: r.signedAt,
      signedBy: signer ? doctorDto(signer) : null,
      hasNewerRecordings: state.transcripts.some((t) => t.encounterId === r.encounterId && t.createdAt > r.generatedAt),
    };
  };
  const recordingDto = (r: StoredRecording): Recording => ({
    id: r.id,
    encounterId: r.encounterId,
    status: r.status,
    error: r.error,
    durationSec: r.durationSec,
    mimeType: r.mimeType,
    createdAt: r.createdAt,
    transcriptId: r.transcriptId,
  });
  const templateDto = (t: StoredTemplate): Template => ({
    id: t.id,
    name: t.name,
    description: t.description,
    builtIn: t.builtIn,
    fields: t.fields,
    sourceFilename: t.sourceFilename,
  });
  const patientDto = (p: StoredPatient): Patient => ({
    id: p.id,
    name: p.name,
    dateOfBirth: p.dateOfBirth,
    sex: p.sex,
    healthNumber: p.healthNumber,
    allergies: p.allergies,
    notes: p.notes,
  });
  const encountersOf = (doctorId: number, patientId?: number) =>
    state.encounters
      .filter((e) => e.doctorId === doctorId && (patientId === undefined || e.patientId === patientId))
      .sort(byNewest((e) => e.startedAt));

  function patientSummaries(doctorId: number, query: string): PatientSummary[] {
    const needle = query.trim().toLowerCase();
    return state.patients
      .filter((p) => p.doctorId === doctorId)
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.healthNumber.toLowerCase().includes(needle))
      .sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id)
      .map((p) => {
        const encounters = encountersOf(doctorId, p.id);
        return {
          id: p.id,
          name: p.name,
          dateOfBirth: p.dateOfBirth,
          sex: p.sex,
          healthNumber: p.healthNumber,
          lastEncounterAt: encounters[0]?.startedAt ?? null,
          encounterCount: encounters.length,
          draftReportCount: state.reports.filter((r) => r.patientId === p.id && r.status === "DRAFT").length,
        };
      });
  }

  function validatePatient(body: Body, partial: boolean) {
    // Values the JSON binding cannot read fail before validation, as with Jackson.
    const unreadable =
      (body.dateOfBirth != null && !isoDate(body.dateOfBirth)) || (body.sex != null && !SEXES.includes(String(body.sex)));
    if (unreadable) throw new Problem(400, "Failed to read request");
    const errors: Errors = {};
    if (!partial || body.name != null) check(errors, "name", isBlank(body.name), "must not be blank");
    maxLength(errors, "name", body.name, 160);
    if (!partial) check(errors, "dateOfBirth", body.dateOfBirth == null, "must not be null");
    if (body.dateOfBirth != null) {
      check(errors, "dateOfBirth", String(body.dateOfBirth) >= iso().slice(0, 10), "must be a past date");
    }
    if (!partial) check(errors, "sex", body.sex == null, "must not be null");
    if (!partial || body.healthNumber != null) check(errors, "healthNumber", isBlank(body.healthNumber), "must not be blank");
    maxLength(errors, "healthNumber", body.healthNumber, 40);
    requireValid(errors);
  }

  const healthNumberTaken = (doctorId: number, healthNumber: string, exceptId?: number) =>
    state.patients.some((p) => p.doctorId === doctorId && p.healthNumber === healthNumber && p.id !== exceptId);

  function templateInput(body: Body) {
    const errors: Errors = {};
    check(errors, "name", isBlank(body.name), "must not be blank");
    maxLength(errors, "name", body.name, 160);
    maxLength(errors, "description", body.description, 500);
    maxLength(errors, "sourceFilename", body.sourceFilename, 255);
    const fields = Array.isArray(body.fields) ? (body.fields as Body[]) : [];
    if (fields.some((f) => f?.kind != null && !KINDS.includes(String(f.kind)))) {
      throw new Problem(400, "Failed to read request");
    }
    check(errors, "fields", fields.length === 0, "must not be empty");
    check(errors, "fields", fields.length > 40, "size must be between 0 and 40");
    fields.forEach((field, i) => {
      const at = `fields[${i}]`;
      check(errors, `${at}.key`, isBlank(field?.key), "must not be blank");
      check(
        errors,
        `${at}.key`,
        typeof field?.key === "string" && !/^[a-z][a-z0-9_]{0,59}$/.test(field.key),
        "must be snake_case, up to 60 characters",
      );
      check(errors, `${at}.label`, isBlank(field?.label), "must not be blank");
      maxLength(errors, `${at}.label`, field?.label, 120);
      maxLength(errors, `${at}.instructions`, field?.instructions, 1000);
      check(errors, `${at}.kind`, field?.kind == null, "must not be null");
    });
    requireValid(errors);
    const seen = new Set<string>();
    for (const field of fields) {
      if (seen.has(String(field.key))) throw new Problem(422, `Duplicate field key: ${field.key}`);
      seen.add(String(field.key));
    }
    return {
      name: String(body.name).trim(),
      description: typeof body.description === "string" ? body.description.trim() : "",
      sourceFilename: typeof body.sourceFilename === "string" ? body.sourceFilename : null,
      fields: fields.map((f) => ({
        key: String(f.key),
        label: String(f.label).trim(),
        instructions: typeof f.instructions === "string" ? f.instructions.trim() : "",
        kind: f.kind as Template["fields"][number]["kind"],
      })),
    };
  }

  function editableTemplate(doctorId: number, id: number) {
    const template = templateOf(doctorId, id);
    if (template.builtIn) throw new Problem(409, "Built-in templates cannot be changed");
    return template;
  }

  async function signIn(doctor: StoredDoctor) {
    const token = randomToken();
    state.sessions[token] = { doctorId: doctor.id, expiresAt: new Date(now() + SESSION_MS).toISOString() };
    return { token, doctor: doctorDto(doctor) };
  }

  type Params = Record<string, string>;
  type Context = { doctorId: number; body: Body; query: URLSearchParams };
  type Handler = (params: Params, ctx: Context) => FakeResponse | Promise<FakeResponse>;
  const ok = (body: unknown, status = 200): FakeResponse => ({ status, body });
  const id = (params: Params, name = "id") => Number(params[name]);

  const routes: [string, string, Handler][] = [
    ["GET", "/me", (_, { doctorId }) => ok(doctorDto(state.doctors.find((d) => d.id === doctorId)!))],

    [
      "GET",
      "/dashboard",
      (_, { doctorId }): FakeResponse => {
        const recent: RecentEncounter[] = encountersOf(doctorId)
          .slice(0, 5)
          .map((e) => ({ ...encounterSummary(e), patientId: e.patientId, patientName: patientName(e.patientId) }));
        const since = new Date(now() - SIGNED_WINDOW_MS).toISOString();
        const mine = state.reports.filter((r) => r.doctorId === doctorId);
        const dashboard: Dashboard = {
          patientCount: state.patients.filter((p) => p.doctorId === doctorId).length,
          draftCount: mine.filter((r) => r.status === "DRAFT").length,
          signedThisWeek: mine.filter((r) => r.status === "SIGNED" && r.signedAt !== null && r.signedAt > since).length,
          recentEncounters: recent,
          drafts: reportSummaries((r) => r.doctorId === doctorId && r.status === "DRAFT").slice(0, 5),
        };
        return ok(dashboard);
      },
    ],

    ["GET", "/patients", (_, { doctorId, query }) => ok(patientSummaries(doctorId, query.get("query") ?? ""))],
    [
      "POST",
      "/patients",
      (_, { doctorId, body }) => {
        validatePatient(body, false);
        const healthNumber = String(body.healthNumber).trim();
        if (healthNumberTaken(doctorId, healthNumber)) {
          throw new Problem(409, "You already have a patient with this health number");
        }
        const patient: StoredPatient = {
          id: nextId(state, "patients"),
          doctorId,
          name: String(body.name).trim(),
          dateOfBirth: String(body.dateOfBirth),
          sex: body.sex as StoredPatient["sex"],
          healthNumber,
          allergies: typeof body.allergies === "string" ? body.allergies : "",
          notes: typeof body.notes === "string" ? body.notes : "",
        };
        state.patients.push(patient);
        return ok(patientDto(patient), 201);
      },
    ],
    [
      "GET",
      "/patients/:id",
      (params, { doctorId }) => {
        const patient = patientOf(doctorId, id(params));
        const detail: PatientDetail = { ...patientDto(patient), encounters: encountersOf(doctorId, patient.id).map(encounterSummary) };
        return ok(detail);
      },
    ],
    [
      "PATCH",
      "/patients/:id",
      (params, { doctorId, body }) => {
        const patient = patientOf(doctorId, id(params));
        validatePatient(body, true);
        if (typeof body.healthNumber === "string") {
          const healthNumber = body.healthNumber.trim();
          if (healthNumberTaken(doctorId, healthNumber, patient.id)) {
            throw new Problem(409, "You already have a patient with this health number");
          }
          patient.healthNumber = healthNumber;
        }
        if (typeof body.name === "string") patient.name = body.name.trim();
        if (typeof body.dateOfBirth === "string") patient.dateOfBirth = body.dateOfBirth;
        if (typeof body.sex === "string") patient.sex = body.sex as StoredPatient["sex"];
        if (typeof body.allergies === "string") patient.allergies = body.allergies;
        if (typeof body.notes === "string") patient.notes = body.notes;
        return ok(patientDto(patient));
      },
    ],
    [
      "GET",
      "/patients/:id/transcripts/search",
      (params, { doctorId, query }) => {
        const patient = patientOf(doctorId, id(params));
        const needle = (query.get("q") ?? "").trim().toLowerCase();
        if (!needle) return ok([]);
        const encounters = encountersOf(doctorId, patient.id);
        const started = new Map(encounters.map((e) => [e.id, e.startedAt]));
        const hits: SearchHit[] = state.transcripts
          .filter((t) => started.has(t.encounterId))
          .sort((a, b) => a.id - b.id)
          .sort((a, b) => started.get(b.encounterId)!.localeCompare(started.get(a.encounterId)!))
          .flatMap((t) =>
            t.utterances.flatMap((u) => {
              const at = u.text.toLowerCase().indexOf(needle);
              if (at < 0) return [];
              const snippet = u.text.slice(Math.max(0, at - 60), Math.min(u.text.length, at + needle.length + 60));
              return [
                {
                  transcriptId: t.id,
                  encounterId: t.encounterId,
                  encounterStartedAt: started.get(t.encounterId)!,
                  utteranceIndex: u.index,
                  speaker: u.speaker,
                  snippet,
                },
              ];
            }),
          );
        return ok(hits);
      },
    ],

    [
      "POST",
      "/patients/:id/encounters",
      (params, { doctorId, body }) => {
        const patient = patientOf(doctorId, id(params));
        const errors: Errors = {};
        check(errors, "reason", isBlank(body.reason), "must not be blank");
        maxLength(errors, "reason", body.reason, 300);
        check(
          errors,
          "startedAt",
          typeof body.startedAt === "string" && body.startedAt > iso(),
          "must be a date in the past or in the present",
        );
        requireValid(errors);
        const encounter: StoredEncounter = {
          id: nextId(state, "encounters"),
          doctorId,
          patientId: patient.id,
          reason: String(body.reason).trim(),
          startedAt: typeof body.startedAt === "string" ? new Date(body.startedAt).toISOString() : iso(),
        };
        state.encounters.push(encounter);
        return ok(encounterSummary(encounter), 201);
      },
    ],
    [
      "GET",
      "/encounters/:id",
      (params, { doctorId }) => {
        const encounter = encounterOf(doctorId, id(params));
        const detail: EncounterDetail = {
          id: encounter.id,
          patientId: encounter.patientId,
          patientName: patientName(encounter.patientId),
          reason: encounter.reason,
          startedAt: encounter.startedAt,
          recordings: state.recordings
            .filter((r) => r.encounterId === encounter.id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
            .map(recordingDto),
          transcripts: readyTranscripts(encounter.id),
          reports: reportSummaries((r) => r.doctorId === doctorId && r.encounterId === encounter.id),
        };
        return ok(detail);
      },
    ],

    [
      "POST",
      "/encounters/:id/recordings",
      (params, { doctorId }) => {
        encounterOf(doctorId, id(params));
        throw new Problem(501, "The preview cannot transcribe audio. Use a sample visit instead.");
      },
    ],
    [
      "GET",
      "/sample-visits",
      () => ok(samples.map(({ id, title, durationSec }) => ({ id, title, durationSec }))),
    ],
    [
      "POST",
      "/encounters/:id/sample-visits",
      (params, { doctorId, body }) => {
        const encounter = encounterOf(doctorId, id(params));
        const sample = samples.find((s) => s.id === body.sampleId);
        if (!sample) throw new Problem(404, "Sample visit not found");
        const createdAt = iso();
        const recording: StoredRecording = {
          id: nextId(state, "recordings"),
          encounterId: encounter.id,
          status: "READY",
          error: null,
          durationSec: sample.durationSec,
          mimeType: sample.mimeType,
          createdAt,
          transcriptId: nextId(state, "transcripts"),
          doctorId,
          audio: sample.audio,
        };
        const transcript: Transcript = {
          id: recording.transcriptId!,
          recordingId: recording.id,
          encounterId: encounter.id,
          utterances: sample.utterances,
          createdAt,
        };
        state.recordings.push(recording);
        state.transcripts.push(transcript);
        return ok(recordingDto(recording), 201);
      },
    ],
    ["GET", "/recordings/:id", (params, { doctorId }) => ok(recordingDto(recordingOf(doctorId, id(params))))],
    [
      "GET",
      "/recordings/:id/audio",
      (params, { doctorId }) => {
        const recording = recordingOf(doctorId, id(params));
        if (!recording.audio) throw new Problem(404, "The audio file is no longer available");
        return { status: 200, audio: recording.audio, contentType: recording.mimeType };
      },
    ],
    [
      "POST",
      "/recordings/:id/retry",
      (params, { doctorId }) => {
        const recording = recordingOf(doctorId, id(params));
        if (recording.status !== "FAILED") throw new Problem(409, "Only a failed recording can be retried");
        throw new Problem(501, NOT_IN_PREVIEW);
      },
    ],

    ["GET", "/transcripts/:id", (params, { doctorId }) => ok(transcriptOf(doctorId, id(params)))],
    [
      "POST",
      "/transcripts/:id/swap-speakers",
      (params, { doctorId }) => {
        const transcript = transcriptOf(doctorId, id(params));
        if (state.reports.some((r) => r.encounterId === transcript.encounterId && r.status === "SIGNED")) {
          throw new Problem(409, "This visit has a signed report; its transcripts can no longer change.");
        }
        transcript.utterances = transcript.utterances.map((u) => ({
          ...u,
          speaker: u.speaker === "DOCTOR" ? "PATIENT" : "DOCTOR",
        }));
        return ok(transcript);
      },
    ],

    [
      "GET",
      "/templates",
      (_, { doctorId }) =>
        ok(
          state.templates
            .filter((t) => t.doctorId === null || t.doctorId === doctorId)
            .sort((a, b) => Number(b.builtIn) - Number(a.builtIn) || a.id - b.id)
            .map(templateDto),
        ),
    ],
    [
      "POST",
      "/templates",
      (_, { doctorId, body }) => {
        const template: StoredTemplate = { id: nextId(state, "templates"), doctorId, builtIn: false, ...templateInput(body) };
        state.templates.push(template);
        return ok(templateDto(template), 201);
      },
    ],
    ["POST", "/templates/extract", () => {
      throw new Problem(501, NOT_IN_PREVIEW);
    }],
    [
      "PUT",
      "/templates/:id",
      (params, { doctorId, body }) => {
        const input = templateInput(body);
        const template = editableTemplate(doctorId, id(params));
        Object.assign(template, input);
        return ok(templateDto(template));
      },
    ],
    [
      "DELETE",
      "/templates/:id",
      (params, { doctorId }) => {
        const template = editableTemplate(doctorId, id(params));
        state.templates = state.templates.filter((t) => t !== template);
        for (const report of state.reports) if (report.templateId === template.id) report.templateId = null;
        return { status: 204 };
      },
    ],

    [
      "POST",
      "/encounters/:id/reports",
      (params, { doctorId, body }) => {
        requireValid(body.templateId == null ? { templateId: "must not be null" } : {});
        const encounter = encounterOf(doctorId, id(params));
        const template = templateOf(doctorId, Number(body.templateId));
        const values = fill({ fields: template.fields, encounterId: encounter.id, templateId: template.builtIn ? template.id : null });
        const report: StoredReport = {
          id: nextId(state, "reports"),
          doctorId,
          patientId: encounter.patientId,
          encounterId: encounter.id,
          templateId: template.id,
          templateName: template.name,
          fields: template.fields,
          values,
          status: "DRAFT",
          generatedAt: iso(),
          signedAt: null,
          signedById: null,
        };
        state.reports.push(report);
        record(report, doctorId, "CREATED");
        return ok(reportDto(report), 201);
      },
    ],
    [
      "GET",
      "/reports",
      (_, { doctorId, query }) => {
        const status = query.get("status") as ReportStatus | null;
        if (status !== null && status !== "DRAFT" && status !== "SIGNED") throw new Problem(400, "Failed to convert 'status'");
        return ok(reportSummaries((r) => r.doctorId === doctorId && (status === null || r.status === status)));
      },
    ],
    ["GET", "/reports/:id", (params, { doctorId }) => ok(reportDto(reportOf(doctorId, id(params))))],
    [
      "PATCH",
      "/reports/:id/fields/:key",
      (params, { doctorId, body }) => {
        const errors: Errors = {};
        check(errors, "text", typeof body.text !== "string", "must not be null");
        maxLength(errors, "text", body.text, 20000);
        requireValid(errors);
        const report = draftOf(doctorId, id(params));
        const key = params.key;
        if (!report.fields.some((f) => f.key === key)) throw new Problem(404, "Field not found");
        const text = String(body.text).trim();
        const current = report.values[key];
        const value: FieldValue = text
          ? { text, evidence: current?.evidence ?? [], notMentioned: false, edited: true }
          : { text: "", evidence: [], notMentioned: true, edited: true };
        report.values = { ...report.values, [key]: value };
        record(report, doctorId, "FIELD_EDITED", key);
        return ok(reportDto(report));
      },
    ],
    [
      "POST",
      "/reports/:id/fields/:key/regenerate",
      (params, { doctorId }) => {
        const report = draftOf(doctorId, id(params));
        const field = report.fields.find((f) => f.key === params.key);
        if (!field) throw new Problem(404, "Field not found");
        const fresh = fill({ ...report, fields: [field], templateId: builtInId(report) });
        report.values = { ...report.values, [field.key]: fresh[field.key] };
        record(report, doctorId, "FIELD_REGENERATED", field.key);
        return ok(reportDto(report));
      },
    ],
    [
      "POST",
      "/reports/:id/regenerate",
      (params, { doctorId }) => {
        const report = draftOf(doctorId, id(params));
        report.values = fill({ ...report, templateId: builtInId(report) });
        report.generatedAt = iso();
        record(report, doctorId, "REGENERATED");
        return ok(reportDto(report));
      },
    ],
    [
      "POST",
      "/reports/:id/sign",
      (params, { doctorId }) => {
        const report = draftOf(doctorId, id(params));
        report.status = "SIGNED";
        report.signedAt = iso();
        report.signedById = doctorId;
        record(report, doctorId, "SIGNED");
        return ok(reportDto(report));
      },
    ],
    [
      "GET",
      "/reports/:id/export",
      (params, { doctorId }) => {
        reportOf(doctorId, id(params));
        throw new Problem(501, NOT_IN_PREVIEW);
      },
    ],
    [
      "GET",
      "/reports/:id/audit",
      (params, { doctorId }) => {
        const report = reportOf(doctorId, id(params));
        const events: AuditEvent[] = state.audit
          .filter((e) => e.reportId === report.id)
          .sort((a, b) => a.id - b.id)
          .map(({ id, action, fieldKey, detail, doctorId: actor, at }) => ({
            id,
            action,
            fieldKey,
            detail,
            doctorName: state.doctors.find((d) => d.id === actor)?.name ?? "",
            at,
          }));
        return ok(events);
      },
    ],
  ];

  /** The template's id when it is still a built-in, the only kind the sample notes cover. */
  function builtInId(report: StoredReport) {
    return state.templates.find((t) => t.id === report.templateId)?.builtIn ? report.templateId : null;
  }

  const compiled = routes.map(([method, pattern, handler]) => ({
    method,
    regex: new RegExp(`^${pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`),
    handler,
  }));

  async function authenticate(path: string, body: Body): Promise<FakeResponse> {
    if (path === "/auth/login") {
      const errors: Errors = {};
      check(errors, "email", isBlank(body.email), "must not be blank");
      check(errors, "password", isBlank(body.password), "must not be blank");
      requireValid(errors);
      const email = String(body.email).trim().toLowerCase();
      const doctor = state.doctors.find((d) => d.email === email);
      if (!doctor || doctor.passwordSha256 !== (await sha256(String(body.password)))) {
        throw new Problem(401, "Invalid email or password");
      }
      return ok(await signIn(doctor));
    }
    const errors: Errors = {};
    check(errors, "name", isBlank(body.name), "must not be blank");
    maxLength(errors, "name", body.name, 120);
    check(errors, "email", isBlank(body.email), "must not be blank");
    check(errors, "email", typeof body.email === "string" && !EMAIL.test(body.email.trim()), "must be a well-formed email address");
    maxLength(errors, "email", body.email, 190);
    check(errors, "password", isBlank(body.password), "must not be blank");
    check(
      errors,
      "password",
      typeof body.password === "string" && (body.password.length < 8 || body.password.length > 72),
      "size must be between 8 and 72",
    );
    check(errors, "specialty", isBlank(body.specialty), "must not be blank");
    maxLength(errors, "specialty", body.specialty, 120);
    requireValid(errors);
    const email = String(body.email).trim().toLowerCase();
    if (state.doctors.some((d) => d.email === email)) throw new Problem(409, "An account with this email already exists");
    const doctor: StoredDoctor = {
      id: nextId(state, "doctors"),
      name: String(body.name).trim(),
      email,
      specialty: String(body.specialty).trim(),
      passwordSha256: await sha256(String(body.password)),
    };
    state.doctors.push(doctor);
    return ok(await signIn(doctor), 201);
  }

  async function dispatch({ method, path, query, token, body }: FakeRequest): Promise<FakeResponse> {
    if (method === "POST" && (path === "/auth/login" || path === "/auth/register")) {
      return authenticate(path, asBody(body));
    }
    const session = token ? state.sessions[token] : undefined;
    if (!session || session.expiresAt <= iso() || !state.doctors.some((d) => d.id === session.doctorId)) {
      throw new Problem(401, "Authentication is required");
    }
    const { doctorId } = session;
    for (const route of compiled) {
      const match = route.method === method ? route.regex.exec(path) : null;
      if (match) {
        const params = Object.fromEntries(
          Object.entries(match.groups ?? {}).map(([key, value]) => [key, decodeURIComponent(value)]),
        );
        return route.handler(params, { doctorId, body: asBody(body), query });
      }
    }
    throw new Problem(404, `No endpoint ${method} /api${path}`);
  }

  return {
    async handle(request) {
      try {
        const response = await dispatch(request);
        if (request.method !== "GET") save();
        return response;
      } catch (error) {
        if (!(error instanceof Problem)) throw error;
        return {
          status: error.status,
          body: {
            type: "about:blank",
            title: REASONS[error.status],
            status: error.status,
            detail: error.detail,
            instance: `/api${request.path}`,
            ...(error.errors ? { errors: error.errors } : {}),
          },
        };
      }
    },
  };
}
