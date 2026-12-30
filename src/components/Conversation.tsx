import { useEffect, useRef, useState } from 'react';
import type { Starter } from '../articles';
import { bestMatches, copyText, missingWords, type Turn } from '../lib/conversation';
import { MAX_QUESTION } from '../lib/retrieve';
import type { Passage } from '../lib/search';
import { PassageText } from './PassageText';

interface TurnActions {
  onCite: (t: Turn, p: Passage) => void;
  onExplain: (t: Turn) => void;
  onRetry: (t: Turn) => void;
  onStop: () => void;
}

interface Props extends TurnActions {
  turns: Turn[];
  selected: string | null;
  starters: Starter[];
  next: string | null;
  busy: boolean;
  hasArticles: boolean;
  onAsk: (q: string) => void;
  onClear: () => void;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Conversation({ turns, selected, starters, next, busy, hasArticles, onAsk, onClear, ...actions }: Props) {
  const [question, setQuestion] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const last = turns.at(-1);
  const seen = useRef(last?.id);

  useEffect(() => {
    if (!last || seen.current === last.id) return;
    seen.current = last.id;
    const el = log.current?.querySelector<HTMLElement>('.turn:last-of-type');
    el?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
    // Picking a suggested question removes the button that had focus.
    if (document.activeElement === document.body) el?.querySelector('h3')?.focus({ preventScroll: true });
  }, [last?.id]);

  return (
    <section className="panel chat" aria-labelledby="chat-h">
      <div className="panel-head">
        <h2 id="chat-h">Questions and answers</h2>
        {turns.length > 0 && <button className="quiet" onClick={onClear}>Clear conversation</button>}
      </div>

      <div className="log" ref={log} role="log" aria-label="Conversation">
        {!turns.length && (
          <div className="intro">
            {hasArticles ? <p>Answers come only from the articles. Try one of these, or type your own.</p> : <p>There are no articles to answer from yet. Add one first, then ask about it.</p>}
            {hasArticles && <ul className="starters">{starters.map((s) => <li key={s.q}><button onClick={() => onAsk(s.q)}>{s.q}</button></li>)}</ul>}
            {starters.some((s) => !s.article) && <p className="hint">The articles say nothing about parking. That one shows what happens when there is no answer to find.</p>}
          </div>
        )}
        {turns.map((t) => <TurnView key={t.id} turn={t} selected={t.id === selected} busy={busy} {...actions} />)}
        {next && !busy && (
          <div className="next"><span>Ask a follow-up</span><button onClick={() => onAsk(next)}>{next}</button></div>
        )}
      </div>

      <form className="ask" onSubmit={(e) => { e.preventDefault(); if (busy || !question.trim() || !hasArticles) return; onAsk(question); setQuestion(''); }}>
        <input aria-label="Your question" placeholder={turns.length ? 'Ask a follow-up or something new' : 'Ask about anything in the articles'} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={MAX_QUESTION} autoComplete="off" />
        <button className="primary" type="submit" disabled={busy || !question.trim() || !hasArticles}>Ask</button>
      </form>
    </section>
  );
}

function TurnView({ turn: t, selected, busy, onCite, onExplain, onRetry, onStop }: { turn: Turn; selected: boolean; busy: boolean } & TurnActions) {
  const { outcome: o, retrieval: r } = t;
  const answered = o.kind === 'checked' && o.result.found ? o.result : null;
  const missing = missingWords(r);
  const passage = (n: number) => r.sent.find((h) => h.passage.id === n)?.passage;

  return (
    <article className={`turn ${selected ? 'selected' : ''}`}>
      <h3 tabIndex={-1}>{t.q}</h3>

      {o.kind === 'asking' && (
        <div className="waiting">
          <p>Found {r.sent.length} {r.sent.length === 1 ? 'passage' : 'passages'}. Writing an answer from {r.sent.length === 1 ? 'it' : 'them'}…</p>
          <button className="quiet" onClick={onStop}>Stop and show the passages</button>
        </div>
      )}

      {answered && (
        <div className="reply">
          <p className="said"><Cited text={answered.answer} passage={passage} onCite={(p) => onCite(t, p)} /></p>
          <ul className="cited-list" aria-label="Sources">{answered.citations.map((n) => {
            const p = passage(n);
            return p && <li key={n}><button onClick={() => onCite(t, p)} aria-label={`Open source ${n}, ${p.title}`}><span className="num">{n}</span>{p.title}</button></li>;
          })}</ul>
        </div>
      )}

      {o.kind === 'none' && (
        <div className="reply">
          <p className="said">That isn't in the articles.</p>
          <p className="hint">{!r.terms.length
            ? 'The question only has very common words. Try naming the thing you want to know about.'
            : <>No article mentions {listWords(r.terms.filter((w) => !w.earlier).map((w) => w.word))}, so the AI was not asked.</>}</p>
        </div>
      )}

      {o.kind === 'checked' && !o.result.found && (
        <div className="reply">
          <p className="said">That isn't in the articles.</p>
          <p className="hint">{o.result.reason === 'no_valid_citations'
            ? 'The AI wrote something but could not point to a passage that supports it, so it is not shown.'
            : 'Some passages share words with your question, but none of them answer it.'}</p>
        </div>
      )}

      {o.kind === 'offline' && (
        <div className="reply">
          <p className="said">There is no AI answer for this one. These passages match your question best.</p>
          {missing.length > 0 && <p className="hint">No article mentions {listWords(missing)}, so they may not answer it.</p>}
          <ul className="matches">{bestMatches(r).map((h) => (
            <li key={h.passage.id}>
              <p className="match-title">{h.passage.title}</p>
              <p><PassageText text={h.passage.text} terms={new Set(h.parts.map((p) => p.term))} /></p>
              <button className="quiet" onClick={() => onCite(t, h.passage)} aria-label={`Open the article ${h.passage.title}`}>Open the article</button>
            </li>
          ))}</ul>
        </div>
      )}

      {o.kind !== 'asking' && (
        <div className="turn-tools">
          <button className="quiet" onClick={() => onExplain(t)}>How this was found</button>
          {(answered || o.kind === 'offline') && <Copy text={() => copyText(t)} label={answered ? 'Copy with sources' : 'Copy passages'} />}
          {o.kind === 'offline' && <button className="quiet" disabled={busy} onClick={() => onRetry(t)}>Try the AI again</button>}
        </div>
      )}
    </article>
  );
}

const listWords = (w: string[]) => w.map((x) => `“${x}”`).join(', ').replace(/, ([^,]*)$/, ' or $1');

function Cited({ text, passage, onCite }: { text: string; passage: (n: number) => Passage | undefined; onCite: (p: Passage) => void }) {
  return <>{text.split(/(\[\d+\])/g).map((part, i) => {
    const p = /^\[\d+\]$/.test(part) ? passage(Number(part.slice(1, -1))) : undefined;
    return p ? <button key={i} className="cite" onClick={() => onCite(p)} aria-label={`Source ${p.id}: ${p.title}`}>{p.id}</button> : part;
  })}</>;
}

function Copy({ text, label }: { text: () => string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  async function copy() {
    try { await navigator.clipboard.writeText(text()); setState('copied'); } catch { setState('failed'); }
  }
  return <button className="quiet" onClick={copy}><span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'The browser blocked copying' : label}</span></button>;
}
