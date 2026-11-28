# Asha Saathi: Test Plan

All unit, integration, end-to-end, non-functional and manual tests, plus a guide to running them.

Related files: `PRD.md`, `IMPLEMENTATION_PLAN.md` (which stage uses which tests), `RULES.md`, `README.md`.

## 1. Strategy

- **Test pyramid:** many fast unit tests, a solid layer of integration tests, and a focused set of end-to-end tests with real audio fixtures.
- **Pure logic first:** extraction, normalization, intent, fuzzy matching, language, query and the state machine are pure functions, so most behaviour is proven without a browser.
- **Traceability:** every MUST requirement (FR and NFR) maps to at least one test ID (see section 10).
- **Determinism:** all date logic takes a reference date. Tests use **Monday 2 March 2026** as now, so Tuesday is 2026-03-03 and the same weekday (Monday) is 2026-03-09.
- **Coverage targets:** src/lib at least 85 percent (Stage 2 onward 90 percent), state machine 100 percent of transitions and guards, stt service at least 80 percent, overall web at least 80 percent.
- **No flaky tests:** retries must not hide failures. A test that is skipped, removed or loosened to pass means the stage is not complete.

## 2. How to run the tests

| Suite | Command | Needs |
|---|---|---|
| Web unit | `npm run test:unit` | Nothing else |
| Web integration | `npm run test:integration` | Postgres from compose; HTTP mocks for stt and Ollama |
| Coverage | `npm run test:coverage` | Nothing else |
| Speech service | `docker compose run --rm stt pytest -q` | Built stt image |
| End to end | `npm run test:e2e` | `docker compose up -d` and fixtures |
| Everything for a stage | `scripts/verify-stageN.sh` | Docker |
| Lint and types | `npm run lint && npm run typecheck` | Nothing else |

## 3. Audio fixtures (tests/fixtures/audio)

| File | Content | Used for |
|---|---|---|
| sample_visit_mr.wav | The sample visit, Marathi with English words | IT-STT-01, E2E-01, E2E-16 |
| sample_visit_hi.wav | Same visit in Hindi | PT-02, IT-STT-02 |
| sample_visit_mixed.wav | Marathi, Hindi and English mixed | IT-STT-02, E2E-05 |
| answer_penta.wav | The word "Penta" | E2E-01 |
| answer_yes_mr.wav | "Barobar" | E2E-01, E2E-16 |
| answer_yes_hi.wav | "Haan" | E2E-02 |
| correction_wed.wav | "Tuesday nahi, Wednesday" | E2E-02 |
| danger_fever.wav | Visit where the baby has a fever | E2E-06 |
| danger_negated.wav | Visit where there is no fever | UT-EXT-07, E2E-06 |
| noisy_visit.wav | Sample visit with background noise at about 5 dB signal-to-noise | IT-STT-03, E2E-03 |
| garbled_two_words.wav | Two unclear words | E2E-03 |
| silence_8s.wav | Eight seconds of silence | PT-07, E2E-04 |
| query_yesterday.wav | "How many visits did I do yesterday" | E2E-10 |

**Fixture rules:** record real speakers where possible, with at least three different accents, as 16 kHz mono WAV. Synthetic (text-to-speech) fixtures are allowed for CI but must carry the suffix `_synth` and must never be used to claim accuracy. Use synthetic names only.

## 4. Unit tests

### 4.1 Normalization (UT-NORM)

| ID | Input | Expected |
|---|---|---|
| UT-NORM-01 | Devanagari digits ३ and १२ | ASCII digits 3 and 12 |
| UT-NORM-02 | teen mahine ka bachcha | childAgeMonths 3 |
| UT-NORM-03 | तीन महिने | childAgeMonths 3 |
| UT-NORM-04 | 3 months old | childAgeMonths 3 |
| UT-NORM-05 | ek saal ka | childAgeMonths 12 |
| UT-NORM-06 | kal or udya in next-visit context | 2026-03-03 |
| UT-NORM-07 | parso in next-visit context | 2026-03-04 |
| UT-NORM-08 | Tuesday | 2026-03-03 |
| UT-NORM-09 | Monday (same weekday as today) | 2026-03-09 (strictly after today) |
| UT-NORM-10 | मंगळवार and मंगलवार | 2026-03-03 for both |
| UT-NORM-11 | 15 tarikh, and 1 tarikh | 2026-03-15, and 2026-04-01 (already passed this month) |
| UT-NORM-12 | Empty, whitespace or symbols only | Empty result, no exception |

