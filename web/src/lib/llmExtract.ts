import { z } from 'zod';
import { DangerSign, VisitType } from '@/data/dictionaries';
import { ExtractedDraft } from '@/lib/extract';
import { normalizeText } from '@/lib/normalize';
import { DangerSignSchema, IsoDateSchema, VisitTypeSchema } from '@/lib/validation';

export const LlmExtractSchema = z.object({
  beneficiaryName: z.string().trim().min(1).max(120).nullable(),
  visitType: VisitTypeSchema.nullable(),
  childAgeMonths: z.number().int().min(0).max(60).nullable(),
  topic: z.string().trim().max(200).nullable(),
  vaccineDue: z.string().trim().max(80).nullable(),
  nextVisitDate: IsoDateSchema.nullable(),
  dangerSigns: z.array(DangerSignSchema).default([]),
});

export type LlmExtractPayload = z.infer<typeof LlmExtractSchema>;

export function parseLlmJsonOutput(raw: string): LlmExtractPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let jsonText = trimmed;
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) {
    jsonText = fenced[1].trim();
  }

  if (!jsonText.startsWith('{') || !jsonText.endsWith('}')) {
    return null;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch {
    return null;
  }

  const validated = LlmExtractSchema.safeParse(parsedJson);
  return validated.success ? validated.data : null;
}

export function mergeRuleAndLlmDraft(
  ruleDraft: ExtractedDraft,
  llm: LlmExtractPayload,
  transcript: string
): ExtractedDraft {
  const normTranscript = normalizeText(transcript).toLowerCase();
  const warnings = [...ruleDraft.warnings];
  let disagreed = false;

  const pickField = <T extends string | number>(ruleVal: T | null, llmVal: T | null): T | null => {
    if (ruleVal === null) return llmVal;
    if (llmVal === null || ruleVal === llmVal) return ruleVal;

    disagreed = true;
    const ruleInText = normTranscript.includes(String(ruleVal).toLowerCase());
    if (ruleInText) return ruleVal;

    const llmInText = normTranscript.includes(String(llmVal).toLowerCase());
    if (llmInText) return llmVal;

    return ruleVal;
  };

  const beneficiaryName = pickField(ruleDraft.beneficiaryName, llm.beneficiaryName);
  const visitType = pickField<VisitType>(ruleDraft.visitType, llm.visitType);
  const childAgeMonths = pickField(ruleDraft.childAgeMonths, llm.childAgeMonths);
  const topic = pickField(ruleDraft.topic, llm.topic);
  const vaccineDue = pickField(ruleDraft.vaccineDue, llm.vaccineDue);
  const nextVisitDate = pickField(ruleDraft.nextVisitDate, llm.nextVisitDate);

  const dangerSigns: DangerSign[] = Array.from(
    new Set([...ruleDraft.dangerSigns, ...llm.dangerSigns])
  );

  if (disagreed && !warnings.includes('llm_disagreement')) {
    warnings.push('llm_disagreement');
  }

  const filteredWarnings = warnings.filter((w) => w !== 'no_fields_found');
  const hasAny =
    beneficiaryName !== null ||
    visitType !== null ||
    childAgeMonths !== null ||
    topic !== null ||
    vaccineDue !== null ||
    nextVisitDate !== null ||
    dangerSigns.length > 0;

  return {
    beneficiaryName,
    visitType,
    childAgeMonths,
    topic,
    vaccineDue,
    nextVisitDate,
    dangerSigns,
    referralFlag: dangerSigns.length > 0,
    confidence: { ...ruleDraft.confidence },
    warnings: hasAny ? filteredWarnings : warnings,
  };
}

export interface CallOllamaOptions {
  ollamaUrl?: string;
  model?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export async function callOllamaExtract(
  transcript: string,
  referenceIsoDate: string,
  options: CallOllamaOptions = {}
): Promise<{ payload: LlmExtractPayload | null; warning?: 'llm_timeout' | 'llm_invalid' }> {
  const ollamaUrl = (options.ollamaUrl ?? process.env.OLLAMA_URL ?? 'http://ollama:11434').replace(
    /\/+$/,
    ''
  );
  const model = options.model ?? process.env.OLLAMA_MODEL ?? 'qwen2.5:7b-instruct';
  const timeoutMs = options.timeoutMs ?? 8000;
  const fetchFn = options.fetchFn ?? fetch;

  const prompt = [
    'Extract ASHA home visit fields as strict JSON only. Unknown fields must be null. Do not guess.',
    `Reference date: ${referenceIsoDate}`,
    'Schema: {"beneficiaryName": string|null, "visitType": "pregnancy_checkup"|"newborn_visit"|"vaccination_followup"|null, "childAgeMonths": int(0..60)|null, "topic": string|null, "vaccineDue": string|null, "nextVisitDate": "YYYY-MM-DD"|null, "dangerSigns": ("fever"|"breathing_difficulty"|"bleeding")[]}',
    `Transcript: ${transcript}`,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, stream: false, format: 'json' }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { payload: null, warning: 'llm_invalid' };
    }
    const data = (await res.json()) as { response?: unknown };
    const raw = typeof data.response === 'string' ? data.response : '';
    const parsed = parseLlmJsonOutput(raw);
    if (!parsed) {
      return { payload: null, warning: 'llm_invalid' };
    }
    return { payload: parsed };
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
      return { payload: null, warning: 'llm_timeout' };
    }
    return { payload: null, warning: 'llm_timeout' };
  } finally {
    clearTimeout(timer);
  }
}
