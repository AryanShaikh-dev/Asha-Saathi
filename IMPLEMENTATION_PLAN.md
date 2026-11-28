# Asha Saathi: Implementation Plan

Build plan in three stages. Each stage has its own tech stack, tasks, how-to guidance, do's and don'ts, test cases and a **definition of stage completion**. The AI agent must prove every item of that definition with evidence before it starts the next stage.

Related files: `PRD.md` (requirements), `TEST_PLAN.md` (test definitions), `RULES.md` (rules and stage gates), `README.md`.

## 0. Overview

| Stage | Theme | Outcome |
|---|---|---|
| 1 | Voice core | Speak, transcribe, extract, confirm and save a record with the whole stack running in docker compose |
| 2 | Conversation and reliability | Full dialogue engine, streaming speech, noise, accent and mixed-language handling, LLM extraction with fallback |
| 3 | Records, query, offline and hardening | Saved list, CSV, voice queries, offline queue, accessibility, security, end-to-end tests |

### Repository layout

```
asha-saathi/
  docker-compose.yml
  .env.example
  README.md
  RULES.md
  web/                      Next.js app
    src/app/                pages and api routes
    src/components/         MicButton, TranscriptView, QuestionCard, ReadBackCard, RecordList, FallbackPicker
    src/machine/            visitMachine.ts
    src/lib/                voice, extract, normalize, intent, fuzzy, language, prompts, csv, query, offline
    src/data/               dictionaries.ts, demoUtterances.ts
    prisma/schema.prisma
    tests/                  unit, integration, e2e, fixtures
  stt/                      FastAPI speech service
    app/main.py, app/engine.py
    tests/
  scripts/                  verify-stage1.sh, verify-stage2.sh, verify-stage3.sh
```

### Global tech stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend and API | Next.js 14 (App Router), React 18, TypeScript (strict), Tailwind CSS | Required framework; one codebase for UI and API routes |
| Speech-to-text | WhisperFlow on OpenAI Whisper (model small, int8, CPU), FastAPI | Required; free; supports Marathi and Hindi; streaming |
| Audio capture | MediaRecorder (Stage 1), AudioWorklet PCM streaming (Stage 2), @ricky0123/vad-web for silence detection | Works in Chrome and Edge on Android |
| Text-to-speech | Browser speechSynthesis behind a TtsProvider interface | Free; works offline when voices are installed |
| State machine | XState v5 | Explicit, testable conversation states |
| Validation | Zod | One schema shared by client, API and LLM output checks |
| Database | PostgreSQL 16 with Prisma | Reliable, free, typed |
| Fuzzy matching | fastest-levenshtein plus transliteration map | Accent and spelling tolerance |
| LLM (optional) | Ollama with qwen2.5:7b-instruct (or qwen2.5:3b on low RAM) | Free local extraction; rules are the fallback |
| Offline | Dexie (IndexedDB), Serwist service worker (PWA) | Queue and sync |
| Testing | Vitest, React Testing Library, Playwright, @axe-core/playwright, pytest | Unit, integration, end-to-end, accessibility |
| Logging | pino with a scrubber | No names or transcripts in logs |
| Packaging | Docker and Docker Compose | One-command run |

### Environment variables (.env.example)

| Variable | Default | Meaning |
|---|---|---|
| DATABASE_URL | postgresql://asha:asha@db:5432/asha | Postgres connection |
| STT_URL | http://stt:9000 | Internal speech service URL |
| NEXT_PUBLIC_STT_WS_URL | ws://localhost:9000/ws | Browser WebSocket to the speech service |
| WHISPER_MODEL | small | tiny, base, small or medium |
| WHISPER_DEVICE | cpu | cpu or cuda |
| WHISPER_COMPUTE_TYPE | int8 | Quantization |
| MAX_AUDIO_MB | 10 | Upload limit |
| MAX_AUDIO_SECONDS | 60 | Duration limit |
| CONFIDENCE_THRESHOLD | 0.6 | Below this, ask the worker to repeat |
| SILENCE_END_MS | 2000 | End of speech |
| NO_SPEECH_MS | 6000 | No-speech reprompt |
| LLM_ENABLED | false | Turn on Ollama extraction |
| OLLAMA_URL | http://ollama:11434 | LLM endpoint |
| OLLAMA_MODEL | qwen2.5:7b-instruct | Model name |
| RATE_LIMIT_PER_MIN | 30 | API rate limit |

