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
  "draftCount": 0,
  "signedThisWeek": 0,
  "recentEncounters": [
    { "id": 7, "reason": "Cough and wheezing", "startedAt": "2026-03-02T15:30:00Z",
      "recordingCount": 0, "reportCount": 0, "signedReportCount": 0,
      "patientId": 3, "patientName": "Maria Santos" }
  ],
  "drafts": []
}
```

`recentEncounters` holds the five latest. The draft and signed figures stay at
zero until reports exist.

## Patients

A patient is `{ id, name, dateOfBirth, sex, healthNumber, allergies, notes }`
where `sex` is `FEMALE`, `MALE` or `OTHER`. Health numbers are unique per
doctor.

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/patients?query=` | Summaries sorted by name. `query` matches name or health number, case-insensitive. Each item adds `lastEncounterAt`, `encounterCount` and `draftReportCount`. |
| `POST` | `/api/patients` | `name`, `dateOfBirth` (in the past), `sex` and `healthNumber` are required; `allergies` and `notes` are optional. `201` with the patient. `409` on a duplicate health number. |
| `GET` | `/api/patients/{id}` | The patient plus `encounters`, newest first. |
| `PATCH` | `/api/patients/{id}` | Any subset of the create fields. Returns the patient. `409` if the new health number is taken. |

## Encounters

| Method | Path | Notes |
|---|---|---|
| `POST` | `/api/patients/{id}/encounters` | `{ "reason", "startedAt"? }`; `startedAt` defaults to now. `201` with `{ id, reason, startedAt, recordingCount, reportCount, signedReportCount }`. |
| `GET` | `/api/encounters/{id}` | `{ id, patientId, patientName, reason, startedAt, recordings, transcripts, reports }`. The three lists are empty until those features land. |

## Health

`GET /actuator/health` is public and returns `{"status":"UP"}`.
