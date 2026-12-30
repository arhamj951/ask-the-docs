import type { Article } from './search';

/** Browsers allow about 5 million characters per site. Staying well under leaves room for the conversation. */
export const MAX_CHARS = 1_000_000;
export const MAX_TITLE = 120;

export const sizeOf = (articles: Article[]) => articles.reduce((n, a) => n + a.title.length + a.body.length, 0);

export function fullness(articles: Article[]) {
  const pct = (sizeOf(articles) / MAX_CHARS) * 100;
  return pct < 1 ? 'less than 1% full' : `${Math.min(100, Math.floor(pct))}% full`;
}

/** Turns a .md or .txt file into an article. The title comes from front matter, a top heading, or the file name. */
export function parseFile(name: string, raw: string): Omit<Article, 'id'> {
  let body = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  let title = '';
  const front = body.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (front && /^\w[\w-]*:/m.test(front[1]!)) {
    title = front[1]!.match(/^title:\s*(.+)$/m)?.[1]!.trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';
    body = body.slice(front[0].length).trim();
  }
  const h1 = body.match(/^#\s+(.+?)\s*#*(?:\n|$)/);
  if (h1 && (!title || title === h1[1])) { title = h1[1]!; body = body.slice(h1[0].length).trim(); }
  if (!title) title = name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase()) || 'Untitled';
  return { title: title.slice(0, MAX_TITLE), body };
}

export interface FileText { name: string; text: string | null }
export interface Added { articles: Article[]; added: string[]; updated: string[]; skipped: { name: string; why: string }[] }

export const canRead = (name: string) => /\.(md|markdown|txt)$/i.test(name);

/** Adds each file it can and says why it left out the others. A file whose title is already there updates that article. */
export function addFiles(articles: Article[], files: FileText[], newId: () => string): Added {
  const out: Added = { articles: [...articles], added: [], updated: [], skipped: [] };
  const touched = new Set<string>();
  for (const { name, text } of files) {
    const skip = (why: string) => out.skipped.push({ name, why });
    if (!canRead(name)) { skip('only .md and .txt files work'); continue; }
    if (text === null || text.includes('\0')) { skip('it could not be read as text'); continue; }
    const file = parseFile(name, text);
    if (!file.body) { skip('it is empty'); continue; }
    const same = out.articles.find((a) => a.title.toLowerCase() === file.title.toLowerCase() && !touched.has(a.id));
    if (same && same.body === file.body) { skip('it is already here'); continue; }
    const next = same ? out.articles.map((a) => (a.id === same.id ? { ...file, id: a.id } : a)) : [...out.articles, { ...file, id: newId() }];
    if (sizeOf(next) > MAX_CHARS) { skip('there is no room left for it'); continue; }
    out.articles = next;
    touched.add(same?.id ?? next.at(-1)!.id);
    (same ? out.updated : out.added).push(file.title);
  }
  return out;
}

export function describeAdded({ added, updated, skipped }: Added): string {
  const list = (verb: string, names: string[]) => (names.length ? [`${verb} ${names.length === 1 ? `“${names[0]}”` : `${names.length} articles`}.`] : []);
  const shown = skipped.slice(0, 3).map((s) => `Left out ${s.name}: ${s.why}.`);
  if (skipped.length > 3) shown.push(`${skipped.length === 4 ? '1 more file was' : `${skipped.length - 3} more files were`} left out.`);
  return [...list('Added', added), ...list('Updated', updated), ...shown].join(' ');
}

/** Why an article can't be saved, or null if it can. */
export function problemWith(articles: Article[], draft: Article): string | null {
  if (!draft.title.trim()) return 'Give the article a title.';
  if (!/[\p{L}\p{N}]/u.test(draft.body)) return 'Write something in the article first.';
  const over = sizeOf([...articles.filter((a) => a.id !== draft.id), draft]) - MAX_CHARS;
  return over > 0 ? `There's no room left. Shorten this by ${over.toLocaleString('en')} character${over === 1 ? '' : 's'}, or delete another article.` : null;
}

export function putArticle(articles: Article[], draft: Article): Article[] {
  const clean = { id: draft.id, title: draft.title.trim().slice(0, MAX_TITLE), body: draft.body.replace(/\r\n?/g, '\n').trim() };
  return articles.some((a) => a.id === draft.id) ? articles.map((a) => (a.id === draft.id ? clean : a)) : [...articles, clean];
}

/** Reads saved articles. Anything unexpected is ignored, and null means "use the samples". */
export function parseArticles(json: string | null): Article[] | null {
  try {
    const v: unknown = JSON.parse(json ?? 'null');
    if (!Array.isArray(v)) return null;
    const ok = v.filter((a): a is Article => typeof a?.id === 'string' && typeof a.title === 'string' && typeof a.body === 'string');
    return v.length && !ok.length ? null : ok.map(({ id, title, body }) => ({ id, title, body }));
  } catch { return null; }
}
