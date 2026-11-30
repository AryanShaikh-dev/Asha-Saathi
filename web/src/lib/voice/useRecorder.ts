'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type RecorderErrorCode = 'PERMISSION_DENIED' | 'UNSUPPORTED' | 'RECORDING_FAILED';

export interface RecorderError {
  code: RecorderErrorCode;
  messageKey: string;
}

export type RecorderStatus = 'idle' | 'recording' | 'error';

export interface RecordedAudio {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export interface UseRecorderOptions {
  maxDurationMs?: number;
  onRecorded?: (audio: RecordedAudio) => void;
}

export interface UseRecorderReturn {
  status: RecorderStatus;
  isRecording: boolean;
  error: RecorderError | null;
  start: () => Promise<boolean>;
  stop: () => Promise<RecordedAudio | null>;
  toggle: () => Promise<void>;
  resetError: () => void;
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'] as const;

export function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

function mapMediaError(err: unknown): RecorderError {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name: unknown }).name);
    if (
      name === 'NotAllowedError' ||
      name === 'PermissionDeniedError' ||
      name === 'SecurityError'
    ) {
      return { code: 'PERMISSION_DENIED', messageKey: 'error.micPermissionDenied' };
    }
    if (name === 'NotSupportedError' || name === 'NotFoundError') {
      return { code: 'UNSUPPORTED', messageKey: 'error.micUnsupported' };
    }
  }
  return { code: 'RECORDING_FAILED', messageKey: 'error.recordingFailed' };
}

export function useRecorder(options: UseRecorderOptions = {}): UseRecorderReturn {
  const maxDurationMs = options.maxDurationMs ?? 60_000;
  const onRecordedRef = useRef(options.onRecorded);
  onRecordedRef.current = options.onRecorded;

  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [error, setError] = useState<RecorderError | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number>(0);
  const stopResolverRef = useRef<((audio: RecordedAudio | null) => void) | null>(null);

  const clearMaxTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const stop = useCallback((): Promise<RecordedAudio | null> => {
    clearMaxTimer();
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      stopStreamTracks();
      setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      return Promise.resolve(null);
    }

    return new Promise<RecordedAudio | null>((resolve) => {
      stopResolverRef.current = resolve;
      try {
        recorder.stop();
      } catch {
        stopStreamTracks();
        recorderRef.current = null;
        stopResolverRef.current = null;
        setStatus('error');
        setError({ code: 'RECORDING_FAILED', messageKey: 'error.recordingFailed' });
        resolve(null);
      }
    });
  }, [clearMaxTimer, stopStreamTracks]);

  const start = useCallback(async (): Promise<boolean> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError({ code: 'UNSUPPORTED', messageKey: 'error.micUnsupported' });
      setStatus('error');
      return false;
    }

    setError(null);
    chunksRef.current = [];

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (err) {
      setError(mapMediaError(err));
      setStatus('error');
      return false;
    }

    streamRef.current = stream;
    const selectedMime = pickSupportedMimeType();

    let recorder: MediaRecorder;
    try {
      recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);
    } catch {
      stopStreamTracks();
      setError({ code: 'UNSUPPORTED', messageKey: 'error.micUnsupported' });
      setStatus('error');
      return false;
    }

    recorderRef.current = recorder;
    startedAtRef.current = Date.now();

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      clearMaxTimer();
      stopStreamTracks();
      recorderRef.current = null;
      setError({ code: 'RECORDING_FAILED', messageKey: 'error.recordingFailed' });
      setStatus('error');
      if (stopResolverRef.current) {
        stopResolverRef.current(null);
        stopResolverRef.current = null;
      }
    };

    recorder.onstop = () => {
      clearMaxTimer();
      stopStreamTracks();
      const mimeType = recorder.mimeType || selectedMime || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const durationMs = Math.max(0, Date.now() - startedAtRef.current);
      chunksRef.current = [];
      recorderRef.current = null;
      setStatus('idle');

      const recorded: RecordedAudio = { blob, mimeType, durationMs };
      onRecordedRef.current?.(recorded);
      if (stopResolverRef.current) {
        stopResolverRef.current(recorded);
        stopResolverRef.current = null;
      }
    };

    recorder.start();
    setStatus('recording');

    timerRef.current = setTimeout(() => {
      void stop();
    }, maxDurationMs);

    return true;
  }, [clearMaxTimer, maxDurationMs, stop, stopStreamTracks]);

  const toggle = useCallback(async (): Promise<void> => {
    if (status === 'recording') {
      await stop();
    } else {
      await start();
    }
  }, [start, status, stop]);

  const resetError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    return () => {
      clearMaxTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore cleanup errors on unmount
        }
      }
      stopStreamTracks();
    };
  }, [clearMaxTimer, stopStreamTracks]);

  return {
    status,
    isRecording: status === 'recording',
    error,
    start,
    stop,
    toggle,
    resetError,
  };
}
