import * as THREE from 'three';

// The colors are chosen by eye on the finished picture, so use them as written.
const displayColor = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

/**
 * Evening falls over everything in the tank at once: water, sand, corals, and
 * drawn fish, which no lamp reaches. It costs nothing by day.
 */
export function createEveningShade(scene: THREE.Scene) {
  const uniforms = {
    uHigh: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uAmount: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 vPoint;
      void main() {
        vPoint = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vPoint;
      uniform vec3 uHigh;
      uniform vec3 uLow;
      uniform float uAmount;

      void main() {
        // The last light comes from above the middle and does not reach the corners.
        float far = length(vec2(vPoint.x * 0.72, (0.75 - vPoint.y) * 0.62));
        vec3 shade = mix(uHigh, uLow, smoothstep(0.1, 1.25, far));
        float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(mix(vec3(1.0), shade, uAmount) + (dither - 0.5) / 96.0, 1.0);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    // Multiply the picture and leave the canvas opacity alone.
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  // Over the aquarium, under the rays and the surface.
  mesh.renderOrder = 9998;
  mesh.visible = false;
  scene.add(mesh);

  return {
    setLight(light: { high: string; low: string }) {
      uniforms.uHigh.value.copy(displayColor(light.high));
      uniforms.uLow.value.copy(displayColor(light.low));
    },
    setAmount(amount: number) {
      uniforms.uAmount.value = amount;
      mesh.visible = amount > 0;
    },
    destroy() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