### Stage verification protocol (applies to every stage)

1. Run the stage script (`scripts/verify-stageN.sh`). It must exit with code 0.
2. Walk through the stage's completion checklist one item at a time. For each item record PASS or FAIL and the evidence (command output, test name, screenshot path).
3. If any item fails, fix it, re-run the script and re-check the whole list. Do not skip, weaken or delete a test to make it pass.
4. Write `STAGE_N_REPORT.md` containing the checklist, evidence and any known limits.
5. Stop and wait for human review. Do not start the next stage on your own.

---

## Stage 1: Voice Core

### Goal

The worker taps the mic, speaks a visit summary, hears a spoken read-back, says yes, and the record is saved to the database. The entire stack (web, speech service, database) runs with one docker compose command.

### Tech stack for this stage

Next.js 14, TypeScript strict, Tailwind, Prisma and PostgreSQL 16, Zod, Vitest and React Testing Library, FastAPI with WhisperFlow and Whisper small (int8, CPU), pytest, ffmpeg, MediaRecorder, speechSynthesis, Docker Compose.

### What to build and how

| Task | What to build | How to build it | Done when |
|---|---|---|---|
| T1.1 Scaffold and tooling | Next.js project with strict TypeScript, Tailwind, ESLint, Prettier, Vitest, folder layout, npm scripts (dev, build, lint, typecheck, test:unit, test:integration, verify) | Use create-next-app; set strict true; verify = lint, typecheck, test:unit, test:integration | `npm run verify` and `npm run build` both pass |
| T1.2 Docker Compose and environment | docker-compose.yml with db, stt, web (and optional ollama profile); Dockerfiles; .env.example; healthchecks | Multi-stage Node 20 alpine image with Next standalone output; python:3.11-slim plus ffmpeg and curl for stt; named volumes for database and model cache | `docker compose up --build` makes all three services healthy |
| T1.3 Speech service | FastAPI app with GET /health and POST /transcribe (multipart audio, optional language hint) returning text, language, confidence, durationMs, segments | Load the model once at startup in engine.py; convert input to 16 kHz mono with ffmpeg; enable VAD filtering and set condition_on_previous_text to false to cut hallucinations; confidence = exp(mean avg_logprob), reduced by no_speech_prob; enforce 10 MB and 60 s limits; delete temp files in a finally block | PT-01 to PT-09 pass |
| T1.4 SttProvider and /api/stt | TypeScript SttProvider interface, WhisperHttpProvider, and a proxy route | Validate size and MIME type; forward with a 15 s timeout; map failures to error codes STT_UNAVAILABLE, AUDIO_TOO_LARGE, BAD_AUDIO | IT-API-01 to IT-API-03 pass |
| T1.5 Recorder hook | useRecorder with permission handling, push-to-talk toggle, 60 s cap | MediaRecorder with audio/webm;codecs=opus (fall back to mp4); stop all tracks on stop and unmount; typed errors PERMISSION_DENIED and UNSUPPORTED | Hook unit-tested with a mocked MediaRecorder |
| T1.6 Spoken output and prompts | useSpeech hook, prompts.ts, Replay | Pick voices in the order mr-IN, hi-IN, en; every string in mr, hi and en with named placeholders; always render the spoken text; store last prompt for Replay | UT-PROMPT tests pass |
| T1.7 Dictionaries and normalization | dictionaries.ts and normalize.ts | Vaccines, visit types, danger signs, weekdays and number words in mr, hi and en; functions for Devanagari digits, age in months, relative dates and weekday to next date; every date function takes a reference date so it is testable | UT-NORM-01 to UT-NORM-12 pass |
| T1.8 Rule-based extractor and basic intent | extractFields(transcript, options) and intent.ts (YES, NO, UNKNOWN) | Pure functions with no I/O; per-field confidence; negation handling for danger signs; return warnings array | UT-EXT and UT-INT (Stage 1 set) pass |
| T1.9 Database and records API | Prisma schema from the PRD, migration, recordsRepo, POST, GET and DELETE routes | Zod validation on every route; unique clientId makes POST idempotent; return typed error bodies | IT-API-08 to IT-API-12 and IT-DB tests pass |
| T1.10 Basic voice UI | Home screen with a mic button of at least 56 px, transcript view, fields card, Yes and No buttons, minimal saved list, synthetic-data banner | Flow: speak greeting, record, transcribe, extract, show card, speak summary, record the yes or no answer, save. Every prompt is also shown as text. Errors are spoken and shown | E2E-16 passes |
| T1.11 Demo mode | Toggle that feeds sample transcripts without a mic | demoUtterances.ts holds normal, mixed-language and noisy samples; skip STT and call the same extract and save path | E2E-14 passes |
| T1.12 Tests and verify script | All Stage 1 tests, coverage thresholds, scripts/verify-stage1.sh | Script boots compose, waits for health, runs web and stt tests, prints a summary | Script exits 0 |

