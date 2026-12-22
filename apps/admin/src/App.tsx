import { useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import {
  Avatar, EmptyState, FrontDoor, GoogleMark, Icon, LegalPage, Opening, Shell, auth, consumeAuthError, startTour,
  startTourWhenReady, usePageViews, useSession,
  type DriveStep, type NavGroup, type SessionUser,
} from '@blooby/studio';
import { Overview } from './features/Overview';
import { Traffic } from './features/Traffic';
import { Mcp } from './features/Mcp';
import { Users } from './features/Users';
import { Projects } from './features/Projects';
import { Moderation } from './features/Moderation';
import { Reports } from './features/Reports';
import { OfficialEditor } from './features/OfficialEditor';
import { Splashscreens } from './features/Splashscreens';
import { Copilot } from './features/Copilot';
import { Mail } from './features/Mail';

const NAV: NavGroup[] = [
  { items: [
    { id: '/dashboard', label: 'Dashboard', glyph: '▤', icon: 'grid4' },
    { id: '/traffic', label: 'Traffic', glyph: '◫', icon: 'chart' },
    { id: '/mcp', label: 'MCP', glyph: '✳', icon: 'plug' },
  ] },
  { title: 'People', items: [
    { id: '/users', label: 'Users', glyph: '◍', icon: 'users' },
    { id: '/projects', label: 'Projects', glyph: '◳', icon: 'layers' },
    { id: '/emails', label: 'Emails', glyph: '✉', icon: 'mail' },
  ] },
  { title: 'Content', items: [
    { id: '/community', label: 'Community', glyph: '◈', icon: 'flag' },
    { id: '/editor', label: 'Official', glyph: '✦', icon: 'star' },
    { id: '/splashscreens', label: 'Splashscreen', glyph: '◐', icon: 'splash' },
  ] },
  { title: 'System', items: [
    { id: '/reports', label: 'Reports', glyph: '⚑', icon: 'flag' },
    { id: '/copilot', label: 'Copilot', glyph: '◇', icon: 'bot' },
  ] },
];

const ADMIN_TOUR: DriveStep[] = [
  { popover: { title: 'The admin panel', description: 'A short tour of what you can do here. Skip it with Escape at any time.' } },
  { element: '[data-tour="/dashboard"]', popover: { title: 'Dashboard', description: 'Usage at a glance, with a growth chart and the assets people actually use. When something is waiting for review, a banner appears here linking straight to it.' } },
  { element: '[data-tour="/traffic"]', popover: { title: 'Traffic', description: 'Which pages people open, where they arrived from and where they go next. Cookieless — a “visitor” is a hash that rotates every day, so it counts people within a day and can never follow one across days.' } },
  { element: '[data-tour="/mcp"]', popover: { title: 'MCP', description: 'Claude, ChatGPT and Cursor working on people’s projects: who has connected one, which apps, what they actually call and why calls fail. All of it from the audit trail those calls already write.' } },
  { element: '[data-tour="/users"]', popover: { title: 'Users', description: 'Every account, with project counts and last activity. Open one to see their stats and grant or revoke admin access.' } },
  { element: '[data-tour="/community"]', popover: { title: 'Community review', description: 'Submissions from users. Approve to publish, or reject with a reason the creator sees. Nothing is deleted — statuses keep the history.' } },
  { element: '[data-tour="/editor"]', popover: { title: 'Editor', description: 'The same editor users have. Build an animation, then publish it as official content or save it as a splashscreen.' } },
  { element: '[data-tour="/splashscreens"]', popover: { title: 'Splashscreen', description: 'Publish the animation everyone sees when the app opens. Only one is live at a time, and swapping it needs no redeploy.' } },
  { element: '[data-tour="/reports"]', popover: { title: 'Reports', description: 'What AI agents could not do with Blooby, from the command line and over MCP: what they wanted, what happened, what they did instead. Mark one as done once it is dealt with.' } },
  { element: '[data-tour="/copilot"]', popover: { title: 'Copilot', description: 'Ollama Cloud keys for the AI copilot, rotated across on failure, and the switch for whether users may use their own instead. Keys live here rather than in an environment variable, so rotating one is not a redeploy.' } },
];

export function App() {
  const { user, ready, isAdmin } = useSession();
  usePageViews(useLocation().pathname, 'admin');

  if (!ready) return <main className="app-opening"><Opening label="Just a moment…" tip={false} /></main>;

  return (
    <Routes>
      <Route path="/login" element={user ? <BackToWhereYouWere /> : <SignIn />} />
      <Route path="/privacy" element={<LegalPage doc="privacy" />} />
      <Route path="/terms" element={<LegalPage doc="terms" />} />

      <Route element={<RequireAdmin user={user} isAdmin={isAdmin} />}>
        {/* the editor takes the whole window: the preview is the point of that screen,
            so it opts out of the fixed sidebar and slides navigation over instead */}
        <Route path="/editor" element={<EditorRoute />} />

        <Route element={<AdminShell user={user!} />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardRoute />} />
          <Route path="/traffic" element={<Traffic />} />
          <Route path="/mcp" element={<Mcp />} />
          <Route path="/users" element={<Users />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/community" element={<Moderation />} />
          <Route path="/splashscreens" element={<Splashscreens />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/copilot" element={<Copilot />} />
          <Route path="/emails" element={<Mail />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

/**
 * Two gates in one place. Signed out goes to the sign-in screen; signed in but not an
 * admin gets told so plainly rather than a blank panel.
 *
 * This is presentation only — every /api/admin/* call is checked against profiles.role on
 * the server, so typing a URL here reaches an API that refuses it regardless.
 */
function BackToWhereYouWere() {
  const { state } = useLocation() as { state: { from?: string } | null };
  return <Navigate to={state?.from ?? '/dashboard'} replace />;
}

function RequireAdmin({ user, isAdmin }: { user: SessionUser | null; isAdmin: boolean }) {
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!isAdmin) {
    return (
      <main className="auth">
        <EmptyState
          title="You don’t have access"
          note="This area is restricted to administrators. If that seems wrong, ask an existing admin to grant you access."
          action={<button className="btn" onClick={() => void auth.signOut()}>Sign out</button>}
        />
      </main>
    );
  }
  return <Outlet />;
}

function AdminShell({ user }: { user: SessionUser }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const items = NAV.flatMap((g) => g.items);

  useEffect(() => { startTourWhenReady('admin', ADMIN_TOUR); }, []);

  return (
    <Shell
      nav={NAV}
      brand="blooby admin"
      active={items.find((i) => pathname.startsWith(i.id))?.id ?? '/dashboard'}
      onNavigate={(id) => navigate(id)}
      footer={
        <div className="who">
          <Avatar name={user.name ?? user.email} url={user.avatarUrl} size={24} />
          <span className="who-name" title={user.email ?? undefined}>{user.name ?? user.email ?? 'Admin'}</span>
          <button className="btn ghost icon sm" title="Replay the tour" aria-label="Replay the tour"
            onClick={() => startTour('admin', ADMIN_TOUR, { force: true })}><Icon name="help" size={16} /></button>
          <button className="btn ghost sm" onClick={() => void auth.signOut()}>Sign out</button>
        </div>
      }
    >
      <Outlet />
    </Shell>
  );
}

function DashboardRoute() {
  const navigate = useNavigate();
  return <Overview onGoTo={(view) => navigate(view)} />;
}

function EditorRoute() {
  const navigate = useNavigate();
  return <OfficialEditor nav={NAV} active="/editor" onNavigate={(id) => navigate(id)} />;
}

/**
 * The admin sign-in. Google only — an admin account is granted, never self-registered,
 * so there is nothing here for an email form to do.
 *
 * It says what it is out loud: this markup used to borrow the web app's class names
 * (`auth-inner`, `auth-brand`, `auth-oauth`) without that stylesheet being loaded here,
 * so the brand row and the one button on the page rendered unstyled.
 */
function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A refused OAuth round-trip comes back as a query string the router drops on its way
  // here; `consumeAuthError` caught it at module load. Without this, being turned away
  // looked exactly like never having clicked the button.
  useEffect(() => { const e = consumeAuthError(); if (e) setError(e); }, []);

  const signIn = async () => {
    setBusy(true); setError(null);
    try {
      const { error } = await auth.signInWithGoogle();
      if (error) throw new Error(error.message);
      // on success the browser is already leaving for Google; `busy` stays on
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach Google. Try again.');
      setBusy(false);
    }
  };

  return (
    <FrontDoor brand="blooby admin" mood={error ? 'cross' : busy ? 'happy' : 'calm'} line="The back office." note="People, projects, reviews and what everyone sees first.">
      <div className="auth-card">
        <h1 className="auth-title">Sign in</h1>
        <p className="auth-sub">This area is restricted to administrators.</p>
        <button className="auth-oauth" onClick={() => void signIn()} disabled={busy}>
          <GoogleMark />
          {busy ? 'Taking you to Google…' : 'Continue with Google'}
        </button>
        {error && <p className="auth-msg" data-tone="bad" role="alert">{error}</p>}
      </div>
    </FrontDoor>
  );
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <main className="auth">
      <EmptyState title="That page doesn’t exist" note="Check the link, or head back to the dashboard."
        action={<button className="btn primary" onClick={() => navigate('/dashboard')}>Back to dashboard</button>} />
    </main>
  );
}
