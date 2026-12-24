const STORAGE_KEY = 'recent-artists';
const MAX_ARTISTS = 5;

/** Names used on this device, latest first, so children need not type them again. */
export function recentArtists(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved)
      ? saved.filter((name): name is string => typeof name === 'string').slice(0, MAX_ARTISTS)
      : [];
  } catch {
    return [];
  }
}

export function forgetArtists() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was kept, so there is nothing to forget.
  }
}

export function rememberArtist(typed: string | undefined) {
  const name = typed?.trim();
  if (!name) return;
  const others = recentArtists().filter((other) => other.toLowerCase() !== name.toLowerCase());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([name, ...others].slice(0, MAX_ARTISTS)));
  } catch {
    // Storage can be full or blocked. The name is only a shortcut.
  }
}