### docker-compose.yml

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: asha
      POSTGRES_PASSWORD: asha
      POSTGRES_DB: asha
    volumes:
      - dbdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U asha']
      interval: 5s
      retries: 10
  stt:
    build: ./stt
    environment:
      WHISPER_MODEL: ${WHISPER_MODEL:-small}
      WHISPER_DEVICE: ${WHISPER_DEVICE:-cpu}
      WHISPER_COMPUTE_TYPE: ${WHISPER_COMPUTE_TYPE:-int8}
    volumes:
      - modelcache:/root/.cache
    ports:
      - '9000:9000'
    healthcheck:
      test: ['CMD', 'curl', '-f', 'http://localhost:9000/health']
      interval: 15s
      start_period: 180s
      retries: 20
  web:
    build: ./web
    env_file: .env
    ports:
      - '3000:3000'
    depends_on:
      db:
        condition: service_healthy
      stt:
        condition: service_healthy
  ollama:
    image: ollama/ollama:latest
    profiles: ['llm']
    volumes:
      - ollama:/root/.ollama
    ports:
      - '11434:11434'
volumes:
  dbdata:
  modelcache:
  ollama:
```

### Do's and don'ts (Stage 1)

**Do**

- Keep extraction, normalization and intent as pure, typed functions.
- Put every user-facing string in prompts.ts for mr, hi and en.
- Pass a reference date into every date function.
- Delete temporary audio files in a finally block.
- Mirror every spoken prompt as large on-screen text.
- Keep STT behind the SttProvider interface.
- Read the WhisperFlow README before writing the speech service, and record the version you used.

**Don't**

- Don't save a record without an explicit yes (spoken or tapped).
- Don't store audio anywhere, including logs.
- Don't put the LLM or any secret in client code.
- Don't hardcode strings in components.
- Don't use `any`, or disable lint rules to pass.
- Don't add dependencies that are not listed without asking.
- Don't start Stage 2 features (state machine, streaming, LLM).

### Test cases for Stage 1

Full definitions are in `TEST_PLAN.md`.

| Area | Test IDs |
|---|---|
| Normalization | UT-NORM-01 to UT-NORM-12 |
| Rule extractor | UT-EXT-01 to UT-EXT-13 |
| Basic intent | UT-INT-01 to UT-INT-06 |
| Prompts | UT-PROMPT-01 to UT-PROMPT-04 |
| Validation | UT-VALID-01 to UT-VALID-03 |
| Speech service | PT-01 to PT-09 |
| API | IT-API-01 to IT-API-04, IT-API-08 to IT-API-12, IT-API-15 |
| Database | IT-DB-01, IT-DB-02 |
| Real speech service | IT-STT-01 |
| Compose smoke | IT-FLOW-05 |
| End to end | E2E-14, E2E-16 |

### Definition of Stage 1 completion

Stage 1 is complete only when **all** of these are true. The agent must check each one and record evidence in `STAGE_1_REPORT.md`.

- [ ] From a clean checkout, `docker compose up --build` makes db, stt and web healthy within 5 minutes (plus first-run model download time).
- [ ] `GET http://localhost:9000/health` returns status ok and model loaded true.
- [ ] `npm run verify` exits 0 (lint, typecheck, unit and integration tests).
- [ ] `pytest` in stt passes with at least 80 percent coverage.
- [ ] Coverage for web/src/lib is at least 85 percent, overall at least 80 percent.
- [ ] With fixture audio sample_visit_mr.wav, the app shows the transcript and the fields name, visit type, child age and next visit date, speaks the summary, accepts a spoken yes, and the row exists in PostgreSQL (verified with a psql query).
- [ ] Demo mode completes the same flow with no microphone.
- [ ] No audio is persisted: the stt temp directory is empty after requests and no table holds audio.
- [ ] Every key in prompts.ts exists in mr, hi and en.
- [ ] There are no skipped tests, no TODO markers in committed code, and no console errors in the end-to-end run.
- [ ] `STAGE_1_REPORT.md` exists with PASS and evidence for every item above.

