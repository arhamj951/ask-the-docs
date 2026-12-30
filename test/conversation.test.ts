import { describe, expect, it } from 'vitest';
import { ARTICLES, ORG, STARTERS, startersFor } from '../src/articles';
import { LIMITS, buildAnswerPrompt } from '../src/lib/answer';
import { MAX_TURNS, bestMatches, copyText, earlierQuestions, exchanges, missingWords, parseTurns, settle, type Outcome, type Turn } from '../src/lib/conversation';
import { MAX_QUESTION, SEND, highlight, isFollowUp, retrieve } from '../src/lib/retrieve';
import { buildIndex, toPassages, tokenize } from '../src/lib/search';

const ix = buildIndex(toPassages(ARTICLES));
const turn = (q: string, outcome: Outcome = { kind: 'offline' }, earlier: string[] = []): Turn => ({ id: q, q, retrieval: retrieve(ix, q, earlier), outcome });
const answer = (text: string): Outcome => ({ kind: 'checked', result: { found: true, answer: text, citations: [1], removed: [] } });

describe('retrieve', () => {
  it('sends the best passages, numbered from 1', () => {
    const r = retrieve(ix, 'What happens if I cancel a room booking late?');
    expect(r.sent.map((h) => h.passage.id)).toEqual(r.sent.map((_, i) => i + 1));
    expect(r.sent.length).toBeLessThanOrEqual(SEND);
    expect(r.matched).toBeGreaterThanOrEqual(r.sent.length);
    expect(r.sent[0]!.passage.text).toContain('Late cancellations');
    expect(r.skipped).toEqual(['what', 'if', 'i', 'a']);
  });
  it('uses the question before when a follow-up needs it', () => {
    const alone = retrieve(ix, 'What about Flex members?');
    const after = retrieve(ix, 'What about Flex members?', ['Can I get in at the weekend?']);
    expect(alone.followUp).toBe(false);
    expect(after.followUp).toBe(true);
    expect(after.terms.filter((t) => t.earlier).map((t) => t.word)).toEqual(['get', 'weekend']);
    expect(after.sent.some((h) => h.passage.text.startsWith('Flex and Day Pass members can come in'))).toBe(true);
  });
  it('ignores the question before when the new one stands alone', () => {
    expect(retrieve(ix, 'How much is colour printing?', ['Can I get in at the weekend?']).terms.some((t) => t.earlier)).toBe(false);
  });
  it('does not answer an uncovered follow-up from the earlier topic', () => {
    expect(retrieve(ix, 'What about parking?', ['Can I get in at the weekend?']).sent).toEqual([]);
  });
  it('lets a bare "Why?" lean on the earlier question', () => {
    expect(retrieve(ix, 'Why?', ['How do I cancel my membership?']).sent.length).toBeGreaterThan(0);
    expect(retrieve(ix, 'Why?').sent).toEqual([]);
  });
  it('spots follow-ups', () => {
    expect(['And on Sundays?', 'How about Flex?', 'Does it cost extra?', 'Can they stay late?'].every(isFollowUp)).toBe(true);
    expect(['Is there parking?', 'How do I cancel my membership?', 'Can I bring a guest?'].some(isFollowUp)).toBe(false);
  });
  it('copes with no articles', () => {
    expect(retrieve(buildIndex([]), 'Anything?')).toMatchObject({ sent: [], matched: 0, total: 0 });
  });
});

describe('highlight', () => {
  it('marks matching word forms and keeps all the text', () => {
    const text = 'Late cancellations use up the booking. Wi-Fi is free.';
    const parts = highlight(text, new Set(tokenize('cancel book wifi')));
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['cancellations', 'booking', 'Wi-Fi']);
    expect(parts.map((p) => p.text).join('')).toBe(text);
  });
});

describe('starter questions', () => {
  it.each(STARTERS)('$q', ({ q, article, next }) => {
    const r = retrieve(ix, q);
    expect(r.sent[0]?.passage.articleId ?? null).toBe(article);
    if (next) expect(retrieve(ix, next, [q]).sent[0]?.passage.articleId).toBe(article);
  });
  it('drops questions about deleted samples and adds ones for new articles', () => {
    const own = { id: 'mine', title: 'Refunds', body: 'Within 30 days.' };
    const s = startersFor([...ARTICLES.filter((a) => a.id !== 'rooms'), own]);
    expect(s[0]).toEqual({ q: 'What does "Refunds" say?', article: 'mine' });
    expect(s.some((x) => x.article === 'rooms' || x.article === null)).toBe(false);
    expect(retrieve(buildIndex(toPassages([...ARTICLES, own])), s[0]!.q).sent[0]!.passage.articleId).toBe('mine');
    expect(startersFor([])).toEqual([]);
  });
});

