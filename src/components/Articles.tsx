import { useEffect, useMemo, useRef } from 'react';
import { MAX_TITLE, fullness, problemWith } from '../lib/library';
import { toPassages, type Article, type Passage } from '../lib/search';
import { PassageText } from './PassageText';

/** A passage opened from an answer. `key` changes on each click so the same passage scrolls into view again. */
export interface Cite { passage: Passage; key: number }
export type View = { v: 'list' } | { v: 'read'; id: string; cite?: Cite } | { v: 'edit' };
export interface Draft extends Article { isNew: boolean }

interface Props {
  articles: Article[];
  passageCount: number;
  view: View;
  draft: Draft | null;
  saveFailed: boolean;
  setView: (v: View) => void;
  setDraft: (d: Draft | null) => void;
  onEdit: (a: Article | null) => void;
  onSave: () => void;
  onDiscard: () => void;
  onDelete: (a: Article) => void;
  onFiles: (files: File[]) => void;
  onSamples: () => void;
  onBackToAnswer: () => void;
}

export function Articles(p: Props) {
  const reading = p.view.v === 'read' ? p.view : null;
  if (p.view.v === 'edit' && p.draft) return <Editor {...p} draft={p.draft} />;
  if (reading) return <Reader {...p} article={p.articles.find((a) => a.id === reading.id)} cite={reading.cite} />;
  return <List {...p} />;
}

function List({ articles, passageCount, draft, saveFailed, setView, onEdit, onFiles, onSamples }: Props) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div>
      <h2 tabIndex={-1}>Articles</h2>
      <p className="soft">{articles.length === 1 ? '1 article' : `${articles.length} articles`}, split into {passageCount === 1 ? '1 passage' : `${passageCount} passages`} for searching.</p>
      {saveFailed && <p className="problem" role="alert">This browser couldn't save your articles or conversation. They will be lost when you close this page.</p>}
      <div className="actions">
        <button className="secondary" onClick={() => file.current?.click()}>Add files</button>
        <button className="secondary" onClick={() => onEdit(null)}>Write an article</button>
        <input ref={file} type="file" multiple accept=".md,.markdown,.txt" hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>
      {draft && <button className="secondary resume" onClick={() => setView({ v: 'edit' })}>Continue editing {draft.title.trim() ? `“${draft.title.trim()}”` : 'your new article'}</button>}
      {articles.length ? (
        <ul className="titles">{articles.map((a) => <li key={a.id}><button onClick={() => setView({ v: 'read', id: a.id })}>{a.title}</button></li>)}</ul>
      ) : (
        <div className="blank">
          <p>Drop .md or .txt files anywhere on this page, or bring the samples back to look around.</p>
          <button className="secondary" onClick={onSamples}>Add the sample articles</button>
        </div>
      )}
      <p className="hint">You can drop several .md or .txt files on the page at once. Articles stay in this browser ({fullness(articles)}). Only the best matching passages are sent to the AI with each question.</p>
    </div>
  );
}

function Reader({ article, cite, setView, onEdit, onDelete, onBackToAnswer }: Props & { article?: Article; cite?: Cite }) {
  const target = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const passages = useMemo(() => (article ? toPassages([article]) : []), [article]);
  const at = cite ? passages.findIndex((p) => p.text === cite.passage.text) : -1;

  useEffect(() => {
    const el = target.current ?? heading.current;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: target.current ? 'center' : 'nearest' });
  }, [article?.id, cite?.key]);

  return (
    <div className="reader">
      <div className="actions">
        {cite && <button className="secondary" onClick={onBackToAnswer}>Back to the answer</button>}
        <button className="quiet" onClick={() => setView({ v: 'list' })}>All articles</button>
        {article && <button className="quiet" onClick={() => onEdit(article)}>Edit</button>}
        {article && <button className="quiet" onClick={() => onDelete(article)}>Delete</button>}
      </div>
      <h2 ref={heading} tabIndex={-1}>{article?.title ?? cite?.passage.title ?? 'Article not found'}</h2>
      {cite && at < 0 && (
        <div className="cited-here" ref={target} tabIndex={-1}>
          <p className="cited-label">{article ? 'This passage has changed since the answer was written. It said:' : 'This article has been deleted. The cited passage said:'}</p>
          <p><PassageText text={cite.passage.text} /></p>
        </div>
      )}
      {passages.map((p, i) => i === at ? (
        <div key={i} className="cited-here" ref={target} tabIndex={-1}>
          <p className="cited-label">Source {cite!.passage.id} for the answer</p>
          <p><PassageText text={p.text} /></p>
        </div>
      ) : <p key={i}><PassageText text={p.text} /></p>)}
    </div>
  );
}

function Editor({ articles, draft, setDraft, onSave, onDiscard }: Props & { draft: Draft }) {
  const problem = problemWith(articles, draft);
  const untouched = !draft.title && !draft.body;
  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); if (!problem) onSave(); }}>
      <h2>{draft.isNew ? 'Write an article' : 'Edit article'}</h2>
      <label>Title<input autoFocus value={draft.title} maxLength={MAX_TITLE} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
      <label>Text<textarea rows={13} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-describedby="body-hint" /></label>
      <p className="hint" id="body-hint">Leave a blank line between paragraphs. Each paragraph is searched, and cited, on its own.</p>
      {problem && !untouched && <p className="problem" role="status">{problem}</p>}
      <div className="actions">
        <button className="primary" type="submit" disabled={!!problem}>Save article</button>
        <button className="quiet" type="button" onClick={onDiscard}>Cancel</button>
      </div>
    </form>
  );
}