### 4.2 Rule extractor (UT-EXT)

| ID | Input | Expected |
|---|---|---|
| UT-EXT-01 | Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Vaccination ke baare mein poochha. Agli visit Tuesday ko. | name Savita, visitType vaccination_followup, childAgeMonths 3, topic mentions vaccination, nextVisitDate 2026-03-03, vaccineDue null, dangerSigns empty |
| UT-EXT-02 | Savita tai ke ghar; सविताबाईंच्या घरी; Meena ben | Names Savita, सविता (or its transliteration), Meena |
| UT-EXT-03 | garbhavati, गरोदर, pregnant, ANC checkup | visitType pregnancy_checkup |
| UT-EXT-04 | navjat, नवजात, newborn baby | visitType newborn_visit |
| UT-EXT-05 | penta, बीसीजी, OPV, measles, MR | Pentavalent, BCG, OPV, MR, MR |
| UT-EXT-06 | ताप आहे, bukhar hai, saans lene mein taklif, रक्तस्राव, bleeding ho rahi hai | fever, fever, breathing_difficulty, bleeding, bleeding; referralFlag true |
| UT-EXT-07 | ताप नाही, bukhar nahi hai, no fever | dangerSigns empty; referralFlag false |
| UT-EXT-08 | hello hello | All fields null, no exception, warning no_fields_found |
| UT-EXT-09 | Any extraction with fields | Confidence between 0 and 1 for each extracted field; none for absent fields |
| UT-EXT-10 | mergeDraft(existing, new) with null in new | Non-null existing values are never overwritten by null |
| UT-EXT-11 | bachcha 200 mahine | childAgeMonths null, warning age_out_of_range |
| UT-EXT-12 | आज Savita tai के घर गई, vaccination discuss kiya | Name Savita and topic vaccination extracted |
| UT-EXT-13 | Same input and same reference date twice | Deep-equal output |

### 4.3 Intent (UT-INT)

| ID | Input | Expected |
|---|---|---|
| UT-INT-01 | haan, हाँ, होय, barobar, बरोबर, yes, ji, theek hai, ठीक आहे | YES |
| UT-INT-02 | nahi, नाही, nako, नको, galat, no | NO |
| UT-INT-03 | "  HAAN " (spaces and capitals) | YES |
| UT-INT-04 | hmm, ok maybe, empty string | UNKNOWN |
| UT-INT-05 | haan nahi | UNKNOWN (contradiction) |
| UT-INT-06 | haan haan barobar | YES |
| UT-INT-07 | Tuesday nahi Wednesday | CORRECTION nextVisitDate Wednesday |
| UT-INT-08 | naam Sunita hai; नाव सुनिता आहे | CORRECTION beneficiaryName Sunita (and सुनिता) |
| UT-INT-09 | penta nahi BCG | CORRECTION vaccineDue BCG |
| UT-INT-10 | tarikh badlo | CORRECTION_REQUEST field nextVisitDate |
| UT-INT-11 | phir se bolo, पुन्हा सांगा, repeat | REPEAT |
| UT-INT-12 | raho dijiye, राहू दे, cancel | CANCEL |
| UT-INT-13 | haan lekin tarikh badlo | CORRECTION_REQUEST (does not save) |
| UT-INT-14 | Dots only, or a common Whisper filler such as "Thank you." | UNKNOWN |

### 4.4 Fuzzy matching (UT-FUZZ)

| ID | Input | Expected |
|---|---|---|
| UT-FUZZ-01 | pentawalent, pentavelent, penta, पेंटा | Pentavalent |
| UT-FUZZ-02 | xyz, banana | null (score below 0.6) |
| UT-FUZZ-03 | A string built to score about 0.7 against Pentavalent | Match with needsConfirm true |
| UT-FUZZ-04 | vaccination followup, laseekaran, लसीकरण | vaccination_followup |
| UT-FUZZ-05 | mangalwar, mangalvar, मंगलवार, tuesdy | Tuesday |
| UT-FUZZ-06 | Savitha when Savita is saved | needsConfirm true, suggestion Savita |
| UT-FUZZ-07 | Savita (exact saved name) with STT confidence 0.9 | Accepted without confirmation |
| UT-FUZZ-08 | सविता and savita | Similarity at least 0.85, same in both directions |

