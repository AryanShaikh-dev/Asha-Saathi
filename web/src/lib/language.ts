import { PromptLanguage } from '@/lib/prompts';

export type DetectedLanguage = 'mr' | 'hi' | 'en' | 'mixed';
export type LanguagePreference = PromptLanguage | 'auto';

export function countScripts(text: string): { devanagari: number; latin: number; total: number } {
  let devanagari = 0;
  let latin = 0;

  for (const ch of text) {
    if (/[\u0900-\u097F]/.test(ch)) {
      devanagari++;
    } else if (/[A-Za-z]/.test(ch)) {
      latin++;
    }
  }

  return { devanagari, latin, total: devanagari + latin };
}

export function detectLanguage(
  transcript: string,
  whisperLanguage?: string | null
): DetectedLanguage {
  const { devanagari, latin, total } = countScripts(transcript);
  if (total > 0) {
    const devRatio = devanagari / total;
    const latRatio = latin / total;
    if (devRatio >= 0.2 && latRatio >= 0.2) {
      return 'mixed';
    }
  }

  const w = (whisperLanguage ?? '').trim().toLowerCase();
  if (w === 'mr' || w === 'hi' || w === 'en') {
    return w;
  }

  if (devanagari > latin) {
    return 'mr';
  }
  if (latin > devanagari) {
    return 'en';
  }
  return 'mr';
}

export function resolveReplyLanguage(
  lastUtteranceLang: DetectedLanguage,
  toggle: LanguagePreference
): PromptLanguage {
  if (toggle !== 'auto') {
    return toggle;
  }
  if (lastUtteranceLang === 'mixed') {
    return 'mr';
  }
  return lastUtteranceLang;
}

export function resolveMajorityReplyLanguage(
  transcript: string,
  whisperLanguage: string | undefined,
  toggle: LanguagePreference
): PromptLanguage {
  if (toggle !== 'auto') {
    return toggle;
  }

  const { devanagari, latin } = countScripts(transcript);
  if (devanagari === latin) {
    return 'mr';
  }
  if (latin > devanagari) {
    return whisperLanguage === 'hi' || whisperLanguage === 'mr' ? whisperLanguage : 'en';
  }
  return whisperLanguage === 'hi' ? 'hi' : 'mr';
}

export function getWhisperLanguageHint(toggle: LanguagePreference): PromptLanguage | undefined {
  return toggle === 'auto' ? undefined : toggle;
}
