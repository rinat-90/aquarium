import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import './styles/tokens.css';

import App from './App';
import './index.css';
import { fallBackToEnglish, loadLanguage } from './i18n';
import { startInstalledApp } from './lib/installed-app';
import { reloadForNewVersion } from './lib/new-version';
import { reportError, startErrorReports } from './lib/report-error';
import { countVisit } from './lib/visit-counts';

startErrorReports();
countVisit();
window.appStarted = true;

function show() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

const words = loadLanguage();
if (words) {
  words
    .catch((error: unknown) => {
      if (!reloadForNewVersion(error)) reportError(error);
      fallBackToEnglish();
    })
    .then(show);
} else {
  show();
}

if (import.meta.env.PROD) startInstalledApp();
