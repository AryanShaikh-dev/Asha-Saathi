import { NextRequest, NextResponse } from 'next/server';
import {
  SttError,
  SttProvider,
  SupportedLanguageHint,
  SupportedLanguageHintSchema,
} from '@/lib/voice/sttProvider';
import { WhisperHttpProvider } from '@/lib/voice/whisperHttpProvider';

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/flac',
  'video/webm',
]);

function getMaxAudioBytes(): number {
  const mb = Number(process.env.MAX_AUDIO_MB ?? '10');
  const validMb = Number.isFinite(mb) && mb > 0 ? mb : 10;
  return validMb * 1024 * 1024;
}

function isBlobLike(value: unknown): value is Blob {
  return (
    value instanceof Blob ||
    (typeof value === 'object' &&
      value !== null &&
      'size' in value &&
      'type' in value &&
      'arrayBuffer' in value &&
      typeof (value as { arrayBuffer: unknown }).arrayBuffer === 'function')
  );
}

function errorResponse(err: SttError): NextResponse {
  return NextResponse.json(
    {
      error: err.code,
      messageKey: err.messageKey,
      message: err.message,
    },
    { status: err.status }
  );
}

export function createSttPostHandler(providerFactory?: () => SttProvider) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return errorResponse(new SttError('BAD_AUDIO', 400, 'Expected multipart form data'));
    }

    const fileEntry = formData.get('file');
    if (!isBlobLike(fileEntry)) {
      return errorResponse(new SttError('BAD_AUDIO', 400, 'Audio file is required'));
    }

    if (fileEntry.size === 0) {
      return errorResponse(new SttError('BAD_AUDIO', 400, 'Audio file is empty'));
    }

    if (fileEntry.size > getMaxAudioBytes()) {
      return errorResponse(
        new SttError('AUDIO_TOO_LARGE', 413, 'Audio exceeds maximum allowed size')
      );
    }

    const baseMime = (fileEntry.type || '').split(';')[0]?.trim().toLowerCase() ?? '';
    if (!baseMime || !ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
      return errorResponse(new SttError('BAD_AUDIO', 415, 'Unsupported audio MIME type'));
    }

    const langEntry = formData.get('language');
    let languageHint: SupportedLanguageHint | undefined;
    if (typeof langEntry === 'string' && langEntry.trim() !== '') {
      const parsedLang = SupportedLanguageHintSchema.safeParse(langEntry.trim().toLowerCase());
      if (!parsedLang.success) {
        return errorResponse(new SttError('BAD_AUDIO', 400, 'Unsupported language hint'));
      }
      languageHint = parsedLang.data;
    }

    const filename = fileEntry instanceof File && fileEntry.name ? fileEntry.name : 'audio.webm';
    const provider = providerFactory ? providerFactory() : new WhisperHttpProvider();

    try {
      const result = await provider.transcribe({
        audio: fileEntry,
        filename,
        languageHint,
      });
      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      if (err instanceof SttError) {
        return errorResponse(err);
      }
      return errorResponse(
        new SttError('STT_UNAVAILABLE', 503, 'Speech service is temporarily unavailable')
      );
    }
  };
}
