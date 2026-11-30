'use client';

import { useState } from 'react';
import { formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';

export interface RecordListProps {
  records: VisitRecordDto[];
  lang: PromptLanguage;
  onDelete?: (id: string) => Promise<void>;
  onExportCsv?: () => void;
}

function VisitTypePill({ visitType, lang }: { visitType: VisitRecordDto['visitType']; lang: PromptLanguage }) {
  const colors: Record<string, string> = {
    pregnancy_checkup: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
    newborn_visit: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
    vaccination_followup: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${colors[visitType] ?? 'border-[var(--border-subtle)] text-[var(--text-muted)]'}`}
    >
      {formatPrompt(`visitType_${visitType}` as PromptKey, lang)}
    </span>
  );
}

export function RecordList({ records, lang, onDelete, onExportCsv }: RecordListProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeleteClick = (id: string) => {
    setPendingDeleteId(id);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    setPendingDeleteId(null);
    if (onDelete) await onDelete(id);
    setDeletingId(null);
  };

  return (
    <section
      className="surface-card p-5 animate-fade-in"
      aria-label={formatPrompt('ui.savedTitle', lang)}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          {formatPrompt('ui.savedTitle', lang)}
          {records.length > 0 && (
            <span className="ml-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)]">
              {records.length}
            </span>
          )}
        </h2>
        {records.length > 0 && onExportCsv && (
          <button
            id="export-csv-btn"
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 min-h-[40px] rounded-xl border border-[var(--accent-green)]/40 bg-[var(--accent-green)]/10 px-4 py-2 text-sm font-semibold text-[var(--accent-green-h)] hover:bg-[var(--accent-green)]/20 transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)]"
            aria-label={formatPrompt('ui.exportCsv', lang)}
          >
            <span aria-hidden="true">⬇</span> {formatPrompt('ui.exportCsv', lang)}
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <span className="text-4xl opacity-40" aria-hidden="true">📋</span>
          <p className="text-[var(--text-muted)]">{formatPrompt('ui.noSavedRecords', lang)}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Visit records list">
          {records.map((rec, idx) => (
            <li
              key={rec.id}
              id={`record-${idx + 1}`}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 transition-all hover:border-[var(--border-muted)] animate-fade-in"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                {/* Main info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <p className="text-base font-semibold text-[var(--text-primary)] truncate">
                      {rec.beneficiaryName}
                    </p>
                    {rec.referralFlag && (
                      <span
                        role="img"
                        aria-label="Danger sign - referral needed"
                        className="rounded-full border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/15 px-2 py-0.5 text-xs font-bold text-[var(--accent-red-h)]"
                      >
                        ⚠ {formatPrompt('ui.referralBadge', lang)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <VisitTypePill visitType={rec.visitType} lang={lang} />
                    {rec.vaccineDue && (
                      <span className="text-xs text-[var(--accent-amber)]">💉 {rec.vaccineDue}</span>
                    )}
                    <span className="text-[var(--text-muted)]">
                      📅 {rec.nextVisitDate}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    {new Date(rec.createdAt).toLocaleString()}
                  </p>
                </div>

                {/* Delete button / confirm */}
                <div className="flex items-center gap-2 shrink-0">
                  {pendingDeleteId === rec.id ? (
                    <div className="flex flex-col items-end gap-1.5 animate-slide-up">
                      <p className="text-xs text-[var(--accent-red-h)] font-semibold">
                        {formatPrompt('ui.deleteConfirm', lang)}
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          id={`confirm-delete-${idx + 1}`}
                          onClick={() => void handleConfirmDelete(rec.id)}
                          className="min-h-[36px] rounded-lg border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/15 px-3 py-1 text-xs font-bold text-[var(--accent-red-h)] hover:bg-[var(--accent-red)]/30 transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-red-h)]"
                          aria-label={`${formatPrompt('ui.confirmDelete', lang)} ${rec.beneficiaryName}`}
                        >
                          {formatPrompt('ui.confirmDelete', lang)}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-green-h)]"
                        >
                          {formatPrompt('ui.cancelDelete', lang)}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      id={`delete-record-${idx + 1}`}
                      onClick={() => handleDeleteClick(rec.id)}
                      disabled={deletingId === rec.id}
                      aria-label={`${formatPrompt('ui.deleteRecord', lang)} ${rec.beneficiaryName}`}
                      className="min-h-[36px] min-w-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)] hover:border-[var(--accent-red)]/40 hover:text-[var(--accent-red-h)] transition-all focus:outline-none focus:ring-2 focus:ring-[var(--accent-red-h)] disabled:opacity-30"
                    >
                      {deletingId === rec.id ? '...' : '🗑'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
