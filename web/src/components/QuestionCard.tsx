'use client';

import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { CorrectionField } from '@/lib/intent';

export interface QuestionCardProps {
  field: CorrectionField | null;
  lang: PromptLanguage;
}

function questionKey(field: CorrectionField | null): PromptKey {
  switch (field) {
    case 'beneficiaryName':
      return 'askName';
    case 'visitType':
      return 'askVisitType';
    case 'nextVisitDate':
      return 'askNextVisitDate';
    case 'vaccineDue':
      return 'askVaccineDue';
    case 'childAgeMonths':
      return 'askAge';
    default:
      return 'askWhichField';
  }
}

export function QuestionCard({ field, lang }: QuestionCardProps) {
  return (
    <section
      aria-live="polite"
      className="rounded-xl border border-yellow-900/50 bg-yellow-950/20 p-4 animate-slide-up"
    >
      <div className="flex items-center gap-2.5">
        <span className="text-xl" aria-hidden="true">❓</span>
        <p className="text-base sm:text-lg font-semibold text-yellow-300">
          {formatPrompt(questionKey(field), lang)}
        </p>
      </div>
    </section>
  );
}
