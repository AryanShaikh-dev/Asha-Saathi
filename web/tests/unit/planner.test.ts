import { describe, expect, it } from 'vitest';
import { createEmptyDraft, nextMissing, requiredFields } from '@/lib/planner';

describe('planner (T2.2)', () => {
  it('requires name, visitType, nextVisitDate, and vaccineDue only for vaccination_followup', () => {
    expect(requiredFields({ visitType: 'pregnancy_checkup' })).toEqual([
      'beneficiaryName',
      'visitType',
      'nextVisitDate',
    ]);
    expect(requiredFields({ visitType: 'vaccination_followup' })).toEqual([
      'beneficiaryName',
      'visitType',
      'nextVisitDate',
      'vaccineDue',
    ]);
  });

  it('returns missing fields in order: beneficiaryName -> visitType -> nextVisitDate -> vaccineDue', () => {
    const draft = createEmptyDraft();
    expect(nextMissing(draft)).toBe('beneficiaryName');

    draft.beneficiaryName = 'Savita';
    expect(nextMissing(draft)).toBe('visitType');

    draft.visitType = 'vaccination_followup';
    expect(nextMissing(draft)).toBe('nextVisitDate');

    draft.nextVisitDate = '2026-03-03';
    expect(nextMissing(draft)).toBe('vaccineDue');

    draft.vaccineDue = 'Pentavalent';
    expect(nextMissing(draft)).toBeNull();
  });
});
