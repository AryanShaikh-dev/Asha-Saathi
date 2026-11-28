# Asha Saathi: Rules and Regulations

Save this file in the repository root. The AI agent must follow it for the whole project. Where a rule here conflicts with a convenience, the rule wins.

Related files: `PRD.md`, `IMPLEMENTATION_PLAN.md` (stage completion checklists), `TEST_PLAN.md`, `README.md`.

## 1. Agent working rules

1. Read `RULES.md`, then `PRD.md`, before writing code.
2. Build in the order Stage 1, Stage 2, Stage 3. Do not start a stage until the previous stage's completion definition is fully met and its report is written.
3. Work task by task (T1.1, T1.2 and so on). Finish, test and commit each task before starting the next.
4. Never skip, delete, weaken or mark as expected-failure a test to make a stage pass. Fix the cause.
5. Never invent behaviour that is not in the PRD. If something is ambiguous, state the assumption in the stage report or ask the human.
6. Do not add dependencies that are not in the tech stack without asking.
7. After each stage, stop and wait for human review.
8. Be honest in reports: list known limits, measured numbers and anything not verified.

## 2. Voice-first rules

| Area | Do | Don't |
|---|---|---|
| Interaction | Make every step completable by speaking, with one question at a time | Make a step possible only by tapping or typing |
| Prompts | Speak every prompt and show the same text in large type; keep a Replay button | Show text-only instructions or hardcode strings in components |
| Confirmation | Always read back the full record and wait for an explicit yes | Save on silence, on a guess, or on an unclear answer |
| Uncertainty | Confirm names and values that score between 0.6 and 0.85 | Silently accept uncertain recognitions |
| Noise and silence | Retry twice, then show the tap fallback | Loop forever or leave the worker stuck |
| Language | Reply in the majority language of the last utterance; honour the toggle | Force a single language or reject mixed speech |
| Safety | Flag danger signs and speak the referral message; handle negation | Give medical advice or diagnoses |
| Dates | Read dates as weekday plus date; treat kal and parso as future in next-visit context | Guess past or future without context |
| Speech engine | Keep it behind SttProvider and TtsProvider | Call an engine directly from components |

## 3. Code quality rules

| Do | Don't |
|---|---|
| Use TypeScript strict mode and Zod at every boundary | Use `any`, non-null assertions without a reason, or disable lint rules |
| Keep extraction, normalization, intent, fuzzy matching, language and query as pure functions | Mix I/O into pure logic |
| Pass a reference date into date logic | Call the current time inside pure functions |
| Keep the state machine free of side effects; emit effects | Call APIs or speech from inside the machine |
| Keep functions small and named for what they do | Copy and paste logic between files |
| Use environment variables for every threshold and URL | Hardcode secrets, URLs or thresholds |
| Return typed error codes and map them to spoken messages | Show raw errors to the worker |

## 4. Testing rules

- Write tests with the code, not afterwards. Every task lists its test IDs.
- Use the fixed reference date (Monday 2026-03-02) in date tests.
- Use real recorded fixtures for accent and noise tests. Mark synthetic fixtures with `_synth` and never use them to claim accuracy.
- Run the whole earlier suite as regression at the end of every stage.
- Do not use retries, sleeps or increased timeouts to hide flakiness. Find and fix the cause.
- Coverage must meet the targets in `TEST_PLAN.md`.

## 5. Security and privacy rules

| Do | Don't |
|---|---|
| Use synthetic data only and keep the synthetic-data banner | Use or store real patient data |
| Delete temporary audio in a finally block | Persist audio anywhere, including logs and the database |
| Keep the LLM, database and any key server-side | Put secrets or the LLM call in client code |
| Validate and size-limit every input; rate limit the API | Trust input from the browser |
| Redact names and transcripts in logs | Log transcripts, names or audio metadata that identifies a person |
| Restrict CORS and set security headers | Expose the database or Ollama beyond localhost |
| Keep the LLM output behind schema validation | Let the LLM write to the database or override validated fields |

## 6. Docker and environment rules

- The whole system must start with `docker compose up --build` from a clean checkout.
- Every service has a health check; web waits for db and stt to be healthy.
- Pin image tags and package versions. Record the WhisperFlow version used.
- Keep `.env.example` complete and commit it. Never commit `.env`.
- Use named volumes for the database and the model cache, so restarts are fast.

## 7. Git and documentation rules

- One commit per finished task, with a message that starts with the task ID (for example `T1.3: add speech service`).
- Keep README, RUNBOOK and the reports accurate. If behaviour changes, update the docs in the same commit.
- No commented-out code, no TODO markers and no dead files in committed code.

## 8. Definition of done for a task

A task is done only when all of these are true:

- [ ] The code is written to the task's description and the rules above.
- [ ] Its listed tests exist and pass.
- [ ] Lint and typecheck pass.
- [ ] No new warnings, no console errors.
- [ ] Any new setting is in `.env.example` and the README.
- [ ] The change is committed with the task ID.

## 9. Definition of stage completion (general rule)

A stage is complete only when **every** item in that stage's completion checklist (in `IMPLEMENTATION_PLAN.md`) is checked, with evidence. The agent must then follow this gate:

1. **Run** the stage verification script. It must exit 0.
2. **Check** every checklist item one by one. Mark PASS or FAIL and attach evidence: command output, test names, file paths or screenshots.
3. **Fix** every FAIL, then re-run the script and re-check the entire list, not only the failed item.
4. **Confirm** that no test is skipped or weakened, no S1 or S2 defect is open (`TEST_PLAN.md`, section 9) and the regression suite from earlier stages passes.
5. **Write** `STAGE_N_REPORT.md` using the template below.
6. **Stop.** Say clearly that the stage is complete or, if it is not, list what is outstanding. Wait for human review before starting the next stage.

The agent must not declare a stage complete from memory or from partial checks. If the evidence is missing, the stage is not complete.

### Stage report template

| Section | Content |
|---|---|
| Summary | What was built, in a few sentences |
| Checklist | Each completion item with PASS or FAIL and evidence |
| Test results | Counts per suite, coverage numbers, regression result |
| Measurements | Latency, memory and startup numbers (Stage 3 required, earlier stages if available) |
| Known limits | Anything incomplete, assumed or not verified |
| Deviations | Any change from the plan, with the reason |
| Next stage readiness | Yes or no, and why |

## 10. When to stop and ask a human

- A requirement is ambiguous or two documents disagree.
- A needed dependency is not in the tech stack.
- A threshold or target cannot be met on the available hardware.
- WhisperFlow's current API does not match the plan.
- An S1 defect is found.
- Any request would require real patient data.
