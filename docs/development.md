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

## Demo audio

Each demo scenario in `apps/api/src/main/resources/demo/scenarios` has its speech in
`demo/audio/<scenario>.mp3`, which `DemoSeeder` stores for the seeded visits. After
changing a scenario's text, regenerate the audio and the utterance timings with
[Piper](https://github.com/OHF-Voice/piper1-gpl):

```sh
python3 -m venv .venv-demo-audio && . .venv-demo-audio/bin/activate
pip install -r scripts/demo-audio/requirements.txt
python scripts/demo-audio/generate.py --voices /path/to/voices
```

This needs Python 3.12. `--voices` is a folder holding the `.onnx` and `.onnx.json`
files of `en_US-joe-medium` and `en_US-kristin-medium`, downloaded from
[rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US)
under `joe/medium/` and `kristin/medium/` (both permit redistribution; see the README). The script prints a table of the segment times.
Only `start` and `end` change in the scenario files; the notes cite lines by index.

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

### GitHub Pages preview

```sh
npm run build:pages      # apps/web/dist-pages
cd ../../e2e && npm run test:preview
```

The preview's fixtures in `src/preview/fixtures` come from the demo seed. After
changing the seed, demo scenarios or anything the API returns for them,
regenerate them and commit the result. The export adds a capture account and
visits, so give it a fresh demo-mode stack of its own and remove it afterwards:

```sh
APP_PORT=8090 docker compose -p carevoice-fixtures up -d --build --wait
APP_PORT=8090 node scripts/preview-fixtures/export.mjs   # or set CAREVOICE_URL
docker compose -p carevoice-fixtures down -v
```

The UI is React, TypeScript, Tailwind and a few shadcn/ui components in
`src/components/ui`. Colours, radius and fonts are CSS variables in
`src/styles/index.css`. Pages live under `src/features`, one folder per area,
and talk to the API through `api()` in `src/lib/api.ts`.
