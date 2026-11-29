import { ExtractedDraft } from '@/lib/extract';

export type RequiredField = 'beneficiaryName' | 'visitType' | 'nextVisitDate' | 'vaccineDue';

export function requiredFields(draft: Pick<ExtractedDraft, 'visitType'>): RequiredField[] {
  const fields: RequiredField[] = ['beneficiaryName', 'visitType', 'nextVisitDate'];
  if (draft.visitType === 'vaccination_followup') {
    fields.push('vaccineDue');
  }
  return fields;
}

export function nextMissing(draft: ExtractedDraft): RequiredField | null {
  for (const field of requiredFields(draft)) {
    const value = draft[field];
    if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
      return field;
    }
  }
  return null;
}

export function createEmptyDraft(): ExtractedDraft {
  return {
    beneficiaryName: null,
    visitType: null,
    childAgeMonths: null,
    topic: null,
    vaccineDue: null,
    nextVisitDate: null,
    dangerSigns: [],
    referralFlag: false,
    confidence: {},
    warnings: [],
  };
}
