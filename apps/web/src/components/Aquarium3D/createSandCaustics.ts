import * as THREE from 'three';
import type { AquariumSubstrate } from '../../features/aquarium-customization/types';
import type { GraphicsQuality } from './createGraphicsQualityController';
import { CAUSTICS_GLSL } from './environment/causticsGlsl';
import { getSeabedHeight } from './environment/seabedGeometry';

const MAX_SHADOWS = 40;

/** Share of the screen, from the bottom, that the highest dune stays below. */
const FLOOR_HEIGHT = 0.2;
/** Leaves room above white for the brightest grains in a kept picture. */
const KEPT_BRIGHTNESS = 0.75;

/** Written for the screen as they are. The far side of the tank uses them too. */
export const SUBSTRATE_COLORS: Record<AquariumSubstrate, THREE.Color> = {
  sand: new THREE.Color(0.86, 0.7, 0.47),
  'white-sand': new THREE.Color(0.9, 0.88, 0.79),
  pebbles: new THREE.Color(0.55, 0.54, 0.5),
  'dark-gravel': new THREE.Color(0.23, 0.26, 0.33),
};

export type SandShadow = {
  /** Horizontal screen position, 0 to 1. */
  x: number;
  /** 0 at the far edge of the sand, 1 at the front glass. */
  depth: number;
  /** Half width as a share of the screen width. */
  size: number;
  strength: number;
};

/** Draws the floor once, and again only when it changes or the screen gets another size. */
function createKeptFloor(
  renderer: THREE.WebGLRenderer,
  geometry: THREE.BufferGeometry,
  floor: THREE.ShaderMaterial,
) {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    uniforms: { ...floor.uniforms, uKept: { value: null } },
    defines: { KEEP: '' },
    vertexShader: floor.vertexShader,
    fragmentShader: floor.fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.Camera();
  const size = new THREE.Vector2();
  let changed = true;

  return {
    texture: target.texture,
    change() {
      changed = true;
    },
    update() {
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, size.x);
      const height = Math.max(1, Math.round(size.y * FLOOR_HEIGHT));
      if (!changed && target.width === width && target.height === height) return;
      changed = false;
      target.setSize(width, height);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
    destroy() {
      target.dispose();
      material.dispose();
    },
  };
}

/**
 * The seabed, drawn in screen space behind the fish.
 *
 * Texture coordinates are projected so grain, ripples and stones shrink towards
 * the crest. The outline must match getSeabedHeight(), which places decorations.
 */
