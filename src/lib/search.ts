/** Split articles into passages and rank them with BM25. Runs in the browser, no AI and no index server. */
export interface Article { id: string; title: string; body: string }
export interface Passage { id: number; articleId: string; title: string; text: string }

const STOP = new Set('a an and are as at be by can do does for from has have how i if in is it its my of on or our that the their there this to was what when where which who will with you your'.split(' '));

export const tokenize = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g)?.filter((t) => !STOP.has(t)).map(stem) ?? [];

/** A deliberately tiny stemmer: enough to match "booking" with "book" and "rooms" with "room". */
function stem(t: string) {
  if (t.length > 5 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 4 && t.endsWith('ed')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

/** One passage per paragraph, with very long paragraphs split by sentence. */
export function toPassages(articles: Article[], maxChars = 600): Passage[] {
  const out: Passage[] = [];
  for (const a of articles) {
    for (const para of a.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
      const sentences = para.length > maxChars ? para.match(/[^.!?]+[.!?]+\s*/g) ?? [para] : [para];
      let buf = '';
      for (const s of sentences) {
        if (buf && buf.length + s.length > maxChars) { out.push({ id: out.length + 1, articleId: a.id, title: a.title, text: buf.trim() }); buf = ''; }
        buf += s;
      }
      if (buf.trim()) out.push({ id: out.length + 1, articleId: a.id, title: a.title, text: buf.trim() });
    }
  }
  return out;
}

export function search(passages: Passage[], query: string, k = 5): { passage: Passage; score: number }[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length) return [];
  const docs = passages.map((p) => tokenize(`${p.title} ${p.text}`));
  const avg = docs.reduce((n, d) => n + d.length, 0) / Math.max(docs.length, 1);
  const df = new Map(q.map((t) => [t, docs.filter((d) => d.includes(t)).length]));
  const k1 = 1.4, b = 0.75, N = docs.length;
  return passages
    .map((passage, i) => {
      const d = docs[i]!;
      const score = q.reduce((sum, t) => {
        const tf = d.filter((x) => x === t).length;
        if (!tf) return sum;
        const idf = Math.log(1 + (N - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
        return sum + idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / avg)));
      }, 0);
      return { passage, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
