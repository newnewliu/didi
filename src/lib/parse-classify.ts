import { AIAnalysisResult } from '@/types';

export function parseClassifyResponse(text: string): AIAnalysisResult | null {
  if (!text || !text.trim()) return null;

  const cleaned = text
    .replace(/^\uFEFF/, '')
    .replace(/[\x00-\x09\x0B\x0C\x0E-\x1F]/g, '')
    .trim();

  const attempts: string[] = [];

  attempts.push(cleaned);

  const codeBlock = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlock) attempts.push(codeBlock[1].trim());

  const braceMatch = cleaned.match(/\{[\s\S]*\}/);
  if (braceMatch) attempts.push(braceMatch[0]);

  for (const raw of attempts) {
    const result = tryParse(raw);
    if (result) return result;
  }

  for (const raw of attempts) {
    const fixed = raw
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/'/g, '"')
      .replace(/(\w+)\s*:/g, '"$1":')
      .replace(/""+/g, '"');
    const result = tryParse(fixed);
    if (result) return result;
  }

  console.error('[parseClassifyResponse] All parse attempts failed. Raw text:', cleaned.slice(0, 500));
  return null;
}

function tryParse(raw: string): AIAnalysisResult | null {
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      return normalize(obj);
    }
  } catch { /* continue */ }
  return null;
}

function normalize(obj: Record<string, unknown>): AIAnalysisResult {
  return {
    L1: String(obj.L1 || obj.l1 || obj.l1Category || ''),
    L2: String(obj.L2 || obj.l2 || obj.l2Category || ''),
    L3: toStringArray(obj.L3 || obj.l3 || obj.l3Categories || []),
    tags: toStringArray(obj.tags || []),
    sentiment: String(obj.sentiment || 'neutral'),
    confidence: Number(obj.confidence) || 0.5,
    reasoning: String(obj.reasoning || obj.reason || ''),
  };
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === 'string') return val.split(/[,，]/).map(s => s.trim()).filter(Boolean);
  return [];
}
