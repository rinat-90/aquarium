import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import { apiFetch } from '../lib/api-client';
import { fetchPublishedThemes } from '../lib/content-themes';

vi.mock('../lib/api-client', () => ({ apiFetch: vi.fn() }));

const ids = async () => (await fetchPublishedThemes()).map(({ id }) => id);

describe('themes offered in the editor', () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset());

  it('offers every built-in theme while nothing is published', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });

    expect(await ids()).toEqual(AQUARIUM_THEMES.map(({ id }) => id));
  });

  it('offers published themes and the ones that are always available', async () => {
    const [theme] = AQUARIUM_THEMES;
    vi.mocked(apiFetch).mockResolvedValue({
      items: [
        {
          type: 'THEME',
          slug: theme.id,
          name: 'Renamed reef',
          definition: { id: theme.id, name: theme.name, appearance: theme.appearance },
        },
      ],
    });

    const themes = await fetchPublishedThemes();

    expect(themes[0]).toMatchObject({ id: theme.id, name: 'Renamed reef' });
    expect(themes.slice(1)).toEqual(AQUARIUM_THEMES.filter((item) => item.alwaysAvailable));
  });
});
