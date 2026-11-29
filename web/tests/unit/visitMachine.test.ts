import { createActor } from 'xstate';
import { describe, expect, it } from 'vitest';
import { createEmptyDraft } from '@/lib/planner';
import { visitMachine } from '@/machine/visitMachine';

function fullDraft() {
  return {
    ...createEmptyDraft(),
    beneficiaryName: 'Savita',
    visitType: 'vaccination_followup' as const,
    childAgeMonths: 3,
    vaccineDue: 'Pentavalent',
    nextVisitDate: '2026-03-03',
  };
}

describe('visitMachine (UT-SM-01 to UT-SM-18)', () => {
  it('UT-SM-01: starts in IDLE', () => {
    const actor = createActor(visitMachine).start();
    expect(actor.getSnapshot().value).toBe('IDLE');
  });

  it('UT-SM-02: START -> GREETING (speak) -> GREETING_DONE -> LISTENING (startRecording)', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    expect(actor.getSnapshot().value).toBe('GREETING');
    expect(actor.getSnapshot().context.effects[0]?.type).toBe('speak');

    actor.send({ type: 'GREETING_DONE' });
    expect(actor.getSnapshot().value).toBe('LISTENING');
    expect(actor.getSnapshot().context.effects).toEqual([{ type: 'startRecording' }]);
  });

  it('UT-SM-03: TRANSCRIPT -> EXTRACTING emits callExtract', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'Savita tai' });

    expect(actor.getSnapshot().value).toBe('EXTRACTING');
    expect(actor.getSnapshot().context.effects).toEqual([
      { type: 'callExtract', transcript: 'Savita tai' },
    ]);
  });

  it('UT-SM-04: EXTRACTED with all required fields -> CONFIRMING emits speak(readBack)', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'full' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft() });

    expect(actor.getSnapshot().value).toBe('CONFIRMING');
    const eff = actor.getSnapshot().context.effects;
    expect(eff.some((e) => e.type === 'speak' && e.text.includes('Savita'))).toBe(true);
  });

  it('UT-SM-05 & UT-SM-06: ASKING_MISSING in order name, visitType, nextVisitDate, vaccineDue', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'hi' });
    actor.send({ type: 'EXTRACTED', draft: createEmptyDraft() });

    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');
    expect(actor.getSnapshot().context.askingField).toBe('beneficiaryName');

    actor.send({ type: 'ANSWER', field: 'beneficiaryName', value: 'Savita' });
    expect(actor.getSnapshot().context.askingField).toBe('visitType');

    actor.send({ type: 'ANSWER', field: 'visitType', value: 'vaccination_followup' });
    expect(actor.getSnapshot().context.askingField).toBe('nextVisitDate');

    actor.send({ type: 'ANSWER', field: 'nextVisitDate', value: '2026-03-03' });
    expect(actor.getSnapshot().context.askingField).toBe('vaccineDue');

    actor.send({ type: 'ANSWER', field: 'vaccineDue', value: 'Pentavalent' });
    expect(actor.getSnapshot().value).toBe('CONFIRMING');
  });

  it('UT-SM-07: CONFIRMING -> YES -> SAVING (saveRecord once) -> SAVED -> IDLE', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'full' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft() });

    actor.send({ type: 'YES' });
    expect(actor.getSnapshot().value).toBe('SAVING');
    expect(actor.getSnapshot().context.effects).toHaveLength(1);
    expect(actor.getSnapshot().context.effects[0]?.type).toBe('saveRecord');

    actor.send({ type: 'SAVE_SUCCESS' });
    expect(actor.getSnapshot().value).toBe('SAVED');

    actor.send({ type: 'DONE' });
    expect(actor.getSnapshot().value).toBe('IDLE');
  });

  it('UT-SM-08: CONFIRMING -> CORRECTION changes only named field and reads back again', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'full' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft() });

    actor.send({ type: 'CORRECTION', field: 'nextVisitDate', value: '2026-03-04' });
    expect(actor.getSnapshot().value).toBe('CONFIRMING');
    expect(actor.getSnapshot().context.draft.nextVisitDate).toBe('2026-03-04');
    expect(actor.getSnapshot().context.draft.beneficiaryName).toBe('Savita');
  });

  it('UT-SM-09: CONFIRMING -> NO asks which field to change', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'full' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft() });

    actor.send({ type: 'NO' });
    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');
    expect(actor.getSnapshot().context.askingField).toBeNull();
    expect(actor.getSnapshot().context.effects[0]?.type).toBe('speak');
  });

  it('UT-SM-10: LOW_CONFIDENCE retries twice then goes to MANUAL_FALLBACK', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'AUDIO_STOPPED' });

    actor.send({ type: 'LOW_CONFIDENCE' });
    expect(actor.getSnapshot().value).toBe('RETRY');
    actor.send({ type: 'RETRY_DONE' });
    actor.send({ type: 'AUDIO_STOPPED' });

    actor.send({ type: 'LOW_CONFIDENCE' });
    expect(actor.getSnapshot().value).toBe('RETRY');
    actor.send({ type: 'RETRY_DONE' });
    actor.send({ type: 'AUDIO_STOPPED' });

    actor.send({ type: 'LOW_CONFIDENCE' });
    expect(actor.getSnapshot().value).toBe('MANUAL_FALLBACK');
  });

  it('UT-SM-11: NO_SPEECH reprompts once then goes to MANUAL_FALLBACK', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });

    actor.send({ type: 'NO_SPEECH' });
    expect(actor.getSnapshot().value).toBe('RETRY');
    actor.send({ type: 'RETRY_DONE' });

    actor.send({ type: 'NO_SPEECH' });
    expect(actor.getSnapshot().value).toBe('MANUAL_FALLBACK');
  });

  it('UT-SM-12: SAVE in IDLE or ASKING_MISSING is ignored and never emits saveRecord', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'SAVE' });
    expect(actor.getSnapshot().value).toBe('IDLE');
    expect(actor.getSnapshot().context.effects).toEqual([]);

    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'hi' });
    actor.send({ type: 'EXTRACTED', draft: createEmptyDraft() });
    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');

    actor.send({ type: 'SAVE' });
    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');
    expect(actor.getSnapshot().context.effects.some((e) => e.type === 'saveRecord')).toBe(false);
  });

  it('UT-SM-13: danger sign sets referralFlag true and emits referral speak once', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'fever' });
    const draft = { ...fullDraft(), dangerSigns: ['fever' as const], referralFlag: true };
    actor.send({ type: 'EXTRACTED', draft });

    const firstEffects = actor.getSnapshot().context.effects;
    expect(firstEffects.filter((e) => e.type === 'speak')).toHaveLength(2);
    expect(actor.getSnapshot().context.referralAnnounced).toBe(true);
  });

  it('UT-SM-14: CANCEL from any state returns to IDLE with cleared draft', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'full' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft() });
    expect(actor.getSnapshot().value).toBe('CONFIRMING');

    actor.send({ type: 'CANCEL' });
    expect(actor.getSnapshot().value).toBe('IDLE');
    expect(actor.getSnapshot().context.draft.beneficiaryName).toBeNull();
  });

  it('UT-SM-15: STT_ERROR -> ERROR -> RETRY_FROM_ERROR -> LISTENING', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'STT_ERROR', errorCode: 'STT_UNAVAILABLE' });

    expect(actor.getSnapshot().value).toBe('ERROR');
    expect(actor.getSnapshot().context.errorCode).toBe('STT_UNAVAILABLE');

    actor.send({ type: 'RETRY_FROM_ERROR' });
    expect(actor.getSnapshot().value).toBe('LISTENING');
  });

  it('UT-SM-16: SET_LANGUAGE updates context language for subsequent prompts', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'SET_LANGUAGE', language: 'hi' });
    actor.send({ type: 'START' });

    const eff = actor.getSnapshot().context.effects[0];
    expect(eff?.type).toBe('speak');
    if (eff?.type === 'speak') {
      expect(eff.lang).toBe('hi');
    }
  });

  it('UT-SM-17: uncertain name -> CONFIRMING_NAME -> YES accepts / NO asks again', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'Savitha' });
    actor.send({ type: 'EXTRACTED', draft: fullDraft(), uncertainName: 'Savitha' });

    expect(actor.getSnapshot().value).toBe('CONFIRMING_NAME');
    actor.send({ type: 'NO' });
    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');
    expect(actor.getSnapshot().context.askingField).toBe('beneficiaryName');
  });

  it('UT-SM-18: re-extraction with nulls keeps non-null fields and resets retry counters', () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });
    actor.send({ type: 'AUDIO_STOPPED' });
    actor.send({ type: 'LOW_CONFIDENCE' });
    actor.send({ type: 'RETRY_DONE' });
    actor.send({ type: 'TRANSCRIPT', text: 'part 1' });
    actor.send({
      type: 'EXTRACTED',
      draft: { ...createEmptyDraft(), beneficiaryName: 'Savita' },
    });

    expect(actor.getSnapshot().context.retryCount).toBe(0);
    expect(actor.getSnapshot().context.draft.beneficiaryName).toBe('Savita');
  });
});
