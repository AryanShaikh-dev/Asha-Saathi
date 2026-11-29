# Asha Saathi

A free, local, voice-first visit-reporting assistant for ASHA and Anganwadi frontline health workers in India. Workers speak a home-visit summary in Marathi, Hindi, English, or mixed speech; the app extracts structured fields, asks one follow-up question at a time for missing required fields, reads the full record back, and saves to PostgreSQL only after explicit confirmation.

> **Synthetic Data Only:** Never enter or store real patient data. No audio is persisted.

## Architecture & Tech Stack

| Component | Stack | Purpose |
|---|---|---|
| `web` | Next.js 14 (App Router), React 18, TypeScript (strict), Tailwind CSS, XState v5, Zod, Prisma | UI, voice state machine, API routes (`/api/stt`, `/api/extract`, `/api/records`, `/api/health`) |
| `stt` | FastAPI, `faster-whisper==1.2.1` (`small`, `int8`, CPU, Silero VAD), `ffmpeg` | HTTP `/transcribe`, WebSocket `/ws` streaming, `/health` |
| `db` | PostgreSQL 16 (`postgres:16-alpine`) | Persistent `visit_records` table |
| `ollama` (optional) | Ollama (`llm` Compose profile) | Optional local LLM extraction with rule-based fallback |

## Prerequisites

- **Docker** & **Docker Compose** (v2+)
- **Node.js 20+** and **npm** (only needed for running local `web/` scripts and Prisma CLI)

## Quick Start (Docker Compose)

1. **Clone the repository**
   ```bash
   git clone https://github.com/AryanShaikh-dev/Asha-Saathi.git
   cd Asha-Saathi
   ```

2. **Create `.env` from `.env.example`**
   ```bash
   cp .env.example .env
   ```

3. **Build and start the stack**
   ```bash
   docker compose up -d --build --wait
   ```
   > First-run startup downloads the Whisper `small` model into the `modelcache` volume; subsequent restarts are fast.

4. **Apply database migrations** (on a fresh database)
   ```bash
   DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npx --prefix web prisma migrate deploy
   ```
   > Host port `5433` maps to container port `5432` in `docker-compose.yml` to avoid conflicts with any local PostgreSQL on `5432`. Inside Docker, `web` connects to `db:5432`.

5. **Open the app**
   - Web UI: [http://localhost:3000](http://localhost:3000)
   - Web Health: [http://localhost:3000/api/health](http://localhost:3000/api/health)
   - STT Health: [http://localhost:9000/health](http://localhost:9000/health)

   *(Note: Browser microphone access on non-localhost devices such as an Android phone requires HTTPS via a tunnel or local certificates.)*

## Optional: Enable Local LLM Extraction (Ollama)

```bash
docker compose --profile llm up -d --build
```
Set `LLM_ENABLED=true` in `.env` and restart `web`. If Ollama is disabled, unreachable, or times out (8 s), `/api/extract` automatically falls back to deterministic rule-based extraction.

## Running Tests & Verification

### Web (`web/`)
```bash
cd web
npm ci
npx prisma generate

# Lint, TypeScript check, unit tests, and integration tests (requires db running on 5433)
DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npm run verify

# Coverage report
DATABASE_URL="postgresql://asha:asha@localhost:5433/asha" npm run test:coverage

# Production build
npm run build
```

### Speech Service (`stt/`)
```bash
docker compose run --rm -e STT_SKIP_MODEL_LOAD=1 stt pytest -v --cov=app --cov-report=term-missing
```

### Stage Verification Scripts
```bash
./scripts/verify-stage1.sh
./scripts/verify-stage2.sh
```

## Documentation

- [PRD.md](PRD.md) — Product requirements & voice interaction specification
- [RULES.md](RULES.md) — Engineering, privacy, security, and stage-gate rules
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — Staged build plan (Stages 1–3)
- [TEST_PLAN.md](TEST_PLAN.md) — Unit, integration, speech, E2E, and non-functional test specs
- [STAGE_1_REPORT.md](STAGE_1_REPORT.md) — Stage 1 completion report
- [STAGE_2_REPORT.md](STAGE_2_REPORT.md) — Stage 2 completion report
