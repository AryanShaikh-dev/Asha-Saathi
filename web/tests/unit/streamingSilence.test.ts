import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeRms, useSilenceDetector } from '@/lib/voice/useSilenceDetector';
import { downsampleToPcm16 } from '@/lib/voice/useStreamingStt';

describe('streaming and silence detector (T2.7, T2.8)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('downsamples 48 kHz Float32Array to 16 kHz Int16Array', () => {
    const input = new Float32Array(4800).fill(0.5);
    const out = downsampleToPcm16(input, 48000);
    expect(out.length).toBe(1600);
    expect(out[0]).toBeGreaterThan(16000);
  });

  it('computes RMS and fires onNoSpeech after NO_SPEECH_MS', () => {
    expect(computeRms(new Float32Array([0, 0, 0]))).toBe(0);
    const onSpeechEnd = vi.fn();
    const onNoSpeech = vi.fn();
    const { result } = renderHook(() =>
      useSilenceDetector({ silenceEndMs: 2000, noSpeechMs: 6000, onSpeechEnd, onNoSpeech })
    );

    act(() => {
      result.current.startMonitoring();
      vi.advanceTimersByTime(6200);
    });

    expect(onNoSpeech).toHaveBeenCalledTimes(1);
    expect(onSpeechEnd).not.toHaveBeenCalled();
  });

  it('fires onSpeechEnd after speech followed by SILENCE_END_MS', () => {
    const onSpeechEnd = vi.fn();
    const onNoSpeech = vi.fn();
    const { result } = renderHook(() =>
      useSilenceDetector({ silenceEndMs: 2000, noSpeechMs: 6000, onSpeechEnd, onNoSpeech })
    );

    act(() => {
      result.current.startMonitoring();
      result.current.feedSamples(new Float32Array([0.5, -0.5, 0.5]));
      vi.advanceTimersByTime(2200);
    });

    expect(onSpeechEnd).toHaveBeenCalledTimes(1);
    expect(onNoSpeech).not.toHaveBeenCalled();
  });
});
