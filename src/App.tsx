import { useMemo, useRef, useState } from 'react';
import { search, toPassages, type Article, type Passage } from './lib/search';
import type { Checked } from './lib/answer';
import { ask } from './ai';
import { ARTICLES, ORG } from './articles';

const REPO = 'https://github.com/arhamj951/ask-the-docs';
const EXAMPLES = ['Can I get in at the weekend?', 'What happens if I cancel a room booking late?', 'How much is colour printing?', 'Is there parking?'];

type State =
  | { s: 'idle' }
  | { s: 'asking'; q: string }
  | { s: 'done'; q: string; result: Checked; sent: Passage[] }
  | { s: 'error'; q: string; sent: Passage[] }
  | { s: 'nomatch'; q: string };

const toText = (articles: Article[]) => articles.map((a) => `# ${a.title}\n\n${a.body}`).join('\n\n');
function fromText(text: string): Article[] {
  return text.split(/^#\s+/m).map((chunk) => chunk.trim()).filter(Boolean).map((chunk, i) => {
    const [title, ...rest] = chunk.split('\n');
    return { id: `a${i}`, title: title!.trim(), body: rest.join('\n').trim() };
  }).filter((a) => a.body);
}

export function App() {
  const [articles, setArticles] = useState(ARTICLES);
  const [draft, setDraft] = useState(() => toText(ARTICLES));
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<State>({ s: 'idle' });
  const [focus, setFocus] = useState<number | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const passages = useMemo(() => toPassages(articles), [articles]);

  async function run(q: string) {
    q = q.trim();
    if (!q) return;
    setQuestion(q); setFocus(null);
    const sent = search(passages, q, 5).map((r) => r.passage);
    if (!sent.length) { setState({ s: 'nomatch', q }); return; }
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    const timer = setTimeout(() => c.abort(), 30_000);
    setState({ s: 'asking', q });
    try { setState({ s: 'done', q, result: await ask(q, sent, ORG, c.signal), sent }); }
    catch (e) { if (ctrl.current !== c) return; console.warn('Ask the Docs: AI unavailable', e); setState({ s: 'error', q, sent }); }
    finally { clearTimeout(timer); }
  }

  const sent = state.s === 'done' || state.s === 'error' ? state.sent : [];
  const cited = state.s === 'done' && state.result.found ? new Set(state.result.citations) : new Set<number>();

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Ask the Docs <span className="proto">Prototype</span></h1>
          <p className="lede">Ask a question about {ORG}. The answer comes only from its help articles, every claim points to the passage it came from, and when the articles don't say, it tells you so instead of guessing.</p>
        </div>
        <nav className="top-links"><a className="ghost" href={REPO}>Code on GitHub</a></nav>
      </header>

      <main className="grid">
        <section className="panel" aria-labelledby="ask-h">
          <h2 id="ask-h" className="visually-hidden">Ask a question</h2>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); run(question); }}>
            <input aria-label="Your question" placeholder="Ask anything about the space" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} />
            <button className="primary" disabled={!question.trim() || state.s === 'asking'}>Ask</button>
          </form>
          <div className="chips">{EXAMPLES.map((q) => <button key={q} onClick={() => run(q)}>{q}</button>)}</div>

          <div className="answer" aria-live="polite">
            {state.s === 'idle' && <p className="empty">Try one of the questions above. The last one isn't covered by the articles, to show what happens then.</p>}
            {state.s === 'asking' && <p className="empty">Searching the articles and writing an answer…</p>}
            {state.s === 'nomatch' && <p className="none">None of the articles mention anything like that, so there's nothing to answer from.</p>}
            {state.s === 'error' && <p className="error">The AI didn't respond. The most relevant passages are listed below; try again in a moment.</p>}
            {state.s === 'done' && (state.result.found ? (
              <>
                <p className="said"><Cite text={state.result.answer} onCite={setFocus} /></p>
                <p className="hint">Each number links to the passage the claim came from.</p>
              </>
            ) : (
              <p className="none">The articles don't answer that. You'd need to ask the front desk.</p>
            ))}
          </div>

          {sent.length > 0 && (
            <div className="sources">
              <h3>Passages the AI was given</h3>
              <ol>{sent.map((p) => (
                <li key={p.id} id={`p${p.id}`} className={`${cited.has(p.id) ? 'cited' : ''} ${focus === p.id ? 'focus' : ''}`}>
                  <span className="num">[{p.id}]</span>
                  <div><strong>{p.title}</strong><p>{p.text}</p></div>
                </li>
              ))}</ol>
            </div>
          )}
        </section>

        <aside className="panel kb" aria-labelledby="kb-h">
          <div className="panel-head"><h2 id="kb-h">Help articles</h2><span className="tag">{articles.length} articles · {passages.length} passages</span></div>
          <ul className="titles">{articles.map((a) => <li key={a.id}>{a.title}</li>)}</ul>
          <details>
            <summary>Use your own articles</summary>
            <p className="hint">Start each article with a line like <code># Title</code>. Everything stays in your browser except the passages sent with each question.</p>
            <textarea aria-label="Articles" rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <div className="actions tight">
              <button className="secondary" onClick={() => { const a = fromText(draft); if (a.length) { setArticles(a); setState({ s: 'idle' }); } }}>Use these articles</button>
              <button className="ghost" onClick={() => { setDraft(toText(ARTICLES)); setArticles(ARTICLES); setState({ s: 'idle' }); }}>Reset</button>
            </div>
          </details>
        </aside>
      </main>

      <footer className="foot">Built by <a href="https://arhamj951.github.io/">Arham Jamshaid</a>. Search runs in your browser; AI only writes the answer, and code checks its citations.</footer>
    </div>
  );
}

function Cite({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const parts = text.split(/(\[\d+\])/g);
  return <>{parts.map((part, i) => {
    const m = part.match(/^\[(\d+)\]$/);
    if (!m) return part;
    const n = Number(m[1]);
    return <a key={i} className="cite" href={`#p${n}`} onClick={() => onCite(n)} aria-label={`Source ${n}`}>{n}</a>;
  })}</>;
}
