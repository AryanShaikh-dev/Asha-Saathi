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
      className="glass-card border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/5 p-5 animate-slide-up"
    >
      <div className="flex items-center gap-2">
        <span className="text-2xl" aria-hidden="true">❓</span>
        <p className="text-xl font-bold text-[var(--accent-amber)]">
          {formatPrompt(questionKey(field), lang)}
        </p>
      </div>
    </section>
  );
}
