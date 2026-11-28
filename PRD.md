# Asha Saathi: Product Requirements Document (PRD)

A voice-first visit-reporting assistant for ASHA and Anganwadi workers in India.

Related files: `IMPLEMENTATION_PLAN.md`, `TEST_PLAN.md`, `RULES.md`, `README.md`.

## Key assumptions

- **Voice engine:** WhisperFlow (the open-source whisper-flow library, built on OpenAI Whisper, which streams audio over a WebSocket) powers speech-to-text. The builder must read the library's current README before coding, because its API may have changed. If it does not fit, fall back to faster-whisper with chunked windows behind the same `SttProvider` interface.
- **Everything is free and local:** the whole system runs with docker compose. No paid API is required.
- **Synthetic data only:** no real patient data is ever used.
- **Languages:** Marathi and Hindi, mixed with English words. English is a supported third language.
- **Targets:** Chrome or Edge on Android, and desktop Chrome for development.

---

## 1. Product vision

Asha Saathi lets a frontline health worker report a home visit by speaking once. The system turns the spoken summary into a structured record, asks only for what is missing, reads the record back, and saves it after the worker confirms by voice. Voice is the main interface. The screen only mirrors what is spoken.

## 2. Problem statement

ASHA and Anganwadi workers visit homes, then must write the same information into several paper registers, government apps and WhatsApp reports. Research describes duplicate records, heavy paperwork and up to 70 data fields across forms and registers. The real problem is not slow typing. It is turning one real conversation into many structured records, which takes time away from care and causes mistakes from forgetting or double entry.

## 3. Goals and non-goals

**Goals**

- Capture a home-visit report by voice in under 60 seconds, including follow-up questions.
- Work in Marathi, Hindi and mixed speech with English words.
- Never save a wrong record silently: always read back and get a spoken confirmation.
- Keep working when speech is noisy, unclear or missing, by falling back to large tap buttons.
- Run fully on free, local tools with one docker compose command.

**Non-goals**

- No clinical advice or diagnosis.
- No integration with government systems (RCH, HMIS, Poshan Tracker).
- No real patient data, and no storage of audio.
- No automatic submission to authorities.
- No user accounts or multi-tenant security in this prototype.

## 4. Users and context

**Primary user: Sunita, ASHA worker (persona).** Age about 34, works in rural Maharashtra, speaks Marathi and Hindi (often in one sentence), uses a low-end Android phone with Chrome, is not comfortable typing, and works outdoors and inside homes where there is background noise.

**Secondary user: ANM or supervisor.** Receives exported records (CSV) and wants complete, consistent entries.

**Frequency (assumption to validate in the field):** after every home visit, which is several times a day, plus end-of-day reporting.

## 5. User stories

| ID | Story | Requirements |
|---|---|---|
| US-01 | As an ASHA worker, I speak my visit summary once, so I do not fill several forms. | FR-01, FR-02, FR-04 |
| US-02 | I am asked only for what is missing, one question at a time. | FR-05, FR-06 |
| US-03 | I hear the record read back and say yes or correct one item. | FR-07, FR-08, FR-09 |
| US-04 | I am warned when I mention a danger sign. | FR-10 |
| US-05 | If the app cannot hear me, I can still finish by tapping big buttons. | FR-11, FR-12 |
| US-06 | I can speak Marathi, Hindi or a mix, and switch language. | FR-14, FR-15 |
| US-07 | I can ask questions like how many visits I did yesterday. | FR-18 |
| US-08 | My records are saved even when the network drops. | FR-19 |
| US-09 | My supervisor can download my records. | FR-17 |
| US-10 | A reviewer can test everything without a microphone. | FR-20 |

## 6. Functional requirements

