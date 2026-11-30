import { PromptLanguage } from '@/lib/prompts';

export interface TtsProvider {
  isSupported(): boolean;
  speak(text: string, lang: PromptLanguage): Promise<void>;
  stop(): void;
}

const VOICE_ORDER: Record<PromptLanguage, string[]> = {
  mr: ['mr-IN', 'mr', 'hi-IN', 'hi', 'en-IN', 'en'],
  hi: ['hi-IN', 'hi', 'mr-IN', 'mr', 'en-IN', 'en'],
  en: ['en-IN', 'en', 'mr-IN', 'hi-IN'],
};

const LANG_BCP47: Record<PromptLanguage, string> = {
  mr: 'mr-IN',
  hi: 'hi-IN',
  en: 'en-IN',
};

export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang: PromptLanguage
): SpeechSynthesisVoice | undefined {
  const prefs = VOICE_ORDER[lang];
  for (const tag of prefs) {
    const exact = voices.find((v) => v.lang.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(tag.toLowerCase()));
    if (prefix) return prefix;
  }
  return voices[0];
}

export class BrowserSpeechTtsProvider implements TtsProvider {
  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  }

  speak(text: string, lang: PromptLanguage): Promise<void> {
    if (!this.isSupported() || !text.trim()) {
      return Promise.resolve();
    }

    window.speechSynthesis.cancel();

    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timeoutMs = Math.min(Math.max(text.length * 120, 3000), 12000);
      const timer = setTimeout(done, timeoutMs);

      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = LANG_BCP47[lang];
        const voices = window.speechSynthesis.getVoices();
        const selected = pickVoice(voices, lang);
        if (selected) {
          utterance.voice = selected;
        }
        utterance.onend = done;
        utterance.onerror = done;
        window.speechSynthesis.speak(utterance);
      } catch {
        done();
      }
    });
  }

  stop(): void {
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
  }
}
