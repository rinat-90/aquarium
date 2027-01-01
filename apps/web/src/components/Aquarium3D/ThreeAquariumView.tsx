import {
  loadPublishedScenery,
  subscribeToPublishedScenery,
} from '../../features/aquarium-customization/publishedScenery';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';

import {
  dragShift,
  shiftPlace,
  type DecorationPlace,
} from '../../features/aquarium-customization/decorationPlace';
import * as THREE from 'three';
import { Icon } from '../ui/Icon';
import './AquariumQuickActions.css';

import { Aquarium, toEngineSpecies } from '@aquarium/aquarium-engine';
import { growthScale } from '@aquarium/aquarium-engine/growth';

import { createThreeFish, type ThreeFish } from './ThreeFish';

import { createUnderwaterEffects } from './createUnderwaterEffects';

import { createWaterEffects } from './createWaterEffects';

import { createThreeModelFish, type ThreeModelFish } from './ThreeModelFish.ts';

import { createSandCaustics, type SandShadow } from './createSandCaustics';

import { addUnderwaterLightToObject } from './environment/underwaterLight';

import { reportError } from '../../lib/report-error';
import type { MovementLink } from '../../lib/shared-movement';
import { toFishSpecies } from '../../config/fishSpecies';
import type { CreatedFish } from '../../types/fish.ts';
import type { WaterEffect } from '../../features/ambience/synthesizeWater';
import type { AquariumTouch, AquariumViewHandle } from '../../types/aquarium-touch';

import { setTvFishDetail } from '../Fish3D/realistic/fishDetail';
import { createFishGrowth, type FishGrowth } from './fishGrowth';
import { createFishIntroductions, planShot } from './fishIntroduction';
import { isNewSinceLastVisit, restoredFishPosition, type SwimmingPosition } from './fishPlacement';

import {
  createGraphicsQualityController,
  DEFAULT_GRAPHICS_LEVEL,
  DEFAULT_TV_GRAPHICS_LEVEL,
  GRAPHICS_LEVELS,
  TV_GRAPHICS_LEVELS,
  PREVIEW_FPS,
  PREVIEW_SPEED,
  readGraphicsLevel,
  writeGraphicsLevel,
} from './createGraphicsQualityController';

import { getVisibleWater } from './visibleWater';
import { createAquariumEnvironment } from './environment/createAquariumEnvironment';
import type { AquariumEnvironmentController } from './environment/createAquariumEnvironment';
import { createRestingPlaceFinder } from './environment/restingPlaces';
import { getSeabedHeight } from './environment/seabedGeometry';

import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../../features/aquarium-customization/types';

type ThreeAquariumViewProps = {
  createdFish: CreatedFish[];
  appearance?: AquariumCustomization;
  onAppearanceChange?: (next: AquariumCustomization) => void;
  /** Increment to drop a handful of pellets from the water surface. */
  feedSequence?: number;
  /** Shows touches that were made on other screens. */
  ref?: Ref<AquariumViewHandle>;
  /** A touch on this screen, already shown here. */
  onTouch?: (touch: AquariumTouch) => void;

  /** Moves everything the way the other screens with this aquarium do. */
  movement?: MovementLink;

  /** Selects a touched fish. Without it, the fish reacts to the touch instead. */
  onFishSelect?: (fish: CreatedFish) => void;
  /**
   * The aquarium that createdFish belongs to, or null while its fish load.
   * Fish that come later are new, even in an aquarium that was empty.
   */
  aquariumId?: string | null;
  /** Says which new fish is at the glass now, and null when it leaves. */
  onIntroduction?: (fish: CreatedFish | null) => void;
  /** Dim light and slow fish. Undefined while it is not known yet. */
  evening?: boolean;
  /** Something happened in the water that can be heard. */
  onSound?: (effect: WaterEffect) => void;
  /** Disable touching fish and water on display-only screens. */
  interactive?: boolean;
  /** Show renderer performance statistics. */
  showDebugStats?: boolean;
  /** Render inside a parent container instead of covering the viewport. */
  embedded?: boolean;

  /** Set on a TV: a large screen with a weak processor, seen from a sofa. */
  tv?: boolean;
  /**
   * On a TV: the whole aquarium is made and drawn. Until then the canvas is
   * empty, so cover it.
   */
  onReady?: () => void;

  /** Set for a small live picture of the aquarium, which must cost little. */
  preview?: AquariumPreview;

  /** Set to film the aquarium: one pixel for each CSS pixel, in a steady quality. */
  recording?: {
    /** A frame is drawn. The canvas holds it only during this call. */
    onFrame: (canvas: HTMLCanvasElement) => void;
  };

  decorationEditing?: boolean;
  onDecorationMove?: (id: string, place: DecorationPlace) => void;
  selectedDecorationId?: string | null;
  onDecorationSelect?: (id: string | null) => void;
};

export type AquariumPreview = {
  /** The first frame with all the fish is drawn. */
  onReady: () => void;
  /** The view is about to go away. The canvas holds its last frame, only during this call. */
  onLastFrame: (canvas: HTMLCanvasElement) => void;
  /** This screen cannot keep the preview moving. */
  onGiveUp: () => void;
  /** Upper limit for the picture's size. The default suits a card. */
  maxPixels?: number;
};

// Show a preview without the fish that are still loading after this long.
const PREVIEW_FISH_WAIT_SECONDS = 2;
const PREVIEW_MAX_PIXELS = 1_000_000;

/** Making fish and scenery slows the first frames down, which says nothing about the device. */
const SETTLE_SECONDS = 1.5;

/** A TV shows an aquarium that is still incomplete after this long. */
const TV_OPENING_LIMIT_MS = 20_000;
/** While a TV makes the aquarium, bubbles over it still need the page now and then. */
const TV_OPENING_WORK_MS = 25;
/** The first frames send everything to the graphics chip, which takes long. */
const TV_HIDDEN_FRAMES = 4;

/** A screen that opens or wakes up puts everything in its place, and later only nudges it. */
const CATCH_UP_SECONDS = 1.5;
/** Messages come a little late. A smaller difference between the clocks is only that. */
const CLOCK_TOLERANCE_SECONDS = 0.5;

// Fish are small on a phone and move, so a finger may miss by this much.
const FINGER_RADIUS_PX = 44;
const PELLETS_PER_TOUCH = 3;
const TOUCH_RINGS = 6;
// One short-lived Points draw call per touch; no persistent particles on TV.
const SPARKLE_DURATION_MS = 1350;
const SPARKLE_COUNT = 14;
type TouchSparkles = {
  points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  startedAt: number;
  offsets: Float32Array;
};

function makeTouchSparkles(startedAt: number): TouchSparkles {
  const positions = new Float32Array(SPARKLE_COUNT * 3);
  const offsets = new Float32Array(SPARKLE_COUNT * 3);
  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const angle = (i / SPARKLE_COUNT) * Math.PI * 2;
    const radius = 0.35 + (i % 4) * 0.11;
    offsets[i * 3] = Math.cos(angle) * radius;
    offsets[i * 3 + 1] = Math.sin(angle) * radius * 0.75;
    offsets[i * 3 + 2] = 0.08 + (i % 3) * 0.04;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffe6a0,
    size: 0.11,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return { points: new THREE.Points(geometry, material), startedAt, offsets };
}

