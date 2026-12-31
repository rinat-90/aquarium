import { RouterProvider } from 'react-router';
import { router } from './app/router';
import { reloadForMissingCode } from './lib/new-version';
import { reportError } from './lib/report-error';

function handleError(error: unknown) {
  if (!reloadForMissingCode(error)) reportError(error);
}

export default function App() {
  return <RouterProvider router={router} onError={handleError} />;
}
