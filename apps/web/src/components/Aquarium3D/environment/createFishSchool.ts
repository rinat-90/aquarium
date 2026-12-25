import * as THREE from 'three';
import type { AquariumBackground } from '../../../features/aquarium-customization/types';
import type { GraphicsQuality } from '../createGraphicsQualityController';
import { createRandom } from '../reef/meshBuilder';
import { createSchoolPath, type SchoolPoint, type SchoolWater } from './schoolPath';

type SchoolColors = { back: string; side: string; belly: string; stripe: string };

/** Quiet colors: the drawn fish in front are the ones to look at. */
const SCHOOL_COLORS: Record<AquariumBackground, SchoolColors> = {
  ocean: { back: '#35607a', side: '#a9c6d3', belly: '#dfeef2', stripe: '#7fa6b8' },
  coral: { back: '#c4682a', side: '#ffb46a', belly: '#ffe6c4', stripe: '#ffcf5e' },
  'deep-sea': { back: '#1b2b4a', side: '#5f7fa6', belly: '#8fb4d0', stripe: '#7fe0e6' },
  fantasy: { back: '#6a4fa8', side: '#c9b3ee', belly: '#f0e4ff', stripe: '#9fd8ff' },
  freshwater: { back: '#4d6a4c', side: '#b9c7a6', belly: '#e6ead2', stripe: '#46b9d6' },
  'kelp-forest': { back: '#4f6b52', side: '#b4c6a4', belly: '#e6ecd2', stripe: '#8fae8a' },
  cave: { back: '#b8602a', side: '#ffb066', belly: '#ffe2bd', stripe: '#ffd166' },
  icy: { back: '#466478', side: '#b6ccd6', belly: '#eaf4f7', stripe: '#8fb0c0' },
};

/** The farther school is smaller, because of the distance and in number. */
const SCHOOLS = [
  { count: 64, minZ: -11.5, maxZ: -8, size: 0.58, spread: 1.35, seconds: 6, from: 'left' },
  { count: 40, minZ: -21, maxZ: -17, size: 0.6, spread: 1.6, seconds: 5, from: 'right' },
] as const;
const FISH_COUNT = SCHOOLS.reduce((sum, { count }) => sum + count, 0);
/** Slow devices draw every second fish. */
const LOW_QUALITY_SHARE = 0.5;

/** A slim body with a forked tail, one unit long, looking along x. */
function createSmallFishGeometry() {
  const stations = [
    // Place along the body, half height, half width.
    [0.5, 0, 0],
    [0.4, 0.065, 0.038],
    [0.2, 0.125, 0.062],
    [-0.02, 0.125, 0.056],
    [-0.2, 0.07, 0.03],
    [-0.32, 0.028, 0.012],
  ];
  const sides = 6;
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [x, tall, wide] of stations) {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      positions.push(x, Math.sin(angle) * tall, Math.cos(angle) * wide);
    }
  }
  for (let ring = 0; ring < stations.length - 1; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const addFin = (...points: [number, number][]) => {
    const first = positions.length / 3;
    for (const [x, y] of points) positions.push(x, y, 0);
    for (let index = 1; index < points.length - 1; index += 1) {
      indices.push(first, first + index, first + index + 1);
    }
  };
  addFin([-0.3, 0], [-0.5, 0.15], [-0.43, 0]);
  addFin([-0.3, 0], [-0.43, 0], [-0.5, -0.15]);
  addFin([0.12, 0.11], [-0.04, 0.2], [-0.12, 0.09]);
  addFin([0, -0.11], [-0.12, -0.17], [-0.14, -0.08]);

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

const displayColor = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

/** The water on screen at this distance, between the surface and the far banks of sand. */
function getSchoolWater(camera: THREE.PerspectiveCamera, minZ: number, maxZ: number): SchoolWater {
  camera.updateMatrixWorld();
  const z = (minZ + maxZ) / 2;
  const point = new THREE.Vector3();
  const heightAt = (screenY: number) => {
    point
      .set(0, 1 - screenY * 2, 0.5)
      .unproject(camera)
      .sub(camera.position);
    return camera.position.y + (point.y * (z - camera.position.z)) / point.z;
  };
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - z);
  return {
    halfWidth: halfHeight * camera.aspect,
    minY: heightAt(0.6),
    maxY: heightAt(0.26),
    minZ,
    maxZ,
  };
}

