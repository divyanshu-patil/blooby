import { useState } from 'react';
import { Link } from 'react-router';
import {
  AssetPreview, CHARACTERS, ChipBar, Dialog, EmptyState, ErrorState, LiveCharacter, LoadingGrid, PageHeader, ProjectCard, SearchBar,
  builtinPresets, projectsApi, useAsync, type ProjectRow,
} from '@blooby/studio';

type Sort = 'recent' | 'created' | 'name';

const SORTS = [
  { id: 'recent' as const, label: 'Recently edited' },
  { id: 'created' as const, label: 'Newest' },
  { id: 'name' as const, label: 'Name' },
];

/**
 * The screen someone lands on after signing in. Recent work first, one obvious way to
 * start something new, and everything destructive tucked into each card's ⋯ menu so the
 * grid stays scannable (spec §32).
 */
export function Dashboard({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ProjectRow | null>(null);
  const [deleting, setDeleting] = useState<ProjectRow | null>(null);

  const { data, error, loading, reload } = useAsync(
    () => projectsApi.list({ q: q || undefined, sort, limit: 48 }),
    [q, sort],
  );

  /**
   * Delete, duplicate and visibility all run after their menu or dialog has closed, so a
   * rejection here has nowhere to appear — it used to reject into the void, leaving a
   * card that looked deleted until the next reload proved otherwise.
   */
  const [problem, setProblem] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setProblem(null);
    try { await fn(); reload(); }
    catch (e) { setProblem(e instanceof Error ? e.message : 'That did not work.'); }
  };

  return (
    <>
      <PageHeader title="Projects" subtitle="Your animations, saved to the cloud.">
        <span data-tour="search"><SearchBar value={q} onChange={setQ} placeholder="Search projects" /></span>
        <button className="btn primary" data-tour="new-project" onClick={() => setCreating(true)}>New project</button>
      </PageHeader>

      <div className="page-body">
        {!!data?.items.length && <div style={{ marginBottom: 15 }}>
          <ChipBar options={SORTS} value={sort} onChange={setSort} />
        </div>}

        {loading && <LoadingGrid />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {problem && <p className="setting-alert" role="alert">{problem}</p>}

        {data && !loading && (data.items.length === 0 ? (
          q
            ? <EmptyState title="No matches" note={`Nothing here matches “${q}”.`} />
            : <>
                <FirstSteps onOpen={onOpen} onBlank={() => setCreating(true)} />
                <h2 className="examples-more">Examples</h2>
                <ExampleGrid onOpen={onOpen} />
              </>
        ) : (
          <div className="card-grid">
            {data.items.map((p) => (
              <ProjectCard key={p.id} project={p} onOpen={() => onOpen(p.id)}
                load={() => projectsApi.projectData(p)}
                menu={[
                  { label: 'Rename', onSelect: () => setRenaming(p) },
                  { label: 'Duplicate', onSelect: () => void act(() => projectsApi.duplicate(p.id)) },
                  {
                    label: p.visibility === 'public' ? 'Make private' : 'Make public',
                    onSelect: () => void act(() => projectsApi.update(p.id, { visibility: p.visibility === 'public' ? 'private' : 'public' })),
                  },
                  { label: 'Delete', danger: true, onSelect: () => setDeleting(p) },
                ]} />
            ))}
          </div>
        ))}
      </div>

      {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={(p) => { setCreating(false); onOpen(p.id); }} />}

      {renaming && (
        <RenameDialog project={renaming} onClose={() => setRenaming(null)}
          onDone={() => { setRenaming(null); reload(); }} />
      )}

      {deleting && (
        <Dialog title={`Delete “${deleting.name}”?`}
          note="This removes the project and every saved version of it. It can’t be undone."
          onClose={() => setDeleting(null)}
          actions={<>
            <button className="btn ghost" onClick={() => setDeleting(null)}>Cancel</button>
            <button className="btn danger" onClick={() => { const id = deleting.id; setDeleting(null); void act(() => projectsApi.remove(id)); }}>
              Delete project
            </button>
          </>} />
      )}
    </>
  );
}

const BUDDY = CHARACTERS.find((c) => c.id === 'buddy')!;
/** the whole animal, called what the person called it */
const buddy = (name: string) => ({ puppet: BUDDY.text.replace(/^puppet \S+/m, `puppet ${JSON.stringify(name)}`) });
const TERMINAL = 'npx @divyanshu-patil/blooby new nori.bloobypuppet --from buddy';

/** An account with nothing in it: three ways to have something on the stage a moment from now, and somebody doing it to watch. */
function FirstSteps({ onOpen, onBlank }: { onOpen: (id: string) => void; onBlank: () => void }) {
  const [busy, setBusy] = useState(''), [error, setError] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const make = async (what: string, name: string, project?: unknown) => {
    if (busy) return;
    setBusy(what); setError(null);
    try { onOpen((await projectsApi.create({ name, ...(project ? { project } : {}) })).id); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not create the project.'); setBusy(''); }
  };
  return (
    <section className="first" aria-labelledby="first-h">
      <h2 id="first-h">No projects yet. Pick a way to start</h2>
      {error && <p className="setting-alert" role="alert">{error}</p>}
      <div className="first-ways">
        <button type="button" className="start" title="Make a copy of Buddy and open it" disabled={!!busy} onClick={() => void make('buddy', 'My character', buddy('My character'))}>
          <span className="start-stage" aria-hidden><LiveCharacter text={BUDDY.text} /></span>
          <b>{busy === 'buddy' ? 'Opening…' : 'Dress up a ready character'}</b>
          <small>Buddy already waves, hops and sleeps. Change the colours, the ears, the clothes, and download it for your app.</small>
        </button>
        <button type="button" className="start" title="Open the round Blooby with its library of animations" disabled={!!busy} onClick={() => void make('classic', 'My first animation')}>
          <span className="start-stage" aria-hidden><AssetPreview kind="preset" data={HELLO} /></span>
          <b>{busy === 'classic' ? 'Opening…' : 'Animate the round Blooby'}</b>
          <small>Click one of {builtinPresets().length} finished animations, then change it on the timeline. Exports to Lottie, GIF and video.</small>
        </button>
        <div className="start first-code">
          <b>Stay in your code editor</b>
          <small>Everything here is also a command line, for you or your coding agent. It needs no account.</small>
          <code>{TERMINAL}</code>
          <span className="first-row">
            <button type="button" className="btn sm" title="Copy the command" onClick={() => void navigator.clipboard.writeText(TERMINAL).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>
            <Link className="btn ghost sm" to="/docs/cli" title="The command line, explained">Command line</Link>
            <Link className="btn ghost sm" to="/docs/agents" title="Claude Code, Codex and Cursor">Coding agents</Link>
          </span>
        </div>
      </div>
      <p className="first-more">Rather watch first? <Link to="/docs/tutorials">See it done, key by key</Link>. Rather draw from nothing? <button type="button" className="link" title="Name it, and choose an empty stage" onClick={onBlank}>Create project</button></p>
    </section>
  );
}

/** The ready characters, alive. Opening one makes a copy that is yours to take apart. */
function ExampleGrid({ onOpen }: { onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const copy = async (c: (typeof CHARACTERS)[number]) => {
    setBusy(c.id); setError(null);
    try { onOpen((await projectsApi.create({ name: c.name, project: { puppet: c.text } })).id); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not open the example.'); setBusy(null); }
  };
  return (
    <>
      {error && <p className="setting-alert" role="alert">{error}</p>}
      <div className="card-grid">
        {CHARACTERS.map((c) => (
          <button key={c.id} className="card" title={`Make a copy of ${c.name} and open it in the Studio`} disabled={!!busy} onClick={() => void copy(c)}>
            <div className="card-thumb"><LiveCharacter text={c.text} label={c.name} /></div>
            <div className="card-body">
              <div className="card-name">{c.name}</div>
              <div className="card-meta" style={{ whiteSpace: 'normal' }}>{busy === c.id ? 'Making your copy…' : c.tagline}</div>
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

export function Examples({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <>
      <PageHeader title="Examples" subtitle="Finished characters to take apart. Opening one makes a copy in your projects; change anything." />
      <div className="page-body"><ExampleGrid onOpen={onOpen} /></div>
    </>
  );
}

/** The two things a project can be, side by side and each doing what it does. */
const KINDS = [
  { id: 'classic', name: 'Blooby Classic', note: 'The round mascot. Drop in ready-made animations, then change them on a timeline.' },
  { id: 'puppet', name: 'Blooby Puppet', note: 'Your own character. Every layer moves by a rule: it looks, swings, stretches and answers taps.' },
] as const;
const HELLO = builtinPresets().find((p) => p.id === 'p_hii')!;

/** Name it, pick which of the two it is, and land straight in the editor (spec §11). */
function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (p: ProjectRow) => void }) {
  const [name, setName] = useState('Untitled');
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('classic'), [empty, setEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (as = kind) => {
    if (busy) return;
    setBusy(true); setError(null);
    const called = name.trim() || 'Untitled';
    try {
      onCreated(await projectsApi.create({ name: called, ...(as === 'puppet' ? { project: empty ? { puppet: `puppet ${JSON.stringify(called)} 480\n` } : buddy(called) } : {}) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the project.');
      setBusy(false);
    }
  };

  return (
    <Dialog title="New project"
      onClose={onClose}
      actions={<>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void create()} disabled={busy}>
          {busy ? 'Creating…' : 'Create project'}
        </button>
      </>}>
      <div className="starts" role="radiogroup" aria-label="What to make">
        {KINDS.map((k) => (
          <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className="start" aria-label={k.name} title="Double-click to start right away"
            onClick={() => setKind(k.id)} onDoubleClick={() => void create(k.id)}>
            <span className="start-stage" aria-hidden>{k.id === 'classic' ? <AssetPreview kind="preset" data={HELLO} /> : <LiveCharacter text={CHARACTERS[0].text} />}</span>
            <b>{k.name}</b>
            <small>{k.note}</small>
          </button>
        ))}
      </div>
      {kind === 'puppet' && (
        <div className="field-row">
          <span id="pstart" className="field-label">Start with</span>
          <div className="seg" role="group" aria-labelledby="pstart">
            <button type="button" aria-pressed={!empty} title="A whole animal that already moves, to make your own" onClick={() => setEmpty(false)}>Buddy, ready to dress</button>
            <button type="button" aria-pressed={empty} title="Nothing on it: draw every part yourself" onClick={() => setEmpty(true)}>An empty stage</button>
          </div>
        </div>
      )}
      <div className="field-row">
        <label htmlFor="pname">Project name</label>
        <input id="pname" value={name} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }} />
      </div>
      {error && <p role="alert" style={{ color: 'var(--hot)', fontSize: 12.5, margin: 0 }}>{error}</p>}
    </Dialog>
  );
}

function RenameDialog({ project, onClose, onDone }: { project: ProjectRow; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(project.name);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try { await projectsApi.update(project.id, { name: name.trim() }); onDone(); }
    finally { setBusy(false); }
  };

  return (
    <Dialog title="Rename project" onClose={onClose}
      actions={<>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void save()} disabled={busy || !name.trim()}>Save name</button>
      </>}>
      <div className="field-row">
        <label htmlFor="rname">Project name</label>
        <input id="rname" value={name} autoFocus onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) void save(); }} />
      </div>
    </Dialog>
  );
}
