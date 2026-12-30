import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_CHARS, addFiles, describeAdded, fullness, parseArticles, parseFile, problemWith, putArticle, sizeOf } from '../src/lib/library';
import { load, save } from '../src/lib/store';

const ids = () => { let n = 0; return () => `n${++n}`; };
const a = { id: 'a', title: 'Fees', body: 'Free.' };

describe('parseFile', () => {
  it.each([
    ['a top heading', 'x.md', '# Getting in\r\n\r\nUse the door.', 'Getting in'],
    ['front matter', 'x.md', '---\ntitle: "Getting in"\ntags: a\n---\nUse the door.', 'Getting in'],
    ['the file name', 'getting-in.txt', 'Use the door.', 'Getting in'],
  ])('takes the title from %s', (_, name, raw, title) => {
    expect(parseFile(name, raw)).toEqual({ title, body: 'Use the door.' });
  });
  it('leaves a divider at the top alone', () => {
    expect(parseFile('x.md', '---\nHello\n---\nBye').body).toBe('---\nHello\n---\nBye');
  });
});

describe('addFiles', () => {
  it('adds what it can and explains the rest', () => {
    const r = addFiles([a], [
      { name: 'one.md', text: '# One\n\nText' }, { name: 'photo.png', text: null }, { name: 'empty.txt', text: ' ' },
      { name: 'bin.txt', text: 'a\0b' }, { name: 'fees.md', text: 'Free.' },
    ], ids());
    expect(r.articles).toEqual([a, { id: 'n1', title: 'One', body: 'Text' }]);
    expect(r.skipped.map((s) => s.name)).toEqual(['photo.png', 'empty.txt', 'bin.txt', 'fees.md']);
    expect(describeAdded(r)).toBe('Added “One”. Left out photo.png: only .md and .txt files work. Left out empty.txt: it is empty. Left out bin.txt: it could not be read as text. 1 more file was left out.');
  });
  it('updates an article when its file is dropped again', () => {
    const r = addFiles([a], [{ name: 'fees.md', text: '# Fees\n\nNow £5.' }], ids());
    expect(r.articles).toEqual([{ ...a, body: 'Now £5.' }]);
    expect(r.updated).toEqual(['Fees']);
  });
  it('keeps two different files with the same title', () => {
    expect(addFiles([], [{ name: 'x.md', text: '# Intro\nA' }, { name: 'y.md', text: '# Intro\nB' }], ids()).articles.length).toBe(2);
  });
  it('stops at the size limit but still takes smaller files', () => {
    const r = addFiles([a], [{ name: 'big.txt', text: 'x'.repeat(MAX_CHARS) }, { name: 'small.txt', text: 'ok' }], ids());
    expect(r.added).toEqual(['Small']);
    expect(describeAdded(r)).toContain('Left out big.txt: there is no room left for it.');
    expect(sizeOf(r.articles)).toBeLessThanOrEqual(MAX_CHARS);
  });
});

describe('editing', () => {
  it('adds, then edits in place', () => {
    const two = putArticle([a], { id: 'b', title: ' Hours ', body: ' Nine\r\nto five ' });
    expect(two[1]).toEqual({ id: 'b', title: 'Hours', body: 'Nine\nto five' });
    expect(putArticle(two, { ...a, title: 'Prices' }).map((x) => x.title)).toEqual(['Prices', 'Hours']);
  });
  it('says what is wrong with a draft', () => {
    expect(problemWith([], { ...a, title: ' ' })).toContain('title');
    expect(problemWith([], { ...a, body: ' - ' })).toContain('Write something');
    expect(problemWith([a], a)).toBeNull();
    expect(problemWith([a], { id: 'b', title: 'T', body: 'x'.repeat(MAX_CHARS - 9) })).toContain('Shorten this by 1 character,');
  });
  it('shows how full it is', () => {
    expect(fullness([a])).toBe('less than 1% full');
    expect(fullness([{ ...a, body: 'x'.repeat(MAX_CHARS / 2) }])).toBe('50% full');
  });
});

describe('saved articles', () => {
  it('loads good data, and an empty list stays empty', () => {
    expect(parseArticles(JSON.stringify([a]))).toEqual([a]);
    expect(parseArticles('[]')).toEqual([]);
  });
  it('falls back to the samples for anything else', () => {
    for (const bad of [null, '{nope', '{"x":1}', '[1,2]', '[{"id":1}]']) expect(parseArticles(bad)).toBeNull();
    expect(parseArticles(JSON.stringify([a, { id: 'b' }]))).toEqual([a]);
  });
});

describe('storage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reports a full or blocked browser instead of crashing', () => {
    const fail = () => { throw new Error('QuotaExceededError'); };
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
    expect(load('x')).toBeNull();
    expect(save('x', 1)).toBe(false);
  });
});
