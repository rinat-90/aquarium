import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

import { between, ease, makeCanvas, toTexture, woodTexture } from './textures';

/** Meters. A 65 inch TV on the wall. */
const TV = { width: 1.44, height: 0.81, y: 1.22 };

function plant() {
  const group = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.13, 0.3, 48),
    new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.75 }),
  );
  pot.position.y = 0.15;
  group.add(pot);
  const material = new THREE.MeshStandardMaterial({
    color: 0x3f7a4a,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 26; i += 1) {
    const length = 0.55 + Math.random() * 0.55;
    const leaf = new THREE.PlaneGeometry(0.075 + Math.random() * 0.04, length, 6, 18);
    const position = leaf.getAttribute('position');
    const droop = 0.25 + Math.random() * 0.5;
    for (let k = 0; k < position.count; k += 1) {
      const t = position.getY(k) / length + 0.5;
      const across = position.getX(k);
      const wide = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.07)) ** 0.7;
      position.setXYZ(
        k,
        across * wide,
        t * length * (1 - droop * t * 0.45),
        droop * length * t * t + Math.abs(across) * 0.5,
      );
    }
    leaf.computeVertexNormals();
    const mesh = new THREE.Mesh(leaf, material);
    mesh.position.y = 0.28;
    mesh.rotation.y = i * 2.4;
    mesh.castShadow = true;
    group.add(mesh);
  }
  group.traverse((part) => (part.receiveShadow = part.castShadow = true));
  return group;
}

