import { lazy, Suspense, type ReactNode } from 'react';

import { createBrowserRouter, Navigate, useParams, type RouteObject } from 'react-router';

const ForgotPasswordPage = lazy(() =>
  import('../pages/ForgotPasswordPage/ForgotPasswordPage').then((module) => ({
    default: module.ForgotPasswordPage,
  })),
);

const ResetPasswordPage = lazy(() =>
  import('../pages/ResetPasswordPage/ResetPasswordPage').then((module) => ({
    default: module.ResetPasswordPage,
  })),
);

const VerifyEmailPage = lazy(() =>
  import('../pages/VerifyEmailPage/VerifyEmailPage').then((module) => ({
    default: module.VerifyEmailPage,
  })),
);

import { AppLayout } from '../layout/AppLayout';

const AuthLayout = lazy(loadAuthLayout);
const AuthScreen = lazy(loadAuthScreen);
const LandingPage = lazy(loadLandingPage);
const AquariumsPage = lazy(loadAquariumsPage);
const AquariumPage = lazy(loadAquariumPage);
const TvAquariumPage = lazy(() =>
  import('../pages/TvAquariumPage/TvAquariumPage').then((module) => ({
    default: module.TvAquariumPage,
  })),
);
const TvPairPage = lazy(() =>
  import('../pages/TvPairPage/TvPairPage').then((module) => ({ default: module.TvPairPage })),
);
const GuestPage = lazy(() =>
  import('../pages/GuestPage/GuestPage').then((module) => ({ default: module.GuestPage })),
);
const SharedFishPage = lazy(() =>
  import('../pages/SharedFishPage/SharedFishPage').then((module) => ({
    default: module.SharedFishPage,
  })),
);
const ColoringPagesPage = lazy(() =>
  import('../pages/ColoringPages/ColoringPagesPage').then((module) => ({
    default: module.ColoringPagesPage,
  })),
);
const ColoringPage = lazy(() =>
  import('../pages/ColoringPages/ColoringPage').then((module) => ({
    default: module.ColoringPage,
  })),
);
const BringToLifePage = lazy(() =>
  import('../pages/ColoringPages/BringToLifePage').then((module) => ({
    default: module.BringToLifePage,
  })),
);
const AlbumPage = lazy(loadAlbumPage);
const CreateFishPage = lazy(loadCreateFishPage);
const ScanFishPage = lazy(() =>
  import('../pages/ScanFishPage/ScanFishPage').then((module) => ({ default: module.ScanFishPage })),
);
const NativeDrawFishPage = lazy(() =>
  import('../pages/DrawFishPage/NativeDrawFishPage').then((module) => ({
    default: module.NativeDrawFishPage,
  })),
);

const DrawFishPage = lazy(() =>
  import('../pages/DrawFishPage/DrawFishPage').then((module) => ({ default: module.DrawFishPage })),
);
const CustomizeFishPage = lazy(() =>
  import('../pages/CustomizeFishPage/CustomizeFishPage').then((module) => ({
    default: module.CustomizeFishPage,
  })),
);
const PrivacyPage = lazy(() =>
  import('../pages/LegalPage/PrivacyPage').then((module) => ({ default: module.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('../pages/LegalPage/TermsPage').then((module) => ({ default: module.TermsPage })),
);
const FeedbackPage = lazy(() =>
  import('../pages/FeedbackPage/FeedbackPage').then((module) => ({
    default: module.FeedbackPage,
  })),
);
const ProfilePage = lazy(() =>
  import('../pages/ProfilePage/ProfilePage').then((module) => ({ default: module.ProfilePage })),
);
const ShopPage = lazy(() =>
  import('../pages/ShopPage/ShopPage').then((module) => ({ default: module.ShopPage })),
);
const AdminPacksPage = lazy(() =>
  import('../pages/AdminPage/packs/AdminPacksPage').then((module) => ({
    default: module.AdminPacksPage,
  })),
);
const PackEditorPage = lazy(() =>
  import('../pages/AdminPage/packs/PackEditorPage').then((module) => ({
    default: module.PackEditorPage,
  })),
);
const AdminLayout = lazy(() =>
  import('../pages/AdminPage/AdminLayout').then((module) => ({ default: module.AdminLayout })),
);
const FamiliesPage = lazy(() =>
  import('../pages/AdminPage/FamiliesPage').then((module) => ({ default: module.FamiliesPage })),
);
const FamilyPage = lazy(() =>
  import('../pages/AdminPage/FamilyPage').then((module) => ({ default: module.FamilyPage })),
);
const AdminSharedFishPage = lazy(() =>
  import('../pages/AdminPage/SharedFishPage').then((module) => ({
    default: module.SharedFishPage,
  })),
);
const PaymentsPage = lazy(() =>
  import('../pages/AdminPage/PaymentsPage').then((module) => ({ default: module.PaymentsPage })),
);
const VisitorsPage = lazy(() =>
  import('../pages/VisitorsPage/VisitorsPage').then((module) => ({
    default: module.VisitorsPage,
  })),
);
const TvManagerPage = lazy(() =>
  import('../pages/TvManagerPage/TvManagerPage').then((module) => ({
    default: module.TvManagerPage,
  })),
);

const NativeAquariumPreview = lazy(() =>
  import('../pages/NativeAquariumPreview/NativeAquariumPreview').then((m) => ({
    default: m.NativeAquariumPreview,
  })),
);
import { ErrorPage } from '../pages/ErrorPage/ErrorPage';
import {
  loadAlbumPage,
  loadAquariumPage,
  loadAquariumsPage,
  loadAuthLayout,
  loadAuthScreen,
  loadCreateFishPage,
  loadLandingPage,
  preloadPageFor,
} from './page-loaders';
import { ProtectedRoute } from './ProtectedRoute';
import { StartAtTop } from './StartAtTop';
import { RouteSkeleton } from './RouteSkeleton';

function OldEditorRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  return <Navigate to={`/aquariums/${encodeURIComponent(id)}`} replace />;
}

// A page-specific boundary keeps a failed or slow chunk from blanking the app.
function lazyPage(page: ReactNode) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <StartAtTop />
      {page}
    </Suspense>
  );
}

