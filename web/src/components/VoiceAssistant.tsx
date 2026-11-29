'use client';

import { useCallback, useEffect, useState } from 'react';
import { MicButton } from '@/components/MicButton';
import { ReadBackCard } from '@/components/ReadBackCard';
import { RecordList } from '@/components/RecordList';
import { TranscriptView } from '@/components/TranscriptView';
import { ExtractedDraft } from '@/lib/extract';
import { parseBasicIntent } from '@/lib/intent';
import { buildReadBack, formatPrompt, PromptKey, PromptLanguage } from '@/lib/prompts';
import { VisitRecordDto } from '@/lib/recordsRepo';
import { RecordedAudio, useRecorder } from '@/lib/voice/useRecorder';
import { useSpeech } from '@/lib/voice/useSpeech';

type AssistantStep =
  'idle' | 'recording_summary' | 'processing' | 'confirming' | 'recording_confirm';

function normalizeRecordLanguage(lang: string): 'mr' | 'hi' | 'en' | 'mixed' {
  if (lang === 'mr' || lang === 'hi' || lang === 'en' || lang === 'mixed') {
    return lang;
  }
  return 'mr';
}

export function VoiceAssistant() {
  const [lang] = useState<PromptLanguage>('mr');
  const [step, setStep] = useState<AssistantStep>('idle');
  const [promptText, setPromptText] = useState<string>(() => formatPrompt('greeting', 'mr'));
  const [transcript, setTranscript] = useState<string>('');
  const [detectedLanguage, setDetectedLanguage] = useState<string>('mr');
  const [draft, setDraft] = useState<ExtractedDraft | null>(null);
  const [records, setRecords] = useState<VisitRecordDto[]>([]);
  const [errorText, setErrorText] = useState<string | null>(null);

  const { lastPrompt, speak, replay } = useSpeech();

  const announce = useCallback(
    async (text: string) => {
      setPromptText(text);
      await speak(text, lang);
    },
    [lang, speak]
  );

  const announceKey = useCallback(
    async (key: PromptKey) => {
      await announce(formatPrompt(key, lang));
    },
    [announce, lang]
  );

  const loadRecords = useCallback(async () => {
    try {
      const res = await fetch('/api/records');
      if (res.ok) {
        const data = (await res.json()) as { items: VisitRecordDto[] };
        setRecords(data.items ?? []);
      }
    } catch {
      // Ignore background list fetch errors in Stage 1
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const saveDraft = useCallback(
    async (currentDraft: ExtractedDraft, source: 'voice' | 'tap') => {
      if (!currentDraft.beneficiaryName || !currentDraft.visitType || !currentDraft.nextVisitDate) {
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
          const msg = formatPrompt('error.saveFailed', lang);
          setErrorText(msg);
          await announce(msg);
          setStep('confirming');
          return;
        }

        setErrorText(null);
        setDraft(null);
        setTranscript('');
        await announceKey('saved');
        await loadRecords();
        setStep('idle');
      } catch {
        const msg = formatPrompt('error.saveFailed', lang);
        setErrorText(msg);
        await announce(msg);
        setStep('confirming');
      }
    },
    [announce, announceKey, detectedLanguage, lang, loadRecords]
  );

  const handleCancel = useCallback(async () => {
    setDraft(null);
    setTranscript('');
    setErrorText(null);
    setStep('idle');
    await announceKey('cancelled');
  }, [announceKey]);

  const processRecordedAudio = useCallback(
    async (audio: RecordedAudio, currentStep: AssistantStep) => {
      setStep('processing');
      setErrorText(null);

      const formData = new FormData();
      formData.append('file', audio.blob, 'recording.webm');

      let sttText = '';
      let sttLang = 'mr';
      try {
        const sttRes = await fetch('/api/stt', { method: 'POST', body: formData });
        if (!sttRes.ok) {
          const errBody = (await sttRes.json().catch(() => null)) as {
            messageKey?: PromptKey;
          } | null;
          const key = errBody?.messageKey ?? 'error.sttUnavailable';
          const msg = formatPrompt(key, lang);
          setErrorText(msg);
          await announce(msg);
          setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
          return;
        }
        const sttData = (await sttRes.json()) as { text: string; language: string };
        sttText = sttData.text;
        sttLang = sttData.language;
      } catch {
        const msg = formatPrompt('error.sttUnavailable', lang);
        setErrorText(msg);
        await announce(msg);
        setStep(currentStep === 'recording_confirm' ? 'confirming' : 'idle');
        return;
      }

      setTranscript(sttText);
      setDetectedLanguage(sttLang);

      if (currentStep === 'recording_confirm' && draft) {
        const intent = parseBasicIntent(sttText);
        if (intent === 'YES') {
          await saveDraft(draft, 'voice');
          return;
        }
        if (intent === 'NO') {
          await handleCancel();
          return;
        }
        await announceKey('retrySpeech');
        setStep('confirming');
        return;
      }

      try {
        const extRes = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: sttText }),
        });
        if (!extRes.ok) {
          await announceKey('retrySpeech');
          setStep('idle');
          return;
        }
        const extracted = (await extRes.json()) as ExtractedDraft;
        setDraft(extracted);
        const readBack = buildReadBack(extracted, lang);
        setStep('confirming');
        await announce(readBack);
      } catch {
        await announceKey('retrySpeech');
        setStep('idle');
      }
    },
    [announce, announceKey, draft, handleCancel, lang, saveDraft]
  );

  const recorder = useRecorder({
    onRecorded: (audio) => {
      void processRecordedAudio(audio, step);
    },
  });

  useEffect(() => {
    if (recorder.error) {
      const msg = formatPrompt(recorder.error.messageKey as PromptKey, lang);
      setErrorText(msg);
      void announce(msg);
      setStep(draft ? 'confirming' : 'idle');
    }
  }, [announce, draft, lang, recorder.error]);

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
        {formatPrompt('ui.syntheticBanner', lang)}
      </div>

      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold text-slate-900">
          {formatPrompt('ui.appTitle', lang)}
        </h1>
      </header>

      <TranscriptView
        promptText={step === 'processing' ? formatPrompt('ui.processing', lang) : promptText}
        transcript={transcript}
        lang={lang}
        canReplay={Boolean(lastPrompt)}
        onReplay={() => void replay()}
      />

      {errorText && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-900"
        >
          {errorText}
        </div>
      )}

      <div className="flex justify-center py-2">
        <MicButton
          isRecording={recorder.isRecording}
          disabled={step === 'processing'}
          lang={lang}
          onClick={() => void handleMicClick()}
        />
      </div>

      {draft && (
        <ReadBackCard
          draft={draft}
          lang={lang}
          showConfirmButtons={step === 'confirming'}
          disabled={step !== 'confirming'}
          onConfirmYes={() => void saveDraft(draft, 'tap')}
          onConfirmNo={() => void handleCancel()}
        />
      )}

      <RecordList records={records} lang={lang} />
    </main>
  );
}
