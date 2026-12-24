import * as THREE from 'three';
import { createReefLayer, type ReefInstance } from '../reef/createReefLayer';
import type { MoverContext } from '../reef/movers';

/** The decorations people place by hand: they can be selected and dragged. */
export function createAquariumDecorations(scene: THREE.Scene) {
  const layer = createReefLayer(scene, 'aquarium-decorations');
  let selectedId: string | null = null;
  let draggingId: string | null = null;

  function updateHighlight(id: string | null) {
    const material = id ? layer.items.get(id)?.body.material : undefined;
    if (!material) return;

    const selected = selectedId === id;
    // White and faint: people pick its color while it is selected.
    material.emissive.set(selected ? 0xffffff : 0x000000);
    material.emissiveIntensity = draggingId === id ? 0.08 : selected ? 0.025 : 0;
  }

  return {
    setDecorations(instances: ReefInstance[]) {
      const built = layer.setInstances(instances);
      if (selectedId && !layer.items.has(selectedId)) selectedId = null;
      if (draggingId && !layer.items.has(draggingId)) draggingId = null;
      built.forEach(updateHighlight);
    },

    setSelectedDecoration(id: string | null) {
      const previousId = selectedId;
      selectedId = id && layer.items.has(id) ? id : null;
      updateHighlight(previousId);
      updateHighlight(selectedId);
    },

    setDraggingDecoration(id: string | null) {
      const previousId = draggingId;
      draggingId = id && layer.items.has(id) ? id : null;
      updateHighlight(previousId);
      updateHighlight(draggingId);
    },

    getDecorationAtPoint(raycaster: THREE.Raycaster): string | null {
      // Boxes are easier to grab than thin branches, and much cheaper to test.
      let nearest: string | null = null;
      let nearestDistance = Infinity;
      const box = new THREE.Box3();
      const point = new THREE.Vector3();

      for (const [id, { body }] of layer.items) {
        body.updateWorldMatrix(true, false);
        box.copy(body.geometry.boundingBox!).applyMatrix4(body.matrixWorld);
        if (!raycaster.ray.intersectBox(box, point)) continue;
        // Overlapping boxes: take the object whose middle is closest to the tap.
        const distance = Math.abs(point.x - body.matrixWorld.elements[12]);
        if (distance < nearestDistance) {
          nearest = id;
          nearestDistance = distance;
        }
      }
      return nearest;
    },

    moveDecoration(id: string, x: number, y: number) {
      layer.items.get(id)?.group.position.set(x, y, 0);
    },

    /** A crab waits while it is selected, so it can be moved. */
    update: (context: MoverContext) => layer.update(context, draggingId ?? selectedId),
    setQuality: layer.setQuality,
    destroy: layer.destroy,
  };
}
