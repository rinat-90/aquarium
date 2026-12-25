import * as THREE from 'three';
import { drawSmall } from './environment/smallPicture';
import type { AquariumLighting } from '../../features/aquarium-customization/types';

export type WaterEffects = {
  setCamera: (camera: THREE.PerspectiveCamera) => void;

  resize: (camera: THREE.PerspectiveCamera) => void;

  update: (deltaTime: number, elapsed: number) => void;

  setQuality: (quality: WaterQuality) => void;

  setMood: (mood: AquariumLighting) => void;

  /** Covers the surface with drifting ice. */
  setFrozen: (frozen: boolean) => void;

  /** Shows the surface and the light only through the mouth of the cave. */
  setBehindCave: (behind: boolean) => void;

  /** From 0 by day to 1 in the evening, when the light turns to this color. */
  setEvening: (evening: number, color: THREE.Color) => void;

  destroy: () => void;
};

export type WaterQuality = 'low' | 'high';

/** Share of the screen, from the top, where the underside of the surface shows. */
const SURFACE_HEIGHT = 0.21;
/** Share of the screen, from the top, that sunlight reaches. */
const RAYS_HEIGHT = 0.9;

const MOODS: Record<AquariumLighting, { surface: number; rays: number }> = {
  sunny: { surface: 1, rays: 1 },
  soft: { surface: 0.72, rays: 0.62 },
  night: { surface: 0.2, rays: 0.07 },
};

/** What is left of the light in the evening. */
const EVENING = { surface: 0.6, rays: 0.5 };

/** A strip along the top of the screen, so the rest costs no GPU time. */
function createTopStrip(height: number) {
  const geometry = new THREE.PlaneGeometry(2, 2 * height);
  geometry.translate(0, 1 - height, 0);
  return geometry;
}

/** Behind a cave's walls, and in front of the reef outside. */
const LIGHT_DISTANCE = 22.5;

// Screen position with x centered and in units of screen height, and y measured
// down from the top. Both layers place the sun with it, so they agree.
const vertexShader = `
  varying vec2 vScreen;
  uniform float uAspect;

  void main() {
    vScreen = vec2(position.x * 0.5 * uAspect, 0.5 - position.y * 0.5);
    // How far away the light is. It matters only where something can cover it.
    vec4 away = projectionMatrix * vec4(0.0, 0.0, -${LIGHT_DISTANCE.toFixed(1)}, 1.0);
    gl_Position = vec4(position.xy, away.z / away.w, 1.0);
  }
`;

// Sunset gives the light one color, instead of filtering the blue of the day.
const EVENING_GLSL = `
  uniform vec3 uEveningColor;
  uniform float uEvening;

  vec3 atThisHour(vec3 color) {
    return mix(color, uEveningColor * dot(color, vec3(0.45, 0.75, 0.3)), uEvening);
  }
`;

const SUN_GLSL = `
  // Slightly left of the middle and above the screen, like the light on the fish.
  vec2 sunPosition() {
    return vec2(-0.13 * uAspect, -0.34);
  }
`;

