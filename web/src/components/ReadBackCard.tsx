'use client';

import { ExtractedDraft } from '@/lib/extract';
import { CorrectionField } from '@/lib/intent';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';

export interface ReadBackCardProps {
  draft: ExtractedDraft;
  lang: PromptLanguage;
  activeField?: CorrectionField | null;
  showConfirmButtons: boolean;
  disabled?: boolean;
  onConfirmYes: () => void;
  onConfirmNo: () => void;
  onEdit?: () => void;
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
          ? 'border-neutral-400 bg-neutral-800 ring-1 ring-neutral-500'
          : isFilled
            ? 'border-neutral-700 bg-neutral-900/80'
            : 'border-neutral-800 bg-neutral-900/40'
      }`}
    >
      <dt className="flex items-center justify-between gap-2 text-xs font-medium uppercase tracking-wide text-neutral-400">
        <span>{label}</span>
        {isActive ? (
          <span className="rounded-md bg-neutral-700 px-2 py-0.5 text-[10px] font-medium text-neutral-100">
            🎤
          </span>
        ) : isFilled ? (
          <span className="rounded-md bg-green-900/20 px-1.5 py-0.5 text-[10px] font-medium text-green-400">✓</span>
        ) : null}
      </dt>
      <dd
        className={`text-sm sm:text-base font-medium ${
          isFilled ? 'text-neutral-100' : 'text-neutral-500'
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
  onEdit,
}: ReadBackCardProps) {
  const visitTypeText = draft.visitType
    ? formatPrompt(`visitType_${draft.visitType}` as PromptKey, lang)
    : '—';

  const hasAge = draft.childAgeMonths !== null && draft.childAgeMonths !== undefined;

  return (
    <section
      className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4 sm:p-5 animate-slide-up"
      aria-label={formatPrompt('ui.extractedTitle', lang)}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-base sm:text-lg font-semibold text-neutral-100">
          {formatPrompt('ui.extractedTitle', lang)}
        </h2>
        {draft.referralFlag && (
          <span
            role="alert"
            className="flex items-center gap-1 rounded-md bg-red-900/30 px-2.5 py-1 text-xs font-medium text-red-300"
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
          isActive={activeField === 'childAgeMonths'}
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
        <div className="mt-6 pt-4 border-t border-neutral-800 flex flex-wrap gap-3" role="group" aria-label="Confirmation">
          <button
            id="confirm-yes"
            type="button"
            onClick={onConfirmYes}
            disabled={disabled}
            className="min-h-[48px] min-w-[56px] flex-1 rounded-xl bg-neutral-100 px-6 py-2.5 text-sm sm:text-base font-medium text-neutral-900 hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-400 disabled:opacity-40 transition-all"
          >
            ✓ {formatPrompt('ui.yes', lang)}
          </button>
          <button
            id="confirm-no"
            type="button"
            onClick={onConfirmNo}
            disabled={disabled}
            className="min-h-[48px] min-w-[56px] flex-1 rounded-xl border border-neutral-700 bg-transparent px-6 py-2.5 text-sm sm:text-base font-medium text-neutral-200 hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-500 disabled:opacity-40 transition-all"
          >
            ✗ {formatPrompt('ui.no', lang)}
          </button>
          {onEdit && (
            <button
              id="confirm-edit"
              type="button"
              onClick={onEdit}
              disabled={disabled}
              className="min-h-[48px] min-w-[56px] rounded-xl border border-neutral-700 bg-transparent px-5 py-2.5 text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-500 disabled:opacity-40 transition-all"
            >
              ✎ Edit
            </button>
          )}
        </div>
      )}
    </section>
  );
}
