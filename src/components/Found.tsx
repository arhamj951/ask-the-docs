import type { Turn } from '../lib/conversation';
import type { Passage } from '../lib/search';
import { PassageText } from './PassageText';

const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/** Shows the working behind one answer: the words searched for, how each passage scored, and what the citation check found. */
export function Found({ turn, onOpen }: { turn: Turn | null; onOpen: (t: Turn, p: Passage) => void }) {
  if (!turn) return (
    <div className="found">
      <h2 tabIndex={-1}>How an answer is found</h2>
      <p className="soft">Ask a question and the working appears here: the words it searched for, how every passage scored, and which passages the answer relies on.</p>
    </div>
  );

  const { retrieval: r, outcome: o } = turn;
  const word = new Map(r.terms.map((t) => [t.term, t.word]));
  const top = r.sent[0]?.score ?? 1;
  const cited = new Set(o.kind === 'checked' && o.result.found ? o.result.citations : []);
  const status = (id: number) => {
    if (o.kind === 'asking') return 'Being read by the AI';
    if (o.kind === 'offline') return 'Matched by search';
    return cited.has(id) ? 'Cited in the answer' : 'Read, not cited';
  };

  return (
    <div className="found">
      <h2 tabIndex={-1}>How this answer was found</h2>
      <p className="soft">“{turn.q}”</p>
      <ol className="steps">
        <li>
          <h3>Pick out the words to search for</h3>
          {r.terms.length > 0 && (
            <ul className="terms">{r.terms.map((t) => (
              <li key={t.term} className={t.inPassages ? '' : 'absent'}>
                <strong>{t.word}</strong> <span>{t.inPassages ? `in ${t.inPassages} of ${n(r.total, 'passage')}` : 'not in any passage'}{t.earlier && ', from an earlier question'}</span>
              </li>
            ))}</ul>
          )}
          {r.skipped.length > 0 && <p className="hint">Too common to help: {r.skipped.join(', ')}.</p>}
        </li>

        <li>
          <h3>Score every passage</h3>
          {r.sent.length ? <>
            <p>{r.matched} of {n(r.total, 'passage')} matched{r.matched > r.sent.length && `, and the best ${r.sent.length} are kept`}. This happens in your browser, without AI.</p>
            <ul className="scores">{r.sent.map((h) => (
              <li key={h.passage.id} className={cited.has(h.passage.id) ? 'cited' : ''}>
                <div className="score-head">
                  <span className="num">{h.passage.id}</span>
                  <button className="link" onClick={() => onOpen(turn, h.passage)} aria-label={`Open ${h.passage.title}`}><PassageText text={h.passage.title} terms={new Set(h.parts.map((p) => p.term))} /></button>
                  <span className="status">{status(h.passage.id)}</span>
                </div>
                <div className="bar" aria-hidden="true"><span style={{ width: `${Math.max(2, (h.score / top) * 100)}%` }} /></div>
                <p className="sum">Score {h.score.toFixed(1)}, from {[...h.parts].sort((a, b) => b.points - a.points).map((p) => `${word.get(p.term) ?? p.term} ${p.points.toFixed(1)}`).join(', ')}</p>
                <p className="text"><PassageText text={h.passage.text} terms={new Set(h.parts.map((p) => p.term))} /></p>
              </li>
            ))}</ul>
            <details>
              <summary>What the score means</summary>
              <p>A passage scores more when it contains more of your words, when those words are rare across the articles, and when it is short and to the point. The formula is called BM25, and search engines have used it for decades. Scores only compare passages for the same question.</p>
            </details>
          </> : <p>Nothing matched, so there is nothing to answer from.</p>}
        </li>

        <li>
          <h3>Write the answer, then check it</h3>
          <Check turn={turn} />
        </li>
      </ol>
    </div>
  );
}

function Check({ turn: { outcome: o, retrieval: r } }: { turn: Turn }) {
  if (o.kind === 'asking') return <p>The AI is writing an answer from the {n(r.sent.length, 'passage')} above and nothing else.</p>;
  if (o.kind === 'none') return <p>The AI was not asked. With no passages to read, it could only have guessed.</p>;
  if (o.kind === 'offline') return <p>There was no usable reply from the AI, so the passages themselves are the result.</p>;
  if (!o.result.found) return <p>{o.result.reason === 'no_valid_citations'
    ? 'The AI replied without citing any passage it was given. Code rejected the answer.'
    : `The AI read the ${n(r.sent.length, 'passage')} above and said none of them answer the question.`}</p>;
  const { citations, removed } = o.result;
  return <p>The AI saw only the {n(r.sent.length, 'passage')} above and had to cite them. Code then checked that every citation points to a real one: {n(citations.length, 'citation')} passed, {removed.length ? `${removed.length} pointed nowhere and ${removed.length === 1 ? 'was' : 'were'} removed` : 'none had to be removed'}.</p>;
}
