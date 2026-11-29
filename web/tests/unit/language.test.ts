import { describe, expect, it } from 'vitest';
import {
  detectLanguage,
  getWhisperLanguageHint,
  resolveMajorityReplyLanguage,
  resolveReplyLanguage,
} from '@/lib/language';

describe('language handling (UT-LANG-01 to UT-LANG-06)', () => {
  it('UT-LANG-01: detects mr then hi for Devanagari text based on Whisper language', () => {
    expect(detectLanguage('आज सविता ताईंच्या घरी गेलो', 'mr')).toBe('mr');
    expect(detectLanguage('आज सविता ताई के घर गई', 'hi')).toBe('hi');
  });

  it('UT-LANG-02: detects hi for Latin-script text when Whisper reports hi', () => {
    expect(detectLanguage('Aaj Savita tai ke ghar gayi', 'hi')).toBe('hi');
  });

  it('UT-LANG-03: detects mixed when Devanagari and Latin are each >= 20% of letters', () => {
    expect(detectLanguage('आज Savita tai के घर गई, vaccination discuss kiya', 'hi')).toBe('mixed');
  });

  it('UT-LANG-04: majority language wins, and tie uses toggle', () => {
    expect(resolveMajorityReplyLanguage('आज सविता ताई vaccination', 'mr', 'auto')).toBe('mr');
    expect(resolveMajorityReplyLanguage('अ Savita', 'en', 'hi')).toBe('hi');
  });

  it('UT-LANG-05: prompts follow explicit Hindi toggle even for Marathi utterance', () => {
    expect(resolveReplyLanguage('mr', 'hi')).toBe('hi');
  });

  it('UT-LANG-06: Whisper hint is absent when toggle is auto, and sent when explicitly set', () => {
    expect(getWhisperLanguageHint('auto')).toBeUndefined();
    expect(getWhisperLanguageHint('hi')).toBe('hi');
    expect(getWhisperLanguageHint('mr')).toBe('mr');
  });
});
