import { useState } from 'react';
import {
  CharacterGrid, CHARACTERS, ChipBar, Dialog, EmptyState, ErrorState, LoadingGrid, PageHeader, ProjectCard, SearchBar,
  projectsApi, useAsync, type ProjectRow,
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
        <div style={{ marginBottom: 15 }}>
          <ChipBar options={SORTS} value={sort} onChange={setSort} />
        </div>

        {loading && <LoadingGrid />}
        {error && <ErrorState message={error} onRetry={reload} />}
        {problem && <p className="setting-alert" role="alert">{problem}</p>}

        {data && !loading && (data.items.length === 0 ? (
          q
            ? <EmptyState title="No matches" note={`Nothing here matches “${q}”.`} />
            : <EmptyState
                title="No projects yet"
                note="Create your first project and start animating."
                action={<button className="btn primary" onClick={() => setCreating(true)}>Create project</button>}
              />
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

/** Name it, pick a starting point, and land straight in the editor (spec §11). */
function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (p: ProjectRow) => void }) {
  const [name, setName] = useState('Untitled');
  /** a rule-based character to start from; null is the flat mascot, '' an empty canvas */
  const [from, setFrom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true); setError(null);
    try {
      onCreated(await projectsApi.create({ name: name.trim() || 'Untitled', ...(from === null ? {} : { project: { puppet: CHARACTERS.find((c) => c.id === from)?.text ?? 'puppet Character 480\n' } }) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the project.');
      setBusy(false);
    }
  };

  return (
    <Dialog title="New project" note="You can change everything from there."
      onClose={onClose}
      actions={<>
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => void create()} disabled={busy}>
          {busy ? 'Creating…' : 'Create project'}
        </button>
      </>}>
      <div className="field-row">
        <label htmlFor="pname">Project name</label>
        <input id="pname" value={name} autoFocus onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void create(); }} />
      </div>
      <div className="field-row">
        <label id="pfrom">Start from</label>
        <div className="seg" role="group" aria-labelledby="pfrom">
          <button type="button" aria-pressed={from === null} title="A flat body and two eyes, animated on a timeline" onClick={() => setFrom(null)}>The mascot</button>
          <button type="button" aria-pressed={!!from} title="Layers that each move by a rule, in a Studio of their own" onClick={() => setFrom(CHARACTERS[0].id)}>A character</button>
          <button type="button" aria-pressed={from === ''} title="An empty character, to draw or bring in as SVG" onClick={() => setFrom('')}>Nothing</button>
        </div>
      </div>
      {!!from && <CharacterGrid value={from} onChange={(id) => { setFrom(id); if (name === 'Untitled' || CHARACTERS.some((c) => c.name === name)) setName(CHARACTERS.find((c) => c.id === id)!.name); }} />}
      {error && <p style={{ color: 'var(--hot)', fontSize: 12.5, margin: 0 }}>{error}</p>}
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
