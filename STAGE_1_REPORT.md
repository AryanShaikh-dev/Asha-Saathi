# Stage 1 Report: Voice Core

## Summary

Built the Stage 1 end-to-end voice-core stack for **Asha Saathi**: a Next.js 14 (App Router, strict TypeScript, Tailwind CSS) web app (`web/`), a FastAPI speech-to-text service (`stt/`) powered by `faster-whisper==1.2.1` (`small`, `int8`, CPU, Silero VAD), and PostgreSQL 16 (`db`) managed via Prisma, all orchestrated with Docker Compose. Workers can speak a home-visit summary (or use Demo Mode without a microphone), review the extracted structured fields with spoken + visual read-back, confirm by voice or tap, and persist the record to PostgreSQL.

## Checklist

| # | Completion Item | Status | Evidence |
|---|---|---|---|
| 1 | `docker compose up --build` makes `db`, `stt`, and `web` healthy within 5 minutes | PASS | `docker compose up -d --build --wait` exited 0; `docker compose ps` showed `wisprflowhack-db-1`, `wisprflowhack-stt-1`, and `wisprflowhack-web-1` all `Up (healthy)` |
| 2 | `GET http://localhost:9000/health` returns status `ok` and `model_loaded` `true` | PASS | `curl -s http://localhost:9000/health` returned `{"status":"ok","service":"stt","model_loaded":true,"model":"small"}` |
| 3 | `npm run verify` exits 0 (`lint`, `typecheck`, `test:unit`, `test:integration`) | PASS | `cd web && npm run verify` exited 0 (0 ESLint warnings/errors, `tsc --noEmit` clean, 49/49 unit tests, 12/12 integration tests) |
| 4 | `pytest` in `stt` passes with at least 80% coverage | PASS | `docker compose run --rm -e STT_SKIP_MODEL_LOAD=1 stt pytest -v --cov=app --cov-report=term-missing` — 12/12 passed, 91% total coverage (`app/engine.py` 89%, `app/main.py` 92%) |
| 5 | Coverage for `web/src/lib` >= 85%, overall >= 80% | PASS | `npm run test:coverage` — overall 85.47% stmts/lines; `src/lib` 92.99% (`src/lib/voice` 78.07%) |
| 6 | Fixture `sample_visit_mr.wav` E2E flow (`IT-STT-01`, `E2E-16`) | PARTIAL | Unit/integration/component tests cover `/api/stt`, `/api/extract`, `/api/records`, and `VoiceAssistant` flow; real recorded `tests/fixtures/audio/sample_visit_mr.wav` and Playwright browser `E2E-16` are not yet added |
| 7 | Demo mode completes the same flow with no microphone | PASS | `web/tests/unit/voiceAssistant.test.tsx` tests all 3 `DEMO_UTTERANCES` (`normal`, `mixed`, `noisy`) reaching read-back and saving without `/api/stt` |
| 8 | No audio persisted: `stt` temp directory empty after requests; no table holds audio | PASS | `PT-09` asserts `STT_TEMP_DIR` is empty after every request (including error paths); `web/prisma/schema.prisma` (`visit_records`) has no audio column |
| 9 | Every key in `prompts.ts` exists in `mr`, `hi`, and `en` | PASS | `UT-PROMPT-01` and `UT-PROMPT-03` pass for all keys in `web/src/lib/prompts.ts` |
| 10 | No skipped tests, no TODO markers, no console errors | PASS | Search across `web/src`, `web/tests`, `stt/app`, `stt/tests` found 0 `TODO`/`FIXME`/`.skip`; all 61 Vitest + 12 pytest tests run unskipped |
| 11 | `STAGE_1_REPORT.md` exists with PASS and evidence | PASS | This file (`STAGE_1_REPORT.md`) |

## Test Results

- **Web Unit (`npm run test:unit`)**: 8 files, **49/49 passed** (`smoke`, `useRecorder`, `prompts` `UT-PROMPT-01..04`, `normalize` `UT-NORM-01..12`, `extract` `UT-EXT-01..13`, `intent` `UT-INT-01..06`, `validation` `UT-VALID-01..03`, `voiceAssistant`).
- **Web Integration (`npm run test:integration`)**: 3 files, **12/12 passed** (`IT-API-01..04`, `IT-API-08..12`, `IT-API-15`, `IT-DB-01..02` against live PostgreSQL).
- **Web Coverage (`npm run test:coverage`)**: **85.47% overall**, **92.99% `src/lib`**, **100% `src/data`**.
- **STT Service (`pytest`)**: **12/12 passed** (`PT-01..09`, `PT-12`, confidence & ffmpeg unit tests), **91% coverage**.
- **Build & Static Checks**: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run build` all exited 0.

## Measurements

- **Container health**: `db`, `stt` (`small`, `int8`), and `web` all healthy after `docker compose up -d --build --wait`.
- **Health endpoints**:
  - `GET http://localhost:9000/health` -> `200` (`model_loaded: true`, `model: "small"`)
  - `GET http://localhost:3000/api/health` -> `200` (`{"status":"ok","web":"ok","db":"ok","stt":"ok","llm":"disabled"}`)

## Known Limits

- Real recorded audio fixture `tests/fixtures/audio/sample_visit_mr.wav` and Playwright browser automation (`E2E-16`) are not yet present in `web/tests/fixtures/audio/` (mocked `MediaRecorder`/`fetch` and `FakeWhisperModel` were used in unit/integration tests).
- Stage 2 features (XState v5 conversation state machine, missing-field follow-up questions, WebSocket streaming, fuzzy matching, LLM extraction) are intentionally deferred to Stage 2 per `RULES.md`.

## Deviations

1. **STT Engine (`faster-whisper==1.2.1` instead of `whisperflow`)**: After inspecting `dimastatz/whisper-flow`, it wraps PyTorch `openai-whisper` without CTranslate2 `int8` quantization or built-in Silero VAD. Per `PRD.md` ("If it does not fit, fall back to faster-whisper with chunked windows behind the same `SttProvider` interface"), `stt/app/engine.py` uses `faster-whisper==1.2.1` with `compute_type="int8"`, `vad_filter=True`, and `condition_on_previous_text=False`.
2. **Host Postgres Port (`5433:5432`)**: Host port `5432` was already occupied by a local Windows PostgreSQL instance, so `docker-compose.yml` maps `db` to `5433:5432` on the host while keeping internal Docker network `db:5432` unchanged.

## Next Stage Readiness

**Ready for human review** before starting Stage 2 (`T2.1`). Live app is running at `http://localhost:3000` for manual verification in Chrome.
