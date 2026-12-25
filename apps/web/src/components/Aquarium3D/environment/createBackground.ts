import * as THREE from 'three';
import { drawSmall } from './smallPicture';
import { FAR_GROUND_GLSL } from './farGround';
import type { AquariumEnvironmentPreset } from './presets';

// This shader writes display colors directly, so read the preset hex values
// as they are. The default conversion to linear made the water almost black.
const FAR_SIDES = { hills: 0, kelp: 1, ice: 2 };
const farSideOf = (preset: AquariumEnvironmentPreset) => FAR_SIDES[preset.farSide ?? 'hills'];

/** How far the water in the distance is from the color of the depths to that of the surface. */
const HAZE_MIX = 0.42;

const displayColor = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export function createBackground(
  scene: THREE.Scene,
  preset: AquariumEnvironmentPreset,
  /** Set on a TV, to draw the water with less work. */
  tvRenderer?: THREE.WebGLRenderer,
) {
  const uniforms = {
    topColor: { value: displayColor(preset.background.top) },
    bottomColor: { value: displayColor(preset.background.bottom) },
    uBrightness: { value: 1 },
    uAspect: { value: 16 / 9 },
    uTime: { value: 0 },
    uFarSide: { value: farSideOf(preset) },
    uGround: { value: new THREE.Color() },
    uGroundLight: { value: 1 },
  };

  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform float uBrightness;
      uniform float uAspect;
      uniform float uTime;
      uniform float uFarSide;

      uniform vec3 uGround;
      uniform float uGroundLight;

      ${FAR_GROUND_GLSL}

      // A row of far kelp. Stems stand in loose groups and lean together in the swell.
      float kelpRow(float x, float y, float spacing, float seed, float blur) {
        x += y * 0.06 * sin(uTime * 0.32 + x * 1.3 + seed)
          + 0.010 * sin(y * 8.0 + seed + uTime * 0.45);
        float cell = floor(x / spacing);
        float chance = fract(sin(cell * 91.7 + seed) * 437.58);
        if (chance < 0.34) return 0.0;

        float off = (fract(x / spacing) - 0.5) * spacing + (chance - 0.67) * spacing * 0.6;
        float stem = 1.0 - smoothstep(0.0, blur, abs(off) - 0.0008);

        // Leaves on both sides, in uneven steps, at uneven angles and lengths.
        float gap = spacing * 0.42;
        float side = off > 0.0 ? 0.5 : 0.0;
        float level = y / gap + side + chance * 7.0
          + 0.34 * sin(y * 31.0 + cell * 2.7 + side * 5.0) + 0.14 * sin(y * 67.0 + cell);
        float slant = 0.65 + 0.4 * sin(y * 19.0 + cell * 3.0 + side * 9.0);
        float turn = level - abs(off) / gap * slant;
        float odd = fract(sin((floor(turn) + side) * 57.3 + cell * 13.1 + seed) * 291.3);
        float reach = spacing * (0.10 + 0.30 * odd);
        float out_ = abs(off) / reach;
        float across = abs(fract(turn) - 0.5);
        float width = 0.33 * sqrt(out_) * max(0.0, 1.0 - out_);
        float leaf = 1.0 - smoothstep(0.0, blur / gap, across - width);
        return max(stem * 0.8, leaf * (1.0 - smoothstep(0.8, 1.0, out_)));
      }

      void main() {
        float x = (vUv.x - 0.5) * uAspect;
        vec3 color = mix(bottomColor, topColor, smoothstep(0.05, 1.0, vUv.y));

        // Daylight enters from above and spreads through the water.
        float swell = 0.02 * sin(uTime * 0.17);
        float glow = exp(-(pow((x + swell) / 0.95, 2.0) + pow((1.08 - vUv.y) / 0.62, 2.0)));
        // Adding only what is left up to white keeps bright themes from burning out.
        color += (topColor * 0.55 + vec3(0.02, 0.10, 0.12)) * glow * (1.0 - color) * 1.15;

        // The floor goes on behind the tank: two banks of the same sand, paler and
        // softer with every step, until only water is left.
        vec3 haze = mix(bottomColor, topColor, ${HAZE_MIX.toFixed(2)});
        vec3 sand = uGround * vec3(0.62, 0.86, 0.95) * uGroundLight;
        float far = farBank(x);
        float near = nearBank(x);
        // Each bank catches the light along its top and sinks into shade below.
        float farTop = exp(-max(far - vUv.y, 0.0) * 22.0);
        color = mix(color, mix(haze * 0.86, sand, 0.12 + 0.20 * farTop),
          0.75 * (1.0 - smoothstep(far - 0.010, far + 0.010, vUv.y)));
        float nearTop = exp(-max(near - vUv.y, 0.0) * 16.0);
        float hollows = 0.5 + 0.5 * sin(x * 9.0 + (near - vUv.y) * 60.0 + 2.0 * sin(x * 3.1));
        color = mix(color, mix(haze * 0.72, sand, 0.12 + (0.30 + 0.07 * hollows) * nearTop),
          0.92 * (1.0 - smoothstep(near - 0.005, near + 0.005, vUv.y)));

        if (uFarSide > 0.5 && uFarSide < 1.5) {
          float back = kelpRow(x, vUv.y, 0.058, 2.0, 0.014);
          color = mix(color, haze * 0.92, 0.22 * back);
          float front = kelpRow(x + 0.4, vUv.y, 0.105, 9.0, 0.010);
          color = mix(color, haze * 0.62, 0.26 * front * (1.0 - 0.45 * vUv.y));
        } else if (uFarSide > 1.5) {
          // Keels of thick ice hang below the surface, paler than the water.
          float depth = 1.0 - vUv.y;
          float farKeel = 0.20 + 0.06 * ridge(x * 1.5, 3.1) + 0.02 * abs(sin(x * 17.0));
          float nearKeel = 0.13 + 0.09 * ridge(x * 1.1, 8.3) + 0.025 * abs(sin(x * 11.0 + 1.0));
          vec3 ice = mix(topColor, vec3(0.86, 0.96, 1.0), 0.5);
          color = mix(color, ice * 0.82, 0.30 * (1.0 - smoothstep(farKeel - 0.05, farKeel, depth)));
          color = mix(color, ice, 0.42 * (1.0 - smoothstep(nearKeel - 0.06, nearKeel, depth)));
        }

        // Slightly darker corners keep attention on the fish.
        float edge = length(vec2(x / max(uAspect, 1.0), vUv.y - 0.55) * vec2(1.7, 1.1));
        color *= 1.0 - 0.28 * smoothstep(0.45, 1.05, edge);

        // Fine noise hides banding in the long gradient.
        float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(color * uBrightness + (dither - 0.5) / 255.0, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10000;
  scene.add(mesh);
  const small = tvRenderer && drawSmall(tvRenderer, mesh);

  return {
    setPreset(nextPreset: AquariumEnvironmentPreset) {
      uniforms.topColor.value.copy(displayColor(nextPreset.background.top));
      uniforms.bottomColor.value.copy(displayColor(nextPreset.background.bottom));
      uniforms.uFarSide.value = farSideOf(nextPreset);
    },
    setBrightness(brightness: number) {
      uniforms.uBrightness.value = Math.max(0, brightness);
    },
    /** The sand of the far banks, in the same colors and light as the floor in front. */
    setGround(color: THREE.Color, light: number) {
      uniforms.uGround.value.copy(color);
      uniforms.uGroundLight.value = light;
    },
    /** The water that hides what is far away. 0 is the depths and 1 the surface. */
    getWaterColor(target: THREE.Color, height = HAZE_MIX) {
      return target
        .copy(uniforms.bottomColor.value)
        .lerp(uniforms.topColor.value, height)
        .multiplyScalar(uniforms.uBrightness.value);
    },
    /** Water color where the sand disappears into the distance. */
    getHazeColor(target: THREE.Color) {
      return target
        .copy(uniforms.bottomColor.value)
        .lerp(uniforms.topColor.value, 0.35)
        .multiplyScalar(uniforms.uBrightness.value * 0.75);
    },
    update(elapsed: number) {
      uniforms.uTime.value = elapsed;
      small?.update();
    },
    resize(camera: THREE.PerspectiveCamera) {
      uniforms.uAspect.value = camera.aspect;
    },
    destroy() {
      scene.remove(mesh);
      small?.destroy();
      geometry.dispose();
      material.dispose();
    },
  };
}
