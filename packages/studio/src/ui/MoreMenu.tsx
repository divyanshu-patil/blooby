import { useRef, useState } from 'react';
import { GITHUB_URL, GithubMark } from '../kit/TourMenu';
import { Icon, useDismiss, type IconName } from './bits';

export interface MoreItem { icon: IconName; label: string; hint?: string; danger?: boolean; onSelect: () => void }

/**
 * Everything about the project FILE — open, download, the local gallery, starting over —
 * plus the links nobody needs every day. One menu instead of six buttons in the header,
 * so what is left up there is what you actually use while animating.
 */
export function MoreMenu({ head, items }: { head: string; items: MoreItem[] }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), [btn, pop]);
  return (
    <span className="more-menu">
      <button ref={btn} className="btn ghost icon" data-tour="more-menu" aria-label="More" aria-haspopup="menu" aria-expanded={open}
        title="Open, download, gallery and more" onClick={() => setOpen((v) => !v)}><Icon name="more" size={18} /></button>
      {open && (
        <div ref={pop} className="menu-pop" role="menu">
          <div className="menu-head">
            {head}
          </div>
          {items.map((it) => (
            <button key={it.label} role="menuitem" className="menu-item" data-danger={it.danger || undefined}
              onClick={() => { setOpen(false); it.onSelect(); }}>
              <Icon name={it.icon} size={17} />
              <span className="menu-text"><span>{it.label}</span>{it.hint && <small>{it.hint}</small>}</span>
            </button>
          ))}
          <div className="menu-divider" />
          <a role="menuitem" className="menu-item" href={GITHUB_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <GithubMark size={16} /><span className="menu-text"><span>View on GitHub</span></span>
          </a>
          <div className="menu-links">
            <a href="/privacy" target="_blank" rel="noopener">Privacy</a>
            <span aria-hidden>·</span>
            <a href="/terms" target="_blank" rel="noopener">Terms</a>
          </div>
        </div>
      )}
    </span>
  );
}