// Fetch the page's code while the session check is still running.
preloadPageFor(window.location.pathname);

const routes: RouteObject[] = [
  {
    path: '/',
    element: lazyPage(<LandingPage />),
  },

  // Authentication. The layout has the aquarium and waits for each page's code itself.
  {
    element: lazyPage(<AuthLayout />),
    children: [
      { path: '/login', element: <AuthScreen /> },
      { path: '/signup', element: <AuthScreen /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
    ],
  },

  // Open to everyone.
  { path: '/privacy', element: lazyPage(<PrivacyPage />) },
  { path: '/terms', element: lazyPage(<TermsPage />) },
  { path: '/feedback', element: lazyPage(<FeedbackPage />) },

  // Free coloring pages. The build gives them their own titles for search engines.
  { path: '/coloring-pages', element: lazyPage(<ColoringPagesPage />) },
  { path: '/coloring-pages/:id', element: lazyPage(<ColoringPage />) },
  // This address is in the code on every printed page, so it must keep working.
  { path: '/coloring-pages/:id/scan', element: lazyPage(<BringToLifePage how="scan" />) },
  { path: '/coloring-pages/:id/color', element: lazyPage(<BringToLifePage how="color" />) },

  // Isolated renderer: receives aquarium data only from the native app, never fetches private API data.
  { path: '/native-preview', element: lazyPage(<NativeAquariumPreview />) },

  // Drawing canvas for the native app. It only posts the drawing back to the app,
  // which holds the session, so the WebView must not be sent to the login page.
  { path: '/native/draw-fish', element: lazyPage(<NativeDrawFishPage />) },

  // Public TV routes.
  // TVs don't need a Better Auth session.
  {
    path: '/tv',
    element: lazyPage(<TvAquariumPage />),
  },
  {
    path: '/tv/pair/:code',
    element: lazyPage(<TvPairPage />),
  },

  // Guests scan the code on the TV. They have no account.
  { path: '/join/:code', element: lazyPage(<GuestPage />) },

  // One fish that its owner shares. The web server adds the picture for messengers.
  { path: '/f/:code', element: lazyPage(<SharedFishPage />) },

  // Authenticated application routes.
  {
    element: <ProtectedRoute />,
    children: [
      // Dashboard pages share the main sidebar
      // and mobile bottom navigation.
      {
        element: <AppLayout />,
        children: [
          {
            path: '/aquariums',
            element: lazyPage(<AquariumsPage />),
          },
          {
            path: '/album',
            element: lazyPage(<AlbumPage />),
          },
          {
            path: '/fish/create',
            element: lazyPage(<CreateFishPage />),
          },
          {
            path: '/tv/manage',
            element: lazyPage(<TvManagerPage />),
          },
          // Until the shop opens for everyone, others get "page not found".
          {
            path: '/shop',
            element: lazyPage(<ShopPage />),
          },
          {
            path: '/profile',
            element: lazyPage(<ProfilePage />),
          },
          // Only for the owner of the site. Anyone else gets "page not found".
          {
            path: '/admin',
            element: lazyPage(<AdminLayout />),
            children: [
              { path: 'packs', element: lazyPage(<AdminPacksPage />) },
              { path: 'packs/:id', element: lazyPage(<PackEditorPage />) },
              { index: true, element: <Navigate to="/admin/families" replace /> },
              { path: 'families', element: lazyPage(<FamiliesPage />) },
              { path: 'families/:id', element: lazyPage(<FamilyPage />) },
              { path: 'shared-fish', element: lazyPage(<AdminSharedFishPage />) },
              { path: 'payments', element: lazyPage(<PaymentsPage />) },
              { path: 'visitors', element: lazyPage(<VisitorsPage />) },
            ],
          },
          // Its former address.
          { path: '/visitors', element: <Navigate to="/admin/visitors" replace /> },
        ],
      },

      // The former separate editor. Everything it did is on the aquarium page.
      {
        path: '/aquariums/edit/:id',
        element: <OldEditorRedirect />,
      },

      // Full-screen aquarium editor.
      {
        path: '/aquariums/:id',
        element: lazyPage(<AquariumPage />),
      },

      // Legacy authenticated TV route.
      // Keep temporarily for development/testing.
      {
        path: '/tv/:aquariumId',
        element: lazyPage(<TvAquariumPage />),
      },

      // Full-screen fish creation editors.
      {
        path: '/fish/create/draw',
        element: lazyPage(<DrawFishPage />),
      },
      {
        path: '/fish/create/scan',
        element: lazyPage(<ScanFishPage />),
      },
      {
        path: '/fish/create/3d',
        element: lazyPage(<CustomizeFishPage />),
      },

      // Legacy route.
      {
        path: '/aquarium',
        element: <Navigate to="/aquariums" replace />,
      },
    ],
  },

  {
    path: '*',
    element: <ErrorPage notFound />,
  },
];

export const router = createBrowserRouter(
  routes.map((route) => ({ ...route, errorElement: <ErrorPage /> })),
);
