import { RouterProvider } from 'react-router';
import { router } from './app/router';
import { reportError } from './lib/report-error';

export default function App() {
  return <RouterProvider router={router} onError={reportError} />;
}
