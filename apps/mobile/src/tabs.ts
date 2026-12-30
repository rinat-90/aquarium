/** The same pages, names and order as in apps/web/src/layout/AppLayout.tsx. */
export const TABS = [
  { path: '/aquariums', icon: 'aquarium', label: 'Aquariums' },
  { path: '/album', icon: 'album', label: 'Album' },
  { path: '/fish/create', icon: 'fish', label: 'Add fish' },
  { path: '/tv/manage', icon: 'tv', label: 'TV' },
  { path: '/profile', icon: 'user', label: 'Profile' },
] as const;

export type TabIcon = (typeof TABS)[number]['icon'];

export const isTab = (path: string) => TABS.some((tab) => tab.path === path);

/** On wider screens the site has its navigation at the top. The number is from AppLayout.css. */
export const WIDEST_WITH_TABS = 1024;
