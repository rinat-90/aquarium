import * as THREE from 'three';

import type { FishSpeciesId } from '../../config/fishSpecies';
import { createFishModel } from './createFishModel';
import { framingOf } from './framing';

export type FishLook = {
  species: FishSpeciesId;
  bodyColor: string;
  finColor: string;
  paintImage?: string;
  size?: number;
};

// One WebGL context for every still picture, rather than one per fish.
let renderer: THREE.WebGLRenderer | null = null;

/** A square picture of a 3D fish that looks to the right, without a background. */
export async function renderFishPicture(
  { species, bodyColor, finColor, paintImage, size }: FishLook,
  pixels: number,
): Promise<HTMLCanvasElement> {
  const { fish: model, painted } = createFishModel(species, bodyColor, finColor, paintImage);

  try {
    await painted;

    // From here on nothing waits, so two pictures cannot mix in the shared renderer.
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
    }
    renderer.setSize(pixels, pixels, false);

    model.group.scale.setScalar(size ?? 1);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x5d8ca3, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(4, 6, 6);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9ee7ff, 1.5);
    fill.position.set(-4, 1, 4);
    scene.add(fill);
    scene.add(model.group);

    const bounds = new THREE.Box3().setFromObject(model.group);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(0.1, sphere.radius) * framingOf(species).picture;
    const camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0.1, 200);
    camera.position.set(
      sphere.center.x,
      sphere.center.y,
      sphere.center.z + Math.max(12, sphere.radius * 5),
    );
    camera.lookAt(sphere.center);
    camera.updateProjectionMatrix();

    renderer.clear();
    renderer.render(scene, camera);

    const picture = document.createElement('canvas');
    picture.width = pixels;
    picture.height = pixels;
    picture.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
    return picture;
  } finally {
    model.dispose();
  }
}