If any box cannot be checked, Stage 1 is **not** complete. Fix the cause and re-run the whole checklist.

---

## Stage 2: Conversation and Reliability

### Goal

Turn the Stage 1 pipeline into a real spoken conversation: ask only for missing fields, read back, accept spoken corrections, and stay usable when speech is noisy, accented, mixed-language, silent or misheard. Add streaming transcription and optional LLM extraction.

### Tech stack for this stage (adds to Stage 1)

XState v5 (conversation state machine), @ricky0123/vad-web (client-side voice activity detection), AudioWorklet (PCM streaming), WhisperFlow WebSocket endpoint in the stt service, fastest-levenshtein (fuzzy matching), Ollama with qwen2.5 (optional docker compose profile llm), Zod for validating LLM output.

### What to build and how

| Task | What to build | How to build it | Done when |
|---|---|---|---|
| T2.1 Conversation state machine | visitMachine.ts with states IDLE, GREETING, LISTENING, TRANSCRIBING, EXTRACTING, ASKING_MISSING, CONFIRMING_NAME, CONFIRMING, SAVING, SAVED, RETRY, MANUAL_FALLBACK, ERROR | Context holds draft, language, retryCount, silenceCount, lastPrompt. The machine is pure: it emits effects (speak, startRecording, callExtract, saveRecord) and the UI executes them. A guard allows saving only from CONFIRMING after an explicit YES | UT-SM-01 to UT-SM-18 pass |
| T2.2 Missing-field planner | requiredFields(draft) and nextMissing(draft) | Order: beneficiaryName, visitType, nextVisitDate, then vaccineDue only when visitType is vaccination_followup | Planner unit tests pass |
| T2.3 Intent v2 and correction parser | CORRECTION (field and value), CORRECTION_REQUEST, REPEAT, CANCEL on top of YES, NO, UNKNOWN | Lexicons in mr, hi, en; pattern "X nahi Y" means value Y; field keywords such as naam, tarikh, date, lasa; contradictions return UNKNOWN | UT-INT-07 to UT-INT-14 pass |
| T2.4 Read-back and confirmation | buildReadBack(record, language) and confirm flow | Speak the record in the reply language; dates are spoken as weekday and date; a correction changes only the named field and then reads back again | UT-SM and E2E-02 pass |
| T2.5 Fuzzy matching | fuzzy.ts with transliteration | Lowercase, strip diacritics, map Devanagari to Latin, similarity = 1 minus distance divided by longest length. At least 0.85 accept, 0.6 to 0.85 ask to confirm, below 0.6 reject. Apply to vaccines, visit types and weekdays. Names are open-set, so confirm a name when its segment confidence is below 0.85 or it is close to an existing saved name | UT-FUZZ-01 to UT-FUZZ-08 pass |
| T2.6 Confidence and noise handling | isLowConfidence(result), retry logic, FallbackPicker UI | Low if confidence is below CONFIDENCE_THRESHOLD or fewer than 3 words. Two retries with the retry prompt, then MANUAL_FALLBACK with large icon buttons: visit type (3), vaccine (BCG, OPV, Pentavalent, MR, Other), date (Today, Tomorrow, weekdays), Yes and No, and a large text field for the name | UT-CONF tests and E2E-03 pass |
| T2.7 Silence handling | Client VAD with end-of-speech and no-speech timers | vad-web; stop after SILENCE_END_MS; if no speech for NO_SPEECH_MS reprompt once, then fall back | E2E-04 passes |
| T2.8 Streaming speech | WebSocket /ws on stt using WhisperFlow; client streaming hook | AudioWorklet downsamples to 16 kHz mono PCM16 and sends about 100 ms frames (confirm the exact payload format in the WhisperFlow README); show partial text live and use the final text for extraction; if the socket fails, reconnect once, then fall back to the Stage 1 HTTP path | PT-10 and E2E-01 pass |
| T2.9 Language handling | detectLanguage, replyLanguage, LanguageToggle | Use script ratio (Devanagari against Latin) plus Whisper's detected language; send a language hint to Whisper only when the toggle is set explicitly; reply in the majority language of the last utterance; ties use the toggle | UT-LANG-01 to UT-LANG-06 and E2E-05, E2E-09 pass |
| T2.10 LLM extraction with fallback | /api/extract picks the LLM when LLM_ENABLED is true and healthy | Prompt demands JSON only, unknown fields null, no guessing; validate with Zod; 8 s timeout; on any failure use rules. Merge policy: the LLM may only fill empty fields; if both disagree, prefer the value that appears in the transcript after normalization, else the rule value, and add a disagreement warning. Return source (llm or rules) | IT-API-05 to IT-API-07 and UT-VALID-04 pass |
| T2.11 Danger signs | Negation-aware detection, referral flag, banner, spoken message | Check a window of words around each keyword for negations (nahi, nako, no, without, नाही, नको); set referralFlag and speak the referral prompt | UT-EXT-06, UT-EXT-07, E2E-06 pass |
| T2.12 Tests and verify script | All Stage 2 tests, scripts/verify-stage2.sh | Script runs the full Stage 1 suite as regression, then Stage 2 suites, including the compose profile with a mocked LLM | Script exits 0 |

