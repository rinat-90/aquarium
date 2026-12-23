import * as THREE from 'three';
import type { AquariumEnvironmentPreset } from './presets';

// This shader writes display colors directly, so read the preset hex values
// as they are. The default conversion to linear made the water almost black.
const displayColor = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export function createBackground(scene: THREE.Scene, preset: AquariumEnvironmentPreset) {
  const uniforms = {
    topColor: { value: displayColor(preset.background.top) },
    bottomColor: { value: displayColor(preset.background.bottom) },
    uBrightness: { value: 1 },
    uAspect: { value: 16 / 9 },
    uTime: { value: 0 },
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

      // Far ridges: smooth hills with a little rocky detail.
      float ridge(float x, float seed) {
        return 0.50 * sin(x * 1.7 + seed)
          + 0.28 * sin(x * 3.9 + seed * 2.3)
          + 0.14 * sin(x * 8.3 + seed * 4.1)
          + 0.05 * sin(x * 21.0 + seed * 1.7);
      }

      void main() {
        float x = (vUv.x - 0.5) * uAspect;
        vec3 color = mix(bottomColor, topColor, smoothstep(0.05, 1.0, vUv.y));

        // Daylight enters from above and spreads through the water.
        float swell = 0.02 * sin(uTime * 0.17);
        float glow = exp(-(pow((x + swell) / 0.95, 2.0) + pow((1.08 - vUv.y) / 0.62, 2.0)));
        // Adding only what is left up to white keeps bright themes from burning out.
        color += (topColor * 0.55 + vec3(0.02, 0.10, 0.12)) * glow * (1.0 - color) * 1.15;

        // Two hazy ridges give the tank a far side.
        vec3 haze = mix(bottomColor, topColor, 0.42);
        float far = 0.31 + 0.045 * ridge(x * 1.2, 1.3);
        float near = 0.25 + 0.055 * ridge(x * 1.6, 4.7);
        color = mix(color, haze * 0.82, 0.45 * (1.0 - smoothstep(far - 0.012, far + 0.012, vUv.y)));
        color = mix(color, haze * 0.58, 0.55 * (1.0 - smoothstep(near - 0.007, near + 0.007, vUv.y)));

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

  return {
    setPreset(nextPreset: AquariumEnvironmentPreset) {
      uniforms.topColor.value.copy(displayColor(nextPreset.background.top));
      uniforms.bottomColor.value.copy(displayColor(nextPreset.background.bottom));
    },
    setBrightness(brightness: number) {
      uniforms.uBrightness.value = Math.max(0, brightness);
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
    },
    resize(camera: THREE.PerspectiveCamera) {
      uniforms.uAspect.value = camera.aspect;
    },
    destroy() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
