import { assign, setup } from 'xstate';
import { ExtractedDraft, mergeDraft } from '@/lib/extract';
import { createEmptyDraft, nextMissing, RequiredField } from '@/lib/planner';
import { buildReadBack, formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';

export type MachineEffect =
  | { type: 'speak'; text: string; lang: PromptLanguage }
  | { type: 'startRecording' }
  | { type: 'callExtract'; transcript: string }
  | { type: 'saveRecord'; draft: ExtractedDraft };

export interface VisitMachineContext {
  draft: ExtractedDraft;
  language: PromptLanguage;
  retryCount: number;
  silenceCount: number;
  lastPrompt: string;
  askingField: RequiredField | null;
  pendingNameConfirmation: string | null;
  confirmedForSave: boolean;
  referralAnnounced: boolean;
  errorCode: string | null;
  effects: MachineEffect[];
}

export type VisitMachineEvent =
  | { type: 'START' }
  | { type: 'GREETING_DONE' }
  | { type: 'AUDIO_STOPPED' }
  | { type: 'TRANSCRIPT'; text: string }
  | { type: 'EXTRACTED'; draft: ExtractedDraft; uncertainName?: string | null }
  | { type: 'ANSWER'; field: RequiredField; value: string }
  | { type: 'MANUAL_SUBMIT'; draft: ExtractedDraft }
  | { type: 'YES' }
  | { type: 'NO' }
  | { type: 'CORRECTION'; field: keyof ExtractedDraft; value: string | number | null }
  | { type: 'SAVE' }
  | { type: 'SAVE_SUCCESS' }
  | { type: 'SAVE_ERROR'; errorCode: string }
  | { type: 'LOW_CONFIDENCE' }
  | { type: 'NO_SPEECH' }
  | { type: 'RETRY_DONE' }
  | { type: 'STT_ERROR'; errorCode: string }
  | { type: 'RETRY_FROM_ERROR' }
  | { type: 'SET_LANGUAGE'; language: PromptLanguage }
  | { type: 'CANCEL' }
  | { type: 'DONE' };

function fieldPromptKey(field: RequiredField): PromptKey {
  switch (field) {
    case 'beneficiaryName':
      return 'askName';
    case 'visitType':
      return 'askVisitType';
    case 'nextVisitDate':
      return 'askNextVisitDate';
    case 'vaccineDue':
      return 'askVaccineDue';
  }
}

function initialContext(language: PromptLanguage = 'mr'): VisitMachineContext {
  return {
    draft: createEmptyDraft(),
    language,
    retryCount: 0,
    silenceCount: 0,
    lastPrompt: '',
    askingField: null,
    pendingNameConfirmation: null,
    confirmedForSave: false,
    referralAnnounced: false,
    errorCode: null,
    effects: [],
  };
}

function applyFieldUpdate(
  draft: ExtractedDraft,
  field: keyof ExtractedDraft,
  value: string | number | null
): ExtractedDraft {
  return {
    ...draft,
    [field]: value,
  } as ExtractedDraft;
}

function buildReferralEffectIfNeeded(
  draft: ExtractedDraft,
  referralAnnounced: boolean,
  lang: PromptLanguage
): { effects: MachineEffect[]; announced: boolean } {
  if (draft.referralFlag && !referralAnnounced) {
    return {
      effects: [{ type: 'speak', text: formatPrompt('referralWarning', lang), lang }],
      announced: true,
    };
  }
  return { effects: [], announced: referralAnnounced };
}

export const visitMachine = setup({
  types: {
    context: {} as VisitMachineContext,
    events: {} as VisitMachineEvent,
  },
  guards: {
    hasUncertainName: ({ event }) => event.type === 'EXTRACTED' && Boolean(event.uncertainName),
    hasMissingAfterExtract: ({ context, event }) => {
      if (event.type !== 'EXTRACTED') return false;
      const merged = mergeDraft(context.draft, event.draft);
      return nextMissing(merged) !== null;
    },
    hasMissingAfterAnswer: ({ context, event }) => {
      if (event.type !== 'ANSWER') return false;
      const updated = applyFieldUpdate(context.draft, event.field, event.value);
      return nextMissing(updated) !== null;
    },
    hasMissingAfterNameConfirm: ({ context }) => {
      const updated = applyFieldUpdate(
        context.draft,
        'beneficiaryName',
        context.pendingNameConfirmation
      );
      return nextMissing(updated) !== null;
    },
    canRetryLowConfidence: ({ context }) => context.retryCount < 2,
    canRepromptSilence: ({ context }) => context.silenceCount < 1,
    isConfirmedForSave: ({ context }) =>
      context.confirmedForSave && nextMissing(context.draft) === null,
  },
}).createMachine({
  id: 'visit',
  initial: 'IDLE',
  context: () => initialContext('mr'),
  on: {
    SET_LANGUAGE: {
      actions: assign({
        language: ({ event }) => event.language,
      }),
    },
    CANCEL: {
      target: '.IDLE',
      actions: assign(({ context }) => ({
        ...initialContext(context.language),
        effects: [
          {
            type: 'speak',
            text: formatPrompt('cancelled', context.language),
            lang: context.language,
          },
        ],
      })),
    },
  },
  states: {
    IDLE: {
      on: {
        START: {
          target: 'GREETING',
          actions: assign(({ context }) => {
            const text = formatPrompt('greeting', context.language);
            return {
              ...initialContext(context.language),
              lastPrompt: text,
              effects: [{ type: 'speak', text, lang: context.language }],
            };
          }),
        },
      },
    },
    GREETING: {
      on: {
        GREETING_DONE: {
          target: 'LISTENING',
          actions: assign({
            effects: [{ type: 'startRecording' }],
          }),
        },
      },
    },
    LISTENING: {
      on: {
        AUDIO_STOPPED: {
          target: 'TRANSCRIBING',
          actions: assign({ effects: [] }),
        },
        TRANSCRIPT: {
          target: 'EXTRACTING',
          actions: assign(({ event }) => ({
            effects: [{ type: 'callExtract', transcript: event.text }],
          })),
        },
        NO_SPEECH: [
          {
            guard: 'canRepromptSilence',
            target: 'RETRY',
            actions: assign(({ context }) => {
              const text = formatPrompt('noSpeechReprompt', context.language);
              return {
                silenceCount: context.silenceCount + 1,
                lastPrompt: text,
                effects: [{ type: 'speak', text, lang: context.language }],
              };
            }),
          },
          {
            target: 'MANUAL_FALLBACK',
            actions: assign(({ context }) => ({
              silenceCount: context.silenceCount + 1,
              effects: [],
            })),
          },
        ],
        STT_ERROR: {
          target: 'ERROR',
          actions: assign(({ context, event }) => {
            const text = formatPrompt('error.sttUnavailable', context.language);
            return {
              errorCode: event.errorCode,
              lastPrompt: text,
              effects: [{ type: 'speak', text, lang: context.language }],
            };
          }),
        },
      },
    },
    TRANSCRIBING: {
      on: {
        TRANSCRIPT: {
          target: 'EXTRACTING',
          actions: assign(({ event }) => ({
            effects: [{ type: 'callExtract', transcript: event.text }],
          })),
        },
        LOW_CONFIDENCE: [
          {
            guard: 'canRetryLowConfidence',
            target: 'RETRY',
            actions: assign(({ context }) => {
              const text = formatPrompt('retrySpeech', context.language);
              return {
                retryCount: context.retryCount + 1,
                lastPrompt: text,
                effects: [{ type: 'speak', text, lang: context.language }],
              };
            }),
          },
          {
            target: 'MANUAL_FALLBACK',
            actions: assign(({ context }) => ({
              retryCount: context.retryCount + 1,
              effects: [],
            })),
          },
        ],
        NO_SPEECH: [
          {
            guard: 'canRepromptSilence',
            target: 'RETRY',
            actions: assign(({ context }) => {
              const text = formatPrompt('noSpeechReprompt', context.language);
              return {
                silenceCount: context.silenceCount + 1,
                lastPrompt: text,
                effects: [{ type: 'speak', text, lang: context.language }],
              };
            }),
          },
          {
            target: 'MANUAL_FALLBACK',
            actions: assign(({ context }) => ({
              silenceCount: context.silenceCount + 1,
              effects: [],
            })),
          },
        ],
        STT_ERROR: {
          target: 'ERROR',
          actions: assign(({ context, event }) => {
            const text = formatPrompt('error.sttUnavailable', context.language);
            return {
              errorCode: event.errorCode,
              lastPrompt: text,
              effects: [{ type: 'speak', text, lang: context.language }],
            };
          }),
        },
      },
    },
    EXTRACTING: {
      on: {
        EXTRACTED: [
          {
            guard: 'hasUncertainName',
            target: 'CONFIRMING_NAME',
            actions: assign(({ context, event }) => {
              const merged = mergeDraft(context.draft, event.draft);
              const ref = buildReferralEffectIfNeeded(
                merged,
                context.referralAnnounced,
                context.language
              );
              const nameText = formatPrompt('confirmName', context.language, {
                name: event.uncertainName,
              });
              return {
                draft: merged,
                retryCount: 0,
                silenceCount: 0,
                pendingNameConfirmation: event.uncertainName ?? null,
                referralAnnounced: ref.announced,
                lastPrompt: nameText,
                effects: [
                  ...ref.effects,
                  { type: 'speak', text: nameText, lang: context.language },
                ],
              };
            }),
          },
          {
            guard: 'hasMissingAfterExtract',
            target: 'ASKING_MISSING',
            actions: assign(({ context, event }) => {
              const merged = mergeDraft(context.draft, event.draft);
              const missing = nextMissing(merged)!;
              const ref = buildReferralEffectIfNeeded(
                merged,
                context.referralAnnounced,
                context.language
              );
              const askText = formatPrompt(fieldPromptKey(missing), context.language);
              return {
                draft: merged,
                retryCount: 0,
                silenceCount: 0,
                askingField: missing,
                referralAnnounced: ref.announced,
                lastPrompt: askText,
                effects: [...ref.effects, { type: 'speak', text: askText, lang: context.language }],
              };
            }),
          },
          {
            target: 'CONFIRMING',
            actions: assign(({ context, event }) => {
              const merged = mergeDraft(context.draft, event.draft);
              const ref = buildReferralEffectIfNeeded(
                merged,
                context.referralAnnounced,
                context.language
              );
              const readBack = buildReadBack(merged, context.language);
              return {
                draft: merged,
                retryCount: 0,
                silenceCount: 0,
                askingField: null,
                referralAnnounced: ref.announced,
                lastPrompt: readBack,
                effects: [
                  ...ref.effects,
                  { type: 'speak', text: readBack, lang: context.language },
                ],
              };
            }),
          },
        ],
      },
    },
    CONFIRMING_NAME: {
      on: {
        YES: [
          {
            guard: 'hasMissingAfterNameConfirm',
            target: 'ASKING_MISSING',
            actions: assign(({ context }) => {
              const updated = applyFieldUpdate(
                context.draft,
                'beneficiaryName',
                context.pendingNameConfirmation
              );
              const missing = nextMissing(updated)!;
              const askText = formatPrompt(fieldPromptKey(missing), context.language);
              return {
                draft: updated,
                pendingNameConfirmation: null,
                askingField: missing,
                lastPrompt: askText,
                effects: [{ type: 'speak', text: askText, lang: context.language }],
              };
            }),
          },
          {
            target: 'CONFIRMING',
            actions: assign(({ context }) => {
              const updated = applyFieldUpdate(
                context.draft,
                'beneficiaryName',
                context.pendingNameConfirmation
              );
              const readBack = buildReadBack(updated, context.language);
              return {
                draft: updated,
                pendingNameConfirmation: null,
                askingField: null,
                lastPrompt: readBack,
                effects: [{ type: 'speak', text: readBack, lang: context.language }],
              };
            }),
          },
        ],
        NO: {
          target: 'ASKING_MISSING',
          actions: assign(({ context }) => {
            const updated = applyFieldUpdate(context.draft, 'beneficiaryName', null);
            const askText = formatPrompt('askName', context.language);
            return {
              draft: updated,
              pendingNameConfirmation: null,
              askingField: 'beneficiaryName',
              lastPrompt: askText,
              effects: [{ type: 'speak', text: askText, lang: context.language }],
            };
          }),
        },
      },
    },
    ASKING_MISSING: {
      on: {
        ANSWER: [
          {
            guard: 'hasMissingAfterAnswer',
            target: 'ASKING_MISSING',
            actions: assign(({ context, event }) => {
              const updated = applyFieldUpdate(context.draft, event.field, event.value);
              const missing = nextMissing(updated)!;
              const askText = formatPrompt(fieldPromptKey(missing), context.language);
              return {
                draft: updated,
                retryCount: 0,
                silenceCount: 0,
                askingField: missing,
                lastPrompt: askText,
                effects: [{ type: 'speak', text: askText, lang: context.language }],
              };
            }),
          },
          {
            target: 'CONFIRMING',
            actions: assign(({ context, event }) => {
              const updated = applyFieldUpdate(context.draft, event.field, event.value);
              const readBack = buildReadBack(updated, context.language);
              return {
                draft: updated,
                retryCount: 0,
                silenceCount: 0,
                askingField: null,
                lastPrompt: readBack,
                effects: [{ type: 'speak', text: readBack, lang: context.language }],
              };
            }),
          },
        ],
      },
    },
    CONFIRMING: {
      on: {
        YES: {
          target: 'SAVING',
          actions: assign(({ context }) => ({
            confirmedForSave: true,
            effects: [{ type: 'saveRecord', draft: context.draft }],
          })),
        },
        NO: {
          target: 'ASKING_MISSING',
          actions: assign(({ context }) => {
            const askText = formatPrompt('askWhichField', context.language);
            return {
              confirmedForSave: false,
              askingField: null,
              lastPrompt: askText,
              effects: [{ type: 'speak', text: askText, lang: context.language }],
            };
          }),
        },
        CORRECTION: {
          target: 'CONFIRMING',
          actions: assign(({ context, event }) => {
            const updated = applyFieldUpdate(context.draft, event.field, event.value);
            const readBack = buildReadBack(updated, context.language);
            return {
              draft: updated,
              confirmedForSave: false,
              lastPrompt: readBack,
              effects: [{ type: 'speak', text: readBack, lang: context.language }],
            };
          }),
        },
      },
    },
    SAVING: {
      on: {
        SAVE_SUCCESS: {
          guard: 'isConfirmedForSave',
          target: 'SAVED',
          actions: assign(({ context }) => {
            const text = formatPrompt('saved', context.language);
            return {
              lastPrompt: text,
              effects: [{ type: 'speak', text, lang: context.language }],
            };
          }),
        },
        SAVE_ERROR: {
          target: 'ERROR',
          actions: assign(({ context, event }) => {
            const text = formatPrompt('error.saveFailed', context.language);
            return {
              errorCode: event.errorCode,
              confirmedForSave: false,
              lastPrompt: text,
              effects: [{ type: 'speak', text, lang: context.language }],
            };
          }),
        },
      },
    },
    SAVED: {
      on: {
        DONE: {
          target: 'IDLE',
          actions: assign(({ context }) => initialContext(context.language)),
        },
      },
    },
    RETRY: {
      on: {
        RETRY_DONE: {
          target: 'LISTENING',
          actions: assign({
            effects: [{ type: 'startRecording' }],
          }),
        },
      },
    },
    MANUAL_FALLBACK: {
      on: {
        MANUAL_SUBMIT: {
          target: 'CONFIRMING',
          actions: assign(({ context, event }) => {
            const merged = mergeDraft(context.draft, event.draft);
            const readBack = buildReadBack(merged, context.language);
            return {
              draft: merged,
              retryCount: 0,
              silenceCount: 0,
              lastPrompt: readBack,
              effects: [{ type: 'speak', text: readBack, lang: context.language }],
            };
          }),
        },
      },
    },
    ERROR: {
      on: {
        RETRY_FROM_ERROR: {
          target: 'LISTENING',
          actions: assign({
            errorCode: null,
            effects: [{ type: 'startRecording' }],
          }),
        },
      },
    },
  },
});
