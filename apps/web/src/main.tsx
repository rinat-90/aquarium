import './old-browsers';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import './styles/tokens.css';

import App from './App';
import './index.css';
import { startPhoneApp } from './app/phone-app-pages';
import { startInstalledApp } from './lib/installed-app';
import { startErrorReports } from './lib/report-error';
import { keepTranslatedPageOpen } from './lib/translated-page';
import { countVisit } from './lib/visit-counts';

startErrorReports();
keepTranslatedPageOpen();
countVisit();
startPhoneApp();
window.appStarted = true;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD) startInstalledApp();
