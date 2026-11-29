import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickSupportedMimeType, useRecorder } from '@/lib/voice/useRecorder';

class MockMediaRecorder {
  static supportedTypes = new Set<string>(['audio/webm;codecs=opus']);
  static instances: MockMediaRecorder[] = [];

  static isTypeSupported(type: string): boolean {
    return MockMediaRecorder.supportedTypes.has(type);
  }

  public state: RecordingState = 'inactive';
  public mimeType: string;
  public ondataavailable: ((event: BlobEvent) => void) | null = null;
  public onstop: (() => void) | null = null;
  public onerror: (() => void) | null = null;

  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? 'audio/webm';
    MockMediaRecorder.instances.push(this);
  }

  start(): void {
    this.state = 'recording';
  }

  stop(): void {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    const chunk = new Blob([new Uint8Array([1, 2, 3])], { type: this.mimeType });
    this.ondataavailable?.({ data: chunk } as BlobEvent);
    this.onstop?.();
  }
}

describe('useRecorder (T1.5)', () => {
  const trackStop = vi.fn();
  const mockStream = {
    getTracks: () => [{ stop: trackStop }],
  } as unknown as MediaStream;

  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalMediaDevices = navigator.mediaDevices;

  beforeEach(() => {
    vi.useFakeTimers();
    trackStop.mockReset();
    MockMediaRecorder.instances = [];
    MockMediaRecorder.supportedTypes = new Set(['audio/webm;codecs=opus']);
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      writable: true,
      value: MockMediaRecorder,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      writable: true,
      value: originalMediaRecorder,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: originalMediaDevices,
    });
  });

  it('picks audio/webm;codecs=opus first and falls back to audio/mp4', () => {
    expect(pickSupportedMimeType()).toBe('audio/webm;codecs=opus');
    MockMediaRecorder.supportedTypes = new Set(['audio/mp4']);
    expect(pickSupportedMimeType()).toBe('audio/mp4');
  });

  it('records, toggles off, returns blob, and stops all tracks', async () => {
    const onRecorded = vi.fn();
    const { result } = renderHook(() => useRecorder({ onRecorded }));

    await act(async () => {
      await result.current.toggle();
    });
    expect(result.current.isRecording).toBe(true);
    expect(MockMediaRecorder.instances[0]?.mimeType).toBe('audio/webm;codecs=opus');

    await act(async () => {
      await result.current.toggle();
    });
    expect(result.current.isRecording).toBe(false);
    expect(onRecorded).toHaveBeenCalledTimes(1);
    expect(onRecorded.mock.calls[0]?.[0]?.blob.size).toBe(3);
    expect(trackStop).toHaveBeenCalledTimes(1);
  });

  it('automatically stops recording at the 60s cap', async () => {
    const onRecorded = vi.fn();
    const { result } = renderHook(() => useRecorder({ maxDurationMs: 60_000, onRecorded }));

    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isRecording).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.isRecording).toBe(false);
    expect(onRecorded).toHaveBeenCalledTimes(1);
    expect(trackStop).toHaveBeenCalledTimes(1);
  });

  it('returns PERMISSION_DENIED when getUserMedia rejects with NotAllowedError', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
      },
    });

    const { result } = renderHook(() => useRecorder());
    let started = true;
    await act(async () => {
      started = await result.current.start();
    });

    expect(started).toBe(false);
    expect(result.current.status).toBe('error');
    expect(result.current.error?.code).toBe('PERMISSION_DENIED');
  });

  it('returns UNSUPPORTED when MediaRecorder is unavailable', async () => {
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useRecorder());
    let started = true;
    await act(async () => {
      started = await result.current.start();
    });

    expect(started).toBe(false);
    expect(result.current.status).toBe('error');
    expect(result.current.error?.code).toBe('UNSUPPORTED');
  });

  it('stops all tracks on unmount', async () => {
    const { result, unmount } = renderHook(() => useRecorder());

    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isRecording).toBe(true);

    unmount();
    expect(trackStop).toHaveBeenCalled();
  });
});
