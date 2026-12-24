import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

/**
 * The little markdown the documentation is written in: headings, paragraphs, lists, tables, quotes, code, links,
 * **bold**, `code` and [[⌘ Z]] for keys. Our own pages only, so nothing here is HTML from outside.
 */
export const slug = (s: string) => s.toLowerCase().replace(/[`*[\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

const MARK = /`([^`]+)`|\*\*(.+?)\*\*|\[\[(.+?)\]\](?!\])|\[((?:[^\]`]|`[^`]*`)+)\]\(([^)]+)\)|\*([^*\s][^*]*)\*/;
export function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  for (let rest = s, k = 0; rest; k++) {
    const m = MARK.exec(rest);
    if (!m) { out.push(rest); break; }
    if (m.index) out.push(rest.slice(0, m.index));
    const [all, code, bold, key, text, href, em] = m;
    if (code) out.push(<code key={k}>{code}</code>);
    else if (bold) out.push(<b key={k}>{inline(bold)}</b>);
    else if (key) out.push(<span key={k} className="keys">{key.split(' ').map((c, i) => <kbd key={i}>{c}</kbd>)}</span>);
    else if (href) out.push(href.startsWith('/') ? <Link key={k} to={href}>{inline(text)}</Link> : <a key={k} href={href} {...(href.startsWith('#') ? {} : { target: '_blank', rel: 'noreferrer' })}>{inline(text)}</a>);
    else out.push(<em key={k}>{em}</em>);
    rest = rest.slice(m.index + all.length);
  }
  return out;
}

export function Code({ text, lang }: { text: string; lang?: string }) {
  const [copied, setCopied] = useState(false), shell = lang === 'sh';
  const copy = () => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  return (
    <div className="doc-code" data-lang={lang}>
      <pre tabIndex={0}><code>{shell ? text.split('\n').map((l, i) => { const [, run, note] = /^(.*?)(\s{2,}#.*|^#.*)?$/.exec(l)!; return <span key={i} className="line">{run}{note && <i>{note}</i>}{'\n'}</span>; }) : text}</code></pre>
      <button type="button" onClick={copy} title="Copy it" aria-live="polite">{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
const LIST = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/;

function list(lines: string[], at: number, key: number): [ReactNode, number] {
  const depth = LIST.exec(lines[at])![1].length, ordered = /^\s*\d/.test(lines[at]), items: ReactNode[] = [];
  let i = at;
  while (i < lines.length) {
    const m = LIST.exec(lines[i]);
    if (!m || m[1].length < depth) break;
    i++;
    let sub: ReactNode = null;
    if (LIST.exec(lines[i] ?? '')?.[1].length! > depth) [sub, i] = list(lines, i, 0);
    items.push(<li key={i}>{inline(m[2])}{sub}</li>);
  }
  return [ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>, i];
}

/** `blocks` puts something of ours where the text says `[[cards]]` or `[[film]]` on a line by itself. */
export function Markdown({ text, blocks = {} }: { text: string; blocks?: Record<string, ReactNode> }) {
  const lines = text.split('\n'), out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i], k = i;
    const own = /^\[\[(\w+)\]\]$/.exec(l), fence = /^```(\w*)/.exec(l), h = /^(#{1,4}) (.*)$/.exec(l);
    if (!l.trim()) i++;
    else if (own && own[1] in blocks) { out.push(<div key={k}>{blocks[own[1]]}</div>); i++; }
    else if (fence) { const end = lines.indexOf('```', i + 1); out.push(<Code key={k} text={lines.slice(i + 1, end).join('\n')} lang={fence[1]} />); i = end + 1; }
    else if (h) { const H = `h${h[1].length}` as 'h2', id = slug(h[2]); out.push(<H key={k} id={id}>{inline(h[2])}{h[1].length > 1 && <a className="doc-anchor" href={`#${id}`} aria-label="Link to this section" title="Link to this section">#</a>}</H>); i++; }
    else if (l.startsWith('|')) {
      const rows: string[][] = []; while (lines[i]?.startsWith('|')) rows.push(cells(lines[i++]));
      out.push(<div key={k} className="doc-table" tabIndex={0}><table><thead><tr>{rows[0].map((c, n) => <th key={n} scope="col">{inline(c)}</th>)}</tr></thead><tbody>{rows.slice(2).map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
    } else if (LIST.test(l)) { const [el, next] = list(lines, i, k); out.push(el); i = next; }
    else if (l.startsWith('> ')) { const q: string[] = []; while (lines[i]?.startsWith('>')) q.push(lines[i++].replace(/^> ?/, '')); out.push(<blockquote key={k}>{inline(q.join(' '))}</blockquote>); }
    else { const p: string[] = []; do p.push(lines[i++]); while (lines[i]?.trim() && !/^(#|\||```|> |\[\[\w+\]\]$)/.test(lines[i]) && !LIST.test(lines[i])); out.push(<p key={k}>{inline(p.join(' '))}</p>); }
  }
  return <>{out}</>;
}
