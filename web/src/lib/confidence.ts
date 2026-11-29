export function getConfidenceThreshold(): number {
  const raw = Number(process.env.CONFIDENCE_THRESHOLD ?? '0.6');
  return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 0.6;
}

export function computeConfidenceFromLogprob(avgLogprob: number, noSpeechProb = 0): number {
  const raw = Math.exp(avgLogprob) * Math.max(0, 1 - noSpeechProb);
  return Math.max(0, Math.min(1, raw));
}

export interface ConfidenceCheckInput {
  text: string;
  confidence: number;
  noSpeechProb?: number;
}

export function isLowConfidence(
  result: ConfidenceCheckInput,
  threshold: number = getConfidenceThreshold()
): boolean {
  const trimmed = result.text.trim();
  if (!trimmed) {
    return true;
  }
  if (result.noSpeechProb !== undefined && result.noSpeechProb >= 0.6) {
    return true;
  }
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (wordCount < 3) {
    return true;
  }
  return result.confidence < threshold;
}
