#!/usr/bin/env node
// Exports the GitHub Pages preview fixtures from a running CareVoice API in demo mode.
//
// Start a fresh stack with CAREVOICE_SEED_DEMO=true and no AI keys, then run
//   node scripts/preview-fixtures/export.mjs
// CAREVOICE_URL (default http://localhost:$APP_PORT, or :8080) points at the stack.
// Everything is read through the public API, signed in as each demo doctor, so the
// fixtures are exactly what the API serves. Timestamps are moved so the latest visit
// starts at LATEST_VISIT; the preview moves ANCHOR to the moment it loads.
//
// Run it against a stack of its own (see docs/development.md): it registers a capture
// account and adds visits, which other tests on the same stack would see.

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "apps/web/src/preview/fixtures");
const AUDIO_DIR = join(ROOT, "apps/api/src/main/resources/demo/audio");
const DEMO_DOCTORS = join(ROOT, "apps/web/src/features/auth/demoDoctors.ts");
const BASE = process.env.CAREVOICE_URL ?? `http://localhost:${process.env.APP_PORT ?? 8080}`;
const ANCHOR = Date.parse("2026-01-01T12:00:00.000Z");
// The seeder sets each visit start from its one clock read, so the shift does not depend on
// any other instant the API stamps. The latest seeded report is written 31 minutes after
// its visit starts, which puts it at ANCHOR.
const LATEST_VISIT = Date.parse("2026-01-01T11:29:00.000Z");
const SEARCH_TERMS = ["pain", "sleep", "breath"];
// Signs in to capture the sample notes, so the demo doctors' records stay as seeded.
const CAPTURE_ACCOUNT = {
  name: "Dr. Preview Export",
  email: "preview-export@carevoice.dev",
  password: "preview-export-password",
  specialty: "Family Medicine",
};

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

async function call(method, path, { token, json, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: json !== undefined ? JSON.stringify(json) : form,
  });
  if (!response.ok) {
    const error = new Error(`${method} ${path} returned ${response.status}: ${await response.text()}`);
    error.status = response.status;
    throw error;
  }
  if (raw) return Buffer.from(await response.arrayBuffer());
  return response.status === 204 ? undefined : response.json();
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

async function demoAccounts() {
  const source = await readFile(DEMO_DOCTORS, "utf8");
  const password = /DEMO_PASSWORD = "([^"]+)"/.exec(source)?.[1];
  const emails = [...source.matchAll(/email: "([^"]+)"/g)].map((m) => m[1]);
  if (!password || emails.length === 0) throw new Error(`Cannot read the demo doctors from ${DEMO_DOCTORS}`);
  return emails.map((email) => ({ email, password }));
}

async function demoAudio() {
  const files = (await readdir(AUDIO_DIR)).filter((f) => f.endsWith(".mp3")).sort();
  return Promise.all(
    files.map(async (file) => {
      const data = await readFile(join(AUDIO_DIR, file));
      return { file, data, hash: sha256(data) };
    }),
  );
}

async function exportDoctor({ email, password }, audioByHash) {
  const { token, doctor } = await call("POST", "/auth/login", { json: { email, password } });
  const get = (path) => call("GET", path, { token });

  const patients = [];
  const encounters = [];
  const reports = [];
  const audit = {};
  const audio = {};
  const searches = {};
  for (const summary of await get("/patients")) {
    const patient = await get(`/patients/${summary.id}`);
    patients.push(patient);
    for (const { id } of patient.encounters) {
      const encounter = await get(`/encounters/${id}`);
      encounters.push(encounter);
      for (const recording of encounter.recordings) {
        const file = audioByHash.get(sha256(await call("GET", `/recordings/${recording.id}/audio`, { token, raw: true })));
        if (!file) throw new Error(`Recording ${recording.id} does not play any file in ${AUDIO_DIR}`);
        audio[recording.id] = file;
      }
      for (const { id: reportId } of encounter.reports) {
        reports.push(await get(`/reports/${reportId}`));
        audit[reportId] = await get(`/reports/${reportId}/audit`);
      }
    }
    if (encounters.some((e) => e.patientId === patient.id && e.transcripts.length > 0)) {
      searches[patient.id] = {};
      for (const term of SEARCH_TERMS) {
        searches[patient.id][term] = await get(`/patients/${patient.id}/transcripts/search?q=${encodeURIComponent(term)}`);
      }
    }
  }

  return {
    seed: {
      doctor,
      passwordSha256: sha256(password),
      templates: await get("/templates"),
      patients,
      encounters,
      reports,
      audit,
      audio,
    },
    views: {
      doctorId: doctor.id,
      dashboard: await get("/dashboard"),
      patients: await get("/patients"),
      reports: await get("/reports"),
      drafts: await get("/reports?status=DRAFT"),
      searches,
    },
  };
}