### 4.5 Confidence (UT-CONF)

| ID | Input | Expected |
|---|---|---|
| UT-CONF-01 | avg_logprob of -0.2, -1.0 and 0 | About 0.82, about 0.37 and 1 (clamped to 0 to 1) |
| UT-CONF-02 | Confidence 0.5 | Low |
| UT-CONF-03 | Two-word transcript with confidence 0.9 | Low (too short) |
| UT-CONF-04 | Four words with confidence 0.7 | Not low |
| UT-CONF-05 | no_speech_prob 0.7, or empty transcript | Low |

### 4.6 Language (UT-LANG)

| ID | Input | Expected |
|---|---|---|
| UT-LANG-01 | Devanagari text with Whisper language mr, then hi | mr, then hi |
| UT-LANG-02 | Latin-script text with Whisper language hi | hi |
| UT-LANG-03 | Devanagari and Latin each at least 20 percent of letters | mixed |
| UT-LANG-04 | Majority language of last utterance; tie | Majority wins; tie uses the toggle |
| UT-LANG-05 | Toggle set to Hindi, utterance in Marathi | Prompts follow the toggle; extraction still works |
| UT-LANG-06 | Toggle unset, then set | Whisper hint is absent, then sent |

### 4.7 Prompts (UT-PROMPT)

| ID | Input | Expected |
|---|---|---|
| UT-PROMPT-01 | All prompt keys | Present in mr, hi and en |
| UT-PROMPT-02 | Placeholders name, vaccine, date, age | Interpolated; no leftover braces |
| UT-PROMPT-03 | All strings | Non-empty; mr and hi contain Devanagari; en contains Latin |
| UT-PROMPT-04 | Read-back with some null fields | Includes non-null fields, omits null fields |

### 4.8 Validation (UT-VALID)

| ID | Input | Expected |
|---|---|---|
| UT-VALID-01 | Valid record | Passes |
| UT-VALID-02 | Invalid date, unknown visitType, childAgeMonths 70 or negative | Rejected with field paths |
| UT-VALID-03 | Unknown keys; unknown danger sign | Keys stripped; unknown sign rejected |
| UT-VALID-04 | LLM output: valid JSON; JSON wrapped in prose; fenced JSON; wrong types | Valid passes; prose and wrong types rejected (fallback); fenced valid JSON extracted |

### 4.9 Conversation state machine (UT-SM)

| ID | Event or situation | Expected |
|---|---|---|
| UT-SM-01 | Start | State IDLE |
| UT-SM-02 | START | GREETING emits speak(greeting), then LISTENING emits startRecording |
| UT-SM-03 | TRANSCRIPT | EXTRACTING emits callExtract |
| UT-SM-04 | EXTRACTED with all required fields | CONFIRMING emits speak(readBack) |
| UT-SM-05 | EXTRACTED with missing fields | ASKING_MISSING in order name, visitType, nextVisitDate; vaccineDue only for vaccination_followup |
| UT-SM-06 | ANSWER fills asked field | Next missing field or CONFIRMING |
| UT-SM-07 | CONFIRMING then YES | SAVING, SAVED, IDLE; saveRecord emitted exactly once |
| UT-SM-08 | CONFIRMING then CORRECTION | Only that field changes; CONFIRMING again with new read-back |
| UT-SM-09 | CONFIRMING then NO with no field | Asks which field to change |
| UT-SM-10 | LOW_CONFIDENCE three times | Retry 1, retry 2, then MANUAL_FALLBACK; retry prompt on the first two |
| UT-SM-11 | NO_SPEECH twice | Reprompt, then MANUAL_FALLBACK |
| UT-SM-12 | SAVE in ASKING_MISSING or IDLE | Ignored; saveRecord never emitted |
| UT-SM-13 | Danger sign in draft | referralFlag true; speak(referral) emitted once |
| UT-SM-14 | CANCEL from any state | IDLE with draft cleared |
| UT-SM-15 | STT_ERROR then retry | ERROR with message; retry returns to LISTENING |
| UT-SM-16 | SET_LANGUAGE | Context language updated; next prompt uses it |
| UT-SM-17 | Uncertain name | CONFIRMING_NAME; YES accepts, NO asks again |
| UT-SM-18 | Re-extraction with nulls; successful turn | Non-null fields kept; retry counters reset |

