import type { Passage } from './search';

export const ANSWER_SCHEMA = {
  type: 'object',
  properties: { found: { type: 'boolean' }, answer: { type: 'string' }, citations: { type: 'array', items: { type: 'integer' } } },
  required: ['found', 'answer', 'citations'],
};

/** The AI service refuses anything longer. */
export const LIMITS = { system: 4000, user: 16000 };

export interface Exchange { question: string; answer: string }

/** `orgName` is null when people use their own articles. `earlier` is only passed for follow-up questions. */
export function buildAnswerPrompt(question: string, passages: Passage[], orgName: string | null, earlier: Exchange[] = []) {
  const system = [
    orgName
      ? `You answer questions for ${orgName} using only the numbered passages from its help articles.`
      : 'You answer questions using only the numbered passages from a set of articles.',
    'Rules:',
    '- Use only facts stated in the passages. Never use outside knowledge, and never guess.',
    '- If the passages do not contain the answer, set found to false and answer with an empty string.',
    '- Put the passage number in square brackets after each fact you use, like [2].',
    '- citations lists every passage number you used.',
    '- Keep it short: two to four sentences, plain words.',
    ...(earlier.length ? ['- The earlier conversation only shows what the question refers to. Do not take facts from it.'] : []),
    'Return JSON only: {"found": boolean, "answer": string, "citations": number[]}.',
  ].join('\n');
  const main = `Passages:\n${passages.map((p) => `[${p.id}] (${p.title}) ${p.text}`).join('\n\n')}\n\nQuestion: ${question}`;
  // Old citation numbers belong to other passages, so they are taken out.
  const past = earlier.map((e) => `Question: ${e.question}\nAnswer: ${plain(e.answer).slice(0, 500)}`).join('\n\n');
  const full = past ? `Earlier conversation:\n${past}\n\n${main}` : main;
  return { system, user: full.length <= LIMITS.user ? full : main };
}

const plain = (answer: string) => answer.replace(/\s*\[\d+\]/g, '');

export type Checked = { found: true; answer: string; citations: number[]; removed: number[] } | { found: false; reason: 'not_in_docs' | 'no_valid_citations' };

/**
 * Trust the answer only if it cites passages we actually sent. Strips citations to anything else,
 * and treats an answer with no valid citation as "not found" rather than showing an unsupported claim.
 */
export function checkAnswer(raw: unknown, sent: Passage[]): Checked {
  const r = raw as { found?: unknown; answer?: unknown; citations?: unknown };
  if (typeof r?.found !== 'boolean' || typeof r.answer !== 'string') throw new Error('reply has the wrong shape');
  if (!r.found || !r.answer.trim()) return { found: false, reason: 'not_in_docs' };
  const valid = new Set(sent.map((p) => p.id));
  const inText = [...r.answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const listed = Array.isArray(r.citations) ? r.citations.filter((n): n is number => Number.isInteger(n)) : [];
  const citations = [...new Set([...inText, ...listed])].filter((n) => valid.has(n)).sort((a, b) => a - b);
  const removed = [...new Set([...inText, ...listed])].filter((n) => !valid.has(n)).sort((a, b) => a - b);
  if (!citations.length) return { found: false, reason: 'no_valid_citations' };
  let answer = r.answer.replace(/\[(\d+)\]/g, (m, n) => (valid.has(Number(n)) ? m : '')).replace(/\s+([.,])/g, '$1').trim();
  // Models sometimes reply with a bare phrase. Show it as a sentence.
  answer = answer.replace(/^[a-z](?=[a-z]*,? )/, (m) => m.toUpperCase()).replace(/[^\s.!?](\s*\[\d+\])*$/, '$&.');
  // If the model listed sources but didn't mark them in the text, add them at the end so every answer shows where it came from.
  if (!inText.some((n) => valid.has(n))) answer += ' ' + citations.map((n) => `[${n}]`).join('');
  return { found: true, answer, citations, removed };
}
