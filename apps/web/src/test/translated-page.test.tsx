import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AquariumHUD } from '../components/AquariumHUD/AquariumHUD';
import { keepTranslatedPageOpen } from '../lib/translated-page';

/** What Chrome does to every text when it translates a page. */
function translate(root: Node) {
  const texts: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    const font = document.createElement('font');
    font.textContent = `[${text.data}]`;
    text.replaceWith(font);
  }
}

const hud = (readyToGrow: number) => (
  <AquariumHUD
    loading={false}
    decorating={false}
    name="Home"
    fishCount={2}
    readyToGrow={readyToGrow}
    feedCooldownSeconds={0}
    feedPending={false}
    onBack={vi.fn()}
    onAddFish={vi.fn()}
    onSettings={vi.fn()}
    onDecorate={vi.fn()}
    onViewFish={vi.fn()}
    onFeed={vi.fn()}
    evening={false}
    onEvening={vi.fn()}
    sound={false}
    onSound={vi.fn()}
  />
);

it('counts the fish on a translated page after they were fed', () => {
  const { container, rerender } = render(hud(2));
  expect(screen.getByText('2 fish, 2 ready to grow')).toBeInTheDocument();
  translate(container);
  rerender(hud(0));
  expect(screen.getByText('2 fish')).toBeInTheDocument();
});

const { removeChild, insertBefore } = Node.prototype;

const Note = ({ first, last }: { first?: boolean; last?: boolean }) => (
  <p>
    {first && <b>First</b>}
    {last && 'last'}
  </p>
);

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  Object.assign(Node.prototype, { removeChild, insertBefore });
});

it('keeps a translated page open when its text goes away or gets company', () => {
  keepTranslatedPageOpen();
  const { container, rerender } = render(<Note last />);
  translate(container);
  rerender(<Note first last />);
  expect(screen.getByText('First')).toBeInTheDocument();
  rerender(<Note />);
  expect(screen.queryByText('First')).not.toBeInTheDocument();
});

it('leaves an ordinary page as it was', () => {
  keepTranslatedPageOpen();
  const { container, rerender } = render(<Note last />);
  rerender(<Note first last />);
  expect(container.innerHTML).toBe('<p><b>First</b>last</p>');
  rerender(<Note first />);
  expect(container.innerHTML).toBe('<p><b>First</b></p>');
  expect(console.warn).not.toHaveBeenCalled();
});
