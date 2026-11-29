'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PromptLanguage } from '@/lib/prompts';
import { BrowserSpeechTtsProvider, TtsProvider } from '@/lib/voice/ttsProvider';

export interface SpokenPrompt {
  text: string;
  lang: PromptLanguage;
}

export interface UseSpeechReturn {
  isSpeaking: boolean;
  lastPrompt: SpokenPrompt | null;
  speak: (text: string, lang: PromptLanguage) => Promise<void>;
  replay: () => Promise<void>;
  stop: () => void;
}

export function useSpeech(customProvider?: TtsProvider): UseSpeechReturn {
  const provider = useMemo(
    () => customProvider ?? new BrowserSpeechTtsProvider(),
    [customProvider]
  );

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastPrompt, setLastPrompt] = useState<SpokenPrompt | null>(null);
  const lastPromptRef = useRef<SpokenPrompt | null>(null);

  const speak = useCallback(
    async (text: string, lang: PromptLanguage): Promise<void> => {
      const prompt: SpokenPrompt = { text, lang };
      lastPromptRef.current = prompt;
      setLastPrompt(prompt);
      setIsSpeaking(true);
      try {
        await provider.speak(text, lang);
      } finally {
        setIsSpeaking(false);
      }
    },
    [provider]
  );

  const replay = useCallback(async (): Promise<void> => {
    const current = lastPromptRef.current;
    if (!current) return;
    await speak(current.text, current.lang);
  }, [speak]);

  const stop = useCallback(() => {
    provider.stop();
    setIsSpeaking(false);
  }, [provider]);

  useEffect(() => {
    return () => {
      provider.stop();
    };
  }, [provider]);

  return {
    isSpeaking,
    lastPrompt,
    speak,
    replay,
    stop,
  };
}
