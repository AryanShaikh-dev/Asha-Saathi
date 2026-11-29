// @vitest-environment node
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { createActor } from 'xstate';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { extractFields } from '@/lib/extract';
import { parseIntent } from '@/lib/intent';
import { createVisitRecord } from '@/lib/recordsRepo';
import { visitMachine } from '@/machine/visitMachine';

const REF_DATE = new Date('2026-03-02T00:00:00Z');
const TEST_DB_URL = process.env.DATABASE_URL ?? 'postgresql://asha:asha@localhost:5433/asha';

const testPrisma = new PrismaClient({
  datasources: { db: { url: TEST_DB_URL } },
});

describe('Stage 2 end-to-end flows without browser (IT-FLOW-01 to IT-FLOW-03)', () => {
  beforeEach(async () => {
    await testPrisma.visitRecord.deleteMany();
  });

  afterAll(async () => {
    await testPrisma.visitRecord.deleteMany();
    await testPrisma.$disconnect();
  });

  it('IT-FLOW-01: transcript -> extract -> ask vaccine -> answer penta -> read-back -> YES -> saved', async () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });

    const transcript =
      'Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Vaccination ke baare mein poochha. Agli visit Tuesday ko.';
    actor.send({ type: 'TRANSCRIPT', text: transcript });
    actor.send({
      type: 'EXTRACTED',
      draft: extractFields(transcript, { referenceDate: REF_DATE }),
    });

    expect(actor.getSnapshot().value).toBe('ASKING_MISSING');
    expect(actor.getSnapshot().context.askingField).toBe('vaccineDue');

    const ans = extractFields('penta', { referenceDate: REF_DATE });
    actor.send({ type: 'ANSWER', field: 'vaccineDue', value: ans.vaccineDue! });
    expect(actor.getSnapshot().value).toBe('CONFIRMING');

    actor.send({ type: 'YES' });
    expect(actor.getSnapshot().value).toBe('SAVING');

    const draft = actor.getSnapshot().context.draft;
    await createVisitRecord(testPrisma, {
      clientId: crypto.randomUUID(),
      beneficiaryName: draft.beneficiaryName!,
      visitType: draft.visitType!,
      childAgeMonths: draft.childAgeMonths,
      topic: draft.topic,
      vaccineDue: draft.vaccineDue,
      nextVisitDate: draft.nextVisitDate!,
      dangerSigns: draft.dangerSigns,
      referralFlag: draft.referralFlag,
      language: 'mr',
      source: 'voice',
      confidence: {},
    });

    actor.send({ type: 'SAVE_SUCCESS' });
    expect(actor.getSnapshot().value).toBe('SAVED');

    const rows = await testPrisma.visitRecord.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.beneficiaryName).toBe('Savita');
    expect(rows[0]?.vaccineDue).toBe('Pentavalent');
  });

  it('IT-FLOW-02: read-back -> "Tuesday nahi Wednesday" -> YES saves Wednesday', async () => {
    const actor = createActor(visitMachine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'GREETING_DONE' });

    const draft = extractFields(
      'Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Penta vaccine. Agli visit Tuesday ko.',
      { referenceDate: REF_DATE }
    );
    actor.send({ type: 'TRANSCRIPT', text: 'visit' });
    actor.send({ type: 'EXTRACTED', draft });
    expect(actor.getSnapshot().value).toBe('CONFIRMING');

    const correction = parseIntent('Tuesday nahi Wednesday', { referenceDate: REF_DATE });
    expect(correction.type).toBe('CORRECTION');
    if (correction.type === 'CORRECTION') {
      actor.send({
        type: 'CORRECTION',
        field: correction.field,
        value: correction.normalizedValue ?? correction.value,
      });
    }

    expect(actor.getSnapshot().value).toBe('CONFIRMING');
    expect(actor.getSnapshot().context.draft.nextVisitDate).toBe('2026-03-04');
    expect(actor.getSnapshot().context.draft.beneficiaryName).toBe('Savita');

    actor.send({ type: 'YES' });
    const finalDraft = actor.getSnapshot().context.draft;
    await createVisitRecord(testPrisma, {
      clientId: crypto.randomUUID(),
      beneficiaryName: finalDraft.beneficiaryName!,
      visitType: finalDraft.visitType!,
      nextVisitDate: finalDraft.nextVisitDate!,
      dangerSigns: finalDraft.dangerSigns,
      language: 'mr',
      source: 'voice',
      confidence: {},
    });

    const rows = await testPrisma.visitRecord.findMany();
    expect(rows[0]?.nextVisitDate.toISOString().slice(0, 10)).toBe('2026-03-04');
  });

  it('IT-FLOW-03: transcript with fever sets referralFlag true; negated fever keeps it false', () => {
    const pos = extractFields('Savita tai, bachcha ko bukhar hai, Tuesday', {
      referenceDate: REF_DATE,
    });
    expect(pos.referralFlag).toBe(true);
    expect(pos.dangerSigns).toContain('fever');

    const neg = extractFields('Savita tai, bukhar nahi hai, Tuesday', {
      referenceDate: REF_DATE,
    });
    expect(neg.referralFlag).toBe(false);
    expect(neg.dangerSigns).toEqual([]);
  });
});
