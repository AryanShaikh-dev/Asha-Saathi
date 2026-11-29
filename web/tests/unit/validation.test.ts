import { describe, expect, it } from 'vitest';
import { parseLlmJsonOutput } from '@/lib/llmExtract';
import { CreateVisitRecordSchema } from '@/lib/validation';

const VALID_BASE = {
  clientId: '11111111-1111-4111-8111-111111111111',
  beneficiaryName: 'Savita',
  visitType: 'vaccination_followup' as const,
  childAgeMonths: 3,
  topic: 'vaccination',
  vaccineDue: 'Pentavalent',
  nextVisitDate: '2026-03-03',
  dangerSigns: ['fever'] as const,
  referralFlag: true,
  language: 'mr' as const,
  source: 'voice' as const,
  confidence: { beneficiaryName: 0.9 },
};

describe('validation (UT-VALID-01 to UT-VALID-03)', () => {
  it('UT-VALID-01: valid record passes', () => {
    const res = CreateVisitRecordSchema.safeParse(VALID_BASE);
    expect(res.success).toBe(true);
  });

  it('UT-VALID-02: rejects invalid date, unknown visitType, and out-of-range childAgeMonths with field paths', () => {
    const res = CreateVisitRecordSchema.safeParse({
      ...VALID_BASE,
      nextVisitDate: '2026-02-30',
      visitType: 'dental_checkup',
      childAgeMonths: 70,
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      const fields = res.error.flatten().fieldErrors;
      expect(fields.nextVisitDate).toBeDefined();
      expect(fields.visitType).toBeDefined();
      expect(fields.childAgeMonths).toBeDefined();
    }

    const negAge = CreateVisitRecordSchema.safeParse({
      ...VALID_BASE,
      childAgeMonths: -1,
    });
    expect(negAge.success).toBe(false);
    if (!negAge.success) {
      expect(negAge.error.flatten().fieldErrors.childAgeMonths).toBeDefined();
    }
  });

  it('UT-VALID-03: strips unknown keys and rejects unknown danger signs', () => {
    const withExtra = CreateVisitRecordSchema.safeParse({
      ...VALID_BASE,
      unknownExtraKey: 'should-be-stripped',
    });
    expect(withExtra.success).toBe(true);
    if (withExtra.success) {
      expect('unknownExtraKey' in withExtra.data).toBe(false);
    }

    const badDanger = CreateVisitRecordSchema.safeParse({
      ...VALID_BASE,
      dangerSigns: ['unknown_sign'],
    });
    expect(badDanger.success).toBe(false);
    if (!badDanger.success) {
      expect(badDanger.error.flatten().fieldErrors.dangerSigns).toBeDefined();
    }
  });

  it('UT-VALID-04: validates LLM JSON output, extracts fenced JSON, rejects prose and wrong types', () => {
    const validObj = {
      beneficiaryName: 'Savita',
      visitType: 'vaccination_followup',
      childAgeMonths: 3,
      topic: 'vaccination',
      vaccineDue: 'Pentavalent',
      nextVisitDate: '2026-03-03',
      dangerSigns: [],
    };
    const validJson = JSON.stringify(validObj);

    expect(parseLlmJsonOutput(validJson)).toEqual(validObj);
    expect(parseLlmJsonOutput(`\`\`\`json\n${validJson}\n\`\`\``)).toEqual(validObj);
    expect(parseLlmJsonOutput(`Here is the JSON: ${validJson}`)).toBeNull();
    expect(parseLlmJsonOutput(JSON.stringify({ ...validObj, childAgeMonths: 'three' }))).toBeNull();
  });
});
