import * as THREE from 'three';
import type { ReefAssetId } from '../../../features/aquarium-customization/reefAssets';
import type { GraphicsQuality } from '../createGraphicsQualityController';
import { createMover, type Mover, type MoverContext, type MoverPlace } from './movers';
import { createReefGeometry, createReefObject, hash } from './reefObjects';

export type ReefInstance = {
  id: string;
  type: ReefAssetId;
  x: number;
  y: number;
  z?: number;
  scale: number;
  rotation?: number;
  color: string;
  groundAt?: MoverPlace['groundAt'];
};

type Item = {
  group: THREE.Group;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  type: ReefAssetId;
  color: string;
  mover?: Mover;
};

/** A soft dark patch where an object meets the sand, so it does not seem to float. */
function createShadowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vPoint;
      void main() {
        vPoint = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vPoint;
      void main() {
        float shade = 1.0 - smoothstep(0.1, 1.0, length(vPoint));
        gl_FragColor = vec4(0.03, 0.05, 0.08, shade * 0.62);
      }
    `,
  });
}

/** Draws a set of reef objects and rebuilds only the ones that changed. */
export function createReefLayer(scene: THREE.Scene, name: string) {
  const root = new THREE.Group();
  root.name = name;
  scene.add(root);

  const items = new Map<string, Item>();
  let detail = 1;
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const shadowMaterial = createShadowMaterial();

  function remove(id: string) {
    const item = items.get(id);
    if (!item) return;
    root.remove(item.group);
    item.body.geometry.dispose();
    item.body.material.dispose();
    items.delete(id);
  }

  function add(instance: ReefInstance): Item {
    const { id, type, color } = instance;
    const body = createReefObject(type, color, id, detail);
    body.geometry.computeBoundingBox();
    const { min, max } = body.geometry.boundingBox!;

    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.position.set(0, -0.07, -0.05);
    shadow.scale.set(Math.min(max.x - min.x, 2) * 1.15 + 0.2, 0.34, 1);
    shadow.raycast = () => {};

    const group = new THREE.Group();
    group.add(shadow, body);
    root.add(group);

    const mover = createMover(body.material.userData.motion, group, hash(id));
    const item = { group, body, type, color, mover };
    items.set(id, item);
    return item;
  }

  return {
    items: items as ReadonlyMap<string, Item>,

    /** Returns the ids of the objects that were built again. */
    setInstances(instances: ReefInstance[]): string[] {
      const ids = new Set(instances.map(({ id }) => id));
      for (const id of Array.from(items.keys())) if (!ids.has(id)) remove(id);

      const built: string[] = [];
      for (const instance of instances) {
        let item = items.get(instance.id);
        if (item && (item.type !== instance.type || item.color !== instance.color)) {
          remove(instance.id);
          item = undefined;
        }
        if (!item) {
          item = add(instance);
          built.push(instance.id);
        }
        // Position, scale and rotation are cheap to update.
        item.group.position.set(instance.x, instance.y, instance.z ?? 0);
        item.group.scale.setScalar(instance.scale);
        item.body.rotation.y = instance.rotation ?? 0;
        item.mover?.place({ ...instance, z: instance.z ?? 0, rotation: instance.rotation ?? 0 });
      }
      return built;
    },

    /** Moves the chests and the crabs, except one that somebody is holding. */
    update(context: MoverContext, heldId: string | null = null) {
      for (const [id, { mover }] of items) if (id !== heldId) mover?.update(context);
    },

    /** Slow devices draw the same objects with fewer triangles. */
    setQuality(quality: GraphicsQuality) {
      const next = quality === 'high' ? 1 : 0.6;
      if (next === detail) return;
      detail = next;
      for (const [id, { body, type, color }] of items) {
        body.geometry.dispose();
        body.geometry = createReefGeometry(type, color, id, detail);
        body.geometry.computeBoundingBox();
      }
    },

    destroy() {
      Array.from(items.keys()).forEach(remove);
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      scene.remove(root);
    },
  };
}
