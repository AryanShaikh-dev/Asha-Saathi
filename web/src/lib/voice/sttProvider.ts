import { z } from 'zod';

export type SttErrorCode = 'STT_UNAVAILABLE' | 'AUDIO_TOO_LARGE' | 'BAD_AUDIO' | 'AUDIO_TOO_LONG';

export const SttErrorMessageKeys: Record<SttErrorCode, string> = {
  STT_UNAVAILABLE: 'error.sttUnavailable',
  AUDIO_TOO_LARGE: 'error.audioTooLarge',
  BAD_AUDIO: 'error.badAudio',
  AUDIO_TOO_LONG: 'error.audioTooLong',
};

export class SttError extends Error {
  public readonly code: SttErrorCode;
  public readonly status: number;
  public readonly messageKey: string;

  constructor(code: SttErrorCode, status: number, message: string) {
    super(message);
    this.name = 'SttError';
    this.code = code;
    this.status = status;
    this.messageKey = SttErrorMessageKeys[code];
  }
}

export const SttSegmentSchema = z.object({
  start: z.number(),
  end: z.number(),
  text: z.string(),
  avgLogprob: z.number().optional(),
  noSpeechProb: z.number().optional(),
});

export const SttResultSchema = z.object({
  text: z.string(),
  language: z.string(),
  confidence: z.number().min(0).max(1),
  durationMs: z.number().nonnegative(),
  segments: z.array(SttSegmentSchema).optional(),
});

export type SttResult = z.infer<typeof SttResultSchema>;

export const SupportedLanguageHintSchema = z.enum(['mr', 'hi', 'en']);
export type SupportedLanguageHint = z.infer<typeof SupportedLanguageHintSchema>;

export interface SttTranscribeInput {
  audio: Blob;
  filename: string;
  languageHint?: SupportedLanguageHint;
}

export interface SttProvider {
  transcribe(input: SttTranscribeInput): Promise<SttResult>;
}