| ID | Requirement | Priority | Stage |
|---|---|---|---|
| FR-01 | Push-to-talk mic button; recording ends on tap or after 2 seconds of silence. | MUST | 1 (tap), 2 (silence) |
| FR-02 | Transcribe Marathi, Hindi and mixed speech with Whisper; show the transcript. | MUST | 1 |
| FR-03 | Every system prompt is spoken (TTS) and shown as large text; a Replay button repeats the last prompt. | MUST | 1 |
| FR-04 | Extract: beneficiary name, visit type, child age in months, topic, vaccine due, next visit date, danger signs. | MUST | 1 |
| FR-05 | Required fields: name, visit type, next visit date; vaccine due is required only for vaccination follow-ups. | MUST | 2 |
| FR-06 | Ask only for missing required fields, one question at a time. | MUST | 2 |
| FR-07 | Read back the full record (spoken and on screen) and ask for confirmation. | MUST | 2 |
| FR-08 | A spoken correction changes only the named field, then reads back again. | MUST | 2 |
| FR-09 | Never save without an explicit confirmation. | MUST | 1 (basic), 2 (full) |
| FR-10 | Danger signs (fever, breathing difficulty, bleeding) set a referral flag and speak a referral message. Negations (for example, no fever) must not trigger it. | MUST | 2 |
| FR-11 | Low confidence or very short transcripts trigger a retry prompt; after two retries show tap-to-choose fallback. | MUST | 2 |
| FR-12 | No speech for 6 seconds triggers one reprompt, then the fallback. | MUST | 2 |
| FR-13 | Tolerate accent and spelling variants with fuzzy matching; ask to confirm uncertain names. | MUST | 2 |
| FR-14 | Handle Marathi, Hindi and English mixed in one sentence; reply in the language the worker used most. | MUST | 2 |
| FR-15 | Marathi/Hindi toggle for prompts and UI. | SHOULD | 2 |
| FR-16 | Persist confirmed records in PostgreSQL. | MUST | 1 |
| FR-17 | Saved-records list and CSV export. | SHOULD | 3 |
| FR-18 | Answer simple spoken questions about saved records. | SHOULD | 3 |
| FR-19 | Offline capture with queued sync (PWA, IndexedDB). | SHOULD | 3 |
| FR-20 | Demo mode that feeds sample utterances without a microphone. | MUST | 1 |
| FR-21 | LLM-based extraction (Ollama) with automatic rule-based fallback; the app works with no LLM. | SHOULD | 2 |
| FR-22 | Audio is never stored; a banner states that only synthetic data may be used. | MUST | 1 |
| FR-23 | Clear spoken and visual messages for denied mic permission, unsupported browser and service outages. | MUST | 1, 3 |
| FR-24 | The whole system starts with docker compose and exposes health checks. | MUST | 1 |

## 7. Voice interaction specification

### 7.1 Principles

- Voice first: every step can be completed by speaking. Taps are the backup, never the only path.
- Every spoken prompt is also shown as large text, and can be replayed.
- One question at a time. Short sentences.
- Never act on a guess: confirm uncertain values.
- Default prompt language is Marathi. Hindi and English prompt sets mirror it.

### 7.2 Happy-path dialogue

