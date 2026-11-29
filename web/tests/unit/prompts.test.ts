import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { buildReadBack, formatPrompt, PROMPTS, PromptKey } from '@/lib/prompts';
import { pickVoice, TtsProvider } from '@/lib/voice/ttsProvider';
import { useSpeech } from '@/lib/voice/useSpeech';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_RE = /[A-Za-z]/;

describe('prompts (UT-PROMPT-01 to UT-PROMPT-04)', () => {
  const keys = Object.keys(PROMPTS) as PromptKey[];

  it('UT-PROMPT-01: all prompt keys exist in mr, hi, and en', () => {
    for (const key of keys) {
      expect(PROMPTS[key].mr).toBeDefined();
      expect(PROMPTS[key].hi).toBeDefined();
      expect(PROMPTS[key].en).toBeDefined();
    }
  });

  it('UT-PROMPT-02: interpolates name, vaccine, date, and age with no leftover braces', () => {
    const namePrompt = formatPrompt('confirmName', 'mr', { name: 'सविता' });
    expect(namePrompt).toContain('सविता');
    expect(namePrompt).not.toMatch(/\{|\}/);

    const agePrompt = formatPrompt('readBackAge', 'hi', { age: 3 });
    expect(agePrompt).toContain('3');
    expect(agePrompt).not.toMatch(/\{|\}/);

    const vaccinePrompt = formatPrompt('readBackVaccine', 'en', { vaccine: 'Pentavalent' });
    expect(vaccinePrompt).toContain('Pentavalent');
    expect(vaccinePrompt).not.toMatch(/\{|\}/);

    const datePrompt = formatPrompt('readBackNextVisit', 'en', { date: 'Tuesday 2026-03-03' });
    expect(datePrompt).toContain('Tuesday 2026-03-03');
    expect(datePrompt).not.toMatch(/\{|\}/);
  });

  it('UT-PROMPT-03: all strings are non-empty; mr and hi contain Devanagari; en contains Latin', () => {
    for (const key of keys) {
      const entry = PROMPTS[key];
      expect(entry.mr.trim().length).toBeGreaterThan(0);
      expect(entry.hi.trim().length).toBeGreaterThan(0);
      expect(entry.en.trim().length).toBeGreaterThan(0);
      expect(entry.mr).toMatch(DEVANAGARI_RE);
      expect(entry.hi).toMatch(DEVANAGARI_RE);
      expect(entry.en).toMatch(LATIN_RE);
    }
  });

  it('UT-PROMPT-04: buildReadBack includes non-null fields and omits null fields', () => {
    const text = buildReadBack(
      {
        beneficiaryName: 'Savita',
        visitType: 'vaccination_followup',
        childAgeMonths: null,
        vaccineDue: null,
        nextVisitDate: '2026-03-03',
      },
      'en'
    );
    expect(text).toContain('Savita');
    expect(text).toContain('vaccination followup');
    expect(text).toContain('Tuesday, 2026-03-03');
    expect(text).not.toContain('months');
    expect(text).not.toContain('due');
    expect(text).toContain('Is this correct?');
  });
});

describe('pickVoice and useSpeech (T1.6)', () => {
  it('picks voices in mr-IN, hi-IN, en order', () => {
    const voices = [
      { lang: 'en-US', name: 'EN' },
      { lang: 'hi-IN', name: 'HI' },
      { lang: 'mr-IN', name: 'MR' },
    ] as SpeechSynthesisVoice[];

    expect(pickVoice(voices, 'mr')?.lang).toBe('mr-IN');
    expect(
      pickVoice(
        voices.filter((v) => v.lang !== 'mr-IN'),
        'mr'
      )?.lang
    ).toBe('hi-IN');
    expect(pickVoice([voices[0]!], 'mr')?.lang).toBe('en-US');
  });

  it('stores lastPrompt and replays it on replay()', async () => {
    const speakMock = vi.fn().mockResolvedValue(undefined);
    const provider: TtsProvider = {
      isSupported: () => true,
      speak: speakMock,
      stop: vi.fn(),
    };

    const { result } = renderHook(() => useSpeech(provider));
    await act(async () => {
      await result.current.speak('नमस्कार! आजची भेट सांगा.', 'mr');
    });

    expect(result.current.lastPrompt).toEqual({
      text: 'नमस्कार! आजची भेट सांगा.',
      lang: 'mr',
    });

    await act(async () => {
      await result.current.replay();
    });

    expect(speakMock).toHaveBeenCalledTimes(2);
    expect(speakMock).toHaveBeenLastCalledWith('नमस्कार! आजची भेट सांगा.', 'mr');
  });
});
