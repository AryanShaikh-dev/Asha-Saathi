// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { createSttPostHandler } from '@/lib/voice/sttHandler';
import { WhisperHttpProvider } from '@/lib/voice/whisperHttpProvider';

function makeAudioRequest(
  bytes: Uint8Array,
  mimeType: string,
  filename: string,
  language?: string
): NextRequest {
  const form = new FormData();
  const blob = new Blob([bytes.slice()], { type: mimeType });
  form.append('file', blob, filename);
  if (language) {
    form.append('language', language);
  }
  return new NextRequest('http://localhost:3000/api/stt', {
    method: 'POST',
    body: form,
  });
}

describe('POST /api/stt integration (IT-API-01 to IT-API-03)', () => {
  it('IT-API-01: returns 200 with text, language, confidence, and durationMs when stt succeeds', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          text: 'आज सविता ताईच्या घरी भेट दिली',
          language: 'mr',
          confidence: 0.91,
          durationMs: 2400,
          segments: [{ start: 0, end: 2.4, text: 'आज सविता ताईच्या घरी भेट दिली' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const handler = createSttPostHandler(
      () => new WhisperHttpProvider({ sttUrl: 'http://stt:9000', fetchFn: mockFetch })
    );
    const req = makeAudioRequest(
      new Uint8Array([1, 2, 3, 4]),
      'audio/webm;codecs=opus',
      'clip.webm',
      'mr'
    );
    const res = await handler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.text).toBe('आज सविता ताईच्या घरी भेट दिली');
    expect(body.language).toBe('mr');
    expect(body.confidence).toBe(0.91);
    expect(body.durationMs).toBe(2400);
  });

  it('IT-API-02: returns 503 STT_UNAVAILABLE with messageKey when stt is unreachable', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED');
    };

    const handler = createSttPostHandler(
      () => new WhisperHttpProvider({ sttUrl: 'http://stt:9000', fetchFn: failingFetch })
    );
    const req = makeAudioRequest(new Uint8Array([1, 2, 3]), 'audio/wav', 'clip.wav');
    const res = await handler(req);
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body.error).toBe('STT_UNAVAILABLE');
    expect(body.messageKey).toBe('error.sttUnavailable');
  });

  it('IT-API-03: rejects oversize audio with 413 AUDIO_TOO_LARGE and wrong MIME type with 415 BAD_AUDIO', async () => {
    const handler = createSttPostHandler(() => new WhisperHttpProvider());

    const oversize = new Uint8Array(10 * 1024 * 1024 + 1);
    const reqOversize = makeAudioRequest(oversize, 'audio/wav', 'huge.wav');
    const resOversize = await handler(reqOversize);
    const bodyOversize = await resOversize.json();

    expect(resOversize.status).toBe(413);
    expect(bodyOversize.error).toBe('AUDIO_TOO_LARGE');

    const reqWrongMime = makeAudioRequest(new Uint8Array([1, 2, 3]), 'text/plain', 'notes.txt');
    const resWrongMime = await handler(reqWrongMime);
    const bodyWrongMime = await resWrongMime.json();

    expect(resWrongMime.status).toBe(415);
    expect(bodyWrongMime.error).toBe('BAD_AUDIO');
  });
});