### 4.10 CSV (UT-CSV)

| ID | Input | Expected |
|---|---|---|
| UT-CSV-01 | Any list | Header order: id, createdAt, beneficiaryName, visitType, childAgeMonths, topic, vaccineDue, nextVisitDate, dangerSigns, referralFlag, language, source |
| UT-CSV-02 | Values with commas, quotes, newlines | Correctly escaped |
| UT-CSV-03 | Devanagari values | Preserved; file starts with a BOM |
| UT-CSV-04 | Empty list | Header row only |
| UT-CSV-05 | dangerSigns array; null values | Joined with semicolons; empty cells |
| UT-CSV-06 | Values starting with =, +, - or @ | Prefixed with an apostrophe (spreadsheet formula guard) |

### 4.11 Voice query (UT-QUERY), reference date Monday 2026-03-02

| ID | Input | Expected |
|---|---|---|
| UT-QUERY-01 | kal kitni visits thi (past tense) | COUNT_VISITS yesterday |
| UT-QUERY-02 | is hafte kitni visits | COUNT_VISITS this_week |
| UT-QUERY-03 | agli visit kab hai Savita ki | NEXT_VISIT name Savita |
| UT-QUERY-04 | Which records have danger signs | LIST_REFERRALS |
| UT-QUERY-05 | Whose vaccine is pending | LIST_DUE_VACCINES |
| UT-QUERY-06 | Any query with no records | Polite no-records answer in the reply language, no error |
| UT-QUERY-07 | Unrelated question | UNKNOWN with a prompt suggesting what can be asked |
| UT-QUERY-08 | Same query in mr, hi, en | Same numbers; text in the matching language |

### 4.12 Offline queue (UT-OFFLINE)

| ID | Situation | Expected |
|---|---|---|
| UT-OFFLINE-01 | enqueue | Stored with clientId and timestamp |
| UT-OFFLINE-02 | flush | FIFO order; item removed only after success or duplicate response |
| UT-OFFLINE-03 | Replay of the same clientId | One server row (duplicate treated as success) |
| UT-OFFLINE-04 | Network failure | Item stays queued; backoff grows up to a cap |
| UT-OFFLINE-05 | Storage quota exceeded | User-facing error; existing queue untouched |
| UT-OFFLINE-06 | Reload | Queue and order preserved in IndexedDB |

### 4.13 Speech service (PT, pytest)

| ID | Input | Expected |
|---|---|---|
| PT-01 | GET /health | 200, status ok, model loaded true, model name |
| PT-02 | Hindi fixture to /transcribe | Non-empty text, language hi, confidence 0 to 1, durationMs above 0 |
| PT-03 | File over 10 MB | 413 AUDIO_TOO_LARGE |
| PT-04 | Non-audio file | 400 or 415 BAD_AUDIO |
| PT-05 | Audio longer than 60 s | 422 AUDIO_TOO_LONG |
| PT-06 | webm/opus and wav | Both accepted |
| PT-07 | Silence-only audio | Empty text, confidence 0, no hallucinated sentence |
| PT-08 | Language hint hi, then mr | Hint respected |
| PT-09 | Any request, including failing ones | Temp directory empty afterwards |
| PT-10 | WebSocket /ws with PCM frames | Partial messages, a final message at end, clean close |
| PT-11 | Three concurrent requests | All succeed without mixing results |
| PT-12 | Model failure or timeout | 503 STT_UNAVAILABLE as JSON; service stays up |

## 5. Integration tests

Integration tests run against a real Postgres (from compose or Testcontainers). The speech service and Ollama are mocked with HTTP mocks, except in the IT-STT tests, which use the real stt container and real audio fixtures.

### 5.1 API and database (IT)

