import * as THREE from 'three';
import type { RestingPlaces } from '@aquarium/aquarium-engine';
import { rounded } from '@aquarium/aquarium-engine/following';

import type { AquariumCustomization } from '../../../features/aquarium-customization/types';

import type { GraphicsQuality } from '../createGraphicsQualityController';
import type { UnderwaterEffects } from '../createUnderwaterEffects';
import type { createWaterEffects } from '../createWaterEffects';
import { SUBSTRATE_COLORS, type createSandCaustics } from '../createSandCaustics';

import { getEveningLight } from '../../../features/ambience/themeAmbience';
import { createBackground } from './createBackground';
import { createCave } from './createCave';
import { createDistantLife } from './createDistantLife';
import { createFarScenery } from './createFarScenery';
import { createFishSchool } from './createFishSchool';
import { createEveningShade } from './createEveningShade';
import {
  setUnderwaterLightEnabled,
  setUnderwaterLightStrength,
  underwaterUniforms,
  updateUnderwaterLight,
} from './underwaterLight';
import { ENVIRONMENT_PRESETS, LIGHTING_PRESETS } from './presets';
import {
  getAquariumThemeScenery,
  type ThemeSceneryInstance,
} from '../../../features/aquarium-customization/themeRegistry';
import {
  depthToZ,
  fitPlace,
  MIDDLE_DEPTH,
  type DecorationPlace,
} from '../../../features/aquarium-customization/decorationPlace';
import { DECORATION_REGISTRY } from '../../../features/aquarium-customization/decorationRegistry';
import { createAquariumDecorations } from '../decorations/createAquariumDecorations';
import { createReefLayer, type ReefInstance } from '../reef/createReefLayer';

import type { MoverContext } from '../reef/movers';
import { isReefAssetId } from '../../../features/aquarium-customization/reefAssets';
import { findRestingPlaces } from './restingPlaces';
import { getSeabedScreenY } from './seabedGeometry';

type WaterEffects = ReturnType<typeof createWaterEffects>;
type SandCaustics = ReturnType<typeof createSandCaustics>;

type Lighting = {
  hemisphere: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  sunlight: THREE.DirectionalLight;
  frontFill: THREE.DirectionalLight;
};

/** What moves by itself besides the fish: the schools far away, the chests and the crabs. */
export type SceneryMovement = {
  schools: number[][];
  movers: Record<string, number[]>;
};

export type AquariumEnvironmentController = {
  setAppearance(appearance: AquariumCustomization): void;
  /** Evening falls slowly, unless it is evening already when the aquarium opens. */
  setEvening(evening: boolean, atOnce: boolean): void;
  /** From 0 by day to 1 in the evening. */
  getEvening(): number;
  update(deltaTime: number, elapsed: number): void;
  setQuality(quality: GraphicsQuality): void;
  resize(camera: THREE.PerspectiveCamera): void;

  getDecorationAtPoint(raycaster: THREE.Raycaster): string | null;
  /** Where a decoration stands now, also when it walked away by itself. */
  getDecorationPlace(id: string): DecorationPlace | null;
  moveDecoration(id: string, place: DecorationPlace): void;

  /** Changes when something on the sand was added, moved or taken away. */
  getLayoutVersion(): number;
  /** On a TV the scenery comes in one by one. */
  isBuilding(): boolean;
  /** Makes the next piece of scenery without waiting for a frame. */
  makeNext(): void;
  /** Where animals of this size can hide or lie down, as things stand now. */
  getRestingPlaces(size: number): RestingPlaces;

  /** What moves in the scenery now, for other screens that show this aquarium. */
  describeMovement(): SceneryMovement;
  /** Moves the scenery the way another screen does. */
  followMovement(movement: SceneryMovement): void;

  destroy(): void;
  setSelectedDecoration: (id: string | null) => void;
  setDraggingDecoration: (id: string | null) => void;
};

const MAX_DECORATIONS = 30;
/** From a sofa nobody sees the smallest triangles, and a TV takes seconds to make them. */
const TV_SCENERY_DETAIL = 0.45;

const EVENING_FALLS_SECONDS = 5;
/** What is left of the moving net of sunlight in the evening. */
const EVENING_CAUSTICS = 0.35;

/**
 * Water hides nothing at the front glass and everything this far from the
 * camera, which stands 12 in front of the middle of the tank. Fish at the very
 * back lose a quarter of their color, and what is behind the tank loses more.
 */
