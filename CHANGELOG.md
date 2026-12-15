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

### Changed
- API: rebuilt from scratch under the `com.carevoice` package with Flyway migrations, replacing the hackathon backend. The DARP, head-to-toe and summary endpoints are removed.
