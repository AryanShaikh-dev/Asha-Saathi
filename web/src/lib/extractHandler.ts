import { NextRequest, NextResponse } from 'next/server';
import { extractFields } from '@/lib/extract';
import { callOllamaExtract, CallOllamaOptions, mergeRuleAndLlmDraft } from '@/lib/llmExtract';
import { ExtractRequestSchema } from '@/lib/validation';

export interface ExtractHandlerOptions extends CallOllamaOptions {
  llmEnabled?: boolean;
}

export function createExtractPostHandler(options: ExtractHandlerOptions = {}) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid JSON body' },
        { status: 400 }
      );
    }

    const parsed = ExtractRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'VALIDATION_ERROR',
          message: 'Validation failed',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const referenceDate = parsed.data.referenceDate
      ? new Date(parsed.data.referenceDate)
      : new Date();
    const ruleDraft = extractFields(parsed.data.transcript, { referenceDate });

    const llmEnabled = options.llmEnabled ?? process.env.LLM_ENABLED === 'true';
    if (!llmEnabled) {
      return NextResponse.json({ ...ruleDraft, source: 'rules' }, { status: 200 });
    }

    const llmResult = await callOllamaExtract(
      parsed.data.transcript,
      referenceDate.toISOString().slice(0, 10),
      options
    );

    if (!llmResult.payload) {
      const warnings = llmResult.warning
        ? Array.from(new Set([...ruleDraft.warnings, llmResult.warning]))
        : ruleDraft.warnings;
      return NextResponse.json({ ...ruleDraft, warnings, source: 'rules' }, { status: 200 });
    }

    const merged = mergeRuleAndLlmDraft(ruleDraft, llmResult.payload, parsed.data.transcript);
    return NextResponse.json({ ...merged, source: 'llm' }, { status: 200 });
  };
}
