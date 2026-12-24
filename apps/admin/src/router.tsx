import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { Button } from '@aquarium/web/src/components/ui/Button';
import { AdminLayout } from './AdminLayout';
import { NotFound } from './NotFound';
import { AdminPacksPage } from './packs/AdminPacksPage';
import { PackEditorPage } from './packs/PackEditorPage';
import { FamiliesPage } from './pages/FamiliesPage';
import { FamilyPage } from './pages/FamilyPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { SharedFishPage } from './pages/SharedFishPage';
import { VisitorsPage } from './pages/VisitorsPage';

function Crashed() {
  return (
    <main className="admin-gate" role="alert">
      <h1>Something went wrong</h1>
      <p>Reloading usually helps.</p>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </main>
  );
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AdminLayout />,
    errorElement: <Crashed />,
    children: [
      { index: true, element: <Navigate to="/families" replace /> },
      { path: 'families', element: <FamiliesPage /> },
      { path: 'families/:id', element: <FamilyPage /> },
      { path: 'shared-fish', element: <SharedFishPage /> },
      { path: 'payments', element: <PaymentsPage /> },
      { path: 'packs', element: <AdminPacksPage /> },
      { path: 'packs/:id', element: <PackEditorPage /> },
      { path: 'visitors', element: <VisitorsPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
