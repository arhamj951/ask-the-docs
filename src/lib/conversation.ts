import type { Checked, Exchange } from './answer';
import type { Retrieval } from './retrieve';

/** `offline` means the AI could not be reached, so the matching passages are the result. `none` means nothing matched and the AI was never asked. */
export type Outcome = { kind: 'asking' } | { kind: 'none' } | { kind: 'offline' } | { kind: 'checked'; result: Checked };
export interface Turn { id: string; q: string; retrieval: Retrieval; outcome: Outcome }

export const MAX_TURNS = 30;

/** The questions a follow-up can refer back to: the last one, and the ones it followed on from itself. */
export function earlierQuestions(turns: Turn[], max = 3): string[] {
  const out: string[] = [];
  for (const t of [...turns].reverse()) {
    out.push(t.q);
    if (!t.retrieval.followUp || out.length === max) break;
  }
  return out;
}

/** The last few answered questions, oldest first, for the AI to read alongside a follow-up. */
export function exchanges(turns: Turn[], max = 2): Exchange[] {
  return turns.flatMap((t) => (t.outcome.kind === 'checked' && t.outcome.result.found ? [{ question: t.q, answer: t.outcome.result.answer }] : [])).slice(-max);
}

/** An answer that was still being written when the page closed or the conversation was cleared will never arrive. */
export const settle = (turns: Turn[]): Turn[] => turns.map((t) => (t.outcome.kind === 'asking' ? { ...t, outcome: { kind: 'offline' } } : t));

/** The best few passages to show when there is no AI answer, leaving out much weaker matches. */
export const bestMatches = (r: Retrieval) => r.sent.filter((h) => h.score >= r.sent[0]!.score * 0.5).slice(0, 3);

export const missingWords = (r: Retrieval) => r.terms.filter((t) => !t.earlier && !t.inPassages).map((t) => t.word);

export function copyText(t: Turn): string {
  const source = (n: number) => t.retrieval.sent.filter((h) => h.passage.id === n).map(({ passage: p }) => `[${p.id}] ${p.title}: "${p.text}"`);
  if (t.outcome.kind === 'checked' && t.outcome.result.found) {
    return `${t.q}\n\n${t.outcome.result.answer}\n\nSources\n${t.outcome.result.citations.flatMap(source).join('\n')}`;
  }
  return `${t.q}\n\nMatching passages\n${bestMatches(t.retrieval).flatMap((h) => source(h.passage.id)).join('\n')}`;
}

/** Reads a saved conversation, dropping any turn that isn't complete. */
export function parseTurns(json: string | null): Turn[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? settle(v.filter(isTurn)).slice(-MAX_TURNS) : [];
  } catch { return []; }
}

const isTurn = (t: any): t is Turn => {
  const r = t?.retrieval, o = t?.outcome;
  if (typeof t?.id !== 'string' || typeof t.q !== 'string') return false;
  if (!Array.isArray(r?.sent) || !Array.isArray(r.terms) || !Array.isArray(r.skipped) || typeof r.matched !== 'number' || typeof r.total !== 'number') return false;
  if (!r.sent.every((h: any) => typeof h?.score === 'number' && Array.isArray(h.parts) && h.parts.every((p: any) => typeof p?.term === 'string' && typeof p.points === 'number') && typeof h.passage?.id === 'number' && typeof h.passage.text === 'string' && typeof h.passage.title === 'string')) return false;
  if (!r.terms.every((w: any) => typeof w?.term === 'string' && typeof w.word === 'string' && typeof w.inPassages === 'number')) return false;
  if (o?.kind === 'checked') return o.result?.found === false || (o.result?.found === true && typeof o.result.answer === 'string' && Array.isArray(o.result.citations) && Array.isArray(o.result.removed));
  return o?.kind === 'none' || (['asking', 'offline'].includes(o?.kind) && r.sent.length > 0);
};