| Step | Worker says | System speaks (Marathi default) | Screen shows |
|---|---|---|---|
| 1 | (taps mic) | नमस्कार! आजची भेट सांगा. (Hello! Tell me about today's visit.) | Big mic, greeting text |
| 2 | Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Vaccination ke baare mein poochha. Agli visit Tuesday ko. | (silent while listening) | Live transcript |
| 3 | (stops, 2 s silence) | (none) | Extracted fields card |
| 4 | (system asks) | कोणती लस देय आहे? (Which vaccine is due?) | Question card |
| 5 | Penta | (none) | Field set to Pentavalent |
| 6 | (system reads back) | सविता, लसीकरण, बाळ ३ महिने, पेंटाव्हॅलेंट देय, पुढची भेट मंगळवार. बरोबर आहे का? | Read-back card with Yes/No buttons |
| 7 | Haan / Barobar | जतन केले. (Saved.) | Saved list updated, Next visit button |

### 7.3 Error and recovery behaviour

| Situation | Detection | System behaviour |
|---|---|---|
| Noise or low confidence | Confidence below 0.6, or fewer than 3 words | Speak: आवाज स्पष्ट आला नाही. कृपया पुन्हा सांगा. After 2 failed retries show large icon buttons for the missing field. |
| Silence | No speech for 6 seconds | One gentle reprompt, then tap fallback. |
| Accent or spelling variant | Fuzzy match score 0.6 to 0.85 | Ask: तुम्ही 'सविता' म्हणालात का? before accepting. Score 0.85 or higher is accepted; below 0.6 is rejected. |
| Mixed languages | Both Devanagari and Latin script, or mixed Whisper segments | Treat as normal. Extract from the full transcript. Reply in the majority language of the last utterance. |
| Misheard input | Any value | Always read back and confirm before saving. |
| Contradiction (yes and no together) | Intent = UNKNOWN | Ask the confirmation question again. |
| Danger sign mentioned | Keyword match without negation | Flag the record, show a banner, speak: धोक्याचे लक्षण आढळले. कृपया ANM किंवा PHC कडे पाठवा. |
| STT service down | 5xx or timeout | Speak and show a clear error, offer retry and the tap fallback. |
| Mic permission denied | getUserMedia error | Show step-by-step help, enable Demo mode and tap entry. |
| Offline | navigator.onLine is false or fetch fails | Save locally with an Offline badge and sync later. |

### 7.4 Intents

YES, NO, CORRECTION (field plus value), CORRECTION_REQUEST, REPEAT, CANCEL, UNKNOWN. Lexicons for Marathi, Hindi and English live in the intent module and are covered by unit tests.

## 8. Data model

| Field | Type | Notes |
|---|---|---|
| id | uuid | Server-generated |
| clientId | uuid | Client-generated, unique, used for idempotent sync |
| createdAt | timestamp | UTC |
| beneficiaryName | text, required | Synthetic names only |
| visitType | enum | pregnancy_checkup, newborn_visit, vaccination_followup |
| childAgeMonths | integer, optional | 0 to 60 |
| topic | text, optional | Short phrase |
| vaccineDue | text, optional | Normalized, for example Pentavalent, BCG, OPV, MR |
| nextVisitDate | date, required | ISO format |
| dangerSigns | text array | fever, breathing_difficulty, bleeding |
| referralFlag | boolean | True if any danger sign |
| language | enum | mr, hi, en, mixed |
| source | enum | voice, tap, demo |
| confidence | json | Per-field scores from 0 to 1 |

## 9. System architecture

| Component | Technology | Responsibility |
|---|---|---|
| web | Next.js 14 (App Router), TypeScript, Tailwind | UI, voice state machine, API routes, offline queue |
| stt | FastAPI, WhisperFlow, Whisper model | HTTP transcription and WebSocket streaming |
| db | PostgreSQL 16 | Persistent records |
| ollama (optional profile) | Ollama | LLM extraction, with rule-based fallback |

**Data flow:** browser microphone, then audio to stt (HTTP in Stage 1, WebSocket stream in Stage 2), then transcript to `/api/extract`, then the state machine asks for missing fields, reads back, and on confirmation calls `/api/records`.

| Endpoint | Purpose |
|---|---|
| POST /api/stt | Proxy audio to stt; returns text, language, confidence, durationMs |
| WS stt:9000/ws | Streaming partial and final transcripts |
| POST /api/extract | Transcript to structured fields with confidence and source (llm or rules) |
| POST /api/records | Create record (idempotent by clientId) |
| GET /api/records | List records |
| DELETE /api/records/:id | Delete record |
| GET /api/records/export | CSV download |
| POST /api/query | Spoken question to answer text |
| GET /api/health | Status of web, db, stt and llm |

## 10. Non-functional requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-01 | Transcription latency for a 10 s clip | p95 at most 5 s on 4 vCPU, small model, int8 |
| NFR-02 | Rule-based extraction time | At most 100 ms |
| NFR-03 | LLM extraction timeout, then fallback | 8 s |
| NFR-04 | Accessibility | WCAG 2.1 AA contrast, touch targets of at least 56 px, no serious axe violations |
| NFR-05 | Memory without LLM | At most 6 GB total |
| NFR-06 | Privacy | No audio persisted; logs hold no names or transcripts |
| NFR-07 | Security | No secrets in client code, input validation, rate limit 30 requests per minute per client |
| NFR-08 | Compatibility | Chrome and Edge 110 or later on Android; Firefox smoke tested |
| NFR-09 | Startup | Stack healthy within 5 minutes with a cached model |

## 11. Success metrics

| Metric | Target |
|---|---|
| Reporting time per visit (pilot, compared with current method) | At least 50 percent reduction |
| Records accepted with at most one correction | At least 80 percent |
| Same-day recording of visits | At least 90 percent |
| Workers still using the app after 4 weeks | At least 70 percent |
| Automated test pass rate at release | 100 percent of MUST tests |

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Whisper misrecognizes Marathi or accents | Mandatory read-back, fuzzy matching, retry, tap fallback, configurable larger model |
| Whisper hallucinates text on silence or noise | VAD filtering, no-speech threshold, minimum word count |
| Wrong date interpretation (for example, kal) | In next-visit context treat as future; read back dates in words |
| Mic needs HTTPS off localhost | Use localhost, or a tunnel or local certificates for phone tests |
| LLM invents fields | Zod schema validation, null for unknown, merge only validated fields |
| Offline use needs the server for speech | Offline mode uses tap entry and a queue; document this limit honestly |
| Privacy of health data | Synthetic data only, no audio retention, scrubbed logs |

## 13. Out of scope and future work

Government-system integration, real user accounts, multi-state form mapping, on-device speech models, voice biometrics, supervisor dashboards.

## 14. Glossary

| Term | Meaning |
|---|---|
| ASHA | Accredited Social Health Activist, a community health worker |
| ANM | Auxiliary Nurse Midwife |
| PHC | Primary Health Centre |
| STT / TTS | Speech-to-text / text-to-speech |
| VAD | Voice activity detection |
| WhisperFlow | Open-source library for streaming Whisper transcription over WebSocket |
| Read-back | The system speaks the full record so the worker can confirm it |