export function createSandCaustics(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  /** Set on a TV, to draw the grain and the stones once and only the light in every frame. */
  tvRenderer?: THREE.WebGLRenderer,
) {
  const substrateIds: Record<AquariumSubstrate, number> = {
    sand: 0,
    'white-sand': 1,
    pebbles: 2,
    'dark-gravel': 3,
  };

  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: camera.aspect },
    uSubstrate: { value: substrateIds.sand },
    uBase: { value: SUBSTRATE_COLORS.sand.clone() },
    uHaze: { value: new THREE.Color(0x0a3050) },
    uBrightness: { value: 1 },
    uCaustics: { value: 0.5 },
    uFine: { value: 1 },
    uKept: { value: null as THREE.Texture | null },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    defines: tvRenderer ? { SHOW_KEPT: '' } : {},

    vertexShader: `
      varying vec2 vUv;

      void main() {
        vUv = vec2(uv.x, uv.y * ${FLOOR_HEIGHT.toFixed(2)});
        #ifdef KEEP
          gl_Position = vec4(position.xy, 0.5, 1.0);
        #else
          gl_Position = vec4(position.x, vUv.y * 2.0 - 1.0, 0.5, 1.0);
        #endif
      }
    `,

    fragmentShader: `
      precision highp float;

      varying vec2 vUv;

      uniform float uTime;
      uniform float uAspect;
      uniform float uSubstrate;
      uniform vec3 uBase;
      uniform vec3 uHaze;
      uniform float uBrightness;
      uniform float uCaustics;
      uniform float uFine;
      #ifdef SHOW_KEPT
        uniform sampler2D uKept;
      #endif

      ${CAUSTICS_GLSL}

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);

        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      // Keep in step with getSeabedHeight().
      float duneHeight(float x) {
        return 0.155
          + 0.018 * sin(x * 8.0 + 0.3)
          + 0.014 * sin(x * 15.0 - 0.8)
          + 0.009 * sin(x * 24.0 + 1.4);
      }

      vec3 stoneColor(float variation) {
        if (uSubstrate < 1.5) {
          return variation < 0.5
            ? mix(vec3(0.90, 0.80, 0.68), vec3(0.80, 0.58, 0.48), variation * 2.0)
            : mix(vec3(0.62, 0.58, 0.55), vec3(0.95, 0.92, 0.86), variation * 2.0 - 1.0);
        }
        if (uSubstrate < 2.5) return mix(vec3(0.40, 0.41, 0.42), vec3(0.80, 0.74, 0.64), variation);
        return mix(vec3(0.17, 0.20, 0.28), vec3(0.44, 0.45, 0.55), variation);
      }

      // Rounded stones, lit from above, with a contact shadow. One per cell at most.
      vec3 addStones(vec2 ground, vec3 color, float chance, float visibility) {
        vec2 cell = floor(ground);
        if (hash21(cell + 4.0) > chance) return color;

        vec2 offset = (vec2(hash21(cell + 12.0), hash21(cell + 31.0)) - 0.5) * 0.4;
        float size = mix(0.16, 0.36, hash21(cell + 19.0));
        vec2 delta = (fract(ground) - 0.5 - offset) / vec2(1.0, 0.8);
        float distanceToStone = length(delta);
        float blur = clamp(fwidth(ground.y) * 1.2, 0.02, 0.3);

        float contact = 1.0 - smoothstep(size * 0.7, size * 1.5, length(delta + vec2(0.02, 0.10)));
        color *= 1.0 - 0.30 * contact * visibility;

        float stone = 1.0 - smoothstep(size - blur, size + blur, distanceToStone);
        float light = 0.84 + delta.y / size * 0.24 - pow(distanceToStone / size, 3.0) * 0.12;
        return mix(color, stoneColor(hash21(cell + 48.0)) * light, stone * visibility);
      }

      void main() {
        float crest = duneHeight(vUv.x);
        float edge = max(fwidth(vUv.y) * 1.5, 0.0015);
        float mask = 1.0 - smoothstep(crest - edge, crest + edge, vUv.y);
        #ifndef KEEP
          if (mask <= 0.0) discard;
        #endif

        // 0 at the far crest, 1 at the front glass.
        float near = clamp((crest - vUv.y) / crest, 0.0, 1.0);
        float away = 1.0 / (near + 0.22);
        vec2 ground = vec2((vUv.x - 0.5) * uAspect * away, away) * vec2(8.0, 3.0);
        float detail = smoothstep(0.02, 0.45, near);

        vec3 base = uBase;
        vec3 color = base;

        #ifdef SHOW_KEPT
        color = texture2D(uKept, vec2(vUv.x, vUv.y / ${FLOOR_HEIGHT.toFixed(2)})).rgb / ${KEPT_BRIGHTNESS.toFixed(2)};
        #else

        // Soft hollows and rises.
        float rolling = noise2(ground * vec2(0.14, 0.9) + 3.0);
        color *= 0.86 + 0.26 * rolling;

        // Wind-like ripples shaped by the current.
        float bend = noise2(ground * vec2(0.34, 0.6)) * 5.0;
        float ripple = sin(ground.y * 6.8 + bend + ground.x * 0.22);
        float rippleStrength = uSubstrate < 1.5 ? 0.075 : 0.03;
        color *= 1.0 + ripple * rippleStrength * detail;

        // Grain, stronger close to the glass.
        float grain = noise2(ground * 18.0) - 0.5;
        if (uFine > 0.5) grain += (noise2(ground * 41.0) - 0.5) * 0.7;
        color *= 1.0 + grain * (uSubstrate < 1.5 ? 0.16 : 0.30) * detail;

        if (uSubstrate > 1.5) {
          color = addStones(ground * 2.4, color, 0.92, 0.85 * detail);
          color = addStones(ground * 1.5 + 7.3, color, 0.45, detail);
        } else {
          color = addStones(ground * 2.6, color, 0.05, 0.8 * detail);
          color = addStones(ground * 1.5 + 5.1, color, 0.035, 0.9 * detail);
        }

        #endif

        #ifdef KEEP
          gl_FragColor = vec4(color * ${KEPT_BRIGHTNESS.toFixed(2)}, 1.0);
          return;
        #endif

        // Sunlight net moving over the floor.
        float net = causticNet(ground * vec2(0.42, 1.1), uTime * 0.8);
        color += base * vec3(0.92, 1.05, 1.02) * net * uCaustics * (0.25 + 0.75 * detail);

        // Water takes the warm tones first, then hides the far edge.
        color *= mix(vec3(0.62, 0.84, 0.95), vec3(0.93, 0.98, 0.97), near) * uBrightness;
        color = mix(uHaze, color, smoothstep(-0.3, 0.55, near));

        gl_FragColor = vec4(color, mask);
      }
    `,

    // Render in the opaque pass before fish,
    // while blending the curved 2D edge.
    transparent: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,

    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const geometry = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, material);

  // Background is -10000; floor is -9999.
  // Normal fish geometry renders afterward.
  mesh.renderOrder = -9999;
  mesh.frustumCulled = false;

  scene.add(mesh);

  // The floor without its moving light, as sharp as the screen.
  const kept = tvRenderer && createKeptFloor(tvRenderer, geometry, material);
  if (kept) uniforms.uKept.value = kept.texture;

  /*
   * Fish shadows: one instanced draw call of soft ellipses lying on the sand.
   */
  const shadowGeometry = new THREE.InstancedBufferGeometry();
  shadowGeometry.index = geometry.index;
  shadowGeometry.setAttribute('position', geometry.getAttribute('position'));
  const shadowData = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHADOWS * 4), 4);
  shadowData.setUsage(THREE.DynamicDrawUsage);
  shadowGeometry.setAttribute('aShadow', shadowData);
  shadowGeometry.instanceCount = 0;

  const shadowMaterial = new THREE.ShaderMaterial({
    uniforms: { uAspect: uniforms.uAspect },
    vertexShader: `
      attribute vec4 aShadow;
      uniform float uAspect;
      varying vec2 vPoint;
      varying float vStrength;

      void main() {
        vPoint = position.xy;
        vStrength = aShadow.w;
        vec2 center = aShadow.xy * 2.0 - 1.0;
        vec2 extent = vec2(aShadow.z, aShadow.z * uAspect * 0.26) * 2.0;
        gl_Position = vec4(center + position.xy * extent, 0.5, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vPoint;
      varying float vStrength;

      void main() {
        float falloff = 1.0 - smoothstep(0.0, 1.0, length(vPoint));
        gl_FragColor = vec4(0.02, 0.06, 0.12, falloff * falloff * vStrength);
      }
    `,
    transparent: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeometry, shadowMaterial);
  shadowMesh.renderOrder = -9998;
  shadowMesh.frustumCulled = false;
  scene.add(shadowMesh);

  return {
    setSubstrate(substrate: AquariumSubstrate) {
      uniforms.uSubstrate.value = substrateIds[substrate];
      uniforms.uBase.value.copy(SUBSTRATE_COLORS[substrate]);
      kept?.change();
    },

    setQuality(quality: GraphicsQuality) {
      // Fine grain is invisible at the low resolution, so do not pay for it.
      uniforms.uFine.value = quality === 'high' ? 1 : 0;
      kept?.change();
    },

    setLight(options: { haze: THREE.Color; brightness: number; caustics: number }) {
      uniforms.uHaze.value.copy(options.haze);
      uniforms.uBrightness.value = options.brightness;
      uniforms.uCaustics.value = options.caustics;
    },

    setShadows(shadows: readonly SandShadow[]) {
      const count = Math.min(shadows.length, MAX_SHADOWS);
      for (let index = 0; index < count; index += 1) {
        const { x, depth, size, strength } = shadows[index];
        shadowData.setXYZW(index, x, getSeabedHeight(x) * (1 - depth), size, strength);
      }
      shadowGeometry.instanceCount = count;
      shadowData.needsUpdate = true;
    },

    update(elapsed: number) {
      uniforms.uTime.value = elapsed;
      kept?.update();
    },

    resize(activeCamera: THREE.PerspectiveCamera) {
      uniforms.uAspect.value = activeCamera.aspect;
      kept?.change();
    },

    destroy() {
      scene.remove(mesh);
      scene.remove(shadowMesh);
      kept?.destroy();
      geometry.dispose();
      material.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
