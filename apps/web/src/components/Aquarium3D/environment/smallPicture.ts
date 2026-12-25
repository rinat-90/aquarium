import * as THREE from 'three';

/** Soft light and water have no fine lines, so this many points are enough for a TV. */
const WIDTH = 480;
const HEIGHT = 270;

export type SmallPicture = {
  /** Draws the picture again. Call it before the scene is drawn. */
  update: () => void;
  destroy: () => void;
};

/**
 * Draws a layer that covers the screen into a small picture first, and shows that
 * instead. On a TV this takes a sixteenth of the work. The positions of the layer
 * must be places on the screen, from -1 to 1.
 */
export function drawSmall(
  renderer: THREE.WebGLRenderer,
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
): SmallPicture {
  const layer = mesh.material;
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { depthBuffer: false });
  // Some layers say how far away they are, so this camera must see that far.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 100);
  const scene = new THREE.Scene();
  const source = new THREE.Mesh(mesh.geometry, layer);
  source.frustumCulled = false;
  scene.add(source);

  const shown = new THREE.ShaderMaterial({
    uniforms: { ...layer.uniforms, uPicture: { value: target.texture } },
    vertexShader: layer.vertexShader.replace(
      'void main() {',
      `varying vec2 vPicture;
      void main() {
        vPicture = position.xy * 0.5 + 0.5;`,
    ),
    fragmentShader: `
      varying vec2 vPicture;
      uniform sampler2D uPicture;

      void main() {
        // Fine noise hides banding in the soft edges.
        float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 color = texture2D(uPicture, vPicture).rgb + (dither - 0.5) / 255.0;
        gl_FragColor = vec4(max(color, 0.0), 1.0);
      }
    `,
    transparent: layer.transparent,
    depthTest: layer.depthTest,
    depthWrite: layer.depthWrite,
    toneMapped: false,
    blending: layer.blending,
    blendSrc: layer.blendSrc,
    blendDst: layer.blendDst,
    blendSrcAlpha: layer.blendSrcAlpha,
    blendDstAlpha: layer.blendDstAlpha,
  });
  mesh.material = shown;

  return {
    update() {
      shown.depthTest = layer.depthTest;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    },
    destroy() {
      target.dispose();
      shown.dispose();
    },
  };
}
