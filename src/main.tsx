import '@fontsource-variable/fraunces';
import '@fontsource-variable/geist';
import '@fontsource/geist-mono/500.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { CrashBoundary, CrashScreen } from '@/app/CrashScreen';
import { createBackend } from '@/data/backend';
import { registerServiceWorker } from '@/lib/serviceWorker';

// Production only: in development a cached app would hide code changes.
if (import.meta.env.PROD) registerServiceWorker();

const root = createRoot(document.getElementById('root')!);

createBackend().then(
  (backend) =>
    root.render(
      <StrictMode>
        <CrashBoundary>
          <App backend={backend} />
        </CrashBoundary>
      </StrictMode>,
    ),
  // e.g. the backend's code didn't download: say so instead of a blank page.
  (error) => {
    console.error('[Ledger] Couldn’t start:', error);
    root.render(<CrashScreen error={error} />);
  },
);
