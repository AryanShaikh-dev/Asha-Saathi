'use client';

import { useCallback, useEffect, useState } from 'react';
import { FallbackPicker } from '@/components/FallbackPicker';
import { LanguageToggle } from '@/components/LanguageToggle';
import { MicButton } from '@/components/MicButton';
import { QuestionCard } from '@/components/QuestionCard';
import { ReadBackCard } from '@/components/ReadBackCard';
import { RecordList } from '@/components/RecordList';
import { TranscriptView } from '@/components/TranscriptView';
import { DEMO_UTTERANCES, DemoUtterance } from '@/data/demoUtterances';
import { isLowConfidence } from '@/lib/confidence';
import { ExtractedDraft, mergeDraft } from '@/lib/extract';
import { parseIntent } from '@/lib/intent';
import {
  detectLanguage,
  getWhisperLanguageHint,
  LanguagePreference,
  resolveMajorityReplyLanguage,
} from '@/lib/language';
import { nextMissing, RequiredField } from '@/lib/planner';
import { buildReadBack, formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';
import { RecordedAudio, useRecorder } from '@/lib/voice/useRecorder';
import { useSpeech } from '@/lib/voice/useSpeech';

type AssistantStep =
  | 'idle'
  | 'recording_summary'
  | 'processing'
  | 'asking_missing'
  | 'recording_answer'
  | 'confirming'
  | 'recording_confirm'
  | 'manual_fallback';

function normalizeRecordLanguage(lang: string): 'mr' | 'hi' | 'en' | 'mixed' {
  if (lang === 'mr' || lang === 'hi' || lang === 'en' || lang === 'mixed') {
    return lang;
  }
  return 'mr';
}

function fieldQuestionKey(field: RequiredField): PromptKey {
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

export function VoiceAssistant() {
  const [langToggle, setLangToggle] = useState<LanguagePreference>('auto');
  const [replyLang, setReplyLang] = useState<PromptLanguage>('mr');
  const [step, setStep] = useState<AssistantStep>('idle');
  const [promptText, setPromptText] = useState<string>(() => formatPrompt('greeting', 'mr'));
  const [transcript, setTranscript] = useState<string>('');
  const [detectedLanguage, setDetectedLanguage] = useState<string>('mr');
  const [draft, setDraft] = useState<ExtractedDraft | null>(null);
  const [askingField, setAskingField] = useState<RequiredField | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [draftSource, setDraftSource] = useState<'voice' | 'tap' | 'demo'>('voice');
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [records, setRecords] = useState<VisitRecordDto[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const { lastPrompt, speak, replay } = useSpeech();

  const announce = useCallback(
    async (text: string, targetLang: PromptLanguage = replyLang) => {
      setPromptText(text);
      await speak(text, targetLang);
    },
    [replyLang, speak]
  );

  const announceKey = useCallback(
    async (key: PromptKey, targetLang: PromptLanguage = replyLang) => {
      await announce(formatPrompt(key, targetLang), targetLang);
    },
    [announce, replyLang]
  );

  const handleLanguageChange = useCallback((nextPref: LanguagePreference) => {
    setLangToggle(nextPref);
    const nextPromptLang: PromptLanguage = nextPref === 'auto' ? 'mr' : nextPref;
    setReplyLang(nextPromptLang);
    setPromptText(formatPrompt('greeting', nextPromptLang));
  }, []);

  const loadRecords = useCallback(async () => {
    try {
      const res = await fetch('/api/records');
      if (res.ok) {
        const data = (await res.json()) as { items: VisitRecordDto[] };
        setRecords(data.items ?? []);
      }
    } catch {
      // Ignore background list fetch errors
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const saveDraft = useCallback(
    async (currentDraft: ExtractedDraft, source: 'voice' | 'tap' | 'demo') => {
      if (nextMissing(currentDraft) !== null) {
        await announceKey('retrySpeech');
        setStep('confirming');
        return;
      }

      setStep('processing');
      try {
        const res = await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId: crypto.randomUUID(),
            beneficiaryName: currentDraft.beneficiaryName,
            visitType: currentDraft.visitType,
            childAgeMonths: currentDraft.childAgeMonths,
            topic: currentDraft.topic,
            vaccineDue: currentDraft.vaccineDue,
            nextVisitDate: currentDraft.nextVisitDate,
            dangerSigns: currentDraft.dangerSigns,
            referralFlag: currentDraft.referralFlag,
            language: normalizeRecordLanguage(detectedLanguage),
            source,
            confidence: currentDraft.confidence,
          }),
        });

        if (!res.ok) {
          const msg = formatPrompt('error.saveFailed', replyLang);
          setErrorText(msg);
          await announce(msg);
          setStep('confirming');
          return;
        }

        setErrorText(null);
        setDraft(null);
        setAskingField(null);
        setRetryCount(0);
        setTranscript('');
        await announceKey('saved');
        await loadRecords();
        setStep('idle');
      } catch {
        const msg = formatPrompt('error.saveFailed', replyLang);
        setErrorText(msg);
        await announce(msg);
        setStep('confirming');
      }
    },
    [announce, announceKey, detectedLanguage, loadRecords, replyLang]
  );

  const handleCancel = useCallback(async () => {
    setDraft(null);
    setAskingField(null);
    setRetryCount(0);
    setTranscript('');
    setErrorText(null);
    setStep('idle');
    await announceKey('cancelled');
  }, [announceKey]);

  const proceedAfterDraftUpdate = useCallback(
    async (updatedDraft: ExtractedDraft, activeLang: PromptLanguage, skipMissingCheck = false) => {
      if (updatedDraft.referralFlag) {
        await announceKey('referralWarning', activeLang);
      }

      const missing = skipMissingCheck ? null : nextMissing(updatedDraft);
      if (missing) {
        setAskingField(missing);
        setStep('asking_missing');
        await announceKey(fieldQuestionKey(missing), activeLang);
        return;
      }

      setAskingField(null);
      const readBack = buildReadBack(updatedDraft, activeLang);
      setStep('confirming');
      await announce(readBack, activeLang);
    },
    [announce, announceKey]
  );

  const extractAndConfirm = useCallback(
    async (
      sttText: string,
      source: 'voice' | 'demo',
      activeLang: PromptLanguage = replyLang,
      existingDraft: ExtractedDraft | null = null
    ) => {
      try {
        const extRes = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: sttText }),
        });
        if (!extRes.ok) {
          await announceKey('retrySpeech', activeLang);
          setStep(existingDraft ? 'asking_missing' : 'idle');
          return;
        }
        const extracted = (await extRes.json()) as ExtractedDraft;
        const merged = existingDraft ? mergeDraft(existingDraft, extracted) : extracted;
        setDraft(merged);
        setDraftSource(source);
        setRetryCount(0);
        await proceedAfterDraftUpdate(merged, activeLang, source === 'demo');
      } catch {
        await announceKey('retrySpeech', activeLang);
        setStep(existingDraft ? 'asking_missing' : 'idle');
      }
    },
    [announceKey, proceedAfterDraftUpdate, replyLang]
  );

  const handleDemoUtterance = useCallback(
    async (sample: DemoUtterance) => {
      setErrorText(null);
      setStep('processing');
      setTranscript(sample.transcript);
      setDetectedLanguage(sample.language);
      await extractAndConfirm(sample.transcript, 'demo', replyLang);
    },
    [extractAndConfirm, replyLang]
  );

  const processRecordedAudio = useCallback(
    async (audio: RecordedAudio, currentStep: AssistantStep) => {
      setStep('processing');
      setErrorText(null);

      const formData = new FormData();
      formData.append('file', audio.blob, 'recording.webm');
      const hint = getWhisperLanguageHint(langToggle);
      if (hint) {
        formData.append('language', hint);
      }

      let sttText = '';
      let sttLang = 'mr';
      let sttConfidence = 1;
      try {
        const sttRes = await fetch('/api/stt', { method: 'POST', body: formData });
        if (!sttRes.ok) {
          const errBody = (await sttRes.json().catch(() => null)) as {
            messageKey?: PromptKey;
          } | null;
          const key = errBody?.messageKey ?? 'error.sttUnavailable';
          const msg = formatPrompt(key, replyLang);
          setErrorText(msg);
          await announce(msg);
          setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
          return;
        }
        const sttData = (await sttRes.json()) as {
          text: string;
          language: string;
          confidence?: number;
        };
        sttText = sttData.text;
        sttLang = sttData.language;
        sttConfidence = sttData.confidence ?? 1;
      } catch {
        const msg = formatPrompt('error.sttUnavailable', replyLang);
        setErrorText(msg);
        await announce(msg);
        setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
        return;
      }

      const detected = detectLanguage(sttText, sttLang);
      const nextReplyLang = resolveMajorityReplyLanguage(sttText, sttLang, langToggle);
      setTranscript(sttText);
      setDetectedLanguage(detected);
      setReplyLang(nextReplyLang);

      if (currentStep === 'recording_confirm' && draft) {
        const intent = parseIntent(sttText);
        if (intent.type === 'YES') {
          await saveDraft(draft, 'voice');
          return;
        }
        if (intent.type === 'CANCEL') {
          await handleCancel();
          return;
        }
        if (intent.type === 'REPEAT') {
          await replay();
          setStep('confirming');
          return;
        }
        if (intent.type === 'CORRECTION') {
          const updated: ExtractedDraft = {
            ...draft,
            [intent.field]: intent.normalizedValue ?? intent.value,
          };
          setDraft(updated);
          const readBack = buildReadBack(updated, nextReplyLang);
          setStep('confirming');
          await announce(readBack, nextReplyLang);
          return;
        }
        if (intent.type === 'CORRECTION_REQUEST' && intent.field) {
          if (intent.field !== 'childAgeMonths') {
            setAskingField(intent.field);
            setStep('asking_missing');
            await announceKey(fieldQuestionKey(intent.field), nextReplyLang);
            return;
          }
        }
        if (intent.type === 'NO') {
          setAskingField(null);
          setStep('asking_missing');
          await announceKey('askWhichField', nextReplyLang);
          return;
        }
        await announceKey('retrySpeech', nextReplyLang);
        setStep('confirming');
        return;
      }

      if (
        currentStep === 'recording_summary' &&
        isLowConfidence({ text: sttText, confidence: sttConfidence })
      ) {
        const nextRetry = retryCount + 1;
        setRetryCount(nextRetry);
        if (nextRetry >= 3) {
          setStep('manual_fallback');
          return;
        }
        await announceKey('retrySpeech', nextReplyLang);
        setStep('idle');
        return;
      }

      await extractAndConfirm(
        sttText,
        'voice',
        nextReplyLang,
        currentStep === 'recording_answer' ? draft : null
      );
    },
    [
      announce,
      announceKey,
      draft,
      extractAndConfirm,
      handleCancel,
      langToggle,
      replay,
      replyLang,
      retryCount,
      saveDraft,
    ]
  );

  const recorder = useRecorder({
    onRecorded: (audio) => {
      void processRecordedAudio(audio, step);
    },
  });

  useEffect(() => {
    if (recorder.error) {
      const msg = formatPrompt(recorder.error.messageKey as PromptKey, replyLang);
      setErrorText(msg);
      void announce(msg);
      setStep(draft ? 'confirming' : 'idle');
    }
  }, [announce, draft, recorder.error, replyLang]);

  const handleMicClick = async () => {
    if (recorder.isRecording) {
      await recorder.stop();
      return;
    }

    setErrorText(null);
    if (step === 'confirming') {
      setStep('recording_confirm');
      await recorder.start();
      return;
    }
    if (step === 'asking_missing') {
      setStep('recording_answer');
      await recorder.start();
      return;
    }

    setStep('recording_summary');
    await announceKey('greeting');
    const started = await recorder.start();
    if (!started) {
      setStep('idle');
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 px-4 py-6">
      <div
        role="note"
        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"
      >
        {formatPrompt('ui.syntheticBanner', replyLang)}
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold text-slate-900">
          {formatPrompt('ui.appTitle', replyLang)}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle value={langToggle} onChange={handleLanguageChange} />
          <button
            type="button"
            onClick={() => setDemoMode((prev) => !prev)}
            aria-pressed={demoMode}
            className={`min-h-[56px] rounded-xl border px-4 py-2 text-base font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              demoMode
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            {formatPrompt('ui.demoToggle', replyLang)}
          </button>
        </div>
      </header>

      {demoMode && (
        <section className="flex flex-wrap gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          {DEMO_UTTERANCES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={step === 'processing'}
              onClick={() => void handleDemoUtterance(sample)}
              className="min-h-[56px] flex-1 rounded-xl border border-emerald-300 bg-white px-4 py-3 text-base font-semibold text-emerald-900 hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
            >
              {formatPrompt(sample.labelKey, replyLang)}
            </button>
          ))}
        </section>
      )}

      <TranscriptView
        promptText={step === 'processing' ? formatPrompt('ui.processing', replyLang) : promptText}
        transcript={transcript}
        lang={replyLang}
        canReplay={Boolean(lastPrompt)}
        onReplay={() => void replay()}
      />

      {step === 'asking_missing' && <QuestionCard field={askingField} lang={replyLang} />}

      {errorText && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-900"
        >
          {errorText}
        </div>
      )}

      {step === 'manual_fallback' ? (
        <FallbackPicker
          initialDraft={draft ?? undefined}
          lang={replyLang}
          onSubmit={(submitted) => {
            setDraft(submitted);
            setDraftSource('tap');
            void proceedAfterDraftUpdate(submitted, replyLang, true);
          }}
          onCancel={() => void handleCancel()}
        />
      ) : (
        <div className="flex justify-center py-2">
          <MicButton
            isRecording={recorder.isRecording}
            disabled={step === 'processing'}
            lang={replyLang}
            onClick={() => void handleMicClick()}
          />
        </div>
      )}

      {draft && step !== 'manual_fallback' && (
        <ReadBackCard
          draft={draft}
          lang={replyLang}
          showConfirmButtons={step === 'confirming'}
          disabled={step !== 'confirming'}
          onConfirmYes={() => void saveDraft(draft, draftSource === 'demo' ? 'demo' : 'tap')}
          onConfirmNo={() => void handleCancel()}
        />
      )}

      <RecordList records={records} lang={replyLang} />
    </main>
  );
}