### Do's and don'ts (Stage 2)

**Do**

- Keep the machine free of side effects; test every transition and every guard.
- Use fixtures with real recorded speech for accent and noise tests, and label synthetic fixtures as such.
- Always provide the tap fallback so a worker is never stuck.
- Read dates back as weekday plus date, not as digits only.
- Log events (state, error code, latency) without names or transcripts.
- Make the app fully functional with LLM_ENABLED set to false.

**Don't**

- Don't let the LLM write directly to the database or override validated fields.
- Don't treat kal or parso as past or future without context: in next-visit context they are future.
- Don't accept a name below the confidence threshold without confirming it.
- Don't loop retries forever: two retries, then fallback.
- Don't reduce VAD or confidence thresholds just to make a test pass.
- Don't break any Stage 1 test.

### Test cases for Stage 2

| Area | Test IDs |
|---|---|
| Intent v2 | UT-INT-07 to UT-INT-14 |
| Fuzzy matching | UT-FUZZ-01 to UT-FUZZ-08 |
| Confidence | UT-CONF-01 to UT-CONF-05 |
| Language | UT-LANG-01 to UT-LANG-06 |
| State machine | UT-SM-01 to UT-SM-18 |
| LLM output validation | UT-VALID-04 |
| Speech service | PT-10 to PT-12 |
| Extraction API with LLM | IT-API-05 to IT-API-07 |
| Real speech fixtures | IT-STT-02, IT-STT-03 |
| Flows | IT-FLOW-01 to IT-FLOW-03 |
| End to end | E2E-01 to E2E-09 |
| Regression | Every Stage 1 test |

### Definition of Stage 2 completion

Stage 2 is complete only when **all** of these are true. Record evidence in `STAGE_2_REPORT.md`.

