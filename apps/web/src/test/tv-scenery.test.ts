import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createReefLayer, type ReefInstance } from '../components/Aquarium3D/reef/createReefLayer';

const rocks = (id: string): ReefInstance => ({
  id,
  type: 'rocks',
  x: 1,
  y: -2,
  scale: 1.5,
  color: '#888888',
});
const frame = { deltaTime: 0.03, calm: 0, releaseBubble: () => {} };
const instances = [rocks('a'), rocks('b'), rocks('c')];

describe('scenery on a TV', () => {
  it('comes in one object per frame', () => {
    const layer = createReefLayer(new THREE.Scene(), 'test', 0.6);
    layer.setInstances(instances);
    expect(layer.items.size).toBe(0);
    expect(layer.isBuilding()).toBe(true);

    layer.update(frame);
    expect([...layer.items.keys()]).toEqual(['a']);
    expect(layer.items.get('a')!.group.scale.x).toBe(1.5);

    layer.update(frame);
    layer.update(frame);
    expect(layer.items.size).toBe(3);
    expect(layer.isBuilding()).toBe(false);
    expect(layer.getMadeLater()).toBe(3);
  });

  it('can be made without drawing a frame', () => {
    const layer = createReefLayer(new THREE.Scene(), 'test', 0.6);
    layer.setInstances(instances);
    while (layer.isBuilding()) layer.makeNext();
    expect([...layer.items.keys()]).toEqual(['a', 'b', 'c']);
    layer.makeNext();
    expect(layer.getMadeLater()).toBe(3);
  });

  it('does not make what was taken away while it waited', () => {
    const layer = createReefLayer(new THREE.Scene(), 'test', 0.6);
    layer.setInstances(instances);
    layer.update(frame);
    layer.setInstances([rocks('c')]);
    layer.update(frame);
    layer.update(frame);
    expect([...layer.items.keys()]).toEqual(['c']);
  });

  it('is not built again when the quality changes', () => {
    const layer = createReefLayer(new THREE.Scene(), 'test', 0.6);
    layer.setInstances(instances.slice(0, 1));
    layer.update(frame);
    const { geometry } = layer.items.get('a')!.body;
    layer.setQuality('low');
    layer.setQuality('high');
    expect(layer.items.get('a')!.body.geometry).toBe(geometry);
  });

  it('is there at once on other screens', () => {
    const layer = createReefLayer(new THREE.Scene(), 'test');
    layer.setInstances(instances);
    expect(layer.items.size).toBe(3);
  });
});