/** A dim living room, lit by a lamp and by the aquarium on the TV. */
export function createLivingRoom(
  environment: THREE.Texture,
  tank: HTMLCanvasElement,
  page: HTMLCanvasElement,
) {
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07141a);
  scene.environment = environment;
  scene.environmentIntensity = 0.1;

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Plaster is never perfectly even.
  const { canvas: plaster, context } = makeCanvas(1024, 512);
  context.fillStyle = '#3f6470';
  context.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 9000; i += 1) {
    context.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.007)`;
    context.beginPath();
    context.arc(Math.random() * 1024, Math.random() * 512, 2 + Math.random() * 16, 0, 7);
    context.fill();
  }
  add(
    new THREE.PlaneGeometry(9, 4),
    new THREE.MeshStandardMaterial({ map: toTexture(plaster), roughness: 0.94 }),
    0,
    2,
    -0.08,
  );

  const boards = woodTexture([150, 104, 66], [92, 58, 34]);
  const floor = add(
    new THREE.PlaneGeometry(9, 7),
    new THREE.MeshStandardMaterial({ map: boards, roughness: 0.5 }),
    0,
    0,
    3.4,
  );
  floor.rotation.x = -Math.PI / 2;

  const oak = woodTexture([190, 142, 94], [140, 94, 56]);
  const oakMaterial = new THREE.MeshStandardMaterial({ map: oak, roughness: 0.55 });
  add(new RoundedBoxGeometry(2.3, 0.4, 0.42, 4, 0.012), oakMaterial, 0, 0.36, 0.17);
  const gap = new THREE.MeshStandardMaterial({ color: 0x1b120c, roughness: 0.9 });
  for (const x of [-0.383, 0.383])
    add(new THREE.BoxGeometry(0.006, 0.36, 0.002), gap, x, 0.36, 0.381);
  for (const x of [-1, 1])
    add(new THREE.CylinderGeometry(0.022, 0.016, 0.16, 20), gap, x, 0.08, 0.2);

  // The TV.
  const black = new THREE.MeshPhysicalMaterial({ color: 0x050708, roughness: 0.3, metalness: 0.6 });
  add(
    new RoundedBoxGeometry(TV.width + 0.026, TV.height + 0.026, 0.045, 4, 0.01),
    black,
    0,
    TV.y,
    -0.02,
  );
  const tankTexture = toTexture(tank);
  tankTexture.generateMipmaps = false;
  tankTexture.minFilter = THREE.LinearFilter;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(TV.width, TV.height),
    new THREE.MeshBasicMaterial({ map: tankTexture, toneMapped: false }),
  );
  screen.position.set(0, TV.y, 0.004);
  scene.add(screen);

  const glow = new THREE.RectAreaLight(0x4fc4de, 5, TV.width, TV.height);
  glow.position.set(0, TV.y, 0.03);
  glow.rotation.y = Math.PI;
  scene.add(glow);
  // The light a TV throws back on its own wall.
  const { canvas: haloCanvas, context: halo } = makeCanvas(512, 512);
  const fade = halo.createRadialGradient(256, 256, 0, 256, 256, 256);
  fade.addColorStop(0, 'rgba(70,190,215,0.6)');
  fade.addColorStop(0.45, 'rgba(60,175,205,0.32)');
  fade.addColorStop(1, 'rgba(40,150,190,0)');
  halo.fillStyle = fade;
  halo.fillRect(0, 0, 512, 512);
  const haloMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.7),
    new THREE.MeshBasicMaterial({
      map: toTexture(haloCanvas),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  haloMesh.position.set(0, TV.y, -0.07);
  scene.add(haloMesh);

  // A lamp on the left.
  const shade = add(
    new THREE.CylinderGeometry(0.13, 0.19, 0.24, 64, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xd9a566,
      emissive: 0xffb469,
      emissiveIntensity: 0.8,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
    -0.98,
    0.98,
    0.17,
  );
  shade.castShadow = false;
  add(
    new THREE.CylinderGeometry(0.012, 0.012, 0.32, 20),
    new THREE.MeshStandardMaterial({ color: 0xa9824c, metalness: 0.9, roughness: 0.35 }),
    -0.98,
    0.72,
    0.17,
  );
  add(
    new THREE.SphereGeometry(0.075, 40, 24).scale(1, 0.75, 1),
    new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.6 }),
    -0.98,
    0.61,
    0.17,
  );
  const lamp = new THREE.PointLight(0xffa85c, 1.1, 6, 1.9);
  lamp.position.set(-0.98, 1.0, 0.22);
  scene.add(lamp);
  // Falls out of the shade, onto the cabinet and what stands on it.
  const pool = new THREE.SpotLight(0xffc48c, 2.1, 4, 1.25, 0.6, 1.8);
  pool.position.set(-0.98, 1.06, 0.2);
  pool.target.position.set(-0.7, 0, 0.3);
  pool.castShadow = true;
  pool.shadow.mapSize.set(2048, 2048);
  pool.shadow.radius = 6;
  pool.shadow.bias = -0.0006;
  scene.add(pool, pool.target);

  const green = plant();
  green.position.set(1.62, 0, 0.32);
  scene.add(green);

  // The drawing itself came along.
  const drawing = add(
    new THREE.PlaneGeometry(0.297, 0.21),
    new THREE.MeshStandardMaterial({ map: toTexture(page), roughness: 0.9 }),
    0.9,
    0.665,
    0.06,
  );
  drawing.rotation.set(-0.28, -0.12, 0.02);

  const books = [0x8c3f36, 0xd9b25f, 0x2f5f78];
  books.forEach((color, i) => {
    const book = add(
      new RoundedBoxGeometry(0.26 - i * 0.025, 0.03, 0.18, 3, 0.004),
      new THREE.MeshStandardMaterial({ color, roughness: 0.75 }),
      -0.5,
      0.576 + i * 0.031,
      0.2,
    );
    book.rotation.y = 0.12 - i * 0.16;
  });

  // The back of the sofa, where the family sits.
  const fabric = new THREE.MeshStandardMaterial({ color: 0x51707a, roughness: 1 });
  add(new RoundedBoxGeometry(2.5, 0.72, 0.24, 8, 0.1), fabric, 0.1, 0.3, 2.35);

  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 30);
  const fills = TV.height / 2 / Math.tan(THREE.MathUtils.degToRad(35 / 2));

  return {
    scene,
    camera,
    update(time: number, pushFrom: number, pushTo: number) {
      tankTexture.needsUpdate = true;
      glow.intensity = 5 + Math.sin(time * 2.1) * 0.25 + Math.sin(time * 3.7) * 0.15;
      const drift = ease(time / pushFrom) * 0.12;
      const t = between(time, pushFrom, pushTo);
      camera.position.set(
        THREE.MathUtils.lerp(-0.34 + drift * 0.8, 0, t),
        THREE.MathUtils.lerp(1.2, TV.y, t),
        THREE.MathUtils.lerp(2.95 - drift, fills + 0.002, t),
      );
      camera.lookAt(0, THREE.MathUtils.lerp(1.09, TV.y, t), 0);
    },
  };
}
