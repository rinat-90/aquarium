import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { AquariumAppearanceEditor } from '../components/AquariumAppearanceEditor/AquariumAppearanceEditor';
import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../features/aquarium-customization/types';

afterEach(cleanup);

it('moves a decoration farther away and closer with buttons', () => {
  Element.prototype.scrollTo = vi.fn();
  let latest: AquariumCustomization = {
    ...DEFAULT_AQUARIUM_CUSTOMIZATION,
    decorationInstances: [
      { id: 'one', assetId: 'coral', x: 0.5, depth: 0.5, scale: 1, rotation: 0 },
    ],
  };
  function Editor() {
    const [value, setValue] = useState(latest);
    latest = value;
    return (
      <AquariumAppearanceEditor
        open
        value={value}
        onChange={setValue}
        onClose={() => {}}
        onSave={() => {}}
        saving={false}
        saveError={null}
        themes={[]}
        selectedDecorationId="one"
      />
    );
  }
  render(<Editor />);
  const depth = () => latest.decorationInstances![0].depth;

  fireEvent.click(screen.getByRole('button', { name: 'Move farther away' }));
  expect(depth()).toBe(0.4);

  const closer = screen.getByRole<HTMLButtonElement>('button', { name: 'Move closer' });
  for (let press = 0; press < 6; press += 1) fireEvent.click(closer);
  expect(depth()).toBe(1);
  expect(closer.disabled).toBe(true);
  expect(latest.decorationInstances![0].x).toBe(0.5);
});