| ID | Scenario | Expected |
|---|---|---|
| IT-API-01 | POST /api/stt with valid audio, stt mocked | 200 with text, language, confidence, durationMs |
| IT-API-02 | stt unreachable | 503 STT_UNAVAILABLE with a message key the UI can speak |
| IT-API-03 | Oversize audio, then wrong MIME type | 413 AUDIO_TOO_LARGE, then 415 BAD_AUDIO |
| IT-API-04 | POST /api/extract with LLM disabled | 200, schema-valid fields, source rules |
| IT-API-05 | LLM enabled; mock returns valid JSON | Merged result, source llm; LLM never overwrites a non-null rule value that appears in the transcript |
| IT-API-06 | LLM returns invalid JSON | 200 with source rules and warning llm_invalid |
| IT-API-07 | LLM exceeds the 8 s timeout | 200 within 9 s, source rules, warning llm_timeout |
| IT-API-08 | POST /api/records with a valid body | 201 and a row in Postgres with every field |
| IT-API-09 | POST /api/records with an invalid body | 400 with field errors and no row |
| IT-API-10 | Same clientId posted twice | First 201, second 200 duplicate, exactly one row |
| IT-API-11 | GET /api/records with 45 seeded rows | Newest first, 20 per page, cursor returns the next pages |
| IT-API-12 | DELETE an existing, then a missing record | 204, then 404 |
| IT-API-13 | POST /api/query on seeded data for each intent | Correct answerText and data |
| IT-API-14 | 31 requests in one minute from one client | The 31st returns 429 with Retry-After |
| IT-API-15 | GET /api/health | Reports web, db, stt, llm (disabled, ok or down); 200 when db and stt are ok, otherwise 503 |
| IT-DB-01 | Migrations on an empty database | Applied; schema matches Prisma |
| IT-DB-02 | Duplicate clientId inserted directly | Rejected by a unique constraint |

### 5.2 Real speech service (IT-STT)

| ID | Scenario | Expected |
|---|---|---|
| IT-STT-01 | sample_visit_mr.wav through the real stt, then extraction | Name matches Savita (similarity at least 0.85), age 3, weekday Tuesday |
| IT-STT-02 | sample_visit_hi.wav and sample_visit_mixed.wav | At least name and visit type extracted; language reported hi or mixed |
| IT-STT-03 | noisy_visit.wav | Either the low-confidence path is triggered or extraction is correct. A silently wrong record must never be saved, because the read-back step catches it |

### 5.3 Flows without a browser (IT-FLOW)

| ID | Scenario | Expected |
|---|---|---|
| IT-FLOW-01 | Transcript in, extract, ask vaccine, answer penta, read-back, YES | One row saved with all fields |
| IT-FLOW-02 | Read-back, then "Tuesday nahi Wednesday", then YES | Only the date changes; saved with Wednesday |
| IT-FLOW-03 | Transcript with fever, then one with negated fever | referralFlag true, then false |
| IT-FLOW-04 | POST fails twice then succeeds, with the offline queue | Exactly one row after sync |
| IT-FLOW-05 | `docker compose up -d --build`, wait for health, call /api/health and stt /health, then `down -v` | All healthy; clean teardown |

## 6. End-to-end tests (Playwright)

**Setup notes**

- Run Chromium as the primary browser, with microphone permission granted.
- Chromium's fake-audio flag plays one file per browser launch, so use a helper `speak(fixtureName)`. It replaces getUserMedia with a stream built from an AudioContext destination and plays the named fixture on demand. This makes multi-turn conversations deterministic.
- Add an init script that wraps `speechSynthesis.speak` so tests can assert which prompts were spoken, and in which language.
- Each test starts with a clean database and a fresh browser context.

