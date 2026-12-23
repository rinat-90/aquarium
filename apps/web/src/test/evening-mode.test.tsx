import { Aquarium } from '@aquarium/aquarium-engine';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { SwitchRow } from '../components/ui/SwitchRow';
import { useAquarium } from '../hooks/useAquarium';
import { aquariumApi, type ApiAquarium } from '../lib/aquarium-api';

const STEP = 1 / 30;
const swim = (calm: number) => {
  const aquarium = new Aquarium({ width: 16, height: 10, depth: 10 });
  aquarium.setCalm(calm);
  const fish = Array.from({ length: 12 }, (_, index) => aquarium.createFish(`fish-${index}`));
  let total = 0;
  for (let time = 0; time < 40; time += STEP) {
    aquarium.update(STEP);
    for (const { velocity } of fish) total += Math.hypot(velocity.x, velocity.y, velocity.z);
  }
  return { total, aquarium };
};

it('slows the fish in the evening', () => {
  expect(swim(1).total).toBeLessThan(swim(0).total * 0.7);
});

it('still lets calm fish find their food', () => {
  const { aquarium } = swim(1);
  aquarium.addFood({ id: 'food', position: { x: 0, y: 0, z: 0 } });
  for (let time = 0; time < 40; time += STEP) aquarium.update(STEP);
  expect(aquarium.getFood()).toHaveLength(0);
});

it('takes evening mode back when it cannot be saved', async () => {
  const home = {
    id: 'home',
    eveningMode: false,
    tvSound: true,
    fish: [],
  } as unknown as ApiAquarium;
  vi.spyOn(aquariumApi, 'list').mockResolvedValue([home]);
  let fail = (_error: Error) => {};
  vi.spyOn(aquariumApi, 'setAmbience').mockReturnValue(new Promise((_, reject) => (fail = reject)));
  const { result } = renderHook(() => useAquarium('home'));
  await waitFor(() => expect(result.current.aquarium).not.toBeNull());

  let saving: Promise<void>;
  act(() => void (saving = result.current.changeAmbience('home', { eveningMode: true })));
  expect(result.current.aquarium?.eveningMode).toBe(true);
  await act(async () => {
    fail(new Error('offline'));
    await expect(saving).rejects.toThrow('offline');
  });
  expect(result.current.aquarium).toMatchObject({ eveningMode: false, tvSound: true });
});

it('is a switch that says whether it is on', () => {
  const onChange = vi.fn();
  render(<SwitchRow label="Evening mode" on={false} onChange={onChange} />);
  const row = screen.getByRole('switch', { name: 'Evening mode' });
  expect(row).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(row);
  expect(onChange).toHaveBeenCalledWith(true);
});