- [ ] All Stage 1 completion items are still true (the Stage 1 script passes unchanged).
- [ ] `scripts/verify-stage2.sh` exits 0.
- [ ] The state machine has 100 percent transition coverage and every guard is tested, including the guard that blocks saving without confirmation.
- [ ] The sample utterance leads to exactly one follow-up question (vaccine), one read-back and one saved record, verified by E2E-01 with fixture audio.
- [ ] A spoken correction ("Tuesday nahi Wednesday") changes only nextVisitDate (E2E-02).
- [ ] Noisy audio twice, or silence, ends in the tap fallback and the record can still be completed and saved (E2E-03, E2E-04).
- [ ] Mixed Marathi, Hindi and English input is extracted correctly and the reply language matches the majority language (E2E-05).
- [ ] A danger-sign phrase sets the referral flag and speaks the referral message, and a negated phrase does not (E2E-06, UT-EXT-07).
- [ ] Streaming transcription shows partial text live, and the HTTP fallback works when the WebSocket is blocked.
- [ ] With LLM_ENABLED true and Ollama mocked, merge rules hold; with the LLM off, invalid or timed out, rules are used and the flow still completes.
- [ ] Mic permission denied and unsupported-browser messages are spoken or shown, with Demo mode still usable (E2E-07, E2E-08).
- [ ] Coverage for src/lib and src/machine is at least 90 percent.
- [ ] No skipped tests, no TODO markers, no console errors in end-to-end runs.
- [ ] `STAGE_2_REPORT.md` lists PASS and evidence for every item above.

If any box cannot be checked, Stage 2 is **not** complete.

---

## Stage 3: Records, Query, Offline and Hardening

### Goal

Make the product usable and trustworthy: a voice-navigable record list, CSV export, spoken questions about saved records, offline capture with sync, accessibility, security, privacy, performance measurement and a full end-to-end test suite.

### Tech stack for this stage (adds to Stages 1 and 2)

Dexie (IndexedDB), Serwist (service worker and PWA manifest), Playwright with Chromium fake audio devices, @axe-core/playwright, pino with redaction, an in-memory rate limiter, Next.js security headers, an optional Lighthouse CI run.

### What to build and how

| Task | What to build | How to build it | Done when |
|---|---|---|---|
| T3.1 Saved list and detail | /records page with large cards, detail view, delete | Newest first, 20 per page; voice commands such as first record, next, delete; delete always needs a spoken or tapped confirmation | E2E-11, IT-API-11, IT-API-12 pass |
| T3.2 CSV export | csv.ts, GET /api/records/export, download button and voice command | UTF-8 with BOM so Devanagari opens correctly in spreadsheets; fixed column order; escape commas, quotes and newlines; join danger signs with semicolons; guard against spreadsheet formulas | UT-CSV-01 to UT-CSV-06 and E2E-11 pass |
| T3.3 Voice query engine | lib/query.ts and POST /api/query | Deterministic intents: COUNT_VISITS (today, yesterday, this week, last week), NEXT_VISIT (by name), LIST_REFERRALS, LIST_DUE_VACCINES, UNKNOWN. Detect tense from words such as thi, hoti, होत्या (past) to resolve kal. Answer is spoken and shown in the reply language; handle an empty store and unknown questions politely | UT-QUERY-01 to UT-QUERY-08, IT-API-13, E2E-10 pass |
| T3.4 Offline and PWA | Manifest, service worker, Dexie queue, sync, Offline badge | Every record gets a clientId before saving; if the network or database is unreachable, store in IndexedDB; sync on the online event and at app start in FIFO order with backoff; treat a duplicate response as success; surface storage-quota errors. Honest limit: speech recognition needs the stt service, so when it is unreachable the app uses tap entry; browser speech output still works offline when voices are installed | UT-OFFLINE-01 to UT-OFFLINE-06, IT-FLOW-04, E2E-12 pass |
| T3.5 Accessibility and UX | Accessibility pass on all screens | aria-live polite on the transcript, managed focus, labels on every control, touch targets of at least 56 px, contrast of at least 4.5 to 1, text scaling to 200 percent, reduced motion, lang attribute follows the language, referral banner uses an icon and text, not colour alone | NF-01 to NF-03 pass |
| T3.6 Security and privacy | Hardening | Zod on every route; rate limit 30 requests per minute per client; headers (CSP that allows only the web origin and the stt WebSocket, X-Content-Type-Options, Referrer-Policy, Permissions-Policy allowing the microphone only for self); restrict stt CORS to the web origin; pino redaction of names and transcripts; script that greps the client bundle for secrets; npm audit | IT-API-14, NF-07, NF-08 pass |
| T3.7 Performance | Warm-up and benchmark | Run a warm-up transcription at stt start; add timeouts everywhere; scripts/bench-stt.ts measures p50 and p95 for a 10 s clip and writes the result to the report; if the target is missed, document it and recommend a smaller model | NF-04, NF-05, NF-06, NF-09 measured and reported |
| T3.8 Observability and errors | Health and error handling | /api/health returns web, db, stt and llm status; React error boundary; a spoken, friendly message for every error code; request id in logs | IT-API-15 (extended) and error-message tests pass |
| T3.9 End-to-end and accessibility suites | Full Playwright suite | Use a speak(fixture) helper that replaces getUserMedia with an AudioContext stream; spy on speechSynthesis to assert spoken prompts; axe scan on every screen | E2E-10 to E2E-15 and NF tests pass |
| T3.10 Documentation and final acceptance | Final README, RUNBOOK, STAGE_3_REPORT, FINAL_REPORT | RUNBOOK covers backup, changing the Whisper model, enabling the LLM, and phone testing over HTTPS; FINAL_REPORT has a traceability table from every FR and NFR to tests | All documents exist and the table has no gaps |

