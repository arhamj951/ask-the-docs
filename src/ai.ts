import { ANSWER_SCHEMA, buildAnswerPrompt, checkAnswer, type Checked, type Exchange } from './lib/answer';
import type { Passage } from './lib/search';

/** Free Cloudflare Workers AI endpoint (see /worker). Override with VITE_AI_URL. */
export const AI_URL: string = import.meta.env.VITE_AI_URL ?? 'https://ask-the-docs.arhamj951.workers.dev';

export async function ask(question: string, passages: Passage[], org: string | null, earlier: Exchange[], signal: AbortSignal): Promise<Checked> {
  const { system, user } = buildAnswerPrompt(question, passages, org, earlier);
  const res = await fetch(AI_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system, user, schema: ANSWER_SCHEMA }), signal });
  if (!res.ok) throw new Error(`AI service returned ${res.status}`);
  const { text } = (await res.json()) as { text?: string };
  if (!text) throw new Error('AI service returned no text');
  return checkAnswer(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), passages);
}