// The surface seen from below. Waves tilt it, and each tilt bends a different
// piece of sky or sun toward the viewer. Nothing is drawn as a line.
const surfaceShader = `
  varying vec2 vScreen;
  uniform float uTime;
  uniform float uAspect;
  uniform float uStrength;
  ${EVENING_GLSL}
  ${SUN_GLSL}

  void addWave(inout vec2 slope, vec2 p, vec2 direction, float speed, float height) {
    // Earlier waves push later ones around, which breaks up any repeating pattern.
    float phase = dot(p + slope * 0.55, direction) + uTime * speed;
    slope += normalize(direction) * cos(phase) * height;
  }

  #ifdef FROZEN
    vec2 hash22(vec2 p) {
      return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
    }

    // Floes of sea ice: how far the nearest crack is, and a number for each floe.
    vec2 floes(vec2 p) {
      vec2 cell = floor(p);
      vec2 inside = fract(p);
      float nearest = 8.0;
      float second = 8.0;
      float id = 0.0;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 offset = vec2(float(x), float(y));
          vec2 random = hash22(cell + offset);
          float d = length(offset + 0.15 + random * 0.7 - inside);
          if (d < nearest) {
            second = nearest;
            nearest = d;
            id = random.x;
          } else if (d < second) {
            second = d;
          }
        }
      }
      return vec2(second - nearest, id);
    }
  #endif

  void main() {
    float toHorizon = clamp(1.0 - vScreen.y / ${SURFACE_HEIGHT.toFixed(2)}, 0.0, 1.0);
    // Perspective: far water is squeezed together near the horizon.
    float distanceAway = 1.0 / (toHorizon * 0.85 + 0.13);
    vec2 p = vec2(vScreen.x * distanceAway * 2.6, distanceAway * 2.3);

    vec2 slope = vec2(0.0);
    addWave(slope, p, vec2(0.9, 0.7), 0.62, 0.34);
    addWave(slope, p, vec2(-1.3, 1.1), 0.81, 0.30);
    addWave(slope, p, vec2(0.6, -2.3), 1.05, 0.24);
    addWave(slope, p, vec2(2.9, 1.4), 1.33, 0.18);
    #ifdef DETAILED
      addWave(slope, p, vec2(-2.6, 3.7), 1.72, 0.13);
      addWave(slope, p, vec2(5.3, -2.2), 2.15, 0.09);
      addWave(slope, p, vec2(-4.8, -6.1), 2.6, 0.06);
    #endif

    // Broad patches of bright sky between darker, reflecting water.
    float sky = smoothstep(-0.35, 0.75, slope.y + slope.x * 0.35);

    // The sun shows wherever a wave has just the tilt that bends it to the eye.
    vec2 sun = sunPosition();
    vec2 neededTilt = vec2((vScreen.x - sun.x) * 0.85, 0.30 - toHorizon * 0.25);
    float miss = length(slope - neededTilt);
    float shine = exp(-miss * miss * 5.0);
    float glint = exp(-miss * miss * 42.0);

    float nearSun = exp(-pow((vScreen.x - sun.x) / 0.62, 2.0));
    // Haze swallows the far water before the waves get too small to draw.
    float fade = smoothstep(0.0, 0.55, toHorizon);

    vec3 color = vec3(0.05, 0.42, 0.62) * (0.08 + 0.62 * sky)
      + vec3(0.30, 0.78, 0.88) * shine * (0.22 + 0.50 * nearSun)
      + vec3(1.0, 1.0, 0.94) * glint * (0.26 + 0.70 * nearSun);

    #ifdef FROZEN
      // The whole sheet drifts, and worn edges keep the floes from looking cut.
      vec2 sheet = p * vec2(0.42, 0.50) + vec2(uTime * 0.010, uTime * 0.004);
      sheet += 0.13 * sin(sheet.yx * 3.1) + 0.05 * sin(sheet.yx * 8.7 + 1.0);
      vec2 floe = floes(sheet);
      float ice = smoothstep(0.02, 0.13, floe.x);
      float thin = 1.0 - smoothstep(0.05, 0.42, floe.x);

      // Daylight seeps through. It is brighter where the ice is thin and near the sun,
      // and wavers as the water below moves.
      float cloudy = 0.5 + 0.25 * sin(sheet.x * 5.3 + sin(sheet.y * 6.1) * 1.6)
        + 0.25 * sin(sheet.y * 7.9 + sin(sheet.x * 4.7) * 1.9);
      float light = 0.34 + 0.20 * floe.y + 0.16 * cloudy + 0.22 * thin + 0.34 * nearSun;
      vec3 iceColor = mix(vec3(0.36, 0.64, 0.76), vec3(0.88, 0.97, 1.0), light) * light;
      color = mix(color * 0.85, iceColor * (0.92 + 0.14 * sky), ice);
    #endif

    gl_FragColor = vec4(atThisHour(color) * fade * uStrength, 1.0);
  }
`;

