import { describe, expect, it } from 'vitest';
import { search, toPassages, tokenize } from '../src/lib/search';
import { checkAnswer } from '../src/lib/answer';
import { ARTICLES } from '../src/articles';
import { QUESTIONS, UNCOVERED } from './questions';

const passages = toPassages(ARTICLES);

describe('search', () => {
  it('splits articles into paragraph passages with stable ids', () => {
    expect(passages.length).toBe(12);
    expect(passages[0]).toMatchObject({ id: 1, articleId: 'hours' });
  });
  it('stems simple word forms', () => {
    expect(tokenize('Booking rooms')).toEqual(tokenize('book room'));
  });
  it.each([
    ['Can I get in at the weekend?', 'hours'],
    ['How much is colour printing?', 'wifi'],
    ['What happens if I cancel a room booking late?', 'rooms'],
    ['Can I bring a friend?', 'guests'],
    ['I lost my key card', 'cancel'],
  ])('%s -> %s', (q, article) => {
    expect(search(passages, q)[0]?.passage.articleId).toBe(article);
  });
  it('puts the right passage first for 18 of the 19 test questions, up from 17 with the first version', () => {
    const wrong = QUESTIONS.filter(([q, has]) => !search(passages, q)[0]?.passage.text.includes(has)).map(([q]) => q);
    expect(wrong).toEqual(['Is there a charge when I downgrade?']);
  });
  it.each(UNCOVERED)('finds nothing for: %s', (q) => expect(search(passages, q)).toEqual([]));
  it.each([
    ['cancel', 'cancelling cancelled cancels cancellation cancellations'],
    ['price', 'prices priced pricing'],
    ['policy', 'policies'],
    ['invite', 'invited inviting invitation'],
    ['pass', 'passes passed passing'],
    ['wifi', 'Wi-Fi WiFi'],
  ])('matches forms of %s', (base, forms) => {
    expect(new Set(tokenize(forms))).toEqual(new Set(tokenize(base)));
  });
  it('ignores common words, with straight or curly apostrophes', () => {
    expect(tokenize("What's this? I can't, you’re not")).toEqual([]);
  });
  it('reads words in other scripts', () => {
    expect(tokenize('Café наблюдение')).toEqual(['cafe', 'наблюдение'.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')]);
  });
  it('explains each score as the sum of its words', () => {
    const [top] = search(passages, 'cancel a room booking late');
    expect(top!.parts.length).toBeGreaterThan(2);
    expect(top!.parts.reduce((n, p) => n + p.points, 0)).toBeCloseTo(top!.score);
  });
  it('returns nothing for a question with no matching words', () => {
    expect(search(passages, 'xylophone zebra')).toEqual([]);
  });
});

describe('toPassages', () => {
  const split = (body: string, max?: number) => toPassages([{ id: 'x', title: 'X', body }], max).map((p) => p.text);
  it('keeps a heading with the paragraph under it', () => {
    expect(split('## Fees\n\nIt is free.\n\nReally.')).toEqual(['## Fees\nIt is free.', 'Really.']);
  });
  it('loses no text when it splits long paragraphs, even without full stops', () => {
    const text = `${'One sentence here. '.repeat(10)}${'word '.repeat(60)}the end`;
    const out = split(text, 100);
    expect(out.every((p) => p.length <= 100)).toBe(true);
    expect(out.join(' ').replace(/\s+/g, ' ')).toBe(text);
  });
  it('splits a very long run with no spaces', () => {
    const out = split('x'.repeat(250), 100);
    expect(out.join('')).toBe('x'.repeat(250));
    expect(out.every((p) => p.length <= 100)).toBe(true);
  });
  it('drops divider lines', () => expect(split('One\n\n---\n\nTwo')).toEqual(['One', 'Two']));
});

describe('checkAnswer', () => {
  const sent = passages.slice(0, 3);
  it('keeps an answer that cites passages we sent', () => {
    expect(checkAnswer({ found: true, answer: 'Residents can come in any time [1].', citations: [1] }, sent)).toEqual({ found: true, answer: 'Residents can come in any time [1].', citations: [1], removed: [] });
  });
  it('strips citations to passages we never sent', () => {
    const r = checkAnswer({ found: true, answer: 'Yes [2], and also [9].', citations: [2, 9] }, sent);
    expect(r).toEqual({ found: true, answer: 'Yes [2], and also.', citations: [2], removed: [9] });
  });
  it('adds citation markers when the model only listed them', () => {
    expect(checkAnswer({ found: true, answer: 'Yes, any time.', citations: [1, 2] }, sent)).toMatchObject({ answer: 'Yes, any time. [1][2]' });
  });
  it('shows a bare phrase as a sentence', () => {
    expect(checkAnswer({ found: true, answer: 'up to 30 days ahead [2]', citations: [2] }, sent)).toMatchObject({ answer: 'Up to 30 days ahead [2].' });
    expect(checkAnswer({ found: true, answer: 'yes, any time', citations: [1] }, sent)).toMatchObject({ answer: 'Yes, any time. [1]' });
  });
  it('treats an answer with no valid citation as not found', () => {
    expect(checkAnswer({ found: true, answer: 'Probably yes.', citations: [] }, sent)).toEqual({ found: false, reason: 'no_valid_citations' });
  });
  it('passes through an honest not found', () => {
    expect(checkAnswer({ found: false, answer: '', citations: [] }, sent)).toEqual({ found: false, reason: 'not_in_docs' });
  });
  it('rejects a malformed reply', () => {
    expect(() => checkAnswer({ answer: 5 }, sent)).toThrow();
  });
});
