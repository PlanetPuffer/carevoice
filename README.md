**[Live preview](https://planetpuffer.github.io/carevoice/)**: the app running in your browser on sample data, with no server behind it.

<p align="center">
  <img src="apps/web/src/components/brand/logo.svg" alt="" width="64" height="64">
</p>

<h1 align="center">CareVoice</h1>

<p align="center">
  Record a patient visit. Get a diarized transcript and a structured clinical note, with every statement linked to the words it came from.
</p>

<p align="center">
  <a href="https://github.com/PlanetPuffer/carevoice/actions/workflows/ci.yml"><img src="https://github.com/PlanetPuffer/carevoice/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Java-21-orange" alt="Java 21">
  <img src="https://img.shields.io/badge/Spring_Boot-3.4-6DB33F" alt="Spring Boot 3.4">
  <img src="https://img.shields.io/badge/React-18-61DAFB" alt="React 18">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6" alt="TypeScript 5">
</p>

![A SOAP report beside the visit transcript, with a cited line highlighted](docs/screenshots/report-editor.png)

## Born at a hackathon

CareVoice started at a hackathon under the
[CareVoice-Hackathon](https://github.com/CareVoice-Hackathon) organisation, as a
[React client](https://github.com/CareVoice-Hackathon/frontend) and a
[Spring Boot backend](https://github.com/CareVoice-Hackathon/backend) that turned
a recorded visit into notes. This repository rebuilds both into one monorepo:
doctor accounts, uploadable templates, evidence-backed reports, sign-off and
export. The original history is preserved in the git log.

Thanks to the people who built the first version:
[@jaeykos](https://github.com/jaeykos),
[@JaskiratSingh1](https://github.com/JaskiratSingh1),
[@roxmai](https://github.com/roxmai),
[@austenzhang](https://github.com/austenzhang),
[@colecathcart](https://github.com/colecathcart),
[@worooo](https://github.com/worooo),
[@lflanagan7](https://github.com/lflanagan7),
[@stevenhcau](https://github.com/stevenhcau),
[@RZhang370902](https://github.com/RZhang370902) and
[@PlanetPuffer](https://github.com/PlanetPuffer).

## Features

**Visits you can record or upload.** Record in the browser or upload an audio
file. Transcription runs in the background; leave the page and come back.

![A visit with its recording and a speaker-labelled transcript](docs/screenshots/recording.png)

**Patients and a dashboard.** Each doctor sees only their own patients, visits
and reports. The dashboard shows drafts waiting for sign-off and recent visits,
and a patient's transcripts are searchable.

![The dashboard](docs/screenshots/dashboard.png)
![A patient profile with its visit timeline](docs/screenshots/patient-profile.png)

**Reports with cited evidence.** Pick a template and CareVoice fills each
section from the transcript. Select a section to highlight the exact lines it
cites. Sections that were not discussed say so instead of guessing. Edit or
regenerate any section.

**Your own templates.** Built-in General note, SOAP, DARP, Head-to-Toe
assessment and Patient after-visit summary templates, plus templates imported
from a Word, PDF or text form you already use.

![Importing a template from a document](docs/screenshots/templates-upload.png)

**Sign and export.** Signing locks the report and records who signed and when.
Export to PDF or Word. Every change is kept in a history panel.

![The first page of an exported PDF](docs/screenshots/export-pdf.png)

## How it works

```mermaid
flowchart LR
    Browser --> nginx
    nginx -->|static files| SPA[React app]
    nginx -->|/api| API[Spring Boot API]
    API --> MySQL[(MySQL)]
    API -->|speech to text| Deepgram
    API -->|report filling| OpenAI
```

The browser talks only to nginx, which serves the app and proxies `/api`. The
API owns authentication, data, transcription and report filling. Without API
keys it runs in demo mode with curated notes and scripted transcripts. See
[docs/architecture.md](docs/architecture.md) for the data model, report
lifecycle and evidence model, and [docs/api.md](docs/api.md) for the endpoints.

## Quick start

You need Docker with Compose.

```sh
cp .env.example .env
docker compose up --build
```

Open <http://localhost:8080> (set `APP_PORT` in `.env` to change it). The stack
starts in demo mode with seeded patients and reports. Sign in as any demo
doctor, password `carevoice-demo`:

| Doctor | Email | Specialty |
|---|---|---|
| Dr. Avery Chen | `dr.a@carevoice.dev` | Family Medicine |
| Dr. Bilal Rahman | `dr.b@carevoice.dev` | Internal Medicine |
| Dr. Camila Ortiz | `dr.c@carevoice.dev` | Emergency Medicine |

Each doctor sees only their own data. Uploading any audio file produces a demo
transcript chosen from the visit's reason, so try a reason such as "cough" or
"chest pain".

## Using real AI

Add the keys to `.env` and restart the stack:

- `OPENAI_API_KEY` fills reports and imports templates (`OPENAI_MODEL` picks the model, `gpt-4o-mini` by default).
- `DEEPGRAM_API_KEY` transcribes audio with speaker labels.

Each key is independent. With only an OpenAI key you get real reports on demo
transcripts; with only a Deepgram key you get real transcripts and demo notes.
Audio and transcripts are sent to the provider whose key you set, so do not use
real patient data. Set `CAREVOICE_SEED_DEMO=false` to start without demo data,
and replace `JWT_SECRET` for anything beyond a local demo.

## Local development

Java 21, Node 22 and a MySQL 8 database. Details are in
[docs/development.md](docs/development.md).

```sh
cd apps/api && ./mvnw spring-boot:run     # API on :8080
cd apps/web && npm ci && npm run dev      # app on :5173, proxies /api
```

The API reads the `MYSQL_*` and `JWT_SECRET` values from `.env` and needs a
reachable database. It listens on port 8080, so stop the Compose stack first or
set `APP_PORT` to another port (and `API_URL` for the web dev server).

## Tests

```sh
cd apps/api && ./mvnw verify                                   # unit and integration tests on H2
cd apps/web && npm run lint && npm run typecheck && npm test -- --run   # Vitest and Testing Library
cd e2e && npm ci && npx playwright install chromium && npm test  # Playwright against the running stack
```

The end-to-end tests expect the stack from the quick start to be running in
demo mode, so start it with no OpenAI or Deepgram keys. They
cover the full visit flow (record, report, edit, regenerate, sign, export) and
check that one doctor cannot open another doctor's records. `npm run screenshots`
in `e2e` regenerates the images in `docs/screenshots`. CI runs the tests
on every pull request.

## Project structure

```
apps/api      Spring Boot service: auth, patients, recordings, transcripts, reports, export
apps/web      React and TypeScript app, served by nginx in Docker
e2e           Playwright tests and the screenshot script
docs          Architecture, API reference, development guide, screenshots
docker-compose.yml   MySQL, API and web
```

## Disclaimer

CareVoice is demo software. It is not a medical device, it has not been
validated for clinical use, and it must not be used with real patient data.
All patients, visits and transcripts in the demo are fictional.

## Licence

No licence is granted. The code is copyright its authors, the hackathon team
and later contributors, and is shared here for viewing.

The demo visit audio is synthetic speech made with [Piper](https://github.com/OHF-Voice/piper1-gpl)
using the `en_US-joe-medium` voice (CC0) and the `en_US-kristin-medium` voice
(public domain, trained on LibriVox recordings) from `rhasspy/piper-voices`. Neither licence requires a credit.
