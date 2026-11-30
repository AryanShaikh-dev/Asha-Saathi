'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
import { CorrectionField, parseIntent } from '@/lib/intent';
import {
  detectLanguage,
  getWhisperLanguageHint,
  LanguagePreference,
  resolveMajorityReplyLanguage,
} from '@/lib/language';
import { createEmptyDraft, nextMissing } from '@/lib/planner';
import { buildReadBack, formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';
import { extractAgeInMonths } from '@/lib/normalize';
import { RecordedAudio, useRecorder } from '@/lib/voice/useRecorder';
import { useSpeech } from '@/lib/voice/useSpeech';

type AppMode = 'visit' | 'query';

type AssistantStep =
  | 'idle'
  | 'recording_summary'
  | 'processing'
  | 'asking_missing'
  | 'recording_answer'
  | 'confirming'
  | 'recording_confirm'
  | 'manual_fallback'
  | 'query_listening'
  | 'query_processing';

function normalizeRecordLanguage(lang: string): 'mr' | 'hi' | 'en' | 'mixed' {
  if (lang === 'mr' || lang === 'hi' || lang === 'en' || lang === 'mixed') return lang;
  return 'mr';
}

function fieldQuestionKey(field: CorrectionField): PromptKey {
  switch (field) {
    case 'beneficiaryName': return 'askName';
    case 'visitType':       return 'askVisitType';
    case 'nextVisitDate':  return 'askNextVisitDate';
    case 'vaccineDue':     return 'askVaccineDue';
    case 'childAgeMonths': return 'askAge';
  }
}

export function VoiceAssistant() {
  const [langToggle, setLangToggle] = useState<LanguagePreference>('auto');
  const [replyLang, setReplyLang] = useState<PromptLanguage>('mr');
  const [appMode, setAppMode] = useState<AppMode>('visit');
  const [step, setStep] = useState<AssistantStep>('idle');
  const [promptText, setPromptText] = useState<string>(() => formatPrompt('greeting', 'mr'));
  const [transcript, setTranscript] = useState<string>('');
  const [detectedLanguage, setDetectedLanguage] = useState<string>('mr');
  const [draft, setDraft] = useState<ExtractedDraft | null>(null);
  const [askingField, setAskingField] = useState<CorrectionField | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [draftSource, setDraftSource] = useState<'voice' | 'tap' | 'demo'>('voice');
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [records, setRecords] = useState<VisitRecordDto[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [queryAnswer, setQueryAnswer] = useState<string | null>(null);
  const [offlineSaved, setOfflineSaved] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const { lastPrompt, speak, replay, stop: stopSpeech } = useSpeech();
  const offlineQueueRef = useRef<Array<Record<string, unknown>>>([]);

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

  // Sync offline queue when back online
  const syncOfflineQueue = useCallback(async () => {
    if (offlineQueueRef.current.length === 0) return;
    setIsSyncing(true);
    const toSync = [...offlineQueueRef.current];
    offlineQueueRef.current = [];
    for (const payload of toSync) {
      try {
        const res = await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          offlineQueueRef.current.push(payload); // re-queue on failure
        }
      } catch {
        offlineQueueRef.current.push(payload);
      }
    }
    setIsSyncing(false);
    setOfflineSaved(offlineQueueRef.current.length > 0);
    await loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    void loadRecords();
    const handleOnline = () => { void syncOfflineQueue(); };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadRecords, syncOfflineQueue]);

  const saveDraft = useCallback(
    async (currentDraft: ExtractedDraft, source: 'voice' | 'tap' | 'demo') => {
      const missing = nextMissing(currentDraft);
      if (missing !== null) {
        // For demo/tap: go to manual fallback picker instead of requiring voice
        if (source === 'demo' || source === 'tap') {
          setStep('manual_fallback');
          return;
        }
        // For voice: ask for the missing field
        setAskingField(missing);
        setStep('asking_missing');
        await announceKey(fieldQuestionKey(missing));
        return;
      }

      setStep('processing');
      const payload = {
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
      };

      try {
        const res = await fetch('/api/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          if (!navigator.onLine) {
            offlineQueueRef.current.push(payload);
            setOfflineSaved(true);
            setDraft(null);
            setAskingField(null);
            setRetryCount(0);
            setTranscript('');
            await announceKey('saved');
            setStep('idle');
            return;
          }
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
        // Network error — queue offline
        offlineQueueRef.current.push(payload);
        setOfflineSaved(true);
        setDraft(null);
        setAskingField(null);
        setRetryCount(0);
        setTranscript('');
        await announceKey('saved');
        setStep('idle');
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
    setQueryAnswer(null);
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
        // If answering a specific missing field by voice, fill it directly if extractor missed short answer
        if (existingDraft && askingField && !extracted[askingField]) {
          const cleaned = sttText.replace(/[.,!?।]+$/g, '').trim();
          if (askingField === 'beneficiaryName' && cleaned.length >= 2) {
            const firstToken = cleaned.split(/\s+/)[0] ?? cleaned;
            extracted.beneficiaryName = firstToken;
          } else if (askingField === 'vaccineDue' && cleaned.length >= 2) {
            extracted.vaccineDue = cleaned;
          } else if (askingField === 'childAgeMonths') {
            const { ageMonths } = extractAgeInMonths(cleaned);
            if (ageMonths !== null) extracted.childAgeMonths = ageMonths;
          }
        }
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
    [announceKey, askingField, proceedAfterDraftUpdate, replyLang]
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
      if (hint) formData.append('language', hint);

      let sttText = '';
      let sttLang = 'mr';
      let sttConfidence = 1;
      try {
        const sttRes = await fetch('/api/stt', { method: 'POST', body: formData });
        if (!sttRes.ok) {
          const errBody = (await sttRes.json().catch(() => null)) as { messageKey?: PromptKey } | null;
          const key = errBody?.messageKey ?? 'error.sttUnavailable';
          const msg = formatPrompt(key, replyLang);
          setErrorText(msg);
          setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
          void announce(msg);
          return;
        }
        const sttData = (await sttRes.json()) as { text: string; language: string; confidence?: number };
        sttText = sttData.text;
        sttLang = sttData.language;
        sttConfidence = sttData.confidence ?? 1;
      } catch {
        const msg = formatPrompt('error.sttUnavailable', replyLang);
        setErrorText(msg);
        setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
        void announce(msg);
        return;
      }

      // Handle query mode
      if (currentStep === 'query_listening') {
        setStep('query_processing');
        setTranscript(sttText);
        try {
          const qRes = await fetch('/api/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transcript: sttText, language: replyLang }),
          });
          if (qRes.ok) {
            const qData = (await qRes.json()) as { answer: string };
            setQueryAnswer(qData.answer);
            await announce(qData.answer);
          } else {
            await announceKey('error.queryFailed' as PromptKey);
          }
        } catch {
          await announceKey('error.queryFailed' as PromptKey);
        }
        setStep('idle');
        return;
      }

      const detected = detectLanguage(sttText, sttLang);
      const nextReplyLang = resolveMajorityReplyLanguage(sttText, sttLang, langToggle);
      setTranscript(sttText);
      setDetectedLanguage(detected);
      setReplyLang(nextReplyLang);

      if (currentStep === 'recording_confirm' && draft) {
        const intent = parseIntent(sttText);
        if (intent.type === 'YES') { await saveDraft(draft, 'voice'); return; }
        if (intent.type === 'CANCEL') { await handleCancel(); return; }
        if (intent.type === 'REPEAT') { await replay(); setStep('confirming'); return; }
        if (intent.type === 'CORRECTION') {
          const updated: ExtractedDraft = { ...draft, [intent.field]: intent.normalizedValue ?? intent.value };
          setDraft(updated);
          const readBack = buildReadBack(updated, nextReplyLang);
          setStep('confirming');
          await announce(readBack, nextReplyLang);
          return;
        }
        if (intent.type === 'CORRECTION_REQUEST' && intent.field) {
          setAskingField(intent.field);
          setStep('asking_missing');
          await announceKey(fieldQuestionKey(intent.field), nextReplyLang);
          return;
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
        if (nextRetry >= 3) { setStep('manual_fallback'); return; }
        await announceKey('retrySpeech', nextReplyLang);
        setStep('idle');
        return;
      }

      // When the user responds to "which field do you want to change?" (recording_answer
      // with no specific askingField), parse the response as a correction intent
      // rather than blindly sending it to the extraction API.
      if (currentStep === 'recording_answer' && askingField === null && draft) {
        const corrIntent = parseIntent(sttText);
        if (corrIntent.type === 'CORRECTION') {
          const updated: ExtractedDraft = {
            ...draft,
            [corrIntent.field]: corrIntent.normalizedValue ?? corrIntent.value,
          };
          setDraft(updated);
          const readBack = buildReadBack(updated, nextReplyLang);
          setStep('confirming');
          await announce(readBack, nextReplyLang);
          return;
        }
        if (corrIntent.type === 'CORRECTION_REQUEST' && corrIntent.field) {
          setAskingField(corrIntent.field);
          setStep('asking_missing');
          await announceKey(fieldQuestionKey(corrIntent.field), nextReplyLang);
          return;
        }
        // Couldn't understand which field — repeat the "which field?" prompt.
        await announceKey('askWhichField', nextReplyLang);
        setStep('asking_missing');
        return;
      }

      await extractAndConfirm(sttText, 'voice', nextReplyLang, currentStep === 'recording_answer' ? draft : null);
    },
    [announce, announceKey, askingField, draft, extractAndConfirm, handleCancel, langToggle, replay, replyLang, retryCount, saveDraft]
  );

  const recorder = useRecorder({
    onRecorded: (audio) => { void processRecordedAudio(audio, step); },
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
    // If already recording, stop it.
    if (recorder.isRecording) { await recorder.stop(); return; }

    // Always stop any ongoing TTS before opening the microphone, so the app
    // never records its own spoken prompts.
    stopSpeech();

    setErrorText(null);
    setQueryAnswer(null);

    if (appMode === 'query') {
      setStep('query_listening');
      const started = await recorder.start();
      if (!started) setStep('idle');
      return;
    }
    if (step === 'confirming') {
      setStep('recording_confirm');
      const started = await recorder.start();
      if (!started) setStep('confirming');
      return;
    }
    if (step === 'asking_missing') {
      setStep('recording_answer');
      const started = await recorder.start();
      if (!started) setStep('asking_missing');
      return;
    }
    // Fresh summary recording: announce greeting first, then open mic.
    setStep('recording_summary');
    await announceKey('greeting');
    const started = await recorder.start();
    if (!started) setStep('idle');
  };

  const handleDeleteRecord = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/records/${id}`, { method: 'DELETE' });
      if (res.ok || res.status === 204) {
        await loadRecords();
      }
    } catch {
      // Ignore delete errors silently
    }
  }, [loadRecords]);

  const isProcessing = step === 'processing' || step === 'query_processing';

  return (
    <main
      className="flex min-h-screen items-start justify-center bg-neutral-950 px-4 py-6 sm:py-10"
      lang={replyLang}
    >
      <div className="w-full max-w-2xl rounded-3xl border border-neutral-800 bg-neutral-950 p-4 shadow-2xl sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* ── Card Header (matching Audio Show Creator layout) ── */}
        <header className="flex items-start justify-between gap-4">
          <div className="flex flex-1 gap-3 sm:gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-neutral-800 sm:h-12 sm:w-12">
              <svg
                className="h-5 w-5 text-white sm:h-6 sm:w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" x2="12" y1="19" y2="22" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="mb-1 text-base font-semibold text-neutral-100 sm:text-lg">
                {formatPrompt('ui.appTitle', replyLang)}
              </h1>
              <p className="text-sm font-normal leading-relaxed text-neutral-400">
                ASHA Health Visit Assistant — Speak in Marathi, Hindi, or English to record visits, extract details, and save records.
              </p>
            </div>
          </div>
        </header>

        {/* ── Synthetic data & offline status banners ── */}
        <div className="flex flex-col gap-2">
          <div
            role="note"
            className="rounded-xl border border-neutral-800 bg-neutral-900/60 px-3.5 py-2 text-xs font-medium text-neutral-400"
          >
            ⚠ {formatPrompt('ui.syntheticBanner', replyLang)}
          </div>
          {offlineSaved && (
            <div
              role="status"
              aria-live="polite"
              className="animate-slide-up flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-medium text-neutral-200"
            >
              {isSyncing ? (
                <><span className="animate-spin">⟳</span> {formatPrompt('ui.syncing', replyLang)}</>
              ) : (
                <><span>📶</span> {formatPrompt('ui.offlineBadge', replyLang)}</>
              )}
            </div>
          )}
        </div>

        {/* ── Language & Segmented Mode Controls ── */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-medium text-neutral-400">Language</span>
            <LanguageToggle value={langToggle} onChange={handleLanguageChange} />
          </div>

          <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-neutral-800 p-1">
            {/* Mode toggle: visit / query */}
            <button
              id="mode-toggle"
              type="button"
              onClick={() => {
                // Stop any active recording or TTS before switching modes.
                if (recorder.isRecording) { void recorder.stop(); }
                stopSpeech();
                setAppMode((m) => m === 'visit' ? 'query' : 'visit');
                setQueryAnswer(null);
                setTranscript('');
                // Reset visit state so we don't carry stale step/draft across modes.
                setStep('idle');
                setDraft(null);
                setAskingField(null);
                setRetryCount(0);
                setErrorText(null);
              }}
              aria-pressed={appMode === 'query'}
              className={`min-h-[40px] rounded-lg px-3 py-2 text-xs sm:text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 ${
                appMode === 'query'
                  ? 'bg-neutral-700 text-neutral-100 shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              🔍 {formatPrompt('ui.queryMode', replyLang)}
            </button>
            {/* Demo mode */}
            <button
              id="demo-toggle"
              type="button"
              onClick={() => setDemoMode((prev) => !prev)}
              aria-pressed={demoMode}
              className={`min-h-[40px] rounded-lg px-3 py-2 text-xs sm:text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 ${
                demoMode
                  ? 'bg-neutral-700 text-neutral-100 shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              🎭 {formatPrompt('ui.demoToggle', replyLang)}
            </button>
          </div>
        </div>

        {/* ── Demo utterances ── */}
        {demoMode && appMode === 'visit' && (
          <section
            className="grid grid-cols-1 gap-2 rounded-xl border border-neutral-800 bg-neutral-900/50 p-3 sm:grid-cols-3 animate-slide-up"
            aria-label="Demo samples"
          >
            {DEMO_UTTERANCES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                id={`demo-${sample.id}`}
                disabled={isProcessing}
                onClick={() => void handleDemoUtterance(sample)}
                className="min-h-[44px] rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs sm:text-sm font-medium text-neutral-200 hover:border-neutral-500 hover:bg-neutral-800 transition-all focus:outline-none focus:ring-2 focus:ring-neutral-500 disabled:opacity-40"
              >
                {formatPrompt(sample.labelKey, replyLang)}
              </button>
            ))}
          </section>
        )}

        {/* ── Query hint ── */}
        {appMode === 'query' && (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 px-4 py-3 animate-fade-in">
            <p className="text-sm text-neutral-400">💡 {formatPrompt('ui.queryHint', replyLang)}</p>
          </div>
        )}

        {/* ── Dashed Voice Hero Box (matching upload dropzone style) ── */}
        {step !== 'manual_fallback' && (
          <div className="rounded-xl border-2 border-dashed border-neutral-700 bg-neutral-900/50 p-6 text-center flex flex-col items-center gap-4">
            <MicButton
              isRecording={recorder.isRecording}
              disabled={isProcessing}
              lang={replyLang}
              onClick={() => void handleMicClick()}
            />
            <p className="text-xs text-neutral-400">
              {recorder.isRecording
                ? 'Listening… tap again when finished'
                : 'Tap the microphone to start speaking'}
            </p>
          </div>
        )}

        {/* ── Transcript / prompt view ── */}
        <TranscriptView
          promptText={isProcessing ? formatPrompt('ui.processing', replyLang) : promptText}
          transcript={transcript}
          lang={replyLang}
          canReplay={Boolean(lastPrompt)}
          onReplay={() => void replay()}
        />

        {/* ── Query answer ── */}
        {queryAnswer && (
          <div className="rounded-xl border border-neutral-700 bg-neutral-900/60 p-4 animate-slide-up" aria-live="polite">
            <p className="text-xs font-medium text-neutral-400 uppercase tracking-wide mb-1">
              {formatPrompt('ui.queryAnswer', replyLang)}
            </p>
            <p className="text-base font-medium text-neutral-100">{queryAnswer}</p>
          </div>
        )}

        {/* ── Missing field question ── */}
        {step === 'asking_missing' && <QuestionCard field={askingField} lang={replyLang} />}

        {/* ── Error message ── */}
        {errorText && (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm font-medium text-red-300 animate-slide-up"
          >
            ⚠ {errorText}
          </div>
        )}

        {/* ── Manual fallback picker ── */}
        {step === 'manual_fallback' && (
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
        )}

        {/* ── Live Voice Structured Form / Read-back card ── */}
        {appMode === 'visit' && step !== 'manual_fallback' && (
          <ReadBackCard
            draft={draft ?? createEmptyDraft()}
            lang={replyLang}
            activeField={step === 'asking_missing' || step === 'recording_answer' ? askingField : null}
            showConfirmButtons={step === 'confirming'}
            disabled={step !== 'confirming'}
            onConfirmYes={() => draft && void saveDraft(draft, draftSource)}
            onConfirmNo={() => void handleCancel()}
            onEdit={() => { stopSpeech(); setStep('manual_fallback'); }}
          />
        )}

        {/* ── Saved records list ── */}
        <div className="border-t border-neutral-800 pt-6">
          <RecordList
            records={records}
            lang={replyLang}
            onDelete={handleDeleteRecord}
            onExportCsv={() => { window.location.href = '/api/records/export'; }}
          />
        </div>
      </div>
    </main>
  );
}