function disposeTouchSparkles(scene: THREE.Scene | null, effect: TouchSparkles) {
  scene?.remove(effect.points);
  effect.points.geometry.dispose();
  effect.points.material.dispose();
}

// A fish that is chased or dropped in still beats its tail like a fish.
const MAX_SPEED_RATIO = 3;

function easeInOut(t: number): number {
  return t * t * (3 - 2 * t);
}

// Preserve swimming positions while navigating to the fish creator and back.
// A full browser refresh starts with the deterministic distributed layout instead.
const previousSwimmingPositions = new Map<string, SwimmingPosition>();

type RenderedFish = {
  view: ThreeFish | ThreeModelFish;
  kind: 'drawn' | '3d';
  /** The drawing or paint it shows. */
  picture: string | undefined;
  /** Runs faster while the fish swims faster. */
  swimClock: number;
  /** Nose up or down, in radians. */
  tilt: number;
  /** From 0, swimming, to 1, on the floor. */
  onFloor: number;
  growth: FishGrowth;
  /** The scale of its model when it is grown up. */
  fullScale: number;
};

const pictureOf = (fish: CreatedFish) => (fish.type === 'drawn' ? fish.image : fish.paintImage);

export function ThreeAquariumView({
  createdFish,
  appearance,
  onAppearanceChange,
  feedSequence = 0,
  ref,
  onTouch,
  movement,
  onFishSelect,
  aquariumId,
  onIntroduction,
  evening,
  onSound,
  interactive = true,
  showDebugStats = import.meta.env.DEV,
  embedded = false,
  tv = false,
  onReady,
  preview,
  recording,
  decorationEditing = false,
  onDecorationMove,
  selectedDecorationId = null,
  onDecorationSelect,
}: ThreeAquariumViewProps) {
  // The catalog is shared by the editor, phone renderer and TV renderer.
  // A loaded catalog updates existing meshes without recreating the scene.
  useEffect(() => {
    const unsubscribe = subscribeToPublishedScenery(() => {
      environmentRef.current?.setAppearance(appearanceRef.current);
    });
    void loadPublishedScenery();
    return unsubscribe;
  }, []);

  const environmentRef = useRef<AquariumEnvironmentController | null>(null);
  const appearanceRef = useRef(appearance ?? DEFAULT_AQUARIUM_CUSTOMIZATION);
  appearanceRef.current = appearance ?? DEFAULT_AQUARIUM_CUSTOMIZATION;

  const decorationEditingRef = useRef(decorationEditing);
  const onDecorationMoveRef = useRef(onDecorationMove);
  const onDecorationSelectRef = useRef(onDecorationSelect);

  decorationEditingRef.current = decorationEditing;
  onDecorationMoveRef.current = onDecorationMove;
  onDecorationSelectRef.current = onDecorationSelect;

  useEffect(() => {
    environmentRef.current?.setSelectedDecoration(selectedDecorationId);
  }, [selectedDecorationId]);

  useEffect(() => {
    environmentRef.current?.setAppearance(appearance ?? DEFAULT_AQUARIUM_CUSTOMIZATION);
  }, [appearance]);

  const eveningRef = useRef(evening);
  useEffect(() => {
    environmentRef.current?.setEvening(evening ?? false, eveningRef.current === undefined);
    eveningRef.current = evening;
  }, [evening]);

  const onSoundRef = useRef(onSound);
  onSoundRef.current = onSound;

  const containerRef = useRef<HTMLDivElement>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);

  const aquariumRef = useRef<Aquarium | null>(null);

  const threeFishRef = useRef(new Map<string, RenderedFish>());

  const loadingFishRef = useRef(new Set<string>());

  // Making a 3D fish takes a moment, so each waits for a frame of its own. The
  // water is on the screen first, and it keeps moving while the fish come in.
  const waitingForFrameRef = useRef<(() => void)[]>([]);
  const nextFrame = () => new Promise<void>((resolve) => waitingForFrameRef.current.push(resolve));
  /** Prepares a fish for drawing without holding up the picture. */
  const prepareRef = useRef<((object: THREE.Object3D) => Promise<unknown>) | null>(null);

  const createdFishRef = useRef(createdFish);
  // Fish already in the aquarium when this display opens should not replay an entrance.
  const initialFishIdsRef = useRef(new Set(createdFish.map((fish) => fish.id)));
  // Saved fish can arrive after the first render (API hydration). Treat the
  // first populated snapshot as restored rather than newly added.
  const initialFishSnapshotCapturedRef = useRef(createdFish.length > 0);
  const residentsOfRef = useRef<string | null>(null);
  const onIntroductionRef = useRef(onIntroduction);
  onIntroductionRef.current = onIntroduction;
  const introductionsRef = useRef<ReturnType<typeof createFishIntroductions>>(null);
  introductionsRef.current ??= createFishIntroductions((id) => {
    onIntroductionRef.current?.(createdFishRef.current.find((fish) => fish.id === id) ?? null);
  });
  const introductions = introductionsRef.current;
  /** New fish whose drawing still loads. */
  const arrivingFishRef = useRef(new Set<string>());
  const sparklesRef = useRef(new Map<string, TouchSparkles>());

  const onFishSelectRef = useRef(onFishSelect);
  onFishSelectRef.current = onFishSelect;
  const onTouchRef = useRef(onTouch);
  onTouchRef.current = onTouch;
  const movementRef = useRef(movement);
  movementRef.current = movement;
  useEffect(() => () => movement?.stop(), [movement]);
  const isPreview = preview !== undefined;
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const isRecording = recording !== undefined;
  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  const drawLastFrameRef = useRef<(() => void) | null>(null);
  // A layout cleanup runs before the browser paints the page without this view.
  useLayoutEffect(() => () => drawLastFrameRef.current?.(), []);
  const showTouchRef = useRef<((touch: AquariumTouch) => void) | null>(null);
  useImperativeHandle(ref, () => ({ touch: (touch) => showTouchRef.current?.(touch) }), []);

  // Stable bridge from the toolbar prop into the existing Three.js scene.
  const feedFromToolbarRef = useRef<(() => void) | null>(null);
  const lastFeedSequenceRef = useRef(feedSequence);

  useEffect(() => {
    if (feedSequence !== lastFeedSequenceRef.current) {
      lastFeedSequenceRef.current = feedSequence;
      feedFromToolbarRef.current?.();
    }
  }, [feedSequence]);

  const foodMeshesRef = useRef(new Map<string, THREE.Mesh>());

  const removeCreatedFish = (id: string) => {
    const rendered = threeFishRef.current.get(id);

    if (rendered) {
      sceneRef.current?.remove(rendered.view.group);
      rendered.view.destroy();
      threeFishRef.current.delete(id);
    }

    introductions.remove(id);
    const sparkles = sparklesRef.current.get(id);
    if (sparkles) {
      disposeTouchSparkles(sceneRef.current, sparkles);
      sparklesRef.current.delete(id);
    }
    // Remove the fish from the swimming simulation too.
    aquariumRef.current?.removeFish(id);
  };

  const addCreatedFish = async (created: CreatedFish) => {
    /*
     * Capture the exact scene + aquarium
     * this load belongs to.
     */
    const scene = sceneRef.current;

    const aquarium = aquariumRef.current;
    if (!scene || !aquarium) {
      return;
    }

    // Paint is uploaded after the fish itself, so a fish can get its picture later.
    const shown = threeFishRef.current.get(created.id);
    shown?.growth.growTo(growthScale(created.meals));
    const picture = pictureOf(created);
    if (shown ? shown.picture === picture : created.type === 'drawn' && !picture) {
      return;
    }

    if (loadingFishRef.current.has(created.id)) {
      return;
    }

    // Do not create fish that have already been released.
    if (!createdFishRef.current.some((item) => item.id === created.id)) {
      return;
    }

    loadingFishRef.current.add(created.id);

    /*
     * Add the fish to this exact
     * simulation instance.
     */
    const model = toFishSpecies(created.type === '3d' ? created.model : undefined);
    const species = toEngineSpecies(model);

    const growth = shown?.growth ?? createFishGrowth(growthScale(created.meals));
    const fish =
      (shown && aquarium.getFish().find((item) => item.id === created.id)) ??
      aquarium.createFish(created.id, created.size * growth.scale(), species);

    // Fish that were here before do not make an entrance again.
    const isNew =
      !shown &&
      !isPreview &&
      (!initialFishIdsRef.current.has(created.id) ||
        isNewSinceLastVisit(
          created.id,
          createdFishRef.current.map((item) => item.id),
          previousSwimmingPositions,
        ));
    if (isNew) arrivingFishRef.current.add(created.id);
    const introduced = isNew && introductions.add(created.id, true);

    // Restore existing fish across the tank instead of stacking them at center.
    // Only genuinely new additions use the default center spawn.
    const previousPosition = previousSwimmingPositions.get(created.id);
    if (shown) {
      // Only its picture changes.
    } else if (previousPosition) {
      // Returning from the fish creator: resume each existing fish where it was.
      fish.position.x = previousPosition.x;
      fish.position.y = previousPosition.y;
      fish.position.z = previousPosition.z;
    } else if (initialFishIdsRef.current.has(created.id)) {
      // Fresh page load or a different aquarium: spread the saved fish out.
      const index = createdFishRef.current.findIndex((item) => item.id === created.id);
      const position = restoredFishPosition(created.id, Math.max(0, index), (z) =>
        aquarium.getSwimArea(z, created.size),
      );
      fish.position.x = position.x;
      fish.position.y = position.y;
      fish.position.z = position.z;
    }

    try {
      /*
       * Texture loading is async.
       *
       * React may destroy/recreate the
       * aquarium while this is waiting.
       */
      let view: ThreeFish | ThreeModelFish;

      if (created.type === 'drawn') {
        view = await createThreeFish(created.image, 1.6 * created.size, created.headDirection);
      } else {
        await nextFrame();
        if (
          sceneRef.current !== scene ||
          !createdFishRef.current.some((item) => item.id === created.id)
        ) {
          introductions.remove(created.id);
          aquarium.removeFish(created.id);
          return;
        }
        view = createThreeModelFish(
          created.bodyColor,
          created.finColor,
          created.paintImage,
          created.size,
          model,
        );
      }

      addUnderwaterLightToObject(view.group);
      await prepareRef.current?.(view.group);

      // The fish may have been released while its texture was loading.
      if (!createdFishRef.current.some((item) => item.id === created.id)) {
        view.destroy();
        introductions.remove(created.id);
        aquarium.removeFish(created.id);
        return;
      }

      const currentScene = sceneRef.current;

      const currentAquarium = aquariumRef.current;

      /*
       * If React recreated the aquarium
       * while the texture was loading,
       * this fish belongs to the old
       * simulation.
       *
       * Destroy this render object and
       * let the active aquarium create
       * its own version.
       */
      if (
        !currentScene ||
        !currentAquarium ||
        currentScene !== scene ||
        currentAquarium !== aquarium
      ) {
        view.destroy();

        aquarium.removeFish(created.id);

        return;
      }

      if (shown) {
        scene.remove(shown.view.group);
        shown.view.destroy();
        view.group.position.copy(shown.view.group.position);
        view.group.visible = shown.view.group.visible;
      } else {
        view.group.position.set(fish.position.x, fish.position.y, fish.position.z);
      }

      /*
       * Store the app fish ID on the
       * Three.js group so raycasting can
       * identify which fish was clicked.
       */
      view.group.userData.fishId = created.id;

      const fullScale = view.group.scale.x;
      view.group.scale.setScalar(fullScale * growth.scale());

      view.group.traverse((object) => {
        object.userData.fishId = created.id;
      });

      scene.add(view.group);

      threeFishRef.current.set(created.id, {
        view,
        kind: created.type,
        picture,
        swimClock: shown?.swimClock ?? 0,
        tilt: shown?.tilt ?? 0,
        onFloor: shown?.onFloor ?? 0,
        growth,
        fullScale,
      });

      arrivingFishRef.current.delete(created.id);
      if (introduced) {
        introductions.loaded(created.id);
        // Out of sight until its turn.
        view.group.visible = false;
      }
    } catch (error) {
      // A fish that is already swimming keeps its old look.
      if (!shown) {
        introductions.remove(created.id);
        aquarium.removeFish(created.id);
      }

      console.error('Failed to create 3D fish:', error);
      reportError(error);
    } finally {
      /*
       * Only clear loading state if this
       * aquarium is still active.
       *
       * Otherwise a newer aquarium may
       * already be loading the same fish.
       */
      if (aquariumRef.current === aquarium) {
        loadingFishRef.current.delete(created.id);
        // The picture may have changed again in the meantime.
        const latest = createdFishRef.current.find((item) => item.id === created.id);
        if (latest && pictureOf(latest) !== picture) void addCreatedFish(latest);
      }
    }
  };

  useEffect(() => {
    createdFishRef.current = createdFish;

    if (aquariumId !== undefined) {
      // Everybody who is here when the aquarium opens lives here already.
      if (aquariumId !== residentsOfRef.current) {
        residentsOfRef.current = aquariumId;
        initialFishIdsRef.current = new Set(createdFish.map((fish) => fish.id));
      }
      initialFishSnapshotCapturedRef.current = true;
    } else if (!initialFishSnapshotCapturedRef.current && createdFish.length > 0) {
      for (const fish of createdFish) initialFishIdsRef.current.add(fish.id);
      initialFishSnapshotCapturedRef.current = true;
    }

    const aquarium = aquariumRef.current;
    if (!sceneRef.current || !aquarium) return;

    const activeIds = new Set(createdFish.map((fish) => fish.id));

    // Remove released fish from both rendering and simulation.
    for (const id of threeFishRef.current.keys()) {
      if (!activeIds.has(id)) {
        removeCreatedFish(id);
      }
    }

    // A drawn fish may still be waiting for its texture.
    // Its pending load will be discarded by the guard above.
    for (const id of loadingFishRef.current) {
      if (!activeIds.has(id)) {
        aquarium.removeFish(id);
      }
    }

    for (const created of createdFish) {
      void addCreatedFish(created);
    }
  }, [createdFish, aquariumId]);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    let cancelled = false;

    /*
     * Aquarium dimensions
     */
    const tankWidth = 16;
    const tankHeight = 10;
    const tankDepth = 10;

    /*
     * Simulation
     */
    const aquarium = new Aquarium({
      width: tankWidth,
      height: tankHeight,
      depth: tankDepth,
    });

    aquariumRef.current = aquarium;

    /*
     * Scene
     */
    const scene = new THREE.Scene();

    sceneRef.current = scene;

    /*
     * The illustrated aquarium is rendered
     * by the container behind the transparent
     * WebGL canvas.
     */
    scene.background = null;

    /*
     * Underwater environment
     */
    const underwaterEffects = createUnderwaterEffects(scene, tankWidth, tankHeight, tankDepth);

    const levels = tv ? TV_GRAPHICS_LEVELS : GRAPHICS_LEVELS;
    const graphicsQuality = isPreview
      ? createGraphicsQualityController(
          Math.max(tv ? DEFAULT_TV_GRAPHICS_LEVEL : DEFAULT_GRAPHICS_LEVEL, readGraphicsLevel(tv)),
          PREVIEW_SPEED,
          levels,
        )
      : createGraphicsQualityController(readGraphicsLevel(tv), undefined, levels);
    setTvFishDetail(tv);
    const pixelRatioFor = (level: number) => {
      if (isRecording) return 1;
      const screenRatio = window.devicePixelRatio || 1;
      const { maxPixelRatio } = levels[level];
      if (!isPreview || tv) return Math.min(screenRatio, maxPixelRatio);

      // A small card may be sharp: it has few pixels anyway.
      const area = Math.max(1, container.clientWidth * container.clientHeight);
      const maxPixels = previewRef.current?.maxPixels ?? PREVIEW_MAX_PIXELS;
      const sharpest = Math.min(screenRatio, 2, Math.sqrt(maxPixels / area));
      return (sharpest * maxPixelRatio) / GRAPHICS_LEVELS[DEFAULT_GRAPHICS_LEVEL].maxPixelRatio;
    };

    /*
     * Renderer
     */
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: isPreview ? 'low-power' : 'default',
    });
    // Asking for the errors of every shader makes the browser wait for each one.
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const tvRenderer = tv ? renderer : undefined;

    /*
     * Dynamic water lighting.
     *
     * This renders animated sunlight shafts and
     * screen-aligned caustics over the illustrated
     * aquarium background.
     */
    const waterEffects = createWaterEffects(
      scene,
      levels[graphicsQuality.getLevel()].quality,
      tvRenderer,
    );

    /*
     * Camera
     */
    const camera = new THREE.PerspectiveCamera(
      45,

      container.clientWidth / container.clientHeight,

      0.1,
      100,
    );

    camera.position.set(0, 2, 12);

    camera.lookAt(0, 0, 0);

    aquarium.setVisibleWater(...getVisibleWater(camera, tankDepth));

    waterEffects.setCamera(camera);

    const sandCaustics = createSandCaustics(scene, camera, tvRenderer);

    renderer.setClearColor(0x000000, 0);

    renderer.setPixelRatio(pixelRatioFor(graphicsQuality.getLevel()));

    renderer.setSize(container.clientWidth, container.clientHeight);

    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    renderer.toneMappingExposure = 1.05;

    // The 2D substrate is rendered inside the main Three.js scene,
    // behind the fish. No separate canvas is needed.
    sandCaustics.resize(camera);

    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    renderer.domElement.style.zIndex = '1';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const giveUpPreview = () => previewRef.current?.onGiveUp();
    if (isPreview) renderer.domElement.addEventListener('webglcontextlost', giveUpPreview);

    /*
     * Lighting
     */
    /*
     * A hemisphere light gives the tank
     * a brighter surface and a cooler,
     * darker lower half without putting
     * a visible spotlight in the scene.
     */
    const waterLight = new THREE.HemisphereLight(0xc9f7ff, 0x174957, 1.35);

    scene.add(waterLight);

    /*
     * Soft ambient fill.
     *
     * Fish can turn through the full X/Z plane,
     * so some orientations receive very little
     * directional light. Keep enough ambient
     * underwater light that their chosen colors
     * never become almost black.
     */
    const ambientLight = new THREE.AmbientLight(0xbfefff, 1.15);

    scene.add(ambientLight);

    /*
     * Soft daylight from above/front.
     */
    const sunlight = new THREE.DirectionalLight(0xe8fbff, 1.65);

    sunlight.position.set(-3.5, 7.5, 5);

    scene.add(sunlight);

    /*
     * Very small fill so the front of
     * rocks and plants does not become
     * completely flat or black.
     */
    const frontFill = new THREE.DirectionalLight(0x8edce8, 0.32);

    frontFill.position.set(3, 1, 8);

    scene.add(frontFill);

    // One controller owns the appearance and lifecycle of scene effects.
    const environment = createAquariumEnvironment({
      scene,
      camera,
      appearance: appearance ?? DEFAULT_AQUARIUM_CUSTOMIZATION,
      lighting: {
        hemisphere: waterLight,
        ambient: ambientLight,
        sunlight,
        frontFill,
      },
      underwaterEffects,
      waterEffects,
      sandCaustics,
      tvRenderer,
    });
    environmentRef.current = environment;
    const restingPlaces = createRestingPlaceFinder(environment.getRestingPlaces, (places) =>
      aquarium.setRestingPlaces(places),
    );
    environment.setEvening(eveningRef.current ?? false, true);
    environment.setQuality(levels[graphicsQuality.getLevel()].quality);
    prepareRef.current = (object) => renderer.compileAsync(object, camera, scene);
    environment.setSelectedDecoration(selectedDecorationId);

    /*
     * Shared food rendering resources.
     */
    const foodGeometry = new THREE.SphereGeometry(0.09, 10, 10);

    const foodMaterial = new THREE.MeshStandardMaterial({
      color: 0x7c3f00,
      roughness: 0.9,
    });

    /*
     * Feeding
     *
     * Convert pointer coordinates into
     * a ray going through the aquarium.
     */
    const raycaster = new THREE.Raycaster();

    const pointer = new THREE.Vector2();
    const projected = new THREE.Vector3();

    let drag: {
      id: string;
      pointerId: number;
      from: { clientX: number; clientY: number };
      start: DecorationPlace;
      /** Null until the finger has moved far enough to be more than a tap. */
      place: DecorationPlace | null;
    } | null = null;

    const handleDecorationPointerDown = (event: PointerEvent): boolean => {
      // While decorating, prevent feeding and fish selection.
      if (!decorationEditingRef.current) return false;
      if (drag) return true;
      if (event.button !== 0 && event.pointerType === 'mouse') return true;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return true;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);

      const environment = environmentRef.current;
      const id = environment?.getDecorationAtPoint(raycaster) ?? null;

      onDecorationSelectRef.current?.(id);
      environment?.setSelectedDecoration(id);
      const start = id ? environment?.getDecorationPlace(id) : null;
      if (!environment || !id || !start) return true;

      environment.setDraggingDecoration(id);
      const { clientX, clientY, pointerId } = event;
      drag = { id, pointerId, from: { clientX, clientY }, start, place: null };

      // Keep receiving moves even when the pointer leaves the decoration.
      if (renderer.domElement.isConnected) {
        renderer.domElement.setPointerCapture(pointerId);
      }

      event.preventDefault();

      return true;
    };

    const handleDecorationPointerMove = (event: PointerEvent) => {
      if (!decorationEditingRef.current || drag?.pointerId !== event.pointerId) return;

      const instance = appearanceRef.current?.decorationInstances?.find(
        (item) => item.id === drag?.id,
      );
      const shift = dragShift(
        { x: event.clientX - drag.from.clientX, y: event.clientY - drag.from.clientY },
        renderer.domElement.getBoundingClientRect(),
      );
      // Once it moves, it can also go back to where it was.
      if (instance && (shift || drag.place)) {
        drag.place = shiftPlace({ ...instance, ...drag.start }, shift ?? {});
        environmentRef.current?.moveDecoration(drag.id, drag.place);
      }

      // Persist the final position on pointer-up rather than
      // updating React state on every pointer movement.
      event.preventDefault();
    };

    const finishDecorationDrag = (event: PointerEvent, commit: boolean) => {
      if (drag?.pointerId !== event.pointerId) return;
      const { id, start, place } = drag;
      drag = null;

      if (place && commit) onDecorationMoveRef.current?.(id, place);
      else if (place) environmentRef.current?.moveDecoration(id, start);

      environmentRef.current?.setDraggingDecoration(null);

      if (renderer.domElement.hasPointerCapture(event.pointerId)) {
        renderer.domElement.releasePointerCapture(event.pointerId);
      }
    };

    const handleDecorationPointerUp = (event: PointerEvent) => finishDecorationDrag(event, true);
    const handleDecorationPointerCancel = (event: PointerEvent) =>
      finishDecorationDrag(event, false);

    let nextFood = 0;
    // Both toolbar feeding and click-to-feed use the same engine.
    const spawnFood = (x: number, y: number, z: number) => {
      // The screen that moves the fish drops the food for all of them.
      if (aquarium.isFollowing()) return;
      const id = `${Math.random().toString(36).slice(2, 8)}${nextFood++}`;
      aquarium.addFood({ id, position: { x, y, z } });
    };

    feedFromToolbarRef.current = () => {
      onSoundRef.current?.('splash');
      // Drop a small cluster from the upper water surface.
      const centerX = (Math.random() - 0.5) * tankWidth * 0.55;
      for (let i = 0; i < 6; i += 1) {
        const x = THREE.MathUtils.clamp(
          centerX + (Math.random() - 0.5) * 2.4,
          -tankWidth / 2 + 0.5,
          tankWidth / 2 - 0.5,
        );
        const y = tankHeight / 2 - 0.7 - Math.random() * 0.4;
        const z = (Math.random() - 0.5) * (tankDepth - 1);
        spawnFood(x, y, z);
      }
    };

    const showSparkles = (key: string, position: THREE.Vector3) => {
      const previous = sparklesRef.current.get(key);
      if (previous) disposeTouchSparkles(scene, previous);
      const sparkles = makeTouchSparkles(performance.now());
      sparkles.points.position.copy(position);
      scene.add(sparkles.points);
      sparklesRef.current.set(key, sparkles);
    };

    // The same few rings are used again, however fast somebody taps.
    let nextTouchRing = 0;

    const showTouch = (touch: AquariumTouch) => {
      if (touch.kind === 'fish') {
        const rendered = threeFishRef.current.get(touch.fishId);
        if (!rendered?.view.group.visible) return;
        aquarium.touchFish(touch.fishId);
        showSparkles(touch.fishId, rendered.view.group.position);
        onSoundRef.current?.('bubble');
        return;
      }

      // Pick the depth first, so the food appears right under the finger.
      const z = (Math.random() - 0.5) * tankDepth * 0.5;
      const point = pointAtDepth(touch.x, touch.y, z);
      for (let i = 0; i < PELLETS_PER_TOUCH; i++) {
        spawnFood(
          point.x + (Math.random() - 0.5) * 0.6,
          point.y + (Math.random() - 0.5) * 0.3,
          z + (Math.random() - 0.5) * 0.4,
        );
      }
      showSparkles(`touch-${nextTouchRing}`, point);
      onSoundRef.current?.('plop');
      nextTouchRing = (nextTouchRing + 1) % TOUCH_RINGS;
    };
    showTouchRef.current = showTouch;

    const pointAtDepth = (x: number, y: number, z: number) => {
      raycaster.setFromCamera(pointer.set(x * 2 - 1, 1 - y * 2), camera);
      const { origin, direction } = raycaster.ray;
      return raycaster.ray.at((z - origin.z) / direction.z, new THREE.Vector3());
    };

    /** The fish under this point, or the closest one within the radius. */
    const findFishAt = (x: number, y: number, radius: number): string | undefined => {
      raycaster.setFromCamera(pointer.set(x * 2 - 1, 1 - y * 2), camera);
      const groups = [...threeFishRef.current.values()]
        .map(({ view }) => view.group)
        .filter((group) => group.visible);
      const [hit] = raycaster.intersectObjects(groups, true);
      if (hit) return hit.object.userData.fishId as string | undefined;

      const { clientWidth, clientHeight } = renderer.domElement;
      let closest: string | undefined;
      let closestDistance = radius;
      for (const [id, { view }] of threeFishRef.current) {
        if (!view.group.visible) continue;
        projected.copy(view.group.position).project(camera);
        const distance = Math.hypot(
          (projected.x / 2 + 0.5 - x) * clientWidth,
          (0.5 - projected.y / 2 - y) * clientHeight,
        );
        if (distance < closestDistance) {
          closest = id;
          closestDistance = distance;
        }
      }
      return closest;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if ((event.target as Element).closest?.('.aquarium-quick-actions')) {
        return;
      }
      if (handleDecorationPointerDown(event)) {
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const x = THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const y = THREE.MathUtils.clamp((event.clientY - rect.top) / rect.height, 0, 1);

      // A touch on a fish never drops food as well.
      const fishId = findFishAt(x, y, event.pointerType === 'mouse' ? 0 : FINGER_RADIUS_PX);
      const created = createdFishRef.current.find((fish) => fish.id === fishId);

      if (created && onFishSelectRef.current) {
        onFishSelectRef.current(created);
        return;
      }

      const touch: AquariumTouch = created
        ? { kind: 'fish', fishId: created.id }
        : { kind: 'water', x, y };
      showTouch(touch);
      onTouchRef.current?.(touch);
    };

    if (interactive) {
      // Listen on the tank container so decorative DOM layers cannot
      // accidentally block interaction with the WebGL canvas.
      container.addEventListener('pointerdown', handlePointerDown, true);

      container.addEventListener('pointermove', handleDecorationPointerMove, true);

      container.addEventListener('pointerup', handleDecorationPointerUp, true);

      container.addEventListener('pointercancel', handleDecorationPointerCancel, true);
    }

    /*
     * Existing persisted fish.
     *
     * Clear stale loading state left by
     * a previous React lifecycle before
     * starting the active aquarium.
     */
    loadingFishRef.current.clear();

    if (!initialFishSnapshotCapturedRef.current && createdFishRef.current.length > 0) {
      for (const fish of createdFishRef.current) initialFishIdsRef.current.add(fish.id);
      initialFishSnapshotCapturedRef.current = true;
    }
    for (const created of createdFishRef.current) {
      void addCreatedFish(created);
    }

    const introducedSize = new THREE.Vector3();
    const planIntroduction = (group: THREE.Group, direction: 'left' | 'right') => {
      new THREE.Box3().setFromObject(group).getSize(introducedSize);
      return planShot(
        camera,
        // A fish that happens to be turning is longer than it looks.
        { width: Math.max(introducedSize.x, introducedSize.z), height: introducedSize.y },
        direction,
      );
    };

    /*
     * Animation
     */
    const clock = new THREE.Clock();

    // Development-only overlay: no React re-renders and no production DOM.
    const fpsOverlay = showDebugStats ? document.createElement('div') : null;

    if (fpsOverlay) {
      Object.assign(fpsOverlay.style, {
        position: 'absolute',
        bottom: '24px',
        left: '16px',
        zIndex: '100',
        padding: '8px 10px',
        borderRadius: '8px',
        background: 'rgba(0, 18, 30, 0.78)',
        color: '#d8faff',
        font: '12px/1.6 monospace',
        pointerEvents: 'none',
        whiteSpace: 'pre',
      });
      fpsOverlay.textContent = 'FPS: --\nQuality: high\nPixel ratio: --';
      container.appendChild(fpsOverlay);
    }

    let fpsFrames = 0;
    let fpsElapsed = 0;
    let animationFrame = 0;
    let currentLevel = graphicsQuality.getLevel();
    const sandShadows: SandShadow[] = [];
    // Reuse this collection across frames to avoid per-frame allocations.
    const existingFoodIds = new Set<string>();

    /** The new fish whose dive was heard. */
    let heardFishId: string | null = null;

    /** The clock of everything that sways and shimmers, the same on all screens. */
    let sceneTime = 0;
    let catchUpUntil = CATCH_UP_SECONDS;
    /** A screen that draws few frames falls behind the real time, and says so. */
    let pace = 1;

    /** Takes over what another screen shows, if one leads. */
    const followOthers = (elapsed: number, frameSeconds: number) => {
      if (frameSeconds > 1) catchUpUntil = elapsed + CATCH_UP_SECONDS;
      const link = movementRef.current;
      link?.watch(camera.aspect);
      if (!link?.follows()) {
        if (aquarium.isFollowing()) aquarium.stopFollowing();
        return;
      }
      const news = link.takeNews();
      if (!news) return;
      aquarium.followMovement(news.aquarium, elapsed < catchUpUntil);
      environment.followMovement(news.scenery);
      const late = news.time - sceneTime;
      sceneTime += Math.abs(late) > CLOCK_TOLERANCE_SECONDS ? late : late * 0.1;
    };

    let previewReady = false;
    let lastFrameAt = -Infinity;
    let busyAt = 0;

    /** Set while a TV still makes the aquarium. */
    let opening = tv ? { startedAt: performance.now(), shaders: 'none', framesLeft: 0 } : null;

    /** Makes what is missing, without drawing it. Returns true when all of it can be drawn. */
    const makeOpening = (state: NonNullable<typeof opening>) => {
      const startedAt = performance.now();
      if (startedAt - state.startedAt < TV_OPENING_LIMIT_MS) {
        while (environment.isBuilding() && performance.now() - startedAt < TV_OPENING_WORK_MS) {
          environment.makeNext();
        }
        waitingForFrameRef.current.shift()?.();
        if (environment.isBuilding() || loadingFishRef.current.size > 0) return false;
      }
      if (state.shaders === 'none') {
        state.shaders = 'waiting';
        const done = () => {
          state.shaders = 'ready';
          state.framesLeft = TV_HIDDEN_FRAMES;
        };
        renderer.compileAsync(scene, camera).then(done, done);
      }
      return state.shaders === 'ready';
    };

    const animate = (now = performance.now()) => {
      if (cancelled) {
        return;
      }

      animationFrame = requestAnimationFrame(animate);

      if (opening && !makeOpening(opening)) return;

      // While the speed of the screen is measured, every frame counts.
      const fps = isPreview
        ? PREVIEW_FPS
        : isRecording || graphicsQuality.isMeasuringScreen()
          ? undefined
          : levels[currentLevel].fps;
      if (fps) {
        // Screens refresh a little early or late, so allow a few milliseconds.
        if (now - lastFrameAt < 1000 / fps - 4) return;
        lastFrameAt = now;
      }

      const rawDeltaTime = clock.getDelta();
      const deltaTime = Math.min(rawDeltaTime, 0.05);

      const elapsed = clock.elapsedTime;

      if (opening || loadingFishRef.current.size > 0 || environment.isBuilding()) busyAt = elapsed;
      if (elapsed - busyAt < SETTLE_SECONDS) graphicsQuality.skip();

      // Use the real frame interval for performance measurements.
      const level = isRecording ? currentLevel : graphicsQuality.update(rawDeltaTime);

      if (fpsOverlay && rawDeltaTime > 0 && rawDeltaTime <= 0.25) {
        fpsFrames += 1;
        fpsElapsed += rawDeltaTime;

        // Update the overlay once per second, not every frame.
        if (fpsElapsed >= 1) {
          const fps = Math.round(fpsFrames / fpsElapsed);
          const renderInfo = renderer.info.render;

          fpsOverlay.textContent = [
            `FPS: ${fps}`,
            `Quality: ${levels[level].quality.toUpperCase()} (${level})`,
            `Pixel ratio: ${renderer.getPixelRatio().toFixed(2)}`,
            `Fish: ${threeFishRef.current.size}`,
            `Draw calls: ${renderInfo.calls}`,
            `Triangles: ${renderInfo.triangles.toLocaleString()}`,
            `Geometries: ${renderer.info.memory.geometries}`,
            `Textures: ${renderer.info.memory.textures}`,
          ].join('\n');

          fpsFrames = 0;
          fpsElapsed = 0;
        }
      }

      if (level !== currentLevel) {
        currentLevel = level;
        // A still picture looks better than a preview in the lowest quality. The levels
        // of a TV never get that bad, and there the preview fills the screen.
        if (isPreview && !tv && levels[level].quality === 'low') {
          giveUpPreview();
          return;
        }
        environment.setQuality(levels[level].quality);
        renderer.setPixelRatio(pixelRatioFor(level));
        if (!isPreview) writeGraphicsLevel(level, tv);
      }

      if (graphicsQuality.isMeasuringScreen()) return;

      sceneTime += rawDeltaTime;
      if (rawDeltaTime > 0) pace += (deltaTime / rawDeltaTime - pace) * 0.1;
      followOthers(elapsed, rawDeltaTime);
      environment.update(deltaTime, sceneTime);
      const calm = environment.getEvening();
      aquarium.setCalm(calm);

      /*
       * Update the real 3D simulation.
       */
      let floorAnimalSize = 0;
      for (const { id, size } of aquarium.getFish()) {
        if (aquarium.livesOnFloor(id)) floorAnimalSize = Math.max(floorAnimalSize, size);
      }
      restingPlaces.update(deltaTime, environment.getLayoutVersion(), floorAnimalSize);
      aquarium.update(deltaTime);
      movementRef.current?.tell(() => ({
        time: sceneTime,
        aquarium: aquarium.describeMovement(pace),
        scenery: environment.describeMovement(),
      }));
      introductions.update(deltaTime);

      /*
       * Synchronize food.
       */
      existingFoodIds.clear();

      for (const food of aquarium.getFood()) {
        existingFoodIds.add(food.id);

        let pellet = foodMeshesRef.current.get(food.id);

        // It can also have been dropped on another screen.
        if (!pellet) {
          pellet = new THREE.Mesh(foodGeometry, foodMaterial);
          scene.add(pellet);
          foodMeshesRef.current.set(food.id, pellet);
        }

        pellet.position.set(food.position.x, food.position.y, food.position.z);

        pellet.rotation.x += deltaTime * 0.8;

        pellet.rotation.y += deltaTime * 1.1;
      }

      /*
       * Food disappears from the
       * simulation after it is eaten.
       * Remove its Three.js object too.
       */
      for (const [id, pellet] of foodMeshesRef.current) {
        if (existingFoodIds.has(id)) {
          continue;
        }

        scene.remove(pellet);

        foodMeshesRef.current.delete(id);
      }

      /*
       * Synchronize rendered fish with
       * the real 3D simulation.
       */
      for (const fish of aquarium.getFish()) {
        const rendered = threeFishRef.current.get(fish.id);

        if (!rendered) {
          continue;
        }

        const { view, growth } = rendered;

        if (growth.isGrowing()) {
          const eats = aquarium.getNibbleProgress(fish.id) > 0;
          if (growth.update(deltaTime, eats) === 'started' && view.group.visible) {
            showSparkles(fish.id, view.group.position);
          }
          view.group.scale.setScalar(rendered.fullScale * growth.scale());
          const size = createdFishRef.current.find((item) => item.id === fish.id)?.size;
          if (size !== undefined) aquarium.setFishSize(fish.id, size * growth.scale());
        }

        view.group.visible = !introductions.isWaiting(fish.id);

        // A new fish is shown at the glass first, while the simulation already
        // moves it in the tank. It must look the way it really moves.
        const introduced = introductions.isIntroducing(fish.id)
          ? introductions.pose(() => planIntroduction(view.group, fish.direction), fish.position)
          : null;
        const { position, velocity, direction } = introduced ?? fish;
        view.group.position.set(position.x, position.y, position.z);

        if (introduced?.diving) {
          if (heardFishId !== fish.id) {
            heardFishId = fish.id;
            onSoundRef.current?.('dive');
          }
          // Air from the surface, torn off along the body.
          const length = 1.4 * fish.size;
          underwaterEffects.releaseBubble(
            position.x + (Math.random() - 0.5) * length,
            position.y + Math.random() * 0.5 * length,
            position.z - 0.2,
            0.05 + Math.random() ** 3 * 0.14,
          );
        }

        const velocityMagnitude = Math.hypot(velocity.x, velocity.y, velocity.z);

        const speedRatio = Math.min(
          MAX_SPEED_RATIO,
          fish.speed > 0 ? velocityMagnitude / fish.speed : 1,
        );

        // The nose points up or down with the movement. A drawing is turned as a
        // flat picture, so one that swims to the left needs the opposite angle.
        const pitch = introduced
          ? introduced.pitch
          : THREE.MathUtils.clamp(velocity.y * 0.18, -0.25, 0.25);
        const targetTilt = rendered.kind === 'drawn' && direction === 'left' ? -pitch : pitch;
        rendered.tilt += (targetTilt - rendered.tilt) * (1 - Math.exp(-7 * deltaTime));
        view.group.rotation.z = rendered.tilt;

        /*
         * ThreeFish handles Z movement
         * visually while keeping the
         * original drawing readable.
         */
        // Add up the clock frame by frame. Multiplying the total time by the
        // current speed makes the tail jump, more so the longer the tank is open.
        rendered.swimClock += deltaTime * (2.2 * (1 - calm * 0.35) + speedRatio * 3.6);
        const isSettled = !introduced && aquarium.isSettled(fish.id);
        rendered.onFloor +=
          ((isSettled ? 1 : 0) - rendered.onFloor) * (1 - Math.exp(-2 * deltaTime));
        view.update(
          rendered.swimClock,

          0.55 + speedRatio * 0.45,

          direction,
          velocity.z,
          // Drawn fish use this parameter for nibbling; 3D models use it
          // for horizontal heading. Passing nibble progress to a 3D model
          // makes its orientation incorrect, often hiding Finny's tail.
          rendered.kind === '3d' ? velocity.x : aquarium.getNibbleProgress(fish.id),
          isSettled,
          aquarium.isPuffed(fish.id),
        );
      }

      for (const [key, sparkles] of sparklesRef.current) {
        const t = Math.min(1, (performance.now() - sparkles.startedAt) / SPARKLE_DURATION_MS);
        if (t >= 1) {
          disposeTouchSparkles(scene, sparkles);
          sparklesRef.current.delete(key);
          continue;
        }
        // A brief, subtle ring of light drifting outward around the fish or the food.
        const positions = sparkles.points.geometry.getAttribute(
          'position',
        ) as THREE.BufferAttribute;
        const spread = 0.5 + 0.8 * easeInOut(t);
        for (let i = 0; i < SPARKLE_COUNT; i++) {
          positions.setXYZ(
            i,
            sparkles.offsets[i * 3] * spread,
            sparkles.offsets[i * 3 + 1] * spread + t * 0.16,
            sparkles.offsets[i * 3 + 2],
          );
        }
        positions.needsUpdate = true;
        const followed = threeFishRef.current.get(key);
        if (followed) sparkles.points.position.copy(followed.view.group.position);
        sparkles.points.material.opacity = Math.sin(Math.PI * t) * 0.8;
      }

      // Soft shadows tie the fish to the floor. They widen and fade with height.
      sandShadows.length = 0;
      for (const { view, onFloor } of threeFishRef.current.values()) {
        if (!view.group.visible) continue;
        const { position } = view.group;
        const depth = THREE.MathUtils.clamp((position.z + tankDepth / 2) / tankDepth, 0, 1);
        const height = THREE.MathUtils.clamp((position.y + tankHeight / 2) / tankHeight, 0, 1);
        projected.set(position.x, position.y, position.z).project(camera);
        const x = projected.x / 2 + 0.5;
        if (x < -0.1 || x > 1.1) continue;
        // Under one that lies on the sand the shadow is where it touches the floor.
        const floorDepth = 1 - (projected.y + 1) / 2 / getSeabedHeight(x);
        sandShadows.push({
          x,
          depth: THREE.MathUtils.lerp(0.12 + depth * 0.7, floorDepth, onFloor),
          size: (0.034 + depth * 0.022) * (0.8 + height * 0.7) * (1 + onFloor * 0.35),
          strength: 0.62 * (1 - height * 0.7) * (1 + onFloor * 0.4),
        });
      }
      sandCaustics.setShadows(sandShadows);

      renderer.render(scene, camera);
      recordingRef.current?.onFrame(renderer.domElement);
      waitingForFrameRef.current.shift()?.();

      if (opening && --opening.framesLeft <= 0) {
        opening = null;
        onReadyRef.current?.();
      }

      if (
        !previewReady &&
        !opening &&
        (threeFishRef.current.size >= createdFishRef.current.length ||
          elapsed > PREVIEW_FISH_WAIT_SECONDS)
      ) {
        previewReady = true;
        previewRef.current?.onReady();
      }
    };

    animate();

    drawLastFrameRef.current = () => {
      if (!isPreview || !previewReady || renderer.getContext().isContextLost()) return;
      // The browser clears a WebGL canvas after showing it, so draw it once more.
      renderer.render(scene, camera);
      previewRef.current?.onLastFrame(renderer.domElement);
    };

    /*
     * Resize
     */
    let shownWidth = container.clientWidth;
    let shownHeight = container.clientHeight;

    const handleResize = () => {
      const width = container.clientWidth;

      const height = container.clientHeight;

      if (width === 0 || height === 0) {
        return;
      }

      // Rebuilding the scenery is slow, and the window can change without this view.
      if (width === shownWidth && height === shownHeight) return;
      shownWidth = width;
      shownHeight = height;

      camera.aspect = width / height;

      camera.updateProjectionMatrix();

      aquarium.setVisibleWater(...getVisibleWater(camera, tankDepth));

      environment.resize(camera);

      renderer.setPixelRatio(pixelRatioFor(currentLevel));
      renderer.setSize(width, height);
    };

    // Not the window's own event: an iPhone sends that before the page has its new size.
    const sizeWatcher = new ResizeObserver(handleResize);
    sizeWatcher.observe(container);

    /*
     * Cleanup
     */
    return () => {
      cancelled = true;
      prepareRef.current = null;
      feedFromToolbarRef.current = null;
      showTouchRef.current = null;
      drawLastFrameRef.current = null;
      renderer.domElement.removeEventListener('webglcontextlost', giveUpPreview);

      cancelAnimationFrame(animationFrame);

      sizeWatcher.disconnect();

      container.removeEventListener('pointerdown', handlePointerDown, true);
      container.removeEventListener('pointermove', handleDecorationPointerMove, true);
      container.removeEventListener('pointerup', handleDecorationPointerUp, true);
      container.removeEventListener('pointercancel', handleDecorationPointerCancel, true);

      // Capture live positions before tearing down the scene on navigation.
      // A new fish that nobody has seen yet still gets its entrance next time.
      for (const fish of aquarium.getFish()) {
        if (!arrivingFishRef.current.has(fish.id) && !introductions.isWaiting(fish.id)) {
          previousSwimmingPositions.set(fish.id, {
            x: fish.position.x,
            y: fish.position.y,
            z: fish.position.z,
          });
        }
      }

      sceneRef.current = null;

      aquariumRef.current = null;

      // They notice that this aquarium is gone.
      for (const resolve of waitingForFrameRef.current.splice(0)) resolve();

      for (const rendered of threeFishRef.current.values()) {
        rendered.view.destroy();
      }

      threeFishRef.current.clear();
      introductions.clear();
      arrivingFishRef.current.clear();
      for (const effect of sparklesRef.current.values()) {
        disposeTouchSparkles(scene, effect);
      }
      sparklesRef.current.clear();

      loadingFishRef.current.clear();

      if (environmentRef.current === environment) {
        environmentRef.current = null;
      }
      environment.destroy();

      /*
       * Food meshes share geometry and
       * material, so remove meshes first
       * and dispose shared resources once.
       */
      for (const pellet of foodMeshesRef.current.values()) {
        scene.remove(pellet);
      }

      foodMeshesRef.current.clear();

      foodGeometry.dispose();
      foodMaterial.dispose();

      renderer.dispose();
      // Browsers keep only a few of these alive. Do not wait for garbage collection.
      renderer.forceContextLoss();

      fpsOverlay?.remove();
      renderer.domElement.remove();
    };
  }, [interactive, showDebugStats, isPreview, isRecording, tv]);

  const selectedDecoration = (appearance?.decorationInstances ?? []).find(
    (item) => item.id === selectedDecorationId,
  );

  const updateSelectedDecoration = (changes: Partial<NonNullable<typeof selectedDecoration>>) => {
    if (!selectedDecoration || !appearance || !onAppearanceChange) return;
    onAppearanceChange({
      ...appearance,
      decorationInstances: (appearance.decorationInstances ?? []).map((item) =>
        item.id === selectedDecoration.id ? { ...item, ...changes } : item,
      ),
    });
  };

  const removeSelectedDecoration = () => {
    if (!selectedDecoration || !appearance || !onAppearanceChange) return;
    onAppearanceChange({
      ...appearance,
      decorationInstances: (appearance.decorationInstances ?? []).filter(
        (item) => item.id !== selectedDecoration.id,
      ),
    });
    onDecorationSelect?.(null);
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: embedded ? 'relative' : 'fixed',
        // No `inset`: TV browsers can be several years old.
        ...(!embedded && { top: 0, right: 0, bottom: 0, left: 0 }),
        width: embedded ? '100%' : '100vw',
        height: embedded ? '100%' : '100dvh',
        overflow: 'hidden',
        backgroundColor: '#04132f',
      }}
    >
      {decorationEditing && selectedDecoration && onAppearanceChange && (
        <div
          className="aquarium-quick-actions"
          role="toolbar"
          aria-label="Selected decoration actions"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Make smaller"
            title="Smaller"
            disabled={selectedDecoration.scale <= 0.3}
            onClick={() =>
              updateSelectedDecoration({
                scale: Math.max(0.3, Number((selectedDecoration.scale - 0.1).toFixed(2))),
              })
            }
          >
            <Icon name="minus" />
          </button>
          <button
            type="button"
            aria-label="Make bigger"
            title="Bigger"
            disabled={selectedDecoration.scale >= 2}
            onClick={() =>
              updateSelectedDecoration({
                scale: Math.min(2, Number((selectedDecoration.scale + 0.1).toFixed(2))),
              })
            }
          >
            <Icon name="plus" />
          </button>
          <span className="aquarium-quick-actions__divider" aria-hidden="true" />
          <button
            type="button"
            aria-label="Rotate left"
            title="Rotate left"
            onClick={() =>
              updateSelectedDecoration({
                rotation: Math.max(
                  -Math.PI,
                  Number((selectedDecoration.rotation - Math.PI / 12).toFixed(3)),
                ),
              })
            }
          >
            <Icon name="turnLeft" />
          </button>
          <button
            type="button"
            aria-label="Rotate right"
            title="Rotate right"
            onClick={() =>
              updateSelectedDecoration({
                rotation: Math.min(
                  Math.PI,
                  Number((selectedDecoration.rotation + Math.PI / 12).toFixed(3)),
                ),
              })
            }
          >
            <Icon name="turnRight" />
          </button>
          <span className="aquarium-quick-actions__divider" aria-hidden="true" />
          <button
            type="button"
            className="aquarium-quick-actions__delete"
            aria-label="Remove decoration"
            title="Remove decoration"
            onClick={removeSelectedDecoration}
          >
            <Icon name="trash" />
          </button>
          <button
            type="button"
            className="aquarium-quick-actions__close"
            aria-label="Deselect decoration"
            title="Done editing"
            onClick={() => onDecorationSelect?.(null)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}