### Do's and don'ts (Stage 3)

**Do**

- Treat offline as a first-class path, and test it by actually switching the browser offline.
- Make delete and any destructive voice command require confirmation.
- Measure performance on the stated hardware and report real numbers.
- Keep logs free of names, transcripts and audio.
- Re-run the entire suite from Stage 1 through Stage 3 before finishing.

**Don't**

- Don't claim offline voice recognition: it needs the speech service.
- Don't store or export real patient data; keep the synthetic-data banner.
- Don't expose the database, Ollama or any admin port beyond localhost in the shipped compose file, except the stt port the browser needs.
- Don't skip accessibility checks because the visuals look fine.
- Don't change thresholds from the PRD without recording the reason in the report.

### Test cases for Stage 3

| Area | Test IDs |
|---|---|
| Voice query | UT-QUERY-01 to UT-QUERY-08 |
| CSV | UT-CSV-01 to UT-CSV-06 |
| Offline queue | UT-OFFLINE-01 to UT-OFFLINE-06 |
| API | IT-API-13, IT-API-14, IT-API-15 (extended) |
| Flow | IT-FLOW-04 |
| End to end | E2E-10 to E2E-13, E2E-15 |
| Non-functional | NF-01 to NF-10 |
| Regression | Every Stage 1 and Stage 2 test |

### Definition of Stage 3 completion (and of the project)

Stage 3 is complete only when **all** of these are true. Record evidence in `STAGE_3_REPORT.md`.

- [ ] All Stage 1 and Stage 2 completion items still pass (run both earlier scripts).
- [ ] `scripts/verify-stage3.sh` exits 0, covering unit, integration, end-to-end, accessibility and compose smoke tests.
- [ ] Saying "how many visits did I do yesterday" returns a correct spoken and written answer from saved data (E2E-10).
- [ ] CSV export matches the saved records, with Devanagari readable (UT-CSV, E2E-11).
- [ ] Going offline mid-session, completing a record by tap entry, and coming back online results in exactly one saved row (E2E-12, IT-FLOW-04).
- [ ] The axe scan reports zero serious or critical violations on every screen; touch targets are at least 56 px; contrast is at least 4.5 to 1.
- [ ] Security checks pass: headers present, no secrets in the client bundle, rate limit returns 429, no high-severity audit findings that have a fix.
- [ ] Privacy checks pass: no audio persisted, logs contain no names or transcripts.
- [ ] Benchmark numbers (p50 and p95 transcription latency, memory use, startup time) are recorded in the report; any missed target is explained with a mitigation.
- [ ] The traceability table in `FINAL_REPORT.md` maps every MUST requirement (FR and NFR) to at least one passing test.
- [ ] README and RUNBOOK are accurate: a fresh clone follows them and reaches a working app.
- [ ] No skipped tests, no TODO markers, no console errors.
- [ ] `STAGE_3_REPORT.md` and `FINAL_REPORT.md` list PASS and evidence for every item above.

If any box cannot be checked, Stage 3 and the project are **not** complete.
