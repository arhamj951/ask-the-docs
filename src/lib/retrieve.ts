import { rank, words, type Hit, type Index } from './search';

export const SEND = 5;
export const MAX_QUESTION = 300;
/** Words carried over from an earlier question count for less than the words just typed. */
const EARLIER_WEIGHT = 0.4;

export interface Term { term: string; word: string; inPassages: number; earlier: boolean }
/** Everything needed to explain how an answer was found, kept with the conversation. Passages are renumbered 1 to 5, best first. */
export interface Retrieval { sent: Hit[]; matched: number; total: number; terms: Term[]; skipped: string[]; followUp: boolean }

/** "What about Flex?" or "Does it cost extra?" only make sense after the question before them. */
export const isFollowUp = (q: string) =>
  /^\s*(and|but|or|so|also|then|why|(what|how) (about|if)|same)\b/i.test(q) || /\b(it|its|they|them|their|that|those|these|this|ones?)\b/i.test(q);

/** `earlier` holds the questions this one may refer back to. They are only used if it reads like a follow-up. */
export function retrieve(ix: Index, question: string, earlier: string[] = []): Retrieval {
  const followUp = earlier.length > 0 && isFollowUp(question);
  const terms: Term[] = [];
  const skipped = new Set<string>();
  const read = (text: string, isEarlier: boolean) => {
    for (const w of words(text)) {
      const word = text.slice(w.start, w.end).toLowerCase();
      if (!w.term) { if (!isEarlier) skipped.add(word); continue; }
      if (!terms.some((t) => t.term === w.term)) terms.push({ term: w.term, word, inPassages: ix.df.get(w.term) ?? 0, earlier: isEarlier });
    }
  };
  read(question, false);
  // "What about parking?" is still a question about parking. If the articles never mention it, the earlier topic must not stand in for it.
  const own = terms.length;
  const covered = !own || terms.some((t) => t.inPassages > 0);
  if (followUp && covered) for (const q of earlier) read(q, true);
  const hits = covered ? rank(ix, terms.map((t) => ({ term: t.term, weight: t.earlier ? EARLIER_WEIGHT : 1 }))) : [];
  return {
    sent: hits.slice(0, SEND).map((h, i) => ({ ...h, passage: { ...h.passage, id: i + 1 } })),
    matched: hits.length, total: ix.passages.length, terms, skipped: [...skipped], followUp,
  };
}

/** Splits text into pieces, marking the words that match a search term. */
export function highlight(text: string, terms: Set<string>): { text: string; hit: boolean }[] {
  const out: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const w of words(text)) {
    if (!w.term || !terms.has(w.term)) continue;
    if (w.start > at) out.push({ text: text.slice(at, w.start), hit: false });
    out.push({ text: text.slice(w.start, w.end), hit: true });
    at = w.end;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}
