import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VoiceAssistant } from '@/components/VoiceAssistant';

const mockStart = vi.fn().mockResolvedValue(true);
const mockStop = vi.fn().mockResolvedValue(null);
const mockSpeak = vi.fn().mockResolvedValue(undefined);
const mockReplay = vi.fn().mockResolvedValue(undefined);

let capturedOnRecorded:
  ((audio: { blob: Blob; mimeType: string; durationMs: number }) => void) | undefined;
let mockIsRecording = false;

vi.mock('@/lib/voice/useRecorder', () => ({
  useRecorder: (opts: {
    onRecorded?: (audio: { blob: Blob; mimeType: string; durationMs: number }) => void;
  }) => {
    capturedOnRecorded = opts.onRecorded;
    return {
      status: mockIsRecording ? 'recording' : 'idle',
      isRecording: mockIsRecording,
      error: null,
      start: mockStart,
      stop: mockStop,
      toggle: vi.fn(),
      resetError: vi.fn(),
    };
  },
}));

vi.mock('@/lib/voice/useSpeech', () => ({
  useSpeech: () => ({
    isSpeaking: false,
    lastPrompt: { text: 'नमस्कार! आजची भेट सांगा.', lang: 'mr' },
    speak: mockSpeak,
    replay: mockReplay,
    stop: vi.fn(),
  }),
}));

describe('VoiceAssistant UI (T1.10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsRecording = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/records' && (!init || init.method === 'GET')) {
        return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 });
      }
      if (url === '/api/stt') {
        return new Response(
          JSON.stringify({
            text: 'Aaj Savita tai ke ghar gayi. Bachcha teen mahine ka hai. Agli visit Tuesday ko.',
            language: 'mr',
            confidence: 0.9,
            durationMs: 2000,
          }),
          { status: 200 }
        );
      }
      if (url === '/api/extract') {
        return new Response(
          JSON.stringify({
            beneficiaryName: 'Savita',
            visitType: 'vaccination_followup',
            childAgeMonths: 3,
            topic: 'vaccination',
            vaccineDue: 'Pentavalent',
            nextVisitDate: '2026-03-03',
            dangerSigns: [],
            referralFlag: false,
            confidence: { beneficiaryName: 0.9 },
            warnings: [],
            source: 'rules',
          }),
          { status: 200 }
        );
      }
      if (url === '/api/records' && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'rec-1',
            clientId: 'c-1',
            createdAt: '2026-03-02T00:00:00Z',
            beneficiaryName: 'Savita',
            visitType: 'vaccination_followup',
            childAgeMonths: 3,
            topic: 'vaccination',
            vaccineDue: 'Pentavalent',
            nextVisitDate: '2026-03-03',
            dangerSigns: [],
            referralFlag: false,
            language: 'mr',
            source: 'tap',
            confidence: {},
          }),
          { status: 201 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
  });

  it('renders synthetic-data banner, mic button, replay button, and completes extract -> confirm -> save', async () => {
    render(<VoiceAssistant />);

    expect(screen.getByRole('note')).toBeInTheDocument();
    const micBtn = screen.getByRole('button', { name: /बोला/i });
    expect(micBtn).toBeInTheDocument();

    fireEvent.click(micBtn);
    await waitFor(() => expect(mockSpeak).toHaveBeenCalled());
    expect(mockStart).toHaveBeenCalled();

    capturedOnRecorded?.({
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      durationMs: 1500,
    });

    await waitFor(() => expect(screen.getByText('Savita')).toBeInTheDocument());
    expect(screen.getByText('2026-03-03')).toBeInTheDocument();

    const yesBtn = screen.getByRole('button', { name: /होय/i });
    fireEvent.click(yesBtn);

    await waitFor(() => expect(mockSpeak).toHaveBeenCalledWith('जतन केले.', 'mr'));
  });

  it('completes Demo mode for normal, mixed, and noisy utterances without calling /api/stt', async () => {
    render(<VoiceAssistant />);

    const demoToggle = screen.getByRole('button', { name: /डेमो मोड/i });
    fireEvent.click(demoToggle);

    const sampleNames = [/सामान्य मराठी/i, /मिश्र भाषा/i, /अस्पष्ट आवाज/i];
    for (const pattern of sampleNames) {
      const sampleBtn = screen.getByRole('button', { name: pattern });
      fireEvent.click(sampleBtn);

      await waitFor(() => expect(screen.getByRole('button', { name: /होय/i })).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: /होय/i }));
      await waitFor(() => expect(mockSpeak).toHaveBeenCalledWith('जतन केले.', 'mr'));
    }

    const sttCalls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
      (c) => c[0] === '/api/stt'
    );
    expect(sttCalls).toHaveLength(0);
  });
});
