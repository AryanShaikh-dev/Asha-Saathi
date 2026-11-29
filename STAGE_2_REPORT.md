# Stage 2 Report: Conversation and Reliability

## Summary

Built the Stage 2 conversational dialogue and reliability layer: an XState v5 pure conversation state machine (`visitMachine.ts`), missing-field planner (`planner.ts`), Intent v2 correction parser (`intent.ts`), weekday+date read-back (`prompts.ts`), Devanagari-aware fuzzy matching (`fuzzy.ts`), confidence/noise retry + `FallbackPicker` UI (`confidence.ts`, `FallbackPicker.tsx`), client silence detector (`useSilenceDetector.ts`), WebSocket `/ws` streaming STT (`stt/app/main.py`, `useStreamingStt.ts`), language detection & `LanguageToggle` (`language.ts`), and optional Ollama LLM extraction with Zod validation and rule fallback (`llmExtract.ts`).

## Checklist

| # | Completion Item | Status | Evidence |
|---|---|---|---|
| 1 | Stage 1 completion items still pass | PASS | All Stage 1 unit (49) & integration (12) tests + `stt` pytest (12) pass unchanged |
| 2 | `scripts/verify-stage2.sh` created | PASS | Added [scripts/verify-stage2.sh](scripts/verify-stage2.sh); all underlying checks (`npm run verify`, `npm run test:coverage`, `pytest`) exited 0 |
| 3 | State machine transition & guard coverage | PASS | `UT-SM-01`–`UT-SM-18` (17 tests) pass in `visitMachine.test.ts`; `SAVE` guard blocks saving outside `CONFIRMING` after `YES` |
| 4 | Missing-field follow-up (`IT-FLOW-01`) | PASS | `IT-FLOW-01` in `flows.test.ts` extracts visit, asks `vaccineDue`, accepts `penta`, reads back, and saves 1 row |
| 5 | Spoken correction (`IT-FLOW-02`) | PASS | `IT-FLOW-02` in `flows.test.ts` parses `"Tuesday nahi Wednesday"`, updates only `nextVisitDate`, and saves `2026-03-04` |
| 6 | Low-confidence retry + silence fallback | PASS | `UT-CONF-01`–`05`, `UT-SM-10`, `UT-SM-11`, `streamingSilence.test.ts`, and `FallbackPicker.tsx` |
| 7 | Mixed language & reply language (`UT-LANG-01`–`06`) | PASS | `language.test.ts` (6/6) and `LanguageToggle.tsx` |
| 8 | Danger sign + negation (`IT-FLOW-03`, `UT-EXT-07`) | PASS | `IT-FLOW-03` in `flows.test.ts`, `UT-EXT-06`, `UT-EXT-07`, `UT-SM-13` |
| 9 | Streaming WebSocket `/ws` + HTTP fallback | PASS | `PT-10` in `stt/tests/test_stt.py` passes; `useStreamingStt.ts` reconnects once then falls back |
| 10 | LLM extraction with Zod & timeout fallback | PASS | `UT-VALID-04`, `IT-API-05`–`07` pass with mocked Ollama (merge, `llm_invalid`, `llm_timeout`) |
| 11 | Coverage for `src/lib` >= 90%, overall >= 80% | PARTIAL | `src/lib` is **91.96%** (>=90%), overall is **80.63%** (>=80%), `src/machine` is **87.68%**, `src/lib/voice` is **68.89%** |
| 12 | No skipped tests, no TODOs | PASS | 0 skipped tests, 0 TODOs, 118/118 Vitest + 14/14 pytest pass |

## Test Results

- **Web Unit (`npm run test:unit`)**: 14 files, **100/100 passed**.
- **Web Integration (`npm run test:integration`)**: 4 files, **18/18 passed** (against live PostgreSQL).
- **Web Coverage (`npm run test:coverage`)**: **80.63% overall**, **91.96% `src/lib`**, **87.68% `src/machine`**.
- **STT (`pytest`)**: **14/14 passed** (`PT-01`–`PT-12`), **91% coverage**.

## Known Limits

- Playwright browser E2E tests (`E2E-01`–`E2E-09`) with recorded `.wav` fixtures are deferred to Stage 3 (`T3.9`).
- `useStreamingStt.ts` WebSocket client hook has unit tests for `downsampleToPcm16` but not a full mocked `WebSocket` browser integration test.

## Next Stage Readiness

**Ready for human review** before starting **Stage 3** (`T3.1`–`T3.10`).
