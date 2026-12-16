import { describe, expect, it } from "vitest";
import { DEMO_DOCTORS, DEMO_PASSWORD } from "@/features/auth/demoDoctors";
import type { EncounterDetail, Recording, Report, Template } from "@/lib/types";
import { createBackend } from "./backend";
import views from "./fixtures/api-views.json";
import { samples, seed } from "./fixtures";
import { createState } from "./state";

// The export captured the views about two hours after the latest seeded event.
const CAPTURED_AT = Date.parse(seed.anchor) + 2 * 60 * 60 * 1000;

function setup() {
  let saves = 0;
  let clock = CAPTURED_AT;
  // Shifted by nothing, so the records keep the timestamps the fixtures hold.
  const state = createState(seed, Date.parse(seed.anchor));
  const backend = createBackend(state, samples, { now: () => clock, save: () => saves++ });
  const call = async (method: string, url: string, token: string | null, body?: unknown) => {
    const [path, query = ""] = url.split("?");
    const response = await backend.handle({ method, path, query: new URLSearchParams(query), token, body });
    return response as { status: number; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const signIn = async (email: string) => {
    const response = await call("POST", "/auth/login", null, { email, password: DEMO_PASSWORD });
    const token: string = response.body.token;
    return {
      get: (url: string) => call("GET", url, token),
      post: (url: string, body?: unknown) => call("POST", url, token, body),
      patch: (url: string, body: unknown) => call("PATCH", url, token, body),
      put: (url: string, body: unknown) => call("PUT", url, token, body),
      del: (url: string) => call("DELETE", url, token),
    };
  };
  const wait = (ms: number) => (clock += ms);
  return { state, call, signIn, wait, saves: () => saves };
}

const [avery, bilal] = DEMO_DOCTORS.map((d) => d.email);

describe("preview backend", () => {
  it("answers each demo doctor's lists exactly as the API did", async () => {
    const { signIn } = setup();
    for (const [i, { email }] of DEMO_DOCTORS.entries()) {
      const expected = views[i];
      const doctor = await signIn(email);
      expect((await doctor.get("/dashboard")).body).toEqual(expected.dashboard);
      expect((await doctor.get("/patients")).body).toEqual(expected.patients);
      expect((await doctor.get("/reports")).body).toEqual(expected.reports);
      expect((await doctor.get("/reports?status=DRAFT")).body).toEqual(expected.drafts);
      for (const [patientId, terms] of Object.entries(expected.searches)) {
        for (const [term, hits] of Object.entries(terms)) {
          const response = await doctor.get(`/patients/${patientId}/transcripts/search?q=${term}`);
          expect(response.body, `${email} searching "${term}"`).toEqual(hits);
        }
      }
    }
  });

  it("serves each seeded record exactly as the API did", async () => {
    const { signIn } = setup();
    for (const entry of seed.doctors) {
      const doctor = await signIn(entry.doctor.email);
      expect((await doctor.get("/me")).body).toEqual(entry.doctor);
      expect((await doctor.get("/templates")).body).toEqual(entry.templates);
      for (const patient of entry.patients) expect((await doctor.get(`/patients/${patient.id}`)).body).toEqual(patient);
      for (const encounter of entry.encounters) {
        expect((await doctor.get(`/encounters/${encounter.id}`)).body).toEqual(encounter);
      }
      for (const report of entry.reports) {
        expect((await doctor.get(`/reports/${report.id}`)).body).toEqual(report);
        expect((await doctor.get(`/reports/${report.id}/audit`)).body).toEqual(entry.audit[report.id]);
      }
    }
  });

  it("checks the password and requires a session", async () => {
    const { call } = setup();
    const wrong = await call("POST", "/auth/login", null, { email: avery, password: "nope" });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toMatchObject({ title: "Unauthorized", detail: "Invalid email or password" });
    expect((await call("POST", "/auth/login", null, { email: "", password: "" })).body.errors).toEqual({
      email: "must not be blank",
      password: "must not be blank",
    });
    expect((await call("GET", "/patients", null)).status).toBe(401);
    expect((await call("GET", "/patients", "made-up")).body.detail).toBe("Authentication is required");
  });

  it("ends a session after the API's 12-hour token lifetime", async () => {
    const { signIn, wait } = setup();
    const doctor = await signIn(avery);
    wait(12 * 60 * 60 * 1000 - 1);
    expect((await doctor.get("/me")).status).toBe(200);
    wait(1);
    const expired = await doctor.get("/me");
    expect(expired.status).toBe(401);
    expect(expired.body.detail).toBe("Authentication is required");
  });

  it("hides one doctor's records from another", async () => {
    const { signIn } = setup();
    const theirs = seed.doctors[0];
    const other = await signIn(bilal);
    const patient = theirs.patients[0].id;
    const encounter = theirs.encounters.find((e) => e.recordings.length > 0)!;
    const report = theirs.reports[0].id;
    const notFound = async (request: Promise<{ status: number; body: { detail: string } }>, detail: string) => {
      const response = await request;
      expect(response.status).toBe(404);
      expect(response.body.detail).toBe(detail);
    };
    await notFound(other.get(`/patients/${patient}`), "Patient not found");
    await notFound(other.get(`/patients/${patient}/transcripts/search?q=pain`), "Patient not found");
    await notFound(other.post(`/patients/${patient}/encounters`, { reason: "Check-up" }), "Patient not found");
    await notFound(other.get(`/encounters/${encounter.id}`), "Encounter not found");
    await notFound(other.get(`/recordings/${encounter.recordings[0].id}/audio`), "Recording not found");
    await notFound(other.get(`/transcripts/${encounter.transcripts[0].id}`), "Transcript not found");
    await notFound(other.get(`/reports/${report}`), "Report not found");
    await notFound(other.post(`/reports/${report}/sign`), "Report not found");
    expect((await other.get("/patients")).body.map((p: { id: number }) => p.id)).not.toContain(patient);
  });

  it("validates patients like the API", async () => {
    const { signIn } = setup();
    const doctor = await signIn(avery);
    const blank = await doctor.post("/patients", { name: " ", healthNumber: "" });
    expect(blank.status).toBe(400);
    expect(blank.body).toMatchObject({ title: "Bad Request", detail: "Validation failed" });
    expect(blank.body.errors).toEqual({
      name: "must not be blank",
      dateOfBirth: "must not be null",
      sex: "must not be null",
      healthNumber: "must not be blank",
    });
    const future = await doctor.post("/patients", {
      name: "Sam Lee",
      dateOfBirth: "2999-01-01",
      sex: "OTHER",
      healthNumber: "X-1",
    });
    expect(future.body.errors).toEqual({ dateOfBirth: "must be a past date" });
    const taken = seed.doctors[0].patients[0].healthNumber;
    const duplicate = await doctor.post("/patients", {
      name: "Sam Lee",
      dateOfBirth: "1990-05-01",
      sex: "OTHER",
      healthNumber: taken,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.detail).toBe("You already have a patient with this health number");
  });

  it("records a sample visit, fills the after-visit summary from it and locks the report once signed", async () => {
    const { signIn, saves } = setup();
    const doctor = await signIn(avery);
    const patientId = seed.doctors[0].patients[0].id;
    const visit = (await doctor.post(`/patients/${patientId}/encounters`, { reason: "Follow-up" })).body;

    const empty = await doctor.post(`/encounters/${visit.id}/reports`, { templateId: 1 });
    expect(empty.status).toBe(422);
    expect(empty.body.detail).toBe("Add a sample visit first");

    const sample = samples[0];
    const added = await doctor.post(`/encounters/${visit.id}/sample-visits`, { sampleId: sample.id });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject<Partial<Recording>>({ status: "READY", durationSec: sample.durationSec });
    const encounter: EncounterDetail = (await doctor.get(`/encounters/${visit.id}`)).body;
    expect(encounter.transcripts[0].utterances).toEqual(sample.utterances);

    const templates: Template[] = (await doctor.get("/templates")).body;
    const summary = templates.find((t) => t.name === "Patient after-visit summary")!;
    const created = await doctor.post(`/encounters/${visit.id}/reports`, { templateId: summary.id });
    expect(created.status).toBe(201);
    const report: Report = created.body;
    const transcriptId = encounter.transcripts[0].id;
    for (const field of summary.fields) {
      const note = sample.notes[summary.id][field.key];
      expect(report.values[field.key]).toEqual({
        ...note,
        evidence: note.evidence.map((utteranceIndex) => ({ transcriptId, utteranceIndex })),
      });
    }

    const key = summary.fields[0].key;
    const edited = (await doctor.patch(`/reports/${report.id}/fields/${key}`, { text: "  Rest and fluids.  " })).body;
    expect(edited.values[key]).toMatchObject({ text: "Rest and fluids.", edited: true });
    const cleared = (await doctor.patch(`/reports/${report.id}/fields/${key}`, { text: "" })).body;
    expect(cleared.values[key]).toEqual({ text: "", evidence: [], notMentioned: true, edited: true });
    const regenerated = (await doctor.post(`/reports/${report.id}/fields/${key}/regenerate`)).body;
    expect(regenerated.values[key]).toEqual(report.values[key]);
    expect((await doctor.patch(`/reports/${report.id}/fields/nope`, { text: "x" })).status).toBe(404);

    const signed = (await doctor.post(`/reports/${report.id}/sign`)).body;
    expect(signed).toMatchObject({ status: "SIGNED", signedBy: seed.doctors[0].doctor });
    const locked = await doctor.patch(`/reports/${report.id}/fields/${key}`, { text: "late" });
    expect(locked.status).toBe(409);
    expect(locked.body.detail).toBe("This report is signed and can no longer be changed");
    const swap = await doctor.post(`/transcripts/${transcriptId}/swap-speakers`);
    expect(swap.status).toBe(409);
    expect(swap.body.detail).toBe("This visit has a signed report; its transcripts can no longer change.");

    const audit = (await doctor.get(`/reports/${report.id}/audit`)).body;
    expect(audit.map((e: { action: string }) => e.action)).toEqual([
      "CREATED",
      "FIELD_EDITED",
      "FIELD_EDITED",
      "FIELD_REGENERATED",
      "SIGNED",
    ]);
    expect(saves()).toBeGreaterThan(0);
  });

  it("keeps built-in templates read-only and checks the ones a doctor makes", async () => {
    const { signIn } = setup();
    const doctor = await signIn(avery);
    const builtIn = (await doctor.get("/templates")).body[0];
    const change = await doctor.put(`/templates/${builtIn.id}`, { ...builtIn, name: "Mine" });
    expect(change.status).toBe(409);
    expect(change.body.detail).toBe("Built-in templates cannot be changed");
    expect((await doctor.del(`/templates/${builtIn.id}`)).status).toBe(409);

    const field = { key: "pain_score", label: "Pain score", instructions: "", kind: "TEXT" };
    const duplicate = await doctor.post("/templates", { name: "Pain", fields: [field, field] });
    expect(duplicate.status).toBe(422);
    expect(duplicate.body.detail).toBe("Duplicate field key: pain_score");
    const invalid = await doctor.post("/templates", { name: "Pain", fields: [{ ...field, key: "Pain Score" }] });
    expect(invalid.body.errors).toEqual({ "fields[0].key": "must be snake_case, up to 60 characters" });

    const created = await doctor.post("/templates", { name: "Pain", fields: [field] });
    expect(created.status).toBe(201);
    expect((await (await signIn(bilal)).get(`/templates`)).body.map((t: Template) => t.id)).not.toContain(created.body.id);
    expect((await doctor.del(`/templates/${created.body.id}`)).status).toBe(204);
  });

  it("says plainly what needs the full app", async () => {
    const { signIn } = setup();
    const doctor = await signIn(avery);
    const encounter = seed.doctors[0].encounters.find((e) => e.transcripts.length > 0)!;
    expect((await doctor.post(`/encounters/${encounter.id}/recordings`, new FormData())).status).toBe(501);
    expect((await doctor.post("/templates/extract", new FormData())).status).toBe(501);
    expect((await doctor.get(`/reports/${seed.doctors[0].reports[0].id}/export?format=pdf`)).status).toBe(501);

    const custom = await doctor.post("/templates", {
      name: "Pain",
      fields: [{ key: "pain_score", label: "Pain score", instructions: "", kind: "TEXT" }],
    });
    const fill = await doctor.post(`/encounters/${encounter.id}/reports`, { templateId: custom.body.id });
    expect(fill.status).toBe(422);
    expect(fill.body.detail).toMatch(/built-in templates/);
  });
});