/**
 * Schools of small fish far behind the tank. They are scenery: they belong to
 * nobody, cannot be touched, and never come in front of somebody's fish.
 */
export function createFishSchool(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const geometry = createSmallFishGeometry();
  const places = new THREE.InstancedBufferAttribute(new Float32Array(FISH_COUNT * 4), 4);
  const directions = new THREE.InstancedBufferAttribute(new Float32Array(FISH_COUNT * 4), 4);
  places.setUsage(THREE.DynamicDrawUsage);
  directions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aPlace', places);
  geometry.setAttribute('aDirection', directions);
  geometry.instanceCount = FISH_COUNT;

  const uniforms = {
    uBack: { value: new THREE.Color() },
    uSide: { value: new THREE.Color() },
    uBelly: { value: new THREE.Color() },
    uStripe: { value: new THREE.Color() },
    uDepths: { value: new THREE.Color() },
    uSurface: { value: new THREE.Color() },
    uHazeRange: { value: new THREE.Vector2(10, 40) },
    uBrightness: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: `
      // Position and size, then direction and the beat of the tail.
      attribute vec4 aPlace;
      attribute vec4 aDirection;
      varying vec2 vBody;
      varying vec3 vWorld;
      varying float vDistance;
      varying float vHeight;

      void main() {
        vBody = position.xy;
        vec3 body = position;
        // The tail swings most, and the head hardly at all.
        float back = 0.5 - body.x;
        body.z += sin(aDirection.w - back * 4.2) * 0.13 * back * back;

        vec3 ahead = aDirection.xyz;
        vec3 aside = normalize(vec3(-ahead.z, 0.0, ahead.x));
        vec3 above = cross(aside, ahead);
        vWorld = aPlace.xyz + (ahead * body.x + above * body.y + aside * body.z) * aPlace.w;
        vec4 seen = viewMatrix * vec4(vWorld, 1.0);
        vDistance = -seen.z;
        gl_Position = projectionMatrix * seen;
        vHeight = gl_Position.y / gl_Position.w * 0.5 + 0.5;
      }
    `,
    fragmentShader: `
      varying vec2 vBody;
      varying vec3 vWorld;
      varying float vDistance;
      varying float vHeight;
      uniform vec3 uBack;
      uniform vec3 uSide;
      uniform vec3 uBelly;
      uniform vec3 uStripe;
      uniform vec3 uDepths;
      uniform vec3 uSurface;
      uniform vec2 uHazeRange;
      uniform float uBrightness;

      void main() {
        vec3 color = mix(uBelly, uSide, smoothstep(-0.09, -0.01, vBody.y));
        color = mix(color, uStripe, 0.7 * (1.0 - smoothstep(0.012, 0.035, abs(vBody.y - 0.025))));
        color = mix(color, uBack, smoothstep(0.035, 0.085, vBody.y));
        // Fins let the water shine through.
        float fin = max(smoothstep(-0.3, -0.36, vBody.x), smoothstep(0.12, 0.14, abs(vBody.y)));
        color = mix(color, uSide * 0.85, fin * 0.6);

        // Lit from above. A side that turns up toward the light shines softly.
        vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        color *= 1.04 + 0.26 * normal.y * sign(normal.z);

        float eye = length((vBody - vec2(0.385, 0.018)) * vec2(1.0, 1.0));
        color *= mix(0.25, 1.0, smoothstep(0.014, 0.024, eye));

        float haze = clamp((vDistance - uHazeRange.x) / (uHazeRange.y - uHazeRange.x), 0.0, 1.0);
        // The same water as behind them, which is brighter near the surface.
        vec3 water = mix(uDepths, uSurface, smoothstep(0.05, 0.9, vHeight));
        gl_FragColor = vec4(mix(color * uBrightness, water, haze), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'aquarium-fish-school';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  const random = createRandom(29);
  const schools = SCHOOLS.map((school) => {
    const water = getSchoolWater(camera, school.minZ, school.maxZ);
    return {
      ...school,
      path: createSchoolPath(water, Math.random, school.from),
      fish: Array.from({ length: school.count }, () => {
        // More fish in the middle than at the edge.
        const angle = random() * Math.PI * 2;
        const reach = Math.pow(random(), 0.6) * school.spread;
        const along = (random() + random() + random()) / 3;
        // Slimmer toward the front and the end.
        const slim = 0.35 + 0.65 * Math.sin(Math.PI * along);
        return {
          lag: 0.4 + along * school.seconds,
          up: Math.sin(angle) * reach * slim * 0.75,
          aside: Math.cos(angle) * reach * slim,
          size: school.size * random.between(0.8, 1.15),
          phase: random() * Math.PI * 2,
          pace: random.between(0.85, 1.15),
        };
      }),
    };
  });

  let order: { school: number; fish: number }[] = [];
  // Mixed, so that half of them is half of each school.
  schools.forEach((school, index) =>
    school.fish.forEach((_, fish) => order.push({ school: index, fish })),
  );
  order = order.sort((a, b) => a.fish / schools[a.school].count - b.fish / schools[b.school].count);

  const here: SchoolPoint = { x: 0, y: 0, z: 0 };
  const ahead: SchoolPoint = { x: 0, y: 0, z: 0 };
  let clock = 0;

  return {
    setWater(options: {
      background: AquariumBackground;
      depths: THREE.Color;
      surface: THREE.Color;
      hazeRange: { near: number; far: number };
      brightness: number;
    }) {
      const colors = SCHOOL_COLORS[options.background];
      uniforms.uBack.value.copy(displayColor(colors.back));
      uniforms.uSide.value.copy(displayColor(colors.side));
      uniforms.uBelly.value.copy(displayColor(colors.belly));
      uniforms.uStripe.value.copy(displayColor(colors.stripe));
      uniforms.uDepths.value.copy(options.depths);
      uniforms.uSurface.value.copy(options.surface);
      uniforms.uHazeRange.value.set(options.hazeRange.near, options.hazeRange.far);
      uniforms.uBrightness.value = options.brightness;
    },

    setQuality(quality: GraphicsQuality) {
      geometry.instanceCount =
        quality === 'high' ? FISH_COUNT : Math.round(FISH_COUNT * LOW_QUALITY_SHARE);
    },

    resize(camera: THREE.PerspectiveCamera) {
      for (const { path, minZ, maxZ } of schools) path.setWater(getSchoolWater(camera, minZ, maxZ));
    },

    describe: () => schools.map(({ path }) => path.describe()),
    follow(told: readonly number[][]) {
      schools.forEach(({ path }, index) => told[index] && path.follow(told[index]));
    },

    /** calm runs from 0 by day to 1 in the evening, when they swim slower. */
    update(deltaTime: number, calm: number) {
      const time = deltaTime * (1 - 0.4 * calm);
      clock += time;
      for (const { path } of schools) path.update(time);

      for (let index = 0; index < geometry.instanceCount; index += 1) {
        const { school, fish } = order[index];
        const { path, fish: members } = schools[school];
        const { lag, up, aside, size, phase, pace } = members[fish];

        // Each one drifts a little inside the school.
        const drift = 0.16 * Math.sin(clock * 0.5 * pace + phase);
        path.at(lag + drift, here);
        path.at(lag + drift - 0.3, ahead);
        let dx = ahead.x - here.x;
        let dy = ahead.y - here.y;
        let dz = ahead.z - here.z;
        const flat = Math.hypot(dx, dz) || 1;
        const sideX = -dz / flat;
        const sideZ = dx / flat;
        const wander = aside + 0.14 * Math.sin(clock * 0.7 * pace + phase * 2);
        places.setXYZW(
          index,
          here.x + sideX * wander,
          here.y + up + 0.1 * Math.sin(clock * 0.8 * pace + phase * 3),
          here.z + sideZ * wander,
          size,
        );

        // They look where they swim, not all at exactly the same angle.
        const glance = 0.1 * Math.cos(clock * 0.7 * pace + phase * 2);
        dx += sideX * glance * flat;
        dz += sideZ * glance * flat;
        dy += 0.08 * flat * Math.cos(clock * 0.8 * pace + phase * 3);
        const length = Math.hypot(dx, dy, dz) || 1;
        directions.setXYZW(
          index,
          dx / length,
          dy / length,
          dz / length,
          (clock * 9 * pace + phase * 5) % (Math.PI * 2),
        );
      }
      places.needsUpdate = true;
      directions.needsUpdate = true;
    },

    destroy() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
