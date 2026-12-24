import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router';
import { BloobyMark } from '@blooby/studio';
import { Markdown, inline, slug } from './markdown';
import { DOCS, type DocPage } from './pages';
import './docs.css';

/**
 * The documentation, open to everybody. Each page is a markdown file in ./pages, and the same file is served at
 * /docs/<id>.md for coding agents (vite.docs.ts). The films are recordings of real sessions: scripts/tutorials.
 */
const TEXT = import.meta.glob<string>('./pages/*.md', { query: '?raw', import: 'default', eager: true });
const STEPS = import.meta.glob<{ seconds: number; sound?: boolean; steps: { t: number; text: string }[] }>('./films/*.json', { import: 'default', eager: true });
const textOf = (id: string) => TEXT[`./pages/${id}.md`], film = (name: string) => STEPS[`./films/${name}.json`];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A recording, and what is done in it, as a list you can click. */
function Film({ page }: { page: DocPage }) {
  const video = useRef<HTMLVideoElement>(null), [at, setAt] = useState(-1);
  const it = film(page.film!);
  if (!it) return null;
  const go = (t: number) => { const v = video.current!; v.currentTime = t; void v.play(); };
  return (
    <section className="doc-film" aria-label="Recording">
      <video ref={video} data-wide={it.sound} controls muted={!it.sound} playsInline preload="none" poster={`/docs/${page.film}.jpg`} src={`/docs/${page.film}.mp4`} aria-label={`${page.title}, a recording of ${it.seconds} seconds. The steps below say the same in words.`}
        onTimeUpdate={(e) => setAt(it.steps.findLastIndex((s) => s.t <= e.currentTarget.currentTime + 0.05))} />
      <ol className="doc-steps">
        {it.steps.map((s, i) => (
          <li key={s.t} aria-current={i === at ? 'step' : undefined}>
            <button type="button" onClick={() => go(s.t)} title={`Play from ${clock(s.t)}`}>{clock(s.t)}</button>
            <span>{inline(s.text)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Cards() {
  return (
    <div className="doc-cards">
      {DOCS.filter((d) => d.film && film(d.film)).map((d) => (
        <Link key={d.id} to={`/docs/${d.id}`} title={d.about}>
          <img src={`/docs/${d.film}.jpg`} alt="" loading="lazy" width={1440} height={900} />
          <b>{d.title}</b><span>{d.about}</span><small>{clock(film(d.film!).seconds)}</small>
        </Link>
      ))}
    </div>
  );
}

/** beside the editor, in a frame of its own: no way out of it, and links to the rest of the app open a tab */
const inside = window.self !== window.top;
const out = (e: React.MouseEvent) => { const a = (e.target as Element).closest('a'); if (inside && a && !a.pathname.startsWith('/docs')) { e.preventDefault(); window.open(a.href, '_blank', 'noreferrer'); } };

export function Docs() {
  const { page: id = 'start' } = useParams(), { hash } = useLocation(), [open, setOpen] = useState(false), [q, setQ] = useState(''), scroller = useRef<HTMLDivElement>(null);
  const n = DOCS.findIndex((d) => d.id === id), page = DOCS[n], text = page && textOf(id);
  useEffect(() => { document.title = page ? `${page.title} · Blooby docs` : 'Blooby docs'; setOpen(false); setQ(''); }, [page]);
  useEffect(() => { if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(); else scroller.current?.scrollTo(0, 0); }, [id, hash]);
  const contents = useMemo(() => (text ?? '').replace(/```[\s\S]*?```/g, '').split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3)), [text]);
  const groups = [...new Set(DOCS.map((d) => d.group))], find = q.trim().toLowerCase();
  const found = find ? DOCS.flatMap((d) => { const t = textOf(d.id) ?? '', i = t.toLowerCase().indexOf(find); return i < 0 && !d.title.toLowerCase().includes(find) ? [] : [{ d, bit: i < 0 ? d.about : t.slice(Math.max(0, i - 40), i + 70).replace(/[`*#|[\]]/g, '') }]; }) : null;

  return (
    <div className="docs" ref={scroller} onClickCapture={out}>
      <header className="doc-top">
        <button type="button" className="doc-menu" aria-expanded={open} aria-controls="doc-nav" title="All pages" onClick={() => setOpen(!open)}>Menu</button>
        {!inside && <Link to="/" className="doc-brand" title="Blooby home"><BloobyMark size={24} /><span>blooby</span><i>docs</i></Link>}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the docs" title="Search every page" />
        {!inside && <><a href="https://github.com/divyanshu-patil/blooby" target="_blank" rel="noreferrer" title="The source on GitHub">GitHub</a>
        <Link className="doc-go" to="/projects" title="Open your projects, or sign in">Open the Studio</Link></>}
      </header>
      <div className="doc-body">
        <nav id="doc-nav" className={open ? 'open' : undefined} aria-label="Documentation">
          {groups.map((g) => (
            <div key={g}><h2>{g}</h2>{DOCS.filter((d) => d.group === g && (!d.film || film(d.film))).map((d) => <NavLink key={d.id} to={`/docs/${d.id}`} className={d.id === id ? 'on' : undefined} title={d.about}>{d.title}</NavLink>)}</div>
          ))}
        </nav>
        <main>
          {found ? (
            <div role="status"><h1>{found.length ? `“${q.trim()}”` : `Nothing about “${q.trim()}”`}</h1>
              <ul className="doc-found">{found.map(({ d, bit }) => <li key={d.id}><Link to={`/docs/${d.id}`} onClick={() => setQ('')}><b>{d.title}</b><span>…{bit}…</span></Link></li>)}</ul></div>
          ) : !text ? (
            <><h1>There is no such page</h1><p>Try <Link to="/docs/start">Start here</Link>, or search.</p></>
          ) : (
            <article key={id}>
              <Markdown text={text} blocks={{ film: page.film ? <Film page={page} /> : null, cards: <Cards /> }} />
              <footer>
                {DOCS[n - 1] && <Link to={`/docs/${DOCS[n - 1].id}`} title="Previous page"><small>Before</small>{DOCS[n - 1].title}</Link>}
                {DOCS[n + 1] && <Link className="next" to={`/docs/${DOCS[n + 1].id}`} title="Next page"><small>Next</small>{DOCS[n + 1].title}</Link>}
                <p>For a coding agent: <a href={`/docs/${id}.md`}>this page as text</a>, <a href="/llms.txt">all of them</a>.</p>
              </footer>
            </article>
          )}
        </main>
        {!found && contents.length > 1 && <aside aria-label="On this page"><h2>On this page</h2>{contents.map((c) => <a key={c} href={`#${slug(c)}`}>{c.replace(/[`*]/g, '')}</a>)}</aside>}
      </div>
    </div>
  );
}
