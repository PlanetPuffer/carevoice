# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed
- Web: a recording cut short by a microphone or browser failure, or by the microphone being disconnected, is no longer thrown away. What was captured is shown with how long it is, ready to upload or discard.
- Web: a new page now opens at the top, and Back and Forward return to where you were on the earlier one.

## [1.1.0] - 2026-12-15

### Added
- [Live preview](https://planetpuffer.github.io/carevoice/) on GitHub Pages: the web app runs in the browser on sample data exported from the demo seed, with sign-in as the demo doctors, sample visits in place of recording, and changes and sign-in kept only until the tab closes. Notes are labelled as pre-written sample output. Recording, audio upload, template import and export are marked as available in the full app.

### Fixed
- The dashboard no longer scrolls sideways on narrow phone screens when a visit reason is long.

## [1.0.0] - 2026-12-15

### Added
- Monorepo combining the CareVoice hackathon frontend (`apps/web`) and backend (`apps/api`), with their original commit history.
- API: doctor registration and login with JWT bearer tokens (`/api/auth`, `/api/me`).
- API: patients, encounters and a dashboard, each scoped to the signed-in doctor. Another doctor's records return 404.
- API: demo seed with three doctors and fictional patients, enabled by `CAREVOICE_SEED_DEMO=true`.
- Docker Compose stack with MySQL 8.4 and the API, configured through `.env` (see `.env.example`).
- GitHub Actions workflow that builds and tests the API.
- API: templates (`/api/templates`) with five built-in templates (General note, SOAP, DARP, Head-to-Toe assessment, Patient after-visit summary) and doctor-owned custom templates.
- API: AI-filled reports (`POST /api/encounters/{id}/reports`, `GET /api/reports`) that keep a snapshot of their template and cite the transcript lines each field came from. Fields that were not discussed are marked as not mentioned.
- API: OpenAI report filling when `OPENAI_API_KEY` is set, and an offline keyword-based demo filler when it is not. The endpoint is configurable with `carevoice.openai.base-url`.
- API: demo seed adds one signed and one or two draft reports per demo doctor, each with a recording and transcript.
- API: audio recordings. `POST /api/encounters/{id}/recordings` stores an upload and transcribes it in the background; `GET /api/recordings/{id}`, `/audio` and `POST /api/recordings/{id}/retry` follow it up. Recordings left processing by a restart are marked failed so they can be retried.
- API: transcripts with speaker labels. Deepgram transcribes when `DEEPGRAM_API_KEY` is set, and a scripted demo transcript is used when it is not. `GET /api/transcripts/{id}`, `POST /api/transcripts/{id}/swap-speakers` and `GET /api/patients/{id}/transcripts/search?q=` read and correct them.
- API: import a template from a document. `POST /api/templates/extract` reads a `.docx`, `.pdf` or `.txt` file and proposes a template (OpenAI when a key is set, a heading heuristic otherwise) without saving it. Scanned PDFs, empty files and unsupported types return 422 or 415.
- API: edit a report field (`PATCH /api/reports/{id}/fields/{key}`), regenerate one field or the whole report, and sign it (`POST /api/reports/{id}/sign`). A signed report is locked: further changes return 409.
- API: audit trail. Creating, editing, regenerating, signing and exporting a report are recorded and listed at `GET /api/reports/{id}/audit`; the demo seed records them too.
- API: export a report as PDF or DOCX (`GET /api/reports/{id}/export?format=pdf|docx`) with the patient block, a DRAFT mark on unsigned reports and a signature block on signed ones.
- Docker Compose: `audio-data` volume mounted at `/data/audio`; `AUDIO_DIR` and `DEEPGRAM_API_KEY` settings.
- Web: new TypeScript app (React, Vite, Tailwind) with the CareVoice brand, sign-in and registration, three demo doctor shortcuts, and a sidebar app shell.
- Web: dashboard with patient, draft and signed-this-week counts, the drafts awaiting sign-off and recent visits; a searchable patient list with an add-patient form; and a new visit flow that picks or creates a patient.
- Docker Compose: `web` service (nginx) that serves the app on `APP_PORT` and proxies `/api` to the API, with uploads up to 100 MB and nosniff and anti-framing headers.
- GitHub Actions: `web` job that lints, type-checks, tests and builds the web app.
- `docs/development.md` with local setup for the stack, the API and the web app.
- Web: patient profile with details, allergies, a visit timeline with recording and report status, editing, and a search across the patient's transcripts that links to the exact line.
- Web: visit page. Record in the browser (pause, resume, live level) or upload an audio file, with upload progress; the page follows transcription until it finishes and offers a retry when it fails. Leaving the page with a recording that has not been uploaded asks first.
- Web: transcripts shown as a doctor and patient conversation with timestamps. Clicking a line plays the recording from there, arrow keys move between lines, text can be found within the transcript, speakers can be swapped, and each line has a linkable `#u-<transcriptId>-<index>` anchor.
- Web: generate a report for a visit from a built-in or uploaded template, and see the visit's reports with their draft or signed status.
- Web: report editor. Sections sit beside the transcript; selecting a section highlights and scrolls to the exact lines it cites, and each source can be stepped through or opened from the report. Fields can be edited (with a prompt before leaving unsaved changes) or regenerated, and regenerating the whole report waits until open edits are saved or cancelled; and fields that were edited, not mentioned in the visit or have no cited source are marked. Signing asks the doctor to confirm the review, after which the report is read-only with a banner naming who signed it and when. Reports export to PDF or Word under the server's filename, and a history panel lists every change. On tablets the transcript opens in a side panel.
- Web: template library with the built-in and the doctor's own templates, each showing its fields. Templates can be uploaded from a Word, PDF or text file and reviewed before saving (rename, reorder, add or remove fields), started from scratch, copied, edited and deleted. Built-in templates are read-only.
- Web: if a screen's code cannot load after an update, the page says CareVoice was updated and offers a reload.
- Playwright end-to-end tests (`e2e/`) for the full visit flow and for cross-doctor isolation, run against the Docker Compose stack.
- `docs/architecture.md`, screenshots in `docs/screenshots`, and a full README with the quick start and demo doctors.

### Changed
- API: each seeded demo visit with a recording now names its transcript scenario explicitly, and its reason describes that visit. The seed gives Robert Hale a head-to-toe assessment (the scenario names him) and no longer seeds a report for Grant Whitaker.
- GitHub Actions: the `stack` job is now `e2e`. It runs the same smoke checks (security headers, sign-in through nginx) and then the Playwright tests against the same stack.
- API: each seeded demo recording now plays speech that matches its scenario transcript (`demo/audio/<scenario>.mp3`, synthesized with Piper), and the scenario utterance timings come from that audio, so clicking a transcript line seeks to the words it shows. The generic sample clip is removed. `scripts/demo-audio` regenerates the audio and timings.
- API: demo mode writes realistic clinical notes for the sample visits instead of pasted transcript lines.
- API: `POST /api/transcripts/{id}/swap-speakers` returns `409` once any report of the visit is signed, so the evidence a signed report cites cannot be relabelled. The web app hides "Swap speakers" on those visits.
- Docker Compose: the API is no longer published to the host; reach it through the web service at `/api`.
- API: `recordingCount` on encounters and the dashboard is now real, and the encounter `recordings` and `transcripts` lists are filled.
- API: the dashboard draft and signed counts, the patient `draftReportCount`, the encounter report counts and the encounter `reports` list now reflect real reports.
- API: rebuilt from scratch under the `com.carevoice` package with Flyway migrations, replacing the hackathon backend. The DARP, head-to-toe and summary endpoints are removed.

### Fixed
- Web: the transcript header no longer shows scrolled lines blurred through it.
- Docker Compose: nginx now forwards the original `Host` header including the port, so browser sign-in no longer fails the API's same-origin check when the app is served on a port other than 80.

### Removed
- Web: the hackathon JavaScript client (`apps/web/client`), replaced by the new app.
- Web: the unused Express sandbox server (`apps/web/server-sandbox`).

[Unreleased]: https://github.com/PlanetPuffer/carevoice/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/PlanetPuffer/carevoice/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/PlanetPuffer/carevoice/releases/tag/v1.0.0
