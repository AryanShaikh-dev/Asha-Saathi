'use client';

import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { RequiredField } from '@/lib/planner';

export interface QuestionCardProps {
  field: RequiredField | null;
  lang: PromptLanguage;
}

function questionKey(field: RequiredField | null): PromptKey {
  switch (field) {
    case 'beneficiaryName':
      return 'askName';
    case 'visitType':
      return 'askVisitType';
    case 'nextVisitDate':
      return 'askNextVisitDate';
    case 'vaccineDue':
      return 'askVaccineDue';
    default:
      return 'askWhichField';
  }
}

export function QuestionCard({ field, lang }: QuestionCardProps) {
  return (
    <section
      aria-live="polite"
      className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm"
    >
      <p className="text-xl font-bold text-amber-950">{formatPrompt(questionKey(field), lang)}</p>
    </section>
  );
}
