import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import '@fontsource-variable/onest';
import '@aquarium/web/src/styles/tokens.css';
import '@aquarium/web/src/index.css';
import { reportError, startErrorReports } from '@aquarium/web/src/lib/report-error';
import { router } from './router';

startErrorReports();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} onError={reportError} />
  </StrictMode>,
);