async function captureToken() {
  try {
    return (await call("POST", "/auth/register", { json: CAPTURE_ACCOUNT })).token;
  } catch (error) {
    if (error.status !== 409) throw error;
    const { email, password } = CAPTURE_ACCOUNT;
    return (await call("POST", "/auth/login", { json: { email, password } })).token;
  }
}

async function waitUntilReady(recordingId, token) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const recording = await call("GET", `/recordings/${recordingId}`, { token });
    if (recording.status === "READY") return recording;
    if (recording.status === "FAILED") throw new Error(`Recording ${recordingId} failed: ${recording.error}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Recording ${recordingId} is still processing`);
}

const lines = (utterances) => utterances.map((u) => u.text).join("\n");

/**
 * Uploads each demo recording to a new visit, as a doctor would, and generates a report with every
 * built-in template. The visit reason is the reason of a seeded visit that plays the same audio, and the
 * transcript must match that visit's, so a scenario the API would not pick fails here instead of drifting.
 */
async function exportSamples(seeds, audioFiles) {
  const token = await captureToken();
  const templates = (await call("GET", "/templates", { token })).filter((t) => t.builtIn);
  const patient = await call("POST", "/patients", {
    token,
    json: { name: "Sample Patient", dateOfBirth: "1980-01-01", sex: "OTHER", healthNumber: `PX-${Date.now()}` },
  });

  const samples = [];
  for (const { file, data } of audioFiles) {
    const seeded = seeds
      .flatMap((s) => s.encounters)
      .find((e) => e.recordings.some((r) => seeds.some((s) => s.audio[r.id] === file)));
    if (!seeded) throw new Error(`No seeded visit plays ${file}`);
    const seededTranscript = seeded.transcripts[0];

    const encounter = await call("POST", `/patients/${patient.id}/encounters`, { token, json: { reason: seeded.reason } });
    const form = new FormData();
    form.append("file", new Blob([data], { type: "audio/mpeg" }), file);
    const uploaded = await call("POST", `/encounters/${encounter.id}/recordings`, { token, form });
    const recording = await waitUntilReady(uploaded.id, token);
    const transcript = await call("GET", `/transcripts/${recording.transcriptId}`, { token });
    if (lines(transcript.utterances) !== lines(seededTranscript.utterances)) {
      throw new Error(`Uploading ${file} for "${seeded.reason}" did not give the transcript of the seeded visit`);
    }

    const notes = {};
    for (const template of templates) {
      const report = await call("POST", `/encounters/${encounter.id}/reports`, { token, json: { templateId: template.id } });
      notes[template.id] = Object.fromEntries(
        Object.entries(report.values).map(([key, value]) => {
          if (value.evidence.some((ref) => ref.transcriptId !== transcript.id)) {
            throw new Error(`A ${template.name} note for ${file} cites another transcript`);
          }
          return [key, { ...value, evidence: value.evidence.map((ref) => ref.utteranceIndex) }];
        }),
      );
    }

    samples.push({
      id: basename(file, ".mp3"),
      title: seeded.reason,
      audio: file,
      mimeType: recording.mimeType,
      durationSec: recording.durationSec,
      utterances: transcript.utterances,
      notes,
    });
  }
  return samples;
}

function moveInstants(value, delta) {
  if (typeof value === "string" && ISO_INSTANT.test(value)) return new Date(Date.parse(value) + delta).toISOString();
  if (Array.isArray(value)) return value.map((v) => moveInstants(v, delta));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, moveInstants(v, delta)]));
  }
  return value;
}

async function write(name, data) {
  const file = join(OUT, name);
  const text = `${JSON.stringify(data, null, 2)}\n`;
  await writeFile(file, text);
  console.log(`${file.slice(ROOT.length + 1)}  ${(text.length / 1024).toFixed(1)} KB`);
}

const audioFiles = await demoAudio();
const audioByHash = new Map(audioFiles.map(({ file, hash }) => [hash, file]));
const exported = [];
for (const account of await demoAccounts()) exported.push(await exportDoctor(account, audioByHash));
const seeds = exported.map((e) => e.seed);
const samples = await exportSamples(seeds, audioFiles);

const delta = LATEST_VISIT - Math.max(...seeds.flatMap((s) => s.encounters.map((e) => Date.parse(e.startedAt))));
await mkdir(OUT, { recursive: true });
await write("seed.json", { anchor: new Date(ANCHOR).toISOString(), doctors: moveInstants(seeds, delta) });
await write("samples.json", samples);
await write("api-views.json", moveInstants(exported.map((e) => e.views), delta));
