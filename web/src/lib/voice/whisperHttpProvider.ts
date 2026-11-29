import {
  SttError,
  SttProvider,
  SttResult,
  SttResultSchema,
  SttTranscribeInput,
} from './sttProvider';

export interface WhisperHttpProviderOptions {
  sttUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class WhisperHttpProvider implements SttProvider {
  private readonly sttUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: WhisperHttpProviderOptions = {}) {
    this.sttUrl = (options.sttUrl ?? process.env.STT_URL ?? 'http://stt:9000').replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async transcribe(input: SttTranscribeInput): Promise<SttResult> {
    const formData = new FormData();
    formData.append('file', input.audio, input.filename);
    if (input.languageHint) {
      formData.append('language', input.languageHint);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchFn(`${this.sttUrl}/transcribe`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
    } catch {
      throw new SttError('STT_UNAVAILABLE', 503, 'Speech service is unreachable');
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      if (response.status === 413) {
        throw new SttError('AUDIO_TOO_LARGE', 413, 'Audio exceeds maximum allowed size');
      }
      if (response.status === 422) {
        throw new SttError('AUDIO_TOO_LONG', 422, 'Audio exceeds maximum duration');
      }
      if (response.status === 400 || response.status === 415) {
        throw new SttError('BAD_AUDIO', 415, 'Invalid or unsupported audio');
      }
      throw new SttError('STT_UNAVAILABLE', 503, 'Speech service failed');
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new SttError('STT_UNAVAILABLE', 503, 'Invalid response from speech service');
    }

    const parsed = SttResultSchema.safeParse(json);
    if (!parsed.success) {
      throw new SttError('STT_UNAVAILABLE', 503, 'Unexpected speech service payload');
    }

    return parsed.data;
  }
}
