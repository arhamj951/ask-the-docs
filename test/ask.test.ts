import { describe, expect, it } from 'vitest';
import { search, toPassages, tokenize } from '../src/lib/search';
import { checkAnswer } from '../src/lib/answer';
import { ARTICLES } from '../src/articles';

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
  it('returns nothing for a question with no matching words', () => {
    expect(search(passages, 'xylophone zebra')).toEqual([]);
  });
});

describe('checkAnswer', () => {
  const sent = passages.slice(0, 3);
  it('keeps an answer that cites passages we sent', () => {
    expect(checkAnswer({ found: true, answer: 'Residents can come in any time [1].', citations: [1] }, sent)).toEqual({ found: true, answer: 'Residents can come in any time [1].', citations: [1] });
  });
  it('strips citations to passages we never sent', () => {
    const r = checkAnswer({ found: true, answer: 'Yes [2], and also [9].', citations: [2, 9] }, sent);
    expect(r).toEqual({ found: true, answer: 'Yes [2], and also.', citations: [2] });
  });
  it('adds citation markers when the model only listed them', () => {
    expect(checkAnswer({ found: true, answer: 'Yes, any time.', citations: [1, 2] }, sent)).toMatchObject({ answer: 'Yes, any time. [1][2]' });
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
