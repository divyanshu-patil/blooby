import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Analytics } from '@vercel/analytics/react';
import '@blooby/studio/index.css';
import '@blooby/studio/kit.css';
import '@blooby/studio/tour.css';
import './features/auth/auth.css';
import './features/landing/landing.css';
import './app.css';
import { installPublicApi, useEditor } from '@blooby/studio';
import { App } from './App';

installPublicApi();

// published presets come from Supabase when configured; with no env vars this resolves
// empty and the editor runs on the built-ins baked into defaultProject()
void useEditor.getState().loadCatalog();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    {/* Vercel Web Analytics: cookieless; a no-op until it is enabled for the project on Vercel */}
    <Analytics />
  </StrictMode>,
);
