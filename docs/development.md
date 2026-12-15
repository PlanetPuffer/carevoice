# Development

## Whole stack

```sh
cp .env.example .env
docker compose up --build
```

Open <http://localhost:8080> (or `APP_PORT`). nginx serves the web app and
proxies `/api` to the API; MySQL and the API are not published to the host.
With `CAREVOICE_SEED_DEMO=true` you can sign in as one of the demo doctors
(`dr.a@carevoice.dev`, `dr.b@carevoice.dev` or `dr.c@carevoice.dev`, password
`carevoice-demo`). Without API keys, transcription and report filling run in
demo mode.

## API

Java 21 and a MySQL 8 database. The API reads the repository's `.env`, so set
the `MYSQL_*` values to match your database, then:

```sh
cd apps/api
./mvnw spring-boot:run   # http://localhost:8080
./mvnw verify            # tests run on an in-memory H2 database
```

## Web

Node 22. The dev server proxies `/api` to `http://localhost:8080`; point it
elsewhere with `API_URL`.

```sh
cd apps/web
npm ci
npm run dev              # http://localhost:5173
API_URL=http://localhost:8091 npm run dev
```

Before pushing:

```sh
npm run lint
npm run typecheck
npm test -- --run
npm run build
```

The UI is React, TypeScript, Tailwind and a few shadcn/ui components in
`src/components/ui`. Colours, radius and fonts are CSS variables in
`src/styles/index.css`. Pages live under `src/features`, one folder per area,
and talk to the API through `api()` in `src/lib/api.ts`.
