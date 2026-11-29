import { describe, expect, it } from 'vitest';
import { computeConfidenceFromLogprob, isLowConfidence } from '@/lib/confidence';

describe('confidence (UT-CONF-01 to UT-CONF-05)', () => {
  it('UT-CONF-01: computes clamped exp(avg_logprob) for -0.2, -1.0, and 0', () => {
    expect(computeConfidenceFromLogprob(-0.2)).toBeCloseTo(0.8187, 2);
    expect(computeConfidenceFromLogprob(-1.0)).toBeCloseTo(0.3679, 2);
    expect(computeConfidenceFromLogprob(0)).toBe(1);
    expect(computeConfidenceFromLogprob(0.5)).toBe(1);
  });

  it('UT-CONF-02: marks confidence 0.5 as low', () => {
    expect(isLowConfidence({ text: 'Savita tai ke ghar gayi', confidence: 0.5 }, 0.6)).toBe(true);
  });

  it('UT-CONF-03: marks two-word transcript with confidence 0.9 as low', () => {
    expect(isLowConfidence({ text: 'Savita tai', confidence: 0.9 }, 0.6)).toBe(true);
  });

  it('UT-CONF-04: marks four-word transcript with confidence 0.7 as not low', () => {
    expect(isLowConfidence({ text: 'Savita tai vaccination Tuesday', confidence: 0.7 }, 0.6)).toBe(
      false
    );
  });

  it('UT-CONF-05: marks no_speech_prob 0.7 or empty transcript as low', () => {
    expect(
      isLowConfidence(
        { text: 'Savita tai vaccination Tuesday', confidence: 0.85, noSpeechProb: 0.7 },
        0.6
      )
    ).toBe(true);
    expect(isLowConfidence({ text: '   ', confidence: 0.9 }, 0.6)).toBe(true);
  });
});
