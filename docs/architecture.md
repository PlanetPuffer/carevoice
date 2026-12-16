# Architecture

```mermaid
flowchart LR
    Browser --> nginx
    subgraph Docker Compose
        nginx -->|static files| SPA[React app]
        nginx -->|/api| API[Spring Boot API]
        API --> MySQL[(MySQL)]
        API --> Audio[(Audio volume)]
    end
    API -->|transcribe| Deepgram
    API -->|fill reports, import templates| OpenAI
```

`apps/web` is a React and TypeScript single-page app. In Docker, nginx serves it
and proxies `/api` to `apps/api`; the API and database are not published to the
host. In local development Vite proxies `/api` instead.

`apps/api` is a Spring Boot service organised by feature under `com.carevoice`
(`auth`, `patient`, `encounter`, `recording`, `transcript`, `template`,
`report`, `export`, `audit`). Each external provider sits behind an interface
with a demo implementation, selected by whether its key is set.

## Data model

```mermaid
erDiagram
    DOCTOR ||--o{ PATIENT : owns
    PATIENT ||--o{ ENCOUNTER : has
    ENCOUNTER ||--o{ RECORDING : has
    RECORDING ||--o| TRANSCRIPT : produces
    ENCOUNTER ||--o{ REPORT : has
    TEMPLATE ||--o{ REPORT : "copied into"
    REPORT ||--o{ AUDIT_EVENT : records
    DOCTOR ||--o{ TEMPLATE : owns
```

- Every row carries the owning doctor, and every query filters by it. A request
  for another doctor's record returns 404, the same as a missing one, so IDs
  reveal nothing.
- A patient is unique per doctor by health number.
- A transcript stores its utterances as JSON: index, speaker, start, end, text.
- A report stores a copy of its template's fields, so editing or deleting a
  template never changes an existing report. Field values are JSON keyed by
  field key.
- Migrations are Flyway scripts in `apps/api/src/main/resources/db/migration`.
  Tests run the same scripts on H2.

## Report lifecycle

A report starts as a `DRAFT` when generated from a transcript and a template.
While it is a draft a doctor can edit a field, regenerate one field, or
regenerate the whole report. Signing sets `SIGNED`, `signedAt` and `signedBy`
and locks it: edits and regenerations return 409 and leave the stored values
untouched. Swapping the speaker labels on a transcript is blocked for the same
reason once any report of the visit is signed, because that would change the
evidence the signed report cites.

Each of these is written to the audit trail, listed at
`GET /api/reports/{id}/audit` and shown as History in the app: `CREATED`,
`FIELD_EDITED`, `FIELD_REGENERATED`, `REGENERATED`, `SIGNED` and `EXPORTED`.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: generate
    DRAFT --> DRAFT: edit, regenerate
    DRAFT --> SIGNED: sign
    SIGNED --> SIGNED: export
```

## Evidence model

Every field value has the shape `{ text, evidence, notMentioned, edited }`.
`evidence` is a list of `{ transcriptId, utteranceIndex }` references into the
visit's transcripts, so a citation points at one line of one transcript. The
app resolves those references to highlight and scroll to the line, and each
line has a linkable `#u-<transcriptId>-<index>` anchor.

The model is asked to cite only lines it was shown. References that do not
resolve are dropped, malformed or partial model output never fails the request,
and any template field the model leaves out becomes `notMentioned` with no
evidence. A field a doctor edits keeps its evidence and is marked `edited`.

## Async transcription

`POST /api/encounters/{id}/recordings` stores the audio and returns `202` with
a recording in `PROCESSING`. A small bounded worker pool transcribes it and
moves it to `READY` with a transcript, or to `FAILED` with a message. The app
polls the visit until nothing is processing, and offers a retry for a failed
recording (`POST /api/recordings/{id}/retry`). Recordings that were still
processing when the API stopped are marked `FAILED` on the next start so they
can be retried. If the pool is full the upload is accepted and marked failed
rather than queued without limit.

## Demo mode

With no `DEEPGRAM_API_KEY` the API uses scripted transcripts. A scenario is
chosen by keywords in the visit's reason (general visit, respiratory, chest
pain, head-to-toe assessment), and the uploaded audio is not analysed. With no
`OPENAI_API_KEY` reports are filled from curated notes for those scenarios,
with real citations into the transcript; other transcripts fall back to a
keyword matcher. Template import uses a heading heuristic. When
`CAREVOICE_SEED_DEMO=true` the API seeds three doctors with fictional patients,
visits, recordings and a mix of draft and signed reports.

## GitHub Pages preview

`npm run build:pages` builds the web app in the `pages` Vite mode. The mode is
decided in one module, `src/lib/runtime.ts`, and the preview differs from the
full app in these ways:

- **Backend.** The API client sends every request through one transport
  (`src/lib/transport.ts`). In the preview it answers from an in-browser backend
  in `src/preview` instead of the network. That backend keeps the API's
  endpoints, status codes, problem responses, per-doctor scoping and 12-hour
  sessions, and waits a few hundred milliseconds per call. Other builds never
  load it.
- **Storage.** The sign-in token and the preview's data go to `sessionStorage`,
  so closing the tab resets everything. The full app keeps the token in
  `localStorage`.
- **Capabilities.** Flags in `runtime.ts` turn off what needs the server:
  recording, audio upload, template import and export. Those controls stay
  visible, marked "Available in the full app", and the backend answers 501 if
  they are called. The recorder says it does not record, and "Use a sample
  visit" takes the place of audio upload.
- **Notes.** Reports are filled from notes written in advance for the sample
  visits, for the built-in templates only. Visit and report pages say so, and
  regenerating returns the same text.
- **Base path and banner.** The app is served from `/carevoice/`, with a
  `404.html` copy so deep links survive a reload, under a banner with a Reset
  button and a link to the repository.

The data comes from the API itself: `scripts/preview-fixtures/export.mjs`
signs in to a demo-mode stack as each demo doctor and saves what the API
returns, plus four sample visits, each the demo audio with the transcript and
the notes the demo filler wrote for every built-in template. Timestamps are
stored relative to a fixed anchor and moved to the present when the preview
loads. CI regenerates the fixtures against a fresh stack and fails if they
changed.
