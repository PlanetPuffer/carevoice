# API reference

The API listens on `/api`. Bodies and responses are JSON. Errors are
[RFC 7807](https://www.rfc-editor.org/rfc/rfc7807) problem details
(`application/problem+json`) with `status`, `title` and `detail`; validation
failures (400) also carry an `errors` object keyed by field name.

Everything except `/api/auth/*` and `GET /actuator/health` needs
`Authorization: Bearer <token>`. Records belong to the doctor who created them.
Asking for another doctor's record, or one that does not exist, returns 404
either way, so IDs reveal nothing.

Dates are `YYYY-MM-DD`, timestamps are ISO-8601 UTC.

## Auth

### `POST /api/auth/register`

```json
{ "name": "Dr. Ada Lovelace", "email": "ada@example.com", "password": "at least 8 chars", "specialty": "Cardiology" }
```

`201` with `{ "token": "...", "doctor": { "id", "name", "email", "specialty" } }`.
`409` if the email is already registered (emails are case-insensitive).

### `POST /api/auth/login`

`{ "email", "password" }` returns the same body as register. `401` for an
unknown email or a wrong password.

### `GET /api/me`

The signed-in doctor: `{ "id", "name", "email", "specialty" }`.

Tokens are HS256 JWTs that expire after `JWT_TTL_HOURS` (default 12).

## Dashboard

### `GET /api/dashboard`

```json
{
  "patientCount": 4,
  "draftCount": 2,
  "signedThisWeek": 1,
  "recentEncounters": [
    { "id": 7, "reason": "Cough and wheezing", "startedAt": "2026-03-02T15:30:00Z",
      "recordingCount": 0, "reportCount": 1, "signedReportCount": 0,
      "patientId": 3, "patientName": "Maria Santos" }
  ],
  "drafts": [
    { "id": 12, "encounterId": 7, "patientId": 3, "patientName": "Maria Santos",
      "templateName": "SOAP", "status": "DRAFT", "generatedAt": "2026-03-02T16:00:00Z", "signedAt": null }
  ]
}
```

`recentEncounters` holds the five latest. `draftCount` is every draft report;
`drafts` lists the five most recent. `signedThisWeek` counts reports signed in
the last seven days.

## Patients

A patient is `{ id, name, dateOfBirth, sex, healthNumber, allergies, notes }`
where `sex` is `FEMALE`, `MALE` or `OTHER`. Health numbers are unique per
doctor.

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/patients?query=` | Summaries sorted by name. `query` matches name or health number, case-insensitive. Each item adds `lastEncounterAt`, `encounterCount` and `draftReportCount` (draft reports across the patient's encounters). |
| `POST` | `/api/patients` | `name`, `dateOfBirth` (in the past), `sex` and `healthNumber` are required; `allergies` and `notes` are optional. `201` with the patient. `409` on a duplicate health number. |
| `GET` | `/api/patients/{id}` | The patient plus `encounters`, newest first. |
| `PATCH` | `/api/patients/{id}` | Any subset of the create fields. Returns the patient. `409` if the new health number is taken. |

## Encounters

| Method | Path | Notes |
|---|---|---|
| `POST` | `/api/patients/{id}/encounters` | `{ "reason", "startedAt"? }`; `startedAt` defaults to now. `201` with `{ id, reason, startedAt, recordingCount, reportCount, signedReportCount }`. `reportCount` and `signedReportCount` count the encounter's reports. |
| `GET` | `/api/encounters/{id}` | `{ id, patientId, patientName, reason, startedAt, recordings, transcripts, reports }`. `reports` are report summaries, newest first. `recordings` are oldest first and `transcripts` hold the finished transcripts. `recordingCount` counts every recording of the encounter, whatever its status. |

## Recordings and transcripts

Audio is uploaded against an encounter and transcribed in the background. A
recording is `{ id, encounterId, status, error, durationSec, mimeType, createdAt, transcriptId }`
with `status` `PROCESSING`, `READY` or `FAILED`. Poll `GET /api/recordings/{id}`
until it leaves `PROCESSING`. A failed recording carries a readable `error`; a
restart of the API also fails anything still processing ("Interrupted; retry").

A transcript is `{ id, recordingId, encounterId, utterances, createdAt }`, where an
utterance is `{ index, speaker, start, end, text }`, `speaker` is `DOCTOR` or
`PATIENT` and times are seconds.

| Method | Path | Notes |
|---|---|---|
| `POST` | `/api/encounters/{id}/recordings` | Multipart with a `file` part: `audio/webm`, `ogg`, `mpeg`, `wav`, `x-wav`, `mp4` or `x-m4a`, up to 100 MB. `202` with the recording in `PROCESSING`. `415` for another type or extension, `422` for an empty file, `413` when too large. |
| `GET` | `/api/recordings/{id}` | The recording; `transcriptId` is set once it is `READY`. |
| `GET` | `/api/recordings/{id}/audio` | The stored audio with its original content type. Range requests are supported. |
| `POST` | `/api/recordings/{id}/retry` | Re-runs transcription of a `FAILED` recording. `202`; `409` for any other status. |
| `GET` | `/api/transcripts/{id}` | The transcript. |
| `POST` | `/api/transcripts/{id}/swap-speakers` | Flips `DOCTOR` and `PATIENT` on every utterance. Returns the transcript. `409` once any report of the visit is signed, because signed reports cite these utterances. |
| `GET` | `/api/patients/{id}/transcripts/search?q=` | Case-insensitive text search over the patient's transcripts. Hits are `{ transcriptId, encounterId, encounterStartedAt, utteranceIndex, speaker, snippet }`, newest encounter first; `snippet` is the matching utterance trimmed to 60 characters either side of the match. A blank `q` returns `[]`. |

Without `DEEPGRAM_API_KEY` the API runs in demo mode: the audio is ignored and
the transcript is the scripted conversation that best fits the encounter
reason. With a key, the audio goes to Deepgram (`nova-3`, with diarization) and
the first speaker is taken to be the doctor; use `swap-speakers` when that is
wrong. The endpoint can be changed with `carevoice.deepgram.base-url`. Audio is
stored under `AUDIO_DIR` (`/data/audio` in Docker, `./data/audio` for local
runs), in a folder per doctor.

## Templates

A template describes the fields a report fills in:

```json
{ "id": 2, "name": "SOAP", "description": "Subjective, Objective, Assessment, Plan.", "builtIn": true,
  "sourceFilename": null,
  "fields": [ { "key": "subjective", "label": "Subjective", "instructions": "What the patient reported...", "kind": "TEXT" } ] }
```

`kind` is `TEXT` or `LIST` (a list is stored as one `- item` per line). Every
doctor sees five built-in templates (General note, SOAP, DARP, Head-to-Toe
assessment, Patient after-visit summary) plus their own.

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/templates` | Built-ins first, then the doctor's own. |
| `POST` | `/api/templates` | `{ name, description?, fields, sourceFilename? }`. Field keys are lower snake_case, unique within the template, and there are 1 to 40 fields. `201` with the template. `422` on duplicate keys, `400` on other invalid input. |
| `PUT` | `/api/templates/{id}` | Same body as create; replaces the template. Reports already generated are unaffected. |
| `DELETE` | `/api/templates/{id}` | `204`. Reports keep their own copy of the fields, so they stay intact. |

`PUT` and `DELETE` on a built-in template return `409`; on another doctor's
template, `404`.

### Importing a template from a document

`POST /api/templates/extract` takes a multipart `file` (`.docx`, `.pdf` or
`.txt`, up to 5 MB) and returns a proposal, `{ name, description, fields }`,
without saving anything. Review it, then send it to `POST /api/templates`.
Field keys are the labels in lower snake_case, with `_2`, `_3` added to
repeated labels.

| Status | When |
|---|---|
| `415` | Not a docx, pdf or txt file. |
| `422` | The file is empty or cannot be read, a PDF has no text layer ("No text found; is this a scanned image?"), or no sections were found. |
| `413` | Larger than 5 MB. |
| `502` | The AI provider failed. |

Without `OPENAI_API_KEY` sections are the lines that end in a colon (`History:`)
or are written in capitals (`PLAN`), plus Word headings; the template name comes
from the file name. With a key, OpenAI proposes the name, description and
fields, including which are lists.

## Reports

A report is generated from an encounter's transcripts and a template. It keeps a
snapshot of the template's fields and one value per field:

```json
{
  "id": 12, "encounterId": 7, "patientId": 3, "patientName": "Maria Santos", "templateName": "SOAP",
  "fields": [ { "key": "subjective", "label": "Subjective", "instructions": "...", "kind": "TEXT" } ],
  "values": {
    "subjective": { "text": "Two weeks of cough, worse at night.",
                    "evidence": [ { "transcriptId": 4, "utteranceIndex": 1 } ],
                    "notMentioned": false, "edited": false }
  },
  "status": "DRAFT", "generatedAt": "2026-03-02T16:00:00Z", "signedAt": null, "signedBy": null,
  "hasNewerRecordings": false
}
```

A field that was not discussed has `notMentioned: true`, empty `text` and empty
`evidence`. `evidence` points at transcript utterances. `hasNewerRecordings` is
true when a transcript was added to the encounter after the report was generated.

| Method | Path | Notes |
|---|---|---|
| `POST` | `/api/encounters/{id}/reports` | `{ "templateId" }` (built-in or own). `201` with the report. `422` ("Record or upload audio first") when the encounter has no transcript. `502` if the AI provider fails. |
| `GET` | `/api/reports?status=` | Report summaries (`id, encounterId, patientId, patientName, templateName, status, generatedAt, signedAt`), newest first. `status` is `DRAFT` or `SIGNED`. |
| `GET` | `/api/reports/{id}` | The full report. |
| `PATCH` | `/api/reports/{id}/fields/{key}` | `{ "text" }` replaces one field's text. The field becomes `edited: true`; its evidence is kept, so text typed into a field with no citations stays uncited. Blank text marks the field not mentioned. `404` for a key the report does not have. |
| `POST` | `/api/reports/{id}/fields/{key}/regenerate` | Fills that one field again from every transcript of the encounter and clears `edited`. Other fields are untouched. |
| `POST` | `/api/reports/{id}/regenerate` | Fills every field again, discarding edits, and resets `generatedAt` (so `hasNewerRecordings` clears). |
| `POST` | `/api/reports/{id}/sign` | Signs the report as the signed-in doctor: `status` `SIGNED`, `signedAt`, `signedBy`. |
| `GET` | `/api/reports/{id}/export?format=pdf\|docx` | The report as a file attachment; see below. `400` for any other format. |
| `GET` | `/api/reports/{id}/audit` | The report's history, oldest first. |

Editing and regenerating call the AI provider where needed, so they can return
`422` (no transcript) or `502` (provider failure); a failure changes nothing.

### Signing

A signed report is locked. `PATCH`, either `regenerate` and a second `sign`
return `409` and leave the stored values as they were. Reading and exporting
still work.

### Export

The PDF and DOCX hold a header, the patient block (name, date of birth, health
number, encounter date and reason), one section per template field and a footer
with the page number. Fields that were not mentioned show "Not mentioned". A
draft is marked DRAFT (a watermark in the PDF, a page header repeated on every page of the DOCX); a
signed report ends with the signer and time. The file is named
`carevoice-<patient>-<template>-<yyyy-mm-dd>.<ext>`, using the report's
generation date, with the names reduced to lowercase ASCII and hyphens.

The PDF uses the standard Helvetica font, so characters outside Latin-1 (for
example Chinese names) appear as `#` in the PDF; the DOCX keeps them.

### Audit

`GET /api/reports/{id}/audit` returns events like
`{ id, action, fieldKey, detail, doctorName, at }`. `action` is `CREATED`,
`FIELD_EDITED`, `FIELD_REGENERATED`, `REGENERATED`, `SIGNED` or `EXPORTED`;
`fieldKey` is set for the two field actions, and `detail` holds the export format
for `EXPORTED`.

Without `OPENAI_API_KEY` the API runs in demo mode: reports are filled
deterministically and offline. The sample visits (transcripts copied from a demo
scenario) get that scenario's curated clinical notes for every built-in field, with
evidence pointing at the supporting lines; other transcripts, and custom template
fields, are filled by matching keywords in the transcript. With a key,
the transcript goes to the OpenAI chat completions API (`OPENAI_MODEL`, default
`gpt-4o-mini`) with a strict JSON schema. A response that is not valid JSON, or
that omits a field, leaves the affected fields as not mentioned rather than
failing; evidence that does not match a transcript line is dropped. The
endpoint can be changed with the `carevoice.openai.base-url` property.

## Health

`GET /actuator/health` is public and returns `{"status":"UP"}`.
