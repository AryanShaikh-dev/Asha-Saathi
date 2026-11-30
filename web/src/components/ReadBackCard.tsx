'use client';

import { ExtractedDraft } from '@/lib/extract';
import { RequiredField } from '@/lib/planner';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';

export interface ReadBackCardProps {
  draft: ExtractedDraft;
  lang: PromptLanguage;
  activeField?: RequiredField | null;
  showConfirmButtons: boolean;
  disabled?: boolean;
  onConfirmYes: () => void;
  onConfirmNo: () => void;
}

function FieldRow({
  label,
  value,
  isFilled,
  isActive = false,
}: {
  label: string;
  value: string;
  isFilled: boolean;
  isActive?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-1 rounded-xl border px-3.5 py-2.5 transition-all ${
        isActive
          ? 'border-[var(--accent-blue)] bg-[var(--accent-blue)]/10 ring-1 ring-[var(--accent-blue)]/40'
          : isFilled
            ? 'border-emerald-500/30 bg-emerald-500/5'
            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60'
      }`}
    >
      <dt className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        <span>{label}</span>
        {isActive ? (
          <span className="rounded-full bg-[var(--accent-blue)]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-blue-h)]">
            🎤
          </span>
        ) : isFilled ? (
          <span className="text-emerald-400">✓</span>
        ) : null}
      </dt>
      <dd
        className={`text-base font-semibold ${
          isFilled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

export function ReadBackCard({
  draft,
  lang,
  activeField = null,
  showConfirmButtons,
  disabled = false,
  onConfirmYes,
  onConfirmNo,
}: ReadBackCardProps) {
  const visitTypeText = draft.visitType
    ? formatPrompt(`visitType_${draft.visitType}` as PromptKey, lang)
    : '—';

  const hasAge = draft.childAgeMonths !== null && draft.childAgeMonths !== undefined;

  return (
    <section
      className="glass-card p-5 animate-slide-up"
      aria-label={formatPrompt('ui.extractedTitle', lang)}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          {formatPrompt('ui.extractedTitle', lang)}
        </h2>
        {draft.referralFlag && (
          <span
            role="alert"
            className="flex items-center gap-1 rounded-full border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/15 px-3 py-1 text-xs font-bold text-[var(--accent-red-h)]"
          >
            <span aria-label="Warning">⚠</span>
            {formatPrompt('ui.referralBadge', lang)}
          </span>
        )}
      </div>

      {/* Fields grid */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FieldRow
          label={formatPrompt('ui.fieldName', lang)}
          value={draft.beneficiaryName ?? '—'}
          isFilled={Boolean(draft.beneficiaryName)}
          isActive={activeField === 'beneficiaryName'}
        />
        <FieldRow
          label={formatPrompt('ui.fieldVisitType', lang)}
          value={visitTypeText}
          isFilled={Boolean(draft.visitType)}
          isActive={activeField === 'visitType'}
        />
        <FieldRow
          label={formatPrompt('ui.fieldAge', lang)}
          value={
            hasAge ? formatPrompt('readBackAge', lang, { age: draft.childAgeMonths! }) : '—'
          }
          isFilled={hasAge}
        />
        <FieldRow
          label={formatPrompt('ui.fieldNextVisit', lang)}
          value={draft.nextVisitDate ?? '—'}
          isFilled={Boolean(draft.nextVisitDate)}
          isActive={activeField === 'nextVisitDate'}
        />
        <FieldRow
          label={formatPrompt('ui.fieldVaccine', lang)}
          value={draft.vaccineDue ?? '—'}
          isFilled={Boolean(draft.vaccineDue)}
          isActive={activeField === 'vaccineDue'}
        />
        <FieldRow
          label={formatPrompt('ui.fieldTopic', lang)}
          value={draft.topic ?? '—'}
          isFilled={Boolean(draft.topic)}
        />
      </dl>

      {/* Confirm buttons */}
      {showConfirmButtons && (
        <div className="mt-5 flex flex-wrap gap-3" role="group" aria-label="Confirmation">
          <button
            id="confirm-yes"
            type="button"
            onClick={onConfirmYes}
            disabled={disabled}
            className="min-h-[56px] min-w-[56px] flex-1 rounded-xl bg-[var(--accent-green)] px-6 py-3 text-lg font-bold text-white hover:bg-[var(--accent-green-h)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] disabled:opacity-40 transition-all"
          >
            ✓ {formatPrompt('ui.yes', lang)}
          </button>
          <button
            id="confirm-no"
            type="button"
            onClick={onConfirmNo}
            disabled={disabled}
            className="min-h-[56px] min-w-[56px] flex-1 rounded-xl border border-[var(--border-muted)] bg-[var(--bg-elevated)] px-6 py-3 text-lg font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)] disabled:opacity-40 transition-all"
          >
            ✗ {formatPrompt('ui.no', lang)}
          </button>
        </div>
      )}
    </section>
  );
}