| ID | Stage | Scenario | Expected |
|---|---|---|---|
| E2E-01 | 2 | Happy path: tap mic, speak sample_visit_mr, then answer_penta, then answer_yes_mr | Greeting spoken; transcript shown; one vaccine question; read-back spoken; record saved and listed with Savita, vaccination, Pentavalent and the Tuesday date |
| E2E-02 | 2 | At read-back, speak correction_wed, then answer_yes_hi | Only the date changes; new read-back; saved with Wednesday |
| E2E-03 | 2 | Speak noisy_visit or garbled_two_words twice | Retry prompt spoken twice; FallbackPicker appears; record completed by taps and saved with source tap |
| E2E-04 | 2 | Speak silence_8s, then silence again | One reprompt, then the fallback appears |
| E2E-05 | 2 | Speak sample_visit_mixed | Fields extracted; prompts in the majority language of the utterance |
| E2E-06 | 2 | Speak danger_fever, then separately danger_negated | Banner with icon and text, referral spoken, saved with referralFlag true; no banner for the negated case |
| E2E-07 | 2 | Microphone permission denied | Help message spoken and shown; Demo mode and tap entry available |
| E2E-08 | 2 | window.MediaRecorder removed by an init script | Unsupported message shown; Demo mode works |
| E2E-09 | 2 | Switch the toggle to Hindi, then back to Marathi | UI strings and the next spoken prompt follow the toggle |
| E2E-10 | 3 | Seed 3 records (one dated yesterday), speak query_yesterday | Answer 1 spoken and shown |
| E2E-11 | 3 | Export CSV | File content equals the saved records; Devanagari intact |
| E2E-12 | 3 | Go offline mid-session, finish by tap entry, go online | Offline badge shown; after reconnect, exactly one row |
| E2E-13 | 3 | Press Replay | The last prompt is spoken again |
| E2E-14 | 1 | Demo mode: run every sample utterance (normal, mixed, noisy) | Each reaches read-back and can be saved with no microphone |
| E2E-15 | 3 | Reload after saving; reload during a draft | List intact; draft discarded with a notice; no partial record |
| E2E-16 | 1 | Smoke: tap mic with sample_visit_mr, then answer_yes_mr | Transcript within 10 s; fields card shows name, type, age and date; summary spoken; record in the list and in the database |

## 7. Non-functional tests (NF)

| ID | Check | Pass criteria |
|---|---|---|
| NF-01 | axe scan of Home, Listening, Question, Read-back, Fallback, Saved list; Lighthouse accessibility | Zero serious or critical violations; Lighthouse at least 90 |
| NF-02 | Bounding boxes of all primary controls | At least 56 by 56 px |
| NF-03 | Contrast of text and control tokens | At least 4.5 to 1 |
| NF-04 | 20 runs of a 10 s clip on 4 vCPU, small model, int8 | p95 at most 5 s; p50 and p95 recorded |
| NF-05 | 1000 rule extractions; forced LLM delay | p95 at most 100 ms; fallback fires at 8 s |
| NF-06 | docker stats peak with the stack running, no LLM | At most 6 GB |
| NF-07 | Response headers; client bundle grep; 31st request; npm audit; stt CORS from another origin | Security headers present; no secrets or keys in the bundle; 429 returned; no high findings that have a fix; foreign origin rejected |
| NF-08 | Synthetic name sent through the flow; inspect logs, temp directories and tables | No audio persisted; no names or transcripts in logs |
| NF-09 | Cold start with a cached model | Healthy within 5 minutes; first-run download time documented |
| NF-10 | Chromium (primary), Firefox smoke (record, transcribe, save) | Both pass; Android Chrome covered by manual test M-14 |

## 8. Manual test guide

Use this guide to test the product by hand, on a laptop and on a real Android phone.

**Preparation**

1. Run `docker compose up --build` and wait until `docker compose ps` shows every service healthy.
2. Open http://localhost:3000 in Chrome. Allow the microphone.
3. For a phone on the same network, microphone access needs HTTPS. Use a tunnel (for example cloudflared) or local certificates, and open the HTTPS address.
4. Use synthetic names only, and note the device, browser and room conditions for every test.