// Light shafts fan out from the sun. Their brightness is smooth noise over the
// angle, so shafts widen with depth, melt into each other and wander slowly.
const raysShader = `
  varying vec2 vScreen;
  uniform float uTime;
  uniform float uAspect;
  uniform float uStrength;
  ${EVENING_GLSL}
  ${SUN_GLSL}

  void main() {
    vec2 fromSun = vScreen - sunPosition();
    float angle = fromSun.x / fromSun.y;
    float t = uTime;

    float bend = 0.35 * sin(angle * 4.1 - t * 0.09) + 0.22 * sin(angle * 9.7 + t * 0.13);
    float broad = 0.5 + 0.5 * sin(angle * 7.3 + bend * 2.6 + t * 0.10);
    float middle = 0.5 + 0.5 * sin(angle * 15.7 - bend * 3.4 - t * 0.17);
    float fine = 0.5 + 0.5 * sin(angle * 33.0 + bend * 5.0 + t * 0.26);
    float shafts = broad * (0.45 + 0.55 * middle) * (0.72 + 0.28 * fine);
    shafts *= shafts;

    // Bright under the surface, gone before the floor, and soft at the sides.
    float reach = 1.0 - smoothstep(0.02, ${RAYS_HEIGHT.toFixed(2)}, vScreen.y);
    float spread = exp(-angle * angle * 1.5);
    float enter = smoothstep(0.0, 0.16, vScreen.y);
    float light = (shafts * 0.58 + 0.045) * reach * reach * spread * (0.35 + 0.65 * enter);

    // Fine noise hides banding in the soft edges.
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 color = mix(vec3(0.22, 0.70, 0.86), vec3(0.80, 1.0, 0.96), clamp(light * 3.0, 0.0, 1.0));
    gl_FragColor = vec4(max(atThisHour(color) * light * uStrength + (dither - 0.5) / 255.0, 0.0), 1.0);
  }
`;

export function createWaterEffects(
  scene: THREE.Scene,
  quality: WaterQuality = 'high',
  /** Set on a TV, to draw the light shafts with less work. */
  tvRenderer?: THREE.WebGLRenderer,
): WaterEffects {
  // Both layers share the clock and the shape of the screen.
  const uTime = { value: 0 };
  const uAspect = { value: 1 };
  const uEvening = { value: 0 };
  const uEveningColor = { value: new THREE.Color() };

  const createLayer = (fragmentShader: string, height: number, renderOrder: number) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime, uAspect, uEvening, uEveningColor, uStrength: { value: 1 } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      // Add light and leave the canvas opacity alone.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      // Bright water takes up less extra light, so nothing burns out to white.
      blendDst: THREE.OneMinusSrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const mesh = new THREE.Mesh(createTopStrip(height), material);
    // The vertex shader ignores the camera.
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    scene.add(mesh);
    return { mesh, material };
  };

  // Light shafts go over the aquarium, and the surface goes over the shafts.
  const rays = createLayer(raysShader, RAYS_HEIGHT, 9999);
  const surface = createLayer(surfaceShader, SURFACE_HEIGHT, 10000);
  const smallRays = tvRenderer && drawSmall(tvRenderer, rays.mesh);

  const setQuality = (nextQuality: WaterQuality) => {
    const detailed = nextQuality === 'high';
    if ('DETAILED' in surface.material.defines === detailed) return;

    if (detailed) surface.material.defines.DETAILED = '';
    else delete surface.material.defines.DETAILED;
    surface.material.needsUpdate = true;
  };

  surface.material.defines = {};
  setQuality(quality);

  const setFrozen = (frozen: boolean) => {
    if ('FROZEN' in surface.material.defines === frozen) return;
    if (frozen) surface.material.defines.FROZEN = '';
    else delete surface.material.defines.FROZEN;
    surface.material.needsUpdate = true;
  };

  const resize = (camera: THREE.PerspectiveCamera) => {
    uAspect.value = camera.aspect;
  };

  const setBehindCave = (behind: boolean) => {
    surface.material.depthTest = behind;
    rays.material.depthTest = behind;
  };

  let mood: AquariumLighting = 'soft';
  const applyStrength = () => {
    const left = (share: number) => 1 - uEvening.value * (1 - share);
    surface.material.uniforms.uStrength.value = MOODS[mood].surface * left(EVENING.surface);
    rays.material.uniforms.uStrength.value = MOODS[mood].rays * left(EVENING.rays);
  };

  return {
    setCamera: resize,
    resize,
    setQuality,
    setFrozen,
    setBehindCave,

    setMood(nextMood) {
      mood = nextMood;
      applyStrength();
    },

    setEvening(evening, color) {
      uEvening.value = evening;
      uEveningColor.value.copy(color);
      applyStrength();
    },

    update(_deltaTime, elapsed) {
      uTime.value = elapsed;
      smallRays?.update();
    },

    destroy() {
      smallRays?.destroy();
      for (const { mesh, material } of [surface, rays]) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        material.dispose();
      }
    },
  };
}
