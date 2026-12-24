import { useState } from 'react';
import { Icon } from '../ui/bits';

/** The documentation beside what you are doing: the site's own pages, opened at the one about this part of the editor. `base` is where they are. */
export function useDocs(base: string | undefined, page: string) {
  const [at, setAt] = useState<string | null>(null);
  if (!base) return { button: null, dock: null };
  return {
    button: <button className="btn ghost sm" data-tour="docs" aria-expanded={!!at} title="Docs and tutorials, beside your work: opened at what you are doing now" onClick={() => setAt(at ? null : page)}><Icon name="book" size={17} />Docs</button>,
    dock: at && (
      <aside className="docs-dock" aria-label="Docs">
        <header><b>Docs</b><a className="btn ghost sm" href={`${base}/${at}`} target="_blank" rel="noreferrer" title="Open the docs in a tab of their own">Open in a tab</a>
          <button className="btn ghost icon" title="Close the docs" aria-label="Close the docs" onClick={() => setAt(null)}><Icon name="close" size={16} /></button></header>
        <iframe src={`${base}/${at}`} title="Blooby docs" allow="fullscreen; clipboard-write" />
      </aside>
    ),
  };
}
