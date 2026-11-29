'use client';

import { useCallback, useEffect, useRef } from 'react';

export interface SilenceDetectorOptions {
  silenceEndMs?: number;
  noSpeechMs?: number;
  rmsThreshold?: number;
  onSpeechEnd: () => void;
  onNoSpeech: () => void;
}

export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] ?? 0;
    sum += s * s;
  }
  return Math.sqrt(sum / samples.length);
}

export function useSilenceDetector(options: SilenceDetectorOptions) {
  const silenceEndMs = options.silenceEndMs ?? Number(process.env.SILENCE_END_MS ?? 2000);
  const noSpeechMs = options.noSpeechMs ?? Number(process.env.NO_SPEECH_MS ?? 6000);
  const rmsThreshold = options.rmsThreshold ?? 0.015;

  const hasSpokenRef = useRef(false);
  const lastVoiceAtRef = useRef(0);
  const startedAtRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopMonitoring = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    hasSpokenRef.current = false;
  }, []);

  const feedSamples = useCallback(
    (samples: Float32Array, now = Date.now()) => {
      const rms = computeRms(samples);
      if (rms >= rmsThreshold) {
        hasSpokenRef.current = true;
        lastVoiceAtRef.current = now;
      }
    },
    [rmsThreshold]
  );

  const startMonitoring = useCallback(() => {
    stopMonitoring();
    const now = Date.now();
    startedAtRef.current = now;
    lastVoiceAtRef.current = now;
    hasSpokenRef.current = false;

    intervalRef.current = setInterval(() => {
      const current = Date.now();
      if (!hasSpokenRef.current && current - startedAtRef.current >= noSpeechMs) {
        stopMonitoring();
        options.onNoSpeech();
        return;
      }
      if (hasSpokenRef.current && current - lastVoiceAtRef.current >= silenceEndMs) {
        stopMonitoring();
        options.onSpeechEnd();
      }
    }, 200);
  }, [noSpeechMs, options, silenceEndMs, stopMonitoring]);

  useEffect(() => stopMonitoring, [stopMonitoring]);

  return {
    startMonitoring,
    stopMonitoring,
    feedSamples,
  };
}
