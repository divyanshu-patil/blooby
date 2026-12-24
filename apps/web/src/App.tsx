import { useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import {
  Avatar, EmptyState, Icon, LegalPage, Opening, Shell, Splashscreen, WhatsNewButton, auth, authApi, configureWhatsNew, startTour, startTourWhenReady,
  usePageViews, useSession,
  type DriveStep, type NavGroup, type SessionUser,
} from '@blooby/studio';
import { AuthScreen } from './features/auth/AuthScreen';
import { Dashboard, Examples } from './features/projects/Dashboard';
import { Community } from './features/community/Community';
import { CloudEditor } from './features/editor/CloudEditor';
import { Connect, PENDING_CONNECT } from './features/connect/Connect';
import { AiClients } from './features/connect/AiClients';
import { Docs } from './features/docs/Docs';
import { Landing } from './features/landing/Landing';

const NAV: NavGroup[] = [
  { items: [
    { id: '/projects', label: 'Projects', glyph: '◳', icon: 'grid4' },
    { id: '/examples', label: 'Examples', glyph: '◐', icon: 'mascot' },
    { id: '/library', label: 'Library', glyph: '◈', icon: 'book' },
    { id: '/ai', label: 'AI apps', glyph: '✳', icon: 'sparkle' },
    { id: '/docs', label: 'Docs and tutorials', glyph: '?', icon: 'help' },
  ] },
];

/** Explains what each area is FOR, not what it is called — a tour that reads the labels
 *  back to someone teaches them nothing. */
const WEB_TOUR: DriveStep[] = [
  { popover: { title: 'Welcome to blooby', description: 'A quick tour of where things live. You can skip it — press Escape or click outside at any point.' } },
  { element: '[data-tour="new-project"]', popover: { title: 'Start a project', description: 'Two kinds: <b>Blooby Classic</b>, the round mascot with ready-made animations, and <b>Blooby Puppet</b>, a character of your own made of layers that each move by a rule. Both save as you work.' } },
  { element: '[data-tour="/projects"]', popover: { title: 'Your projects', description: 'Everything you have made, most recently edited first. Rename, duplicate, make public or delete from the ⋯ menu on each card.' } },
  { element: '[data-tour="/examples"]', popover: { title: 'Examples', description: 'Finished puppets, alive. Open one and you get a copy to take apart: the quickest way to see how something is done.' } },
  { element: '[data-tour="/library"]', popover: { title: 'The library', description: 'Ready-made presets and expressions — built-in, official, and published by other people. Add one to drop its animation straight into your project.' } },
  { element: '[data-tour="search"]', popover: { title: 'Find things fast', description: 'Search filters projects by name as you type.' } },
  { element: '[data-tour="/ai"]', popover: { title: 'AI apps', description: 'Connect Claude, ChatGPT or Cursor and ask them to animate for you — they use the same tools as the editor, and you approve what they may do.' } },
  { element: '[data-tour="/docs"]', popover: { title: 'Docs and tutorials', description: 'Short recordings of every part being used, key by key, and how to do the same from your terminal or your coding agent.' } },
];

export function App() {
  const { user, ready } = useSession();
  const { pathname } = useLocation();
  // the landing page is the first thing a visitor sees, so no splash in front of it
  const [splashDone, setSplashDone] = useState(pathname === '/' || pathname.startsWith('/docs'));

  // which pages people open, cookielessly — one report per navigation, for the admin
  // panel's traffic tab. Here rather than per screen so the page they came FROM travels
  // with it, which is what turns a list of pages into how people move between them.
  usePageViews(pathname, 'web');

  // What's New reads and writes what this person has seen on their profile, in the dashboard and the editor alike
  useEffect(() => {
    if (user) configureWhatsNew({ seen: user.lastSeenRelease ?? null, save: (v) => authApi.seenRelease(v) });
  }, [user]);

  // Google sign-in returns to the site root; an AI app's connection request waits in sessionStorage
  const navigate = useNavigate();
  useEffect(() => {
    if (!user) return;
    let pending: string | null = null;
    try { pending = sessionStorage.getItem(PENDING_CONNECT); } catch { /* unavailable */ }
    if (pending && !window.location.pathname.startsWith('/connect')) navigate(`/connect?request=${encodeURIComponent(pending)}`, { replace: true });
  }, [user, navigate]);

  // The splash sits above everything and removes itself; the app renders underneath the
  // whole time, so a splash that never loads costs nothing but a frame.
  const splash = !splashDone ? <Splashscreen onDone={() => setSplashDone(true)} /> : null;

  if (!ready) {
    return <>{splash}<main className="app-opening"><Opening label="Just a moment…" tip={false} /></main></>;
  }

  return (
    <>
      {splash}
      <Routes>
        {/* signing in when you already have a session should not strand you on a form,
            and an email sign-in returns to whatever deep link sent you here */}
        <Route path="/login" element={user ? <BackToWhereYouWere /> : <AuthScreen />} />
        {/* an AI app's authorize step lands here; it signs you in itself, so the query survives */}
        <Route path="/connect" element={<Connect user={user} />} />
        {/* public: linked from the sign-in screen, so they must open without an account */}
        <Route path="/privacy" element={<LegalPage doc="privacy" />} />
        <Route path="/terms" element={<LegalPage doc="terms" />} />
        <Route path="/docs/:page?" element={<Docs />} />
        {/* the front door: a visitor sees what blooby does before being asked to sign in */}
        <Route index element={user ? <Navigate to="/projects" replace /> : <Landing />} />

        <Route element={<RequireAuth user={user} />}>
          {/* the editor is full-bleed: it deliberately sits outside the shell layout */}
          <Route path="/projects/:projectId" element={<EditorRoute />} />

          <Route element={<AppShell user={user!} tourReady={splashDone} />}>
            <Route path="/projects" element={<ProjectsRoute />} />
            <Route path="/examples" element={<ExamplesRoute />} />
            <Route path="/library" element={<Community />} />
            <Route path="/ai" element={<AiClients />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound signedIn={!!user} />} />
      </Routes>
    </>
  );
}

/**
 * Route guard. The API rejects unauthenticated calls regardless of what renders, so this
 * is about not showing someone a dashboard whose every request would 401 — and about
 * bringing them back where they were once they sign in.
 */
function BackToWhereYouWere() {
  const { state } = useLocation() as { state: { from?: string } | null };
  return <Navigate to={state?.from ?? '/projects'} replace />;
}

function RequireAuth({ user }: { user: SessionUser | null }) {
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <Outlet />;
}

function AppShell({ user, tourReady }: { user: SessionUser; tourReady: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (tourReady && pathname === '/projects') startTourWhenReady('web', WEB_TOUR);
  }, [tourReady, pathname]);

  return (
    <Shell
      nav={NAV}
      // the URL is the source of truth for which section is active, so a deep link,
      // a refresh and the back button all highlight the right thing
      active={NAV[0].items.find((i) => pathname.startsWith(i.id))!.id}
      onNavigate={(id) => navigate(id)}
      footer={
        <div className="who">
          <WhatsNewButton surface="dashboard" autoOpen={tourReady} />
          <Avatar name={user.name ?? user.email} url={user.avatarUrl} size={24} />
          <span className="who-name" title={user.email ?? undefined}>{user.name ?? user.email ?? 'Signed in'}</span>
          <button className="btn ghost icon sm" title="Replay the tour" aria-label="Replay the tour"
            onClick={() => startTour('web', WEB_TOUR, { force: true })}><Icon name="help" size={16} /></button>
          <button className="btn ghost sm" onClick={() => void auth.signOut()}>Sign out</button>
        </div>
      }
    >
      <Outlet />
    </Shell>
  );
}

function ProjectsRoute() {
  const navigate = useNavigate();
  return <Dashboard onOpen={(id) => navigate(`/projects/${id}`)} />;
}

function ExamplesRoute() {
  const navigate = useNavigate();
  return <Examples onOpen={(id) => navigate(`/projects/${id}`)} />;
}

function EditorRoute() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  // the route always supplies it
  return <CloudEditor projectId={projectId!} onExit={() => navigate('/projects')} />;
}

function NotFound({ signedIn }: { signedIn: boolean }) {
  const navigate = useNavigate();
  return (
    <main className="auth">
      <EmptyState
        title="That page doesn’t exist"
        note="The link may be out of date, or the project may have been deleted."
        action={
          <button className="btn primary" onClick={() => navigate(signedIn ? '/projects' : '/login')}>
            {signedIn ? 'Back to projects' : 'Sign in'}
          </button>
        }
      />
    </main>
  );
}
