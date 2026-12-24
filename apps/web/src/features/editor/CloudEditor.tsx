import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import {
  Dialog, Opening, Editor, ErrorState, SaveIndicator, projectsApi, useAutosave, useEditor, useMcpLive,
  type Project, type ProjectRow,
} from '@blooby/studio';

/**
 * The editor, wired to one cloud project.
 *
 * The editor component itself is untouched — it still just edits the store. This wrapper
 * owns loading the project in, autosaving it out, and reporting what that save is doing,
 * so the same Editor renders identically offline, here, and in the admin panel.
 */
export function CloudEditor({ projectId, onExit }: { projectId: string; onExit: () => void }) {
  const project = useEditor((s) => s.project);
  const loadProject = useEditor((s) => s.loadProject);

  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const loadedFor = useRef<string | null>(null);
  const [meta, setMeta] = useState<ProjectRow | null>(null);
  const [canEdit, setCanEdit] = useState(true);
  const [isOwner, setIsOwner] = useState(true);
  const [sharing, setSharing] = useState(false);
  const navigate = useNavigate();

  // someone else's view-only project never autosaves: there is nowhere it may write
  const { state, savedAt, conflict, saveNow, setBaseVersion, adoptRemote, version } = useAutosave(projectId, project, !loading && !error && canEdit);

  // AI apps (MCP) edit the same cloud project. When one has saved a newer version and there is
  // nothing unsaved here, take it in place; if there is, the next save's 409 raises the
  // conflict dialog below, exactly as a second tab would.
  const { project: ai } = useMcpLive(projectId, !loading && !error);
  const setRailTab = useEditor((s) => s.setRailTab);
  useEffect(() => {
    const mine = version();
    if (loading || !ai || mine === null || ai.unsaved || ai.version <= mine || state === 'dirty' || state === 'saving') return;
    let live = true;
    void projectsApi.getData(projectId).then(({ project: meta, data }) => {
      if (!live || meta.currentVersion <= (version() ?? 0)) return;
      const { playhead, setPlayhead } = useEditor.getState();
      adoptRemote(meta.currentVersion);
      loadProject({ ...(data as Project), name: meta.name });
      setPlayhead(playhead);
      setMeta(meta);
    }).catch(() => {});
    return () => { live = false; };
  }, [loading, ai, state, projectId, version, adoptRemote, loadProject]);

  /** visibility and access are the owner's; the row that comes back is the truth */
  const share = (body: { visibility?: 'private' | 'public'; access?: 'view' | 'edit' }) => {
    setSharing(true);
    projectsApi.update(projectId, body).then(setMeta).catch(() => {}).finally(() => setSharing(false));
  };
  const duplicate = async () => {
    setSharing(true);
    try { navigate(`/projects/${(await projectsApi.duplicate(projectId)).id}`); } finally { setSharing(false); }
  };

  useEffect(() => {
    let live = true;
    setLoading(true);
    setDone(0);
    setError(null);

    projectsApi
      // the last twentieth is the editor itself
      .getData(projectId, (p) => { if (live) setDone(p * 0.95); })
      .then(({ project: meta, data, canEdit: may, isOwner: mine }) => {
        if (!live) return;
        setMeta(meta);
        setCanEdit(may ?? true);
        setIsOwner(mine ?? true);
        // the JSON has no say in the name — the project row does (a new project's JSON is `{}`,
        // which loaded as "Untitled" and then autosaved that over the name just typed)
        loadProject({ ...(data as Project), name: meta.name });
        setBaseVersion(meta.currentVersion, meta.name);
        setName(meta.name);
        loadedFor.current = projectId;
        setLoading(false);
        // opening records itself: "recent" on your own project, a view on someone else's
        void projectsApi.markOpened(projectId).catch(() => {});
      })
      .catch((e: unknown) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : 'Could not open this project.');
        setLoading(false);
      });

    return () => { live = false; };
  }, [projectId, loadProject, setBaseVersion]);

  if (loading) {
    return <div className="cloud-editor"><Opening label={name ? `Opening ${name}…` : undefined} value={done} /></div>;
  }
  if (error) {
    return <ErrorState message={error} onRetry={onExit} />;
  }

  return (
    <div className="cloud-editor">
      <div className="cloud-editor-body">
        {/* no back button: the browser has one, and this is a route. The project's name
            is the editor's own name field — there is nothing left for a second bar. */}
        <Editor projectId={projectId} docs="/docs" cloudBar={
          <span className="cloudsave">
            {!!ai?.agents.length && (
              <button className="tag" role="status" data-tour="mcp-live" title="See what it is doing" onClick={() => setRailTab('mcp')}>
                {ai.agents[0].client} editing…
              </button>
            )}
            {canEdit ? (
              <>
                <SaveIndicator state={state} savedAt={savedAt} onRetry={() => void saveNow()} />
                <button className="btn sm" onClick={() => void saveNow()} disabled={state === 'saving'}
                  title="Save to the cloud now instead of waiting for autosave">
                  <CloudIcon /> Save now
                </button>
              </>
            ) : (
              <span className="tag" title="Changes here are not saved. Duplicate it to keep your own copy.">View only</span>
            )}
            {isOwner && meta ? (
              /* sharing is one menu, like every other editor's Share button — the header
                 keeps room for what you use while animating */
              <ShareMenu label={meta.visibility === 'public' ? 'Shared' : 'Share'}>
                  <div className="menu-head">Sharing</div>
                  <label className="share-row">
                    <span>Who can see it</span>
                    <select className="sel" aria-label="Who can see it" value={meta.visibility} disabled={sharing}
                      title="Public projects are listed in the Community tab"
                      onChange={(e) => share({ visibility: e.target.value as 'private' | 'public' })}>
                      <option value="private">Only me</option>
                      <option value="public">Anyone — in Community</option>
                    </select>
                  </label>
                  {meta.visibility === 'public' && (
                    <label className="share-row">
                      <span>What others can do</span>
                      <select className="sel" aria-label="What others can do" value={meta.access ?? 'view'} disabled={sharing}
                        title="View: anyone can open and duplicate it. Edit: anyone signed in can also change it."
                        onChange={(e) => share({ access: e.target.value as 'view' | 'edit' })}>
                        <option value="view">Can view</option>
                        <option value="edit">Can edit</option>
                      </select>
                    </label>
                  )}
                  <div className="menu-divider" />
                  <button className="menu-item" onClick={() => void duplicate()} disabled={sharing}
                    title="Make a copy in your own projects">Duplicate into my projects</button>
              </ShareMenu>
            ) : (
              <button className="btn sm" onClick={() => void duplicate()} disabled={sharing}
                title="Make a copy in your own projects">Duplicate</button>
            )}
          </span>
        } />
      </div>

      {/* a lost update is the one save failure the user cannot fix by retrying, so it
          gets a dialog rather than the inline indicator */}
      {conflict && (
        <Dialog
          title="This project changed somewhere else"
          note="It was saved in another tab or on another device after you opened it. Reload to pick up the latest version — your current edits are still here until you do."
          onClose={() => {}}
          actions={<>
            <button className="btn ghost" onClick={onExit}>Back to projects</button>
            <button className="btn primary" onClick={() => window.location.reload()}>Reload project</button>
          </>}
        />
      )}
    </div>
  );
}

/** Upload-shaped, because that is what "save now" does — matches the arrow in the layers
 *  panel rather than importing an icon set for one glyph. */
function CloudIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden
      stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.4 12.5a2.9 2.9 0 0 1-.3-5.8 3.7 3.7 0 0 1 7.1-1 2.6 2.6 0 0 1 .5 5.2" />
      <path d="M8 13.5V7.6M8 7.6 6.2 9.4M8 7.6l1.8 1.8" />
    </svg>
  );
}

/** The Share button: a native disclosure, closed again by a click anywhere outside it. */
function ShareMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => { const d = ref.current; if (d?.open && !d.contains(e.target as Node)) d.open = false; };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);
  return (
    <details ref={ref} className="share-menu">
      <summary className="btn tonal sm" title="Who can see this project, and a copy of it">{label}</summary>
      <div className="menu-pop share-pop">{children}</div>
    </details>
  );
}
