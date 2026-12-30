import { useEffect, useMemo, useRef, useState } from 'react';
import { ask as askAI } from './ai';
import { ARTICLES, ORG, STARTERS, allSample, startersFor } from './articles';
import { Articles, type Draft, type View } from './components/Articles';
import { Conversation } from './components/Conversation';
import { Found } from './components/Found';
import { Notice, type Note } from './components/Notice';
import { useFileDrop } from './components/useFileDrop';
import { MAX_TURNS, earlierQuestions, exchanges, parseTurns, settle, type Outcome, type Turn } from './lib/conversation';
import { MAX_CHARS, addFiles, canRead, describeAdded, parseArticles, putArticle, type FileText } from './lib/library';
import { MAX_QUESTION, retrieve } from './lib/retrieve';
import { buildIndex, toPassages, type Article, type Passage } from './lib/search';
import { KEYS, load, save } from './lib/store';

const REPO = 'https://github.com/arhamj951/ask-the-docs';
const TABS = [['articles', 'Articles'], ['found', 'How it was found']] as const;
type Tab = (typeof TABS)[number][0];

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const oneColumn = () => matchMedia('(max-width: 900px)').matches;

export function App() {
  const [articles, setArticles] = useState(() => parseArticles(load(KEYS.articles)) ?? ARTICLES);
  const [turns, setTurns] = useState(() => parseTurns(load(KEYS.turns)));
  const [selected, setSelected] = useState<string | null>(() => turns.at(-1)?.id ?? null);
  const [tab, setTab] = useState<Tab>('articles');
  const [view, setView] = useState<View>({ v: 'list' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [failed, setFailed] = useState({ articles: false, turns: false });
  const ctrl = useRef<AbortController | null>(null);
  const side = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const index = useMemo(() => buildIndex(toPassages(articles)), [articles]);
  const starters = useMemo(() => startersFor(articles), [articles]);
  const busy = turns.some((t) => t.outcome.kind === 'asking');
  const last = turns.at(-1);
  const next = last && allSample(articles) ? STARTERS.find((s) => s.q === last.q)?.next ?? null : null;

  useEffect(() => { const ok = save(KEYS.articles, articles); setFailed((f) => ({ ...f, articles: !ok })); }, [articles]);
  useEffect(() => { const ok = save(KEYS.turns, turns); setFailed((f) => ({ ...f, turns: !ok })); }, [turns]);

  // Moving between views removes the button that was pressed. Give focus somewhere sensible instead of losing it.
  const firstView = useRef(view);
  useEffect(() => {
    if (view !== firstView.current && document.activeElement === document.body) side.current?.querySelector<HTMLElement>('#panel-articles h2')?.focus({ preventScroll: true });
  }, [view]);

  // Undo steps are kept in order, so taking back several changes in a row always lands on a state that existed.
  const notify = (note: Note) => setNotes((all) => [...all.filter((n) => n.undo), note]);
  function undo() {
    notes.at(-1)?.undo?.();
    setNotes(notes.slice(0, -1));
  }

  async function run(text: string, retry?: Turn) {
    const q = text.trim().slice(0, MAX_QUESTION);
    if (!q || busy || !index.passages.length) return;
    const before = retry ? turns.slice(0, turns.findIndex((t) => t.id === retry.id)) : turns;
    const retrieval = retrieve(index, q, earlierQuestions(before));
    const turn: Turn = { id: retry?.id ?? newId(), q, retrieval, outcome: { kind: retrieval.sent.length ? 'asking' : 'none' } };
    setTurns(retry ? turns.map((t) => (t.id === turn.id ? turn : t)) : [...turns, turn].slice(-MAX_TURNS));
    setSelected(turn.id);
    setTab('found');
    if (turn.outcome.kind === 'none') return;

    const finish = (outcome: Outcome) => setTurns((all) => all.map((t) => (t.id === turn.id && t.outcome.kind === 'asking' ? { ...t, outcome } : t)));
    const c = new AbortController();
    ctrl.current = c;
    const timer = setTimeout(() => c.abort(), 30_000);
    try {
      const result = await askAI(q, retrieval.sent.map((h) => h.passage), allSample(articles) ? ORG : null, retrieval.followUp ? exchanges(before) : [], c.signal);
      finish({ kind: 'checked', result });
    } catch (e) {
      if (!c.signal.aborted) console.warn('Ask the Docs: AI unavailable', e);
      finish({ kind: 'offline' });
    } finally { clearTimeout(timer); }
  }

  function clearConversation() {
    const old = settle(turns);
    ctrl.current?.abort();
    setTurns([]);
    setSelected(null);
    notify({ text: 'Conversation cleared.', undo: () => { setTurns((now) => [...old, ...now].slice(-MAX_TURNS)); setSelected((s) => s ?? old.at(-1)?.id ?? null); } });
  }

  /** Every change to the articles goes through here, so every one can be undone. */
  function changeArticles(to: Article[], text: string) {
    const old = articles;
    setArticles(to);
    notify({ text, undo: () => { setArticles(old); setView((v) => (v.v === 'edit' ? v : { v: 'list' })); } });
  }

  function startOver() {
    const old = { articles, turns: settle(turns), draft };
    ctrl.current?.abort();
    setArticles(ARTICLES); setTurns([]); setSelected(null); setDraft(null); setView({ v: 'list' }); setTab('articles');
    notify({
      text: 'Back to the sample articles and an empty conversation.',
      undo: () => { setArticles(old.articles); setTurns(old.turns); setSelected(old.turns.at(-1)?.id ?? null); setDraft(old.draft); setView({ v: 'list' }); },
    });
  }

  async function takeFiles(files: File[]) {
    if (!files.length) return;
    // UTF-8 uses at most 4 bytes a character, so anything bigger can never fit and isn't worth reading.
    const read: FileText[] = await Promise.all(files.map(async (f) => ({ name: f.name, text: canRead(f.name) && f.size <= MAX_CHARS * 4 ? await f.text().catch(() => null) : null })));
    const result = addFiles(latest.current, read, newId);
    if (result.added.length || result.updated.length) changeArticles(result.articles, describeAdded(result));
    else notify({ text: describeAdded(result) });
    setTab('articles');
    if (!draft) setView({ v: 'list' });
  }
  const latest = useRef(articles);
  latest.current = articles;
  const dropping = useFileDrop(takeFiles);

  function dropDraft() {
    if (!draft) return;
    const saved = articles.find((a) => a.id === draft.id);
    const changed = saved ? saved.title !== draft.title || saved.body !== draft.body : !!(draft.title.trim() || draft.body.trim());
    if (changed) notify({ text: 'Your unsaved changes were discarded.', undo: () => { setDraft(draft); setView({ v: 'edit' }); setTab('articles'); } });
  }
  function edit(a: Article | null) {
    if (!a || a.id !== draft?.id) {
      dropDraft();
      setDraft(a ? { ...a, isNew: false } : { id: newId(), title: '', body: '', isNew: true });
    }
    setView({ v: 'edit' });
  }
  function saveDraft() {
    if (!draft) return;
    changeArticles(putArticle(articles, draft), `Saved “${draft.title.trim()}”.`);
    setView({ v: 'read', id: draft.id });
    setDraft(null);
  }

  function openPassage(turn: Turn, passage: Passage) {
    opener.current = document.activeElement as HTMLElement | null;
    setSelected(turn.id);
    setTab('articles');
    setView({ v: 'read', id: passage.articleId, cite: { passage, key: Date.now() } });
  }
  function backToAnswer() {
    const el = opener.current;
    // The passage may have been opened from the "How it was found" tab, which has to be visible before it can take focus.
    if (el?.closest('#panel-found')) setTab('found');
    requestAnimationFrame(() => {
      const to = el?.isConnected ? el : document.querySelector<HTMLElement>('.turn.selected h3');
      to?.focus({ preventScroll: true });
      to?.scrollIntoView({ block: 'center' });
    });
  }
  function explain(turn: Turn) {
    setSelected(turn.id);
    setTab('found');
    requestAnimationFrame(() => {
      const heading = side.current?.querySelector<HTMLElement>('#panel-found h2');
      heading?.focus({ preventScroll: true });
      if (oneColumn()) side.current?.scrollIntoView({ block: 'start' });
      else heading?.scrollIntoView({ block: 'nearest' });
    });
  }
  function moveTab(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const to = tab === 'articles' ? 'found' : 'articles';
    setTab(to);
    document.getElementById(`tab-${to}`)?.focus();
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Ask the Docs</h1>
          <p>Answers from your own articles, with every source checked. If it isn't in there, it says so.</p>
        </div>
        <nav aria-label="Page">
          <button className="quiet" onClick={startOver}>Start over</button>
          <a className="quiet" href={REPO}>Code on GitHub</a>
          <a className="quiet" href="https://arhamj951.github.io/">By Arham Jamshaid</a>
        </nav>
      </header>

      <Notice note={notes.at(-1)} onUndo={undo} onDismiss={() => setNotes([])} />

      <main className="grid">
        <Conversation turns={turns} selected={selected} starters={starters} next={next} busy={busy} hasArticles={index.passages.length > 0}
          onAsk={run} onClear={clearConversation} onCite={openPassage} onExplain={explain} onRetry={(t) => run(t.q, t)} onStop={() => ctrl.current?.abort()} />

        <aside className="panel side" ref={side} aria-label="Articles and working">
          <div className="tabs" role="tablist" aria-label="Side panel" onKeyDown={moveTab}>
            {TABS.map(([id, label]) => <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          <div className="side-body" id="panel-articles" role="tabpanel" aria-labelledby="tab-articles" hidden={tab !== 'articles'}>
            <Articles articles={articles} passageCount={index.passages.length} view={view} draft={draft} saveFailed={failed.articles || failed.turns}
              setView={setView} setDraft={setDraft} onEdit={edit} onSave={saveDraft} onFiles={takeFiles} onBackToAnswer={backToAnswer}
              onDiscard={() => { dropDraft(); setDraft(null); setView({ v: 'list' }); }}
              onDelete={(a) => { changeArticles(articles.filter((x) => x.id !== a.id), `Deleted “${a.title}”.`); setView({ v: 'list' }); }}
              onSamples={() => changeArticles(ARTICLES, 'Added the sample articles.')} />
          </div>
          <div className="side-body" key={selected} id="panel-found" role="tabpanel" aria-labelledby="tab-found" hidden={tab !== 'found'}>
            <Found turn={turns.find((t) => t.id === selected) ?? null} onOpen={openPassage} />
          </div>
        </aside>
      </main>

      {dropping && <div className="drop"><p>Drop .md or .txt files to add them</p></div>}
    </div>
  );
}
