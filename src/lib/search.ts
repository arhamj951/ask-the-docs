/** Split articles into passages and rank them with BM25. Runs in the browser, no AI and no index server. */
export interface Article { id: string; title: string; body: string }
export interface Passage { id: number; articleId: string; title: string; text: string }

const STOP = new Set(('a about am an and any are as at be but by ca can could did do does for from had has have how i if in into is it its just many me much my no not of on or our please '
  + 'should so than that the their them then there these they this those to up us was we were what when where which who why will with wo would you your').split(' '));

export interface Word { start: number; end: number; term: string | null }

/** Every word in the text with its position and search term. The term is null for words too common to search on. */
export function words(s: string): Word[] {
  const out: Word[] = [];
  for (const m of s.matchAll(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}]+)*(?:-[\p{L}\p{N}\p{M}]+)*/gu)) {
    const parts = m[0].split('-');
    // "Wi-Fi" and "e-mail" are searched as "wifi" and "email"; other hyphenated words count as separate words.
    const joined = parts.length > 1 && parts.some((p) => p.length <= 2) && parts.every((p) => /^\p{L}+$/u.test(p) && !STOP.has(p.toLowerCase()));
    let at = m.index;
    for (const p of joined ? [m[0]] : parts) {
      out.push({ start: at, end: at + p.length, term: toTerm(p) });
      at += p.length + 1;
    }
  }
  return out;
}

export const tokenize = (s: string) => words(s).flatMap((w) => (w.term ? [w.term] : []));

function toTerm(word: string) {
  const t = word.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f-]/g, '').replace(/n['’]t$/, '').replace(/['’](s|re|ll|ve|d|m)$/, '').replace(/['’]/g, '');
  return !t || STOP.has(t) ? null : stem(t);
}

/** A small stemmer: enough to match "cancelling", "cancelled" and "cancellations" with "cancel". Terms are never shown to people. */
function stem(t: string) {
  const cut = (n: number, add = '') => { const s = t.slice(0, -n); if (/[aeiouy]/.test(s)) t = s + add; };
  if (t.length > 4 && t.endsWith('ies')) cut(3, 'y');
  else if (t.length > 4 && /(ss|x|ch|sh)es$/.test(t)) cut(2);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) cut(1);
  if (t.length > 8 && t.endsWith('ation')) cut(5);
  else if (t.length > 5 && t.endsWith('ing')) cut(3);
  else if (t.length > 4 && t.endsWith('ied')) cut(3, 'y');
  else if (t.length > 4 && t.endsWith('ed')) cut(2);
  if (t.length > 4 && t.endsWith('e')) cut(1);
  return t.replace(/([bdfglmnprt])\1$/, '$1');
}

/** One passage per paragraph. A heading joins the paragraph under it, and very long paragraphs are split by sentence. */
export function toPassages(articles: Article[], maxChars = 600): Passage[] {
  const out: Passage[] = [];
  for (const a of articles) {
    const add = (text: string) => { if (text.trim()) out.push({ id: out.length + 1, articleId: a.id, title: a.title, text: text.trim() }); };
    let heading = '';
    for (const para of a.body.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => /[\p{L}\p{N}]/u.test(p))) {
      if (/^#{1,6}\s[^\n]*$/.test(para) && heading.length + para.length < maxChars / 2) { heading += para + '\n'; continue; }
      let buf = heading;
      heading = '';
      for (const s of pieces(para, maxChars)) {
        if (buf && buf.length + s.length > maxChars) { add(buf); buf = ''; }
        buf += s;
      }
      add(buf);
    }
    add(heading);
  }
  return out;
}

function pieces(para: string, max: number): string[] {
  if (para.length <= max) return [para];
  const sentences = para.match(/[\s\S]+?(?:[.!?]+\s+|\n+|$)/g) ?? [para];
  return sentences.flatMap((s) => (s.length <= max ? [s] : s.match(new RegExp(`[\\s\\S]{1,${max - 1}}(?:\\s|$)|[\\s\\S]{1,${max}}`, 'g')) ?? [s]));
}

export interface Index { passages: Passage[]; counts: Map<string, number>[]; lengths: number[]; avg: number; df: Map<string, number> }

export function buildIndex(passages: Passage[]): Index {
  const df = new Map<string, number>();
  const lengths: number[] = [];
  const counts = passages.map((p) => {
    const tokens = tokenize(`${p.title} ${p.text}`);
    const c = new Map<string, number>();
    for (const t of tokens) c.set(t, (c.get(t) ?? 0) + 1);
    for (const t of c.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    lengths.push(tokens.length);
    return c;
  });
  return { passages, counts, lengths, avg: lengths.reduce((n, l) => n + l, 0) / Math.max(lengths.length, 1), df };
}

/** `parts` is how much each query term added to the score, so the score can be explained. */
export interface Hit { passage: Passage; score: number; parts: { term: string; points: number }[] }

const K1 = 1.4, B = 0.75;

/** BM25. Returns every matching passage, best first. */
export function rank(ix: Index, query: { term: string; weight: number }[]): Hit[] {
  const N = ix.passages.length;
  const hits: Hit[] = [];
  ix.passages.forEach((passage, i) => {
    const norm = K1 * (1 - B + (B * ix.lengths[i]!) / ix.avg);
    const parts = query.flatMap(({ term, weight }) => {
      const tf = ix.counts[i]!.get(term);
      if (!tf) return [];
      const df = ix.df.get(term)!;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      return [{ term, points: weight * idf * ((tf * (K1 + 1)) / (tf + norm)) }];
    });
    if (parts.length) hits.push({ passage, parts, score: parts.reduce((n, p) => n + p.points, 0) });
  });
  return hits.sort((a, b) => b.score - a.score);
}

export const search = (passages: Passage[], query: string, k = 5) =>
  rank(buildIndex(passages), [...new Set(tokenize(query))].map((term) => ({ term, weight: 1 }))).slice(0, k);