const HAZE_RANGE = { near: 9.5, far: 38 };

/**
 * Coordinates the aquarium environment and its 3D decorations.
 * Uses the existing Three.js scene and render loop.
 */
export function createAquariumEnvironment(options: {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  appearance: AquariumCustomization;
  lighting: Lighting;
  underwaterEffects: UnderwaterEffects;
  waterEffects: WaterEffects;
  sandCaustics: SandCaustics;
  /** Set on a TV, to draw the water and the scenery with less work. */
  tvRenderer?: THREE.WebGLRenderer;
}): AquariumEnvironmentController {
  const { scene, lighting, underwaterEffects, waterEffects, sandCaustics, tvRenderer } = options;

  const background = createBackground(
    scene,
    ENVIRONMENT_PRESETS[options.appearance.background],
    tvRenderer,
  );
  const fixedDetail = tvRenderer && TV_SCENERY_DETAIL;

  const decorations = createAquariumDecorations(scene, fixedDetail);
  // Non-interactive theme scenery: intentionally separate from kids' decorations.
  const themeScenery = createReefLayer(scene, 'aquarium-theme-scenery', fixedDetail);
  let previousThemeSignature = '';
  let layoutVersion = 0;

  // Behind the tank: a reef that fades into the water, schools of small fish, and
  // in some themes whales and other large animals.
  const farScenery = createFarScenery(scene);
  const fishSchool = createFishSchool(scene, options.camera);
  const distantLife = createDistantLife(scene);
  const cave = createCave(scene);

  background.resize(options.camera);
  const waterColor = new THREE.Color();
  const hazeColor = new THREE.Color();

  const eveningShade = createEveningShade(scene);
  const eveningColor = new THREE.Color();
  let eveningGoal = 0;
  /** Moves evenly towards the goal. What is seen eases in and out. */
  let eveningProgress = 0;
  const getEvening = () => THREE.MathUtils.smoothstep(eveningProgress, 0, 1);

  // One object for all frames, so none are left for the garbage collector.
  const moverContext: MoverContext = {
    deltaTime: 0,
    calm: 0,
    releaseBubble: underwaterEffects.releaseBubble,
  };

  let activeCamera = options.camera;
  let currentAppearance = options.appearance;

  // Avoid rebuilding meshes for unrelated appearance changes.
  let previousDecorationSignature = '';

  /**
   * Convert normalized decoration coordinates into
   * world-space positions based on the camera.
   */

  const getDecorationLayout = (instances: ThemeSceneryInstance[]): ReefInstance[] => {
    const camera = activeCamera;

    camera.updateMatrixWorld();

    const raycaster = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const ground = new THREE.Vector3();
    const screen = new THREE.Vector2();

    // A screen that was not updated yet skips objects it cannot draw.
    const known = instances.filter(({ assetId }) => isReefAssetId(assetId));

    return known.slice(0, MAX_DECORATIONS).map((instance) => {
      const homeX = THREE.MathUtils.clamp(instance.x, 0.02, 0.98);

      // From the far edge of the sand (depth 0) to the front glass (depth 1).
      const nearness = (instance.depth - MIDDLE_DEPTH) * 2;
      const z = depthToZ(instance.depth);

      // The base sits slightly in the sand rather than hovering above it.
      // Nearer objects stand lower on the screen, on the sand in front.
      const groundAt = (shift: number) => {
        const normalizedX = THREE.MathUtils.clamp(homeX + shift, 0.02, 0.98);
        const seabedY =
          getSeabedScreenY(normalizedX) + 0.012 + Math.max(0, nearness) * 0.085 + nearness * 0.006;

        raycaster.setFromCamera(screen.set(normalizedX * 2 - 1, 1 - seabedY * 2), camera);
        plane.constant = -z;
        raycaster.ray.intersectPlane(plane, ground);
        return { x: ground.x, y: ground.y };
      };

      return {
        id: instance.id,
        type: instance.assetId,
        ...groundAt(0),
        groundAt,
        z,
        scale: instance.scale,
        rotation: instance.rotation,
        color: instance.color ?? DECORATION_REGISTRY[instance.assetId].defaultColor,
      };
    });
  };

  /** Decorations placed by hand keep away from the sides and the glass. */
  const getUserDecorationLayout = (instances: ThemeSceneryInstance[]) =>
    getDecorationLayout(
      instances
        .filter(({ assetId }) => isReefAssetId(assetId))
        .map((instance) => ({ ...instance, ...fitPlace(instance) })),
    );

  const syncDecorations = (force = false) => {
    const instances = currentAppearance.decorationInstances ?? [];

    const signature = JSON.stringify({
      instances,
      aspect: activeCamera.aspect,
      fov: activeCamera.fov,
      position: activeCamera.position.toArray(),
    });

    if (!force && signature === previousDecorationSignature) {
      return;
    }

    previousDecorationSignature = signature;
    layoutVersion += 1;

    decorations.setDecorations(getUserDecorationLayout(instances));
  };

  const syncThemeScenery = (force = false) => {
    const instances = getAquariumThemeScenery(currentAppearance);
    const signature = JSON.stringify({
      instances,
      aspect: activeCamera.aspect,
      fov: activeCamera.fov,
      position: activeCamera.position.toArray(),
    });
    if (!force && signature === previousThemeSignature) return;
    previousThemeSignature = signature;
    layoutVersion += 1;
    themeScenery.setInstances(getDecorationLayout(instances));
  };

  /** The light that depends on the time of day. */
  const applyLight = () => {
    const mood = currentAppearance.lighting;
    const evening = getEvening();
    const light = getEveningLight(currentAppearance);

    eveningShade.setLight(light);
    eveningShade.setAmount(evening);
    waterEffects.setEvening(
      evening,
      eveningColor.setStyle(light.surface, THREE.LinearSRGBColorSpace),
    );
    underwaterUniforms.uGlow.value = 1 + (light.glow - 1) * evening;

    const causticStrength =
      (mood === 'sunny' ? 1 : mood === 'night' ? 0.12 : 0.62) *
      (1 - evening * (1 - EVENING_CAUSTICS));
    setUnderwaterLightStrength(causticStrength * 0.6);
    sandCaustics.setLight({
      haze: background.getHazeColor(hazeColor),
      brightness: mood === 'sunny' ? 1 : mood === 'night' ? 0.4 : 0.9,
      caustics: causticStrength * 0.55,
    });
  };

  const setAppearance = (appearance: AquariumCustomization) => {
    currentAppearance = appearance;

    const preset = ENVIRONMENT_PRESETS[appearance.background];

    background.setPreset(preset);

    const isIcy = preset.farSide === 'ice';
    waterEffects.setFrozen(isIcy);
    underwaterEffects.setSnow(isIcy);

    cave.show(Boolean(preset.inCave), activeCamera);
    waterEffects.setBehindCave(Boolean(preset.inCave));

    const mood = appearance.lighting;

    const moodBrightness = mood === 'sunny' ? 1.12 : mood === 'night' ? 0.45 : 1;

    background.setBrightness(moodBrightness);

    waterEffects.setMood(mood);

    applyLight();

    // Far things take the color of the water behind them. That color is meant for
    // the screen as it is, and three.js wants to know so.
    background.getWaterColor(waterColor);
    const { r, g, b } = waterColor;
    scene.fog = new THREE.Fog(
      new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace),
      HAZE_RANGE.near,
      HAZE_RANGE.far,
    );
    const water = {
      depths: background.getWaterColor(new THREE.Color(), 0),
      surface: background.getWaterColor(new THREE.Color(), 1),
      hazeRange: HAZE_RANGE,
      brightness: mood === 'sunny' ? 1 : mood === 'night' ? 0.72 : 0.94,
    };
    fishSchool.setWater({ background: appearance.background, ...water });
    distantLife.show(appearance, activeCamera, water);
    background.setGround(
      SUBSTRATE_COLORS[appearance.substrate],
      mood === 'sunny' ? 1 : mood === 'night' ? 0.4 : 0.9,
    );
    farScenery.show(appearance, activeCamera);

    const light = LIGHTING_PRESETS[appearance.lighting];

    lighting.hemisphere.intensity = light.hemisphereIntensity;
    lighting.ambient.intensity = light.ambientIntensity;
    lighting.sunlight.intensity = light.sunlightIntensity;

    lighting.frontFill.intensity = 0.32 * (light.sunlightIntensity / 1.65);

    underwaterEffects.setBubbles(appearance.bubbles);

    sandCaustics.setSubstrate(appearance.substrate);

    // Render saved decoration instances immediately.
    syncDecorations();
    syncThemeScenery();
  };

  setAppearance(options.appearance);

  const getDecorationAtPoint = (raycaster: THREE.Raycaster): string | null => {
    return decorations.getDecorationAtPoint(raycaster);
  };

  const findDecoration = (id: string) =>
    (currentAppearance.decorationInstances ?? []).find((item) => item.id === id);

  const getDecorationPlace = (id: string): DecorationPlace | null => {
    const instance = findDecoration(id);
    const position = decorations.getPosition(id);
    if (!instance || !position) return null;
    return { x: position.project(activeCamera).x / 2 + 0.5, depth: fitPlace(instance).depth };
  };

  const moveDecoration = (id: string, place: DecorationPlace) => {
    const instance = findDecoration(id);
    if (!instance) return;
    const [position] = getUserDecorationLayout([{ ...instance, ...place }]);
    if (position) decorations.moveDecoration(id, position.x, position.y, position.z ?? 0);
    layoutVersion += 1;
  };

  return {
    setAppearance,
    setEvening(evening, atOnce) {
      eveningGoal = evening ? 1 : 0;
      if (!atOnce) return;
      eveningProgress = eveningGoal;
      applyLight();
    },
    getEvening,
    getDecorationAtPoint,
    getDecorationPlace,
    moveDecoration,
    getLayoutVersion: () =>
      layoutVersion + decorations.getMadeLater() + themeScenery.getMadeLater(),
    isBuilding: () => decorations.isBuilding() || themeScenery.isBuilding(),
    makeNext: () => (themeScenery.isBuilding() ? themeScenery : decorations).makeNext(),
    getRestingPlaces(size) {
      const items = [...themeScenery.items.values(), ...decorations.items.values()];
      // A crab does not stay in its place.
      const bodies = items.filter(({ type }) => type !== 'crab').map(({ body }) => body);
      return findRestingPlaces(activeCamera, bodies, size);
    },

    update(deltaTime, elapsed) {
      if (eveningProgress !== eveningGoal) {
        const step = deltaTime / EVENING_FALLS_SECONDS;
        eveningProgress +=
          eveningGoal > eveningProgress
            ? Math.min(step, eveningGoal - eveningProgress)
            : Math.max(-step, eveningGoal - eveningProgress);
        applyLight();
      }
      background.update(elapsed);
      updateUnderwaterLight(elapsed);
      waterEffects.update(deltaTime, elapsed);
      underwaterEffects.update(deltaTime, elapsed);
      sandCaustics.update(elapsed);

      fishSchool.update(deltaTime, getEvening());
      distantLife.update(elapsed);

      moverContext.deltaTime = deltaTime;
      moverContext.calm = getEvening();
      decorations.update(moverContext);
      themeScenery.update(moverContext);
    },

    describeMovement: () => ({
      schools: fishSchool.describe().map((school) => school.map(rounded)),
      movers: Object.fromEntries(
        Object.entries({ ...themeScenery.describeMovers(), ...decorations.describeMovers() }).map(
          ([id, mover]) => [id, mover.map(rounded)],
        ),
      ),
    }),
    followMovement({ schools, movers }) {
      fishSchool.follow(schools);
      themeScenery.followMovers(movers);
      decorations.followMovers(movers);
    },

    setSelectedDecoration(id: string | null) {
      decorations.setSelectedDecoration(id);
    },

    setDraggingDecoration(id: string | null) {
      decorations.setDraggingDecoration(id);
    },

    setQuality(quality) {
      waterEffects.setQuality(quality);
      sandCaustics.setQuality(quality);
      decorations.setQuality(quality);
      themeScenery.setQuality(quality);
      fishSchool.setQuality(quality);
      setUnderwaterLightEnabled(quality === 'high');
    },

    resize(camera) {
      activeCamera = camera;

      background.resize(camera);
      waterEffects.resize(camera);
      sandCaustics.resize(camera);
      farScenery.show(currentAppearance, camera);
      cave.show(Boolean(ENVIRONMENT_PRESETS[currentAppearance.background].inCave), camera);
      fishSchool.resize(camera);
      distantLife.resize(camera);

      // Recalculate positions when the viewport changes.
      syncDecorations(true);
      syncThemeScenery(true);
    },

    destroy() {
      decorations.destroy();
      themeScenery.destroy();
      farScenery.destroy();
      fishSchool.destroy();
      distantLife.destroy();
      cave.destroy();

      background.destroy();
      eveningShade.destroy();
      underwaterEffects.destroy();
      waterEffects.destroy();
      sandCaustics.destroy();

      scene.fog = null;
    },
  };
}
