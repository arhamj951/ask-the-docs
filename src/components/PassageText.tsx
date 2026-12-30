import { highlight } from '../lib/retrieve';

const NONE = new Set<string>();

/** Shows a passage with its line breaks, headings in bold, and search terms marked. */
export function PassageText({ text, terms = NONE }: { text: string; terms?: Set<string> }) {
  return <>{text.split('\n').map((line, i) => {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const body = highlight(heading ? heading[1]! : line, terms).map((p, j) => (p.hit ? <mark key={j}>{p.text}</mark> : p.text));
    return <span key={i} className={heading ? 'line heading' : 'line'}>{body}</span>;
  })}</>;
}
