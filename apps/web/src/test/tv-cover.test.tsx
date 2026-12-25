import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TvCover } from '../components/skeletons/TvCover';

it('stays over the water until the aquarium is ready, and then fades away', () => {
  const { container, rerender } = render(<TvCover visible text="Filling your aquarium…" />);
  const cover = container.firstElementChild!;
  expect(screen.getByRole('status').textContent).toBe('Filling your aquarium…');

  rerender(<TvCover visible={false} text="Filling your aquarium…" />);
  expect(cover.classList.contains('tv-cover--leaving')).toBe(true);
  fireEvent.transitionEnd(cover);
  expect(container.firstElementChild).toBeNull();

  // Another aquarium comes on.
  rerender(<TvCover visible text="Filling your aquarium…" />);
  expect(container.querySelector('.tv-cover--leaving')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('Filling your aquarium…');
});
