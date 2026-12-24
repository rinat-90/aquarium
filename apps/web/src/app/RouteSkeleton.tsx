import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import {
  AlbumSkeleton,
  AquariumsSkeleton,
  AquariumSkeleton,
  AuthSkeleton,
  ColoringPageSkeleton,
  ColoringPagesSkeleton,
  LegalSkeleton,
  MakeFishSkeleton,
  ProfileSkeleton,
  SceneSkeleton,
  ScanSkeleton,
  StudioSkeleton,
  TvManagerSkeleton,
  TvPairSkeleton,
  VisitorsSkeleton,
} from '../components/skeletons/PageSkeletons';
import { AppLayout } from '../layout/AppLayout';
import { wasSignedIn } from '../lib/signed-in-hint';
import { t } from '../i18n';

/** The pages inside the navigation. */
function dashboardSkeleton(path: string): ReactNode {
  if (path === '/aquariums') return <AquariumsSkeleton title={t('My aquariums')} />;
  if (path === '/album') return <AlbumSkeleton title={t('Album')} />;
  if (path === '/fish/create') return <MakeFishSkeleton title={t('Add a fish')} />;
  if (path === '/tv/manage') return <TvManagerSkeleton title={t('Watch on your TV')} />;
  if (path === '/profile') return <ProfileSkeleton />;
  if (path === '/visitors') return <VisitorsSkeleton title={t('Visitors')} />;
  return null;
}

function fullScreenSkeleton(path: string): ReactNode {
  // A visitor sees the aquarium at once or nothing. Anyone else is on the way to their aquariums.
  if (path === '') return wasSignedIn() ? <DashboardSkeleton /> : null;
  if (path === '/privacy') return <LegalSkeleton title={t('Privacy')} />;
  if (path === '/terms') return <LegalSkeleton title={t('Terms')} />;
  if (path === '/coloring-pages') return <ColoringPagesSkeleton />;
  if (path.startsWith('/coloring-pages/')) {
    if (path.endsWith('/scan')) return <ScanSkeleton />;
    if (path.endsWith('/color')) return <StudioSkeleton title={t('Color on the screen')} />;
    return <ColoringPageSkeleton />;
  }
  if (path === '/fish/create/scan') return <ScanSkeleton />;
  if (path === '/fish/create/3d')
    return <StudioSkeleton title={t('Paint a 3D fish')} mode="color-3d" />;
  if (path === '/fish/create/draw' || path === '/native/draw-fish') {
    return <StudioSkeleton title={t('Draw a fish')} />;
  }
  if (path.startsWith('/tv/pair/')) return <TvPairSkeleton />;
  if (path.startsWith('/join/')) return <SceneSkeleton over="guest" />;
  if (path.startsWith('/f/')) return <SceneSkeleton />;
  if (path === '/native-preview' || path === '/tv' || path.startsWith('/tv/')) {
    return <SceneSkeleton />;
  }
  if (path.startsWith('/aquariums/')) return <AquariumSkeleton />;
  if (path === '/aquarium') return <DashboardSkeleton />;
  return <AuthSkeleton pathname={path} />;
}

const withoutSlash = (pathname: string) => pathname.replace(/\/+$/, '');

/** Shown while the code of a page loads. */
export function RouteSkeleton() {
  const path = withoutSlash(useLocation().pathname);
  return dashboardSkeleton(path) ?? fullScreenSkeleton(path);
}

/** Shown while the session is checked, when the navigation is not there yet either. */
export function SessionSkeleton() {
  const path = withoutSlash(useLocation().pathname);
  const dashboard = dashboardSkeleton(path);
  return dashboard ? <AppLayout>{dashboard}</AppLayout> : fullScreenSkeleton(path);
}

/** The list of aquariums with the navigation around it. */
export function DashboardSkeleton() {
  return <AppLayout>{dashboardSkeleton('/aquariums')}</AppLayout>;
}
