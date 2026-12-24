import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildCave, createCave } from '../components/Aquarium3D/environment/createCave';

function createCamera(aspect: number) {
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
  camera.position.set(0, 2, 12);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

describe('the cave', () => {
  it.each([21 / 9, 16 / 9, 1, 9 / 19])('frames an open view at aspect %s', (aspect) => {
    const camera = createCamera(aspect);
    const mesh = new THREE.Mesh(
      buildCave(camera),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    const raycaster = new THREE.Raycaster();
    const isRock = (x: number, y: number) => {
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      return raycaster.intersectObject(mesh).length > 0;
    };

    // Open in the middle, and closed up to every edge of the screen.
    expect(isRock(0, 0)).toBe(false);
    expect(isRock(0.2, -0.3)).toBe(false);
    for (let step = 0; step <= 20; step += 1) {
      const along = (step / 20) * 1.98 - 0.99;
      expect(isRock(along, 0.99)).toBe(true);
      expect(isRock(-0.99, Math.max(-0.6, along))).toBe(true);
      expect(isRock(0.99, Math.max(-0.6, along))).toBe(true);
    }

    // Fish turn at -5, so none can swim into the walls.
    mesh.geometry.computeBoundingBox();
    expect(mesh.geometry.boundingBox!.max.z).toBeLessThan(-5);
  });

  it('comes and goes with the water', () => {
    const scene = new THREE.Scene();
    const cave = createCave(scene);
    const camera = createCamera(16 / 9);
    cave.show(false, camera);
    expect(scene.children).toHaveLength(0);
    cave.show(true, camera);
    cave.show(true, camera);
    expect(scene.children).toHaveLength(1);
    cave.show(false, camera);
    expect(scene.children).toHaveLength(0);
    cave.destroy();
  });
});
