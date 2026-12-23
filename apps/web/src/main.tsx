import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest';
import './styles/tokens.css';

import App from './App';
import './index.css';
import { startInstalledApp } from './lib/installed-app';
import { startErrorReports } from './lib/report-error';

startErrorReports();
window.appStarted = true;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD) startInstalledApp();