| ID | Scenario | Steps | Expected |
|---|---|---|---|
| M-01 | Happy path in Marathi | Tap mic; say the sample visit; answer the vaccine question; say barobar | Correct record saved; read-back matches what you said |
| M-02 | Hindi | Repeat in Hindi | Same result; prompts in Hindi when the toggle is Hindi |
| M-03 | Mixed language | Mix Marathi, Hindi and English words in one sentence | Fields extracted; reply language follows the majority |
| M-04 | Correction | At read-back say "Tuesday nahi Wednesday" | Only the date changes |
| M-05 | Noisy room | Play a fan or TV at moderate volume and repeat M-01 | Either correct results or the retry prompt; never a silent wrong save |
| M-06 | Quiet or distant voice | Speak softly or from 1 metre away | Retry prompt or correct extraction |
| M-07 | Accents | Have three different speakers repeat M-01 | Read-back always lets the speaker catch errors; record field accuracy |
| M-08 | Silence | Tap mic and say nothing | One reprompt, then tap fallback |
| M-09 | Permission denied | Block the microphone in browser settings | Clear help message; Demo mode and tap entry work |
| M-10 | Danger sign | Say the baby has a fever, then say there is no fever | Banner and spoken referral only for the first |
| M-11 | Offline | Switch off Wi-Fi mid-session; finish by taps; switch on again | Badge appears; one record after sync |
| M-12 | Voice query | Ask how many visits you did yesterday | Correct spoken and written answer |
| M-13 | CSV | Export and open in a spreadsheet | Devanagari readable; columns correct |
| M-14 | Android phone over HTTPS | Run M-01, M-04 and M-10 on the phone | Same behaviour; buttons easy to tap with one hand |

**Result log (one row per test):** Test ID, tester, device and browser, room conditions, pass or fail, notes, time taken.

**Accuracy log:** for M-07, speak 20 utterances across speakers and record how many fields were correct before the read-back. Report the percentage honestly. The target is 85 percent or higher for clear speech, and any shortfall must be listed as a known limit.

## 9. Defect severity and release gating

| Severity | Definition | Rule |
|---|---|---|
| S1 | A wrong record is saved without confirmation, audio or personal data is stored or leaked, or the app crashes during the main flow | Blocks the stage and the release |
| S2 | A required behaviour fails but the tap fallback still completes the task | Must be fixed before the stage completes |
| S3 | Cosmetic or minor wording issue | Log in the report; may ship |

Every stage runs all earlier stages' tests as regression. A stage is complete only when its tests pass, no S1 or S2 defect is open, and the stage report is written.

## 10. Traceability matrix

| Requirement | Tests |
|---|---|
| FR-01 | E2E-01, E2E-04, E2E-16 |
| FR-02 | PT-02, IT-STT-01, IT-STT-02, E2E-16 |
| FR-03 | UT-PROMPT-01 to UT-PROMPT-04, E2E-13 |
| FR-04 | UT-EXT-01 to UT-EXT-13, UT-NORM-01 to UT-NORM-12 |
| FR-05, FR-06 | UT-SM-05, UT-SM-06, E2E-01 |
| FR-07, FR-08 | UT-SM-07 to UT-SM-09, IT-FLOW-02, E2E-02 |
| FR-09 | UT-SM-12, E2E-16 |
| FR-10 | UT-EXT-06, UT-EXT-07, UT-SM-13, IT-FLOW-03, E2E-06 |
| FR-11 | UT-CONF-01 to UT-CONF-05, UT-SM-10, E2E-03 |
| FR-12 | UT-SM-11, E2E-04 |
| FR-13 | UT-FUZZ-01 to UT-FUZZ-08, UT-SM-17 |
| FR-14 | UT-LANG-01 to UT-LANG-04, E2E-05 |
| FR-15 | UT-LANG-05, E2E-09 |
| FR-16 | IT-API-08 to IT-API-12, IT-DB-01, IT-DB-02 |
| FR-17 | UT-CSV-01 to UT-CSV-06, E2E-11 |
| FR-18 | UT-QUERY-01 to UT-QUERY-08, IT-API-13, E2E-10 |
| FR-19 | UT-OFFLINE-01 to UT-OFFLINE-06, IT-FLOW-04, E2E-12 |
| FR-20 | E2E-14 |
| FR-21 | IT-API-04 to IT-API-07, UT-VALID-04 |
| FR-22 | PT-09, NF-08 |
| FR-23 | E2E-07, E2E-08, IT-API-02 |
| FR-24 | IT-FLOW-05, IT-API-15 |
| NFR-01 | NF-04 |
| NFR-02, NFR-03 | NF-05 |
| NFR-04 | NF-01, NF-02, NF-03 |
| NFR-05 | NF-06 |
| NFR-06 | NF-08, PT-09 |
| NFR-07 | NF-07, IT-API-14 |
| NFR-08 | NF-10 |
| NFR-09 | NF-09 |