describe('the prompt', () => {
  const sent = retrieve(ix, 'colour printing').sent.map((h) => h.passage);
  it('is unchanged for a question on its own', () => {
    const { system, user } = buildAnswerPrompt('Colour?', sent, ORG);
    expect(system).toContain(ORG);
    expect(system).not.toContain('earlier');
    expect(user.startsWith('Passages:\n[1] (Wi-Fi and printing)')).toBe(true);
    expect(user.endsWith('Question: Colour?')).toBe(true);
  });
  it('adds the earlier exchange without its old citation numbers', () => {
    const { system, user } = buildAnswerPrompt('And A3?', sent, null, [{ question: 'How much?', answer: 'It is 20p a page [2].' }]);
    expect(system).toContain('Do not take facts from it');
    expect(user).toContain('Question: How much?\nAnswer: It is 20p a page.\n\nPassages:');
  });
  it('stays inside the service limits at its largest', () => {
    const big = toPassages([{ id: 'x', title: 'T'.repeat(120), body: 'word '.repeat(5000) }]).slice(0, SEND);
    const { system, user } = buildAnswerPrompt('q'.repeat(MAX_QUESTION), big, ORG, Array(2).fill({ question: 'q'.repeat(MAX_QUESTION), answer: 'a'.repeat(5000) }));
    expect(system.length).toBeLessThan(LIMITS.system);
    expect(user.length).toBeLessThan(LIMITS.user);
    expect(user).toContain('Earlier conversation');
  });
  it('drops the earlier conversation before breaking a limit', () => {
    const { user } = buildAnswerPrompt('q', sent, ORG, [{ question: 'x'.repeat(LIMITS.user), answer: '' }]);
    expect(user.startsWith('Passages:')).toBe(true);
  });
});

describe('conversation', () => {
  it('follows a chain of follow-ups back to where it started', () => {
    const a = turn('Can I get in at the weekend?');
    const b = turn('What about Flex members?', undefined, [a.q]);
    expect(earlierQuestions([turn('Is there wifi?'), a, b])).toEqual([b.q, a.q]);
    expect(earlierQuestions([])).toEqual([]);
  });
  it('gives the AI only answered questions', () => {
    expect(exchanges([turn('a'), turn('b', answer('Yes [1].')), turn('c', { kind: 'none' })])).toEqual([{ question: 'b', answer: 'Yes [1].' }]);
  });
  it('copies the answer with the passages it cites', () => {
    const text = copyText(turn('How much is colour printing?', answer('20p a page [1].')));
    expect(text).toContain('20p a page [1].\n\nSources\n[1] Wi-Fi and printing: "');
    expect(text).not.toContain('[2]');
  });
  it('falls back to the closest passages and names the words that are missing', () => {
    const t = turn('Is there a gym open on public holidays?');
    const best = bestMatches(t.retrieval);
    expect(best[0]!.passage.text).toContain('On public holidays');
    expect(best.length).toBeLessThanOrEqual(3);
    expect(missingWords(t.retrieval)).toEqual(['gym']);
    expect(copyText(t)).toContain('Matching passages\n[1] Opening hours');
  });
  it('survives a save and reload, and settles answers that never arrived', () => {
    const turns = [turn('wifi', answer('Yes [1].')), turn('parking', { kind: 'none' }), turn('guests', { kind: 'asking' })];
    expect(parseTurns(JSON.stringify(turns))).toEqual(settle(turns));
    expect(settle(turns)[2]!.outcome.kind).toBe('offline');
  });
  it('ignores damaged data', () => {
    expect(parseTurns('{oops')).toEqual([]);
    expect(parseTurns('{"a":1}')).toEqual([]);
    expect(parseTurns(null)).toEqual([]);
    const good = turn('wifi');
    expect(parseTurns(JSON.stringify([null, 5, { id: 'x', q: 'y' }, { ...good, retrieval: { ...good.retrieval, sent: [] } }, good]))).toEqual([good]);
  });
  it('keeps only the latest turns', () => {
    expect(parseTurns(JSON.stringify(Array(MAX_TURNS + 5).fill(turn('wifi')))).length).toBe(MAX_TURNS);
  });
});
