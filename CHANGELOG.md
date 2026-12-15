# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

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
- API: demo seed adds one signed and one or two draft reports per demo doctor.

### Changed
- API: the dashboard draft and signed counts, the patient `draftReportCount`, the encounter report counts and the encounter `reports` list now reflect real reports.
- API: rebuilt from scratch under the `com.carevoice` package with Flyway migrations, replacing the hackathon backend. The DARP, head-to-toe and summary endpoints are removed.

### Removed
- Web: the unused Express sandbox server (`apps/web/server-sandbox`).
