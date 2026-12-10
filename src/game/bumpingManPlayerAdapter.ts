import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Stage1ClothPiece } from '../types/game';
import { type ArticulatedCharacter, buildPlayerModel } from './characterFactory';
import type { StationTextureSet } from './textures';

export const BUMPING_MAN_GLB_URL = '/assets/models/bumping_man.glb';

export type BumpingManAnimState =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'land'
  | 'slide'
  | 'bump'
  | 'bumpLeft'
  | 'bumpRight'
  | 'stumble'
  | 'fall'
  | 'wave';

export interface BumpingManSimTelemetry {
  mode: 'menu' | 'playing' | 'paused' | 'gameover' | 'finale';
  delta: number;
  elapsed: number;
  forwardSpeed: number;
  isGrounded: boolean;
  playerVy: number;
  lateralVelocity: number;
  groundSlope: number;
  slideTimer: number;
  dashTimer: number;
  stumbleTimer: number;
  feverActive: boolean;
  sprintActive: boolean;
  bumpVisualTimer?: number;
  bumpVisualSeq?: number;
  bumpVisualSide?: -1 | 1;
  trackFallPhase?: 'none' | 'falling' | 'train_hit';
  trackFallSide?: 'left' | 'right';
  finalePhase?: 'none' | 'hop' | 'walk' | 'wave' | 'missed';
}

export interface BumpingManQualityOptions {
  enableShadows: boolean;
  maxAnisotropy: number;
}

const CLIP_BY_STATE: Record<BumpingManAnimState, string> = {
  idle: 'Idle',
  run: 'Running',
  sprint: 'Sprinting',
  jump: 'Jumping',
  land: 'Landing',
  slide: 'Sliding',
  bump: 'Bumping',
  bumpLeft: 'BumpingLeft',
  bumpRight: 'BumpingRight',
  stumble: 'Stumbling',
  fall: 'Falling',
  wave: 'Wave',
};

const LOOP_STATES = new Set<BumpingManAnimState>([
  'idle',
  'run',
  'sprint',
  'stumble',
  'fall',
  'wave',
]);

// Disjoint bone partition between lower-body locomotion and upper-body torso/arms/hood impact
const LOWER_BODY_BONES = new Set<string>([
  'RootBone',
  'Hips',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
]);

const UPPER_BODY_BONES = new Set<string>([
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'HoodBone',
  'LeftShoulder',
  'LeftUpperArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightUpperArm',
  'RightForeArm',
  'RightHand',
]);

interface ChannelActionEntry {
  state: BumpingManAnimState;
  action: THREE.AnimationAction;
  duration: number;
  isLoop: boolean;
  weight: number;
}

class AnimChannelController {
  public entries: ChannelActionEntry[] = [];
  public byState = new Map<BumpingManAnimState, ChannelActionEntry>();
  public activeState: BumpingManAnimState = 'idle';

  public clear(): void {
    this.entries = [];
    this.byState.clear();
    this.activeState = 'idle';
  }

  public add(state: BumpingManAnimState, action: THREE.AnimationAction, duration: number, isLoop: boolean): void {
    action.enabled = false;
    action.paused = true;
    action.setEffectiveWeight(0);
    if (isLoop) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    const entry: ChannelActionEntry = {
      state,
      action,
      duration: Math.max(0.05, duration),
      isLoop,
      weight: 0,
    };
    this.entries.push(entry);
    this.byState.set(state, entry);
  }

  public forceImmediate(state: BumpingManAnimState): void {
    const target = this.byState.get(state) ?? this.byState.get('idle') ?? this.entries[0];
    if (!target) return;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e === target) {
        e.weight = 1;
        e.action.enabled = true;
        e.action.paused = false;
        e.action.reset().setEffectiveWeight(1).play();
      } else {
        e.weight = 0;
        e.action.setEffectiveWeight(0);
        e.action.paused = true;
        e.action.enabled = false;
      }
    }
    this.activeState = target.state;
  }

  public getActiveNormalizedTime(): number {
    const cur = this.byState.get(this.activeState);
    if (!cur || cur.duration <= 0) return 0;
    return (cur.action.time % cur.duration) / cur.duration;
  }

  public update(
    targetState: BumpingManAnimState,
    blendLambda: number,
    timeScale: number,
    dt: number,
    forceRetrigger = false,
    syncPhaseRatio?: number
  ): void {
    const resolvedTarget =
      this.byState.get(targetState) ?? this.byState.get('idle') ?? this.entries[0];
    if (!resolvedTarget) return;

    const switched = resolvedTarget.state !== this.activeState;
    if (switched || forceRetrigger) {
      const prevNormPhase =
        (this.activeState === 'run' || this.activeState === 'sprint') &&
        (resolvedTarget.state === 'run' || resolvedTarget.state === 'sprint')
          ? this.getActiveNormalizedTime()
          : undefined;

      this.activeState = resolvedTarget.state;
      resolvedTarget.action.enabled = true;
      resolvedTarget.action.paused = false;

      if (!resolvedTarget.isLoop || forceRetrigger) {
        resolvedTarget.action.reset();
      } else if (syncPhaseRatio !== undefined) {
        resolvedTarget.action.time = syncPhaseRatio * resolvedTarget.duration;
      } else if (prevNormPhase !== undefined) {
        resolvedTarget.action.time = prevNormPhase * resolvedTarget.duration;
      }
      resolvedTarget.action.play();
    } else if (syncPhaseRatio !== undefined && resolvedTarget.isLoop) {
      // Gently keep upper-body run/sprint cadence locked to lower-body stride phase
      const desiredTime = syncPhaseRatio * resolvedTarget.duration;
      const curTime = resolvedTarget.action.time % resolvedTarget.duration;
      let diff = desiredTime - curTime;
      if (diff > resolvedTarget.duration * 0.5) diff -= resolvedTarget.duration;
      if (diff < -resolvedTarget.duration * 0.5) diff += resolvedTarget.duration;
      if (Math.abs(diff) > 0.015) {
        resolvedTarget.action.time = THREE.MathUtils.euclideanModulo(
          curTime + diff * Math.min(1, dt * 12),
          resolvedTarget.duration
        );
      }
    }

    resolvedTarget.action.timeScale = timeScale;

    let weightSum = 0;
    const len = this.entries.length;
    for (let i = 0; i < len; i++) {
      const e = this.entries[i];
      const goal = e === resolvedTarget ? 1 : 0;
      e.weight = THREE.MathUtils.damp(e.weight, goal, blendLambda, dt);
      if (e !== resolvedTarget && e.weight < 0.0025) {
        e.weight = 0;
        if (e.action.enabled) {
          e.action.setEffectiveWeight(0);
          e.action.paused = true;
          e.action.enabled = false;
        }
      } else if (e.weight > 0) {
        if (!e.action.enabled) {
          e.action.enabled = true;
          e.action.paused = false;
          e.action.play();
        }
        weightSum += e.weight;
      }
    }

    if (weightSum <= 0.0001) {
      resolvedTarget.weight = 1;
      resolvedTarget.action.enabled = true;
      resolvedTarget.action.paused = false;
      resolvedTarget.action.setEffectiveWeight(1);
      resolvedTarget.action.play();
      return;
    }

    const invSum = 1 / weightSum;
    for (let i = 0; i < len; i++) {
      const e = this.entries[i];
      if (e.weight > 0) {
        e.action.setEffectiveWeight(e.weight * invSum);
      }
    }
  }
}

function splitClipByBones(
  sourceClip: THREE.AnimationClip,
  boneSet: Set<string>,
  suffix: string
): THREE.AnimationClip | null {
  const filteredTracks: THREE.KeyframeTrack[] = [];
  for (let i = 0; i < sourceClip.tracks.length; i++) {
    const track = sourceClip.tracks[i];
    const dotIdx = track.name.indexOf('.');
    const nodeName = dotIdx >= 0 ? track.name.slice(0, dotIdx) : track.name;
    if (boneSet.has(nodeName)) {
      filteredTracks.push(track);
    }
  }
  if (filteredTracks.length === 0) return null;
  return new THREE.AnimationClip(`${sourceClip.name}_${suffix}`, sourceClip.duration, filteredTracks);
}

let cachedGltfPromise: Promise<GLTF | null> | null = null;

/**
 * Preloads `/assets/models/bumping_man.glb` once and shares the parsed GLTF
 * across initializations. Returns `null` on failure so callers fall back
 * safely without rejecting startup.
 */
export function preloadBumpingManGltf(
  url: string = BUMPING_MAN_GLB_URL
): Promise<GLTF | null> {
  if (cachedGltfPromise) return cachedGltfPromise;

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();

  cachedGltfPromise = loader
    .loadAsync(url)
    .then((gltf) => {
      if (!gltf?.scene || !gltf.animations || gltf.animations.length === 0) {
        return null;
      }
      return gltf;
    })
    .catch((err) => {
      console.warn('[BumpingManAdapter] GLB preload failed, using procedural fallback:', err);
      return null;
    });

  return cachedGltfPromise;
}

export function resetBumpingManPreloadCacheForTest(): void {
  cachedGltfPromise = null;
}

/**
 * Adapter bridging the rigged GLB + `THREE.AnimationMixer` character to
 * `GameEngine`'s existing player simulation (`ArticulatedCharacter`).
 * Uses disjoint Lower/Upper animation channels with zero-allocation exponential
 * weight normalization so rapid locomotion, jumps, slides, stumbles, and
 * alternating shoulder bumps blend smoothly without snapping or fighting.
 */
export class BumpingManPlayerAdapter {
  public readonly character: ArticulatedCharacter;
  private readonly fallbackChar: ArticulatedCharacter;
  private readonly gltfContainer: THREE.Group;

  private gltfLoaded = false;
  private disposed = false;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly lowerChannel = new AnimChannelController();
  private readonly upperChannel = new AnimChannelController();

  private currentState: BumpingManAnimState = 'idle';
  private wasGrounded = true;
  private landingTimer = 0;
  private lastBumpSeq = 0;
  private activeBumpState: 'bumpRight' | 'bumpLeft' = 'bumpRight';

  private clothesState: Record<Stage1ClothPiece, boolean> = {
    cap: true,
    jacket: true,
    shorts: true,
  };

  private jacketNodes: THREE.Object3D[] = [];
  private shortsNodes: THREE.Object3D[] = [];
  private capNodes: THREE.Object3D[] = [];
  private wildHairNodes: THREE.Object3D[] = [];
  private gltfMeshes: THREE.Mesh[] = [];
  private gltfTextures: THREE.Texture[] = [];

  private quality: BumpingManQualityOptions;
  private readonly textures: StationTextureSet;

  constructor(
    textures: StationTextureSet,
    quality: BumpingManQualityOptions,
    autoPreload = true
  ) {
    this.textures = textures;
    this.quality = { ...quality };
    this.fallbackChar = buildPlayerModel(textures);

    // Mount fallback character immediately so Frame 1 renders without waiting on network
    const root = this.fallbackChar.root;

    this.gltfContainer = new THREE.Group();
    this.gltfContainer.name = 'BumpingMan_GLB_Holder';
    this.gltfContainer.visible = false;
    // Scale 1.03 matches the original procedural character's ~1.78m height in station doorways/bars
    this.gltfContainer.scale.setScalar(1.03);
    root.add(this.gltfContainer);

    const clothesProxy = {} as Record<Stage1ClothPiece, THREE.Group>;
    (['cap', 'jacket', 'shorts'] as Stage1ClothPiece[]).forEach((piece) => {
      const grp = new THREE.Group();
      Object.defineProperty(grp, 'visible', {
        get: () => this.clothesState[piece],
        set: (v: boolean) => {
          this.setClothVisible(piece, Boolean(v));
        },
      });
      clothesProxy[piece] = grp;
    });

    this.character = {
      ...this.fallbackChar,
      stage1Clothes: clothesProxy,
    };

    if (autoPreload) {
      void this.loadAsync();
    }
  }

  public isUsingGltf(): boolean {
    return this.gltfLoaded;
  }

  public getCurrentAnimState(): BumpingManAnimState {
    return this.currentState;
  }

  public getUpperBodyAnimState(): BumpingManAnimState {
    return this.upperChannel.activeState;
  }

  public getLowerBodyAnimState(): BumpingManAnimState {
    return this.lowerChannel.activeState;
  }

  public async loadAsync(url: string = BUMPING_MAN_GLB_URL): Promise<boolean> {
    const gltf = await preloadBumpingManGltf(url);
    if (this.disposed || !gltf) return false;
    return this.attachLoadedGltf(gltf);
  }

  public attachLoadedGltf(gltf: GLTF): boolean {
    if (this.disposed || this.gltfLoaded) return this.gltfLoaded;

    const scene = gltf.scene;
    if (!scene) return false;

    this.jacketNodes = [];
    this.shortsNodes = [];
    this.capNodes = [];
    this.wildHairNodes = [];
    this.gltfMeshes = [];
    this.gltfTextures = [];
    const seenTextures = new Set<THREE.Texture>();

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        // Prevent frustum-cull pop during fast slides / jumps / tumbles
        mesh.frustumCulled = false;
        mesh.castShadow = this.quality.enableShadows;
        mesh.receiveShadow = this.quality.enableShadows;
        this.gltfMeshes.push(mesh);

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          std.envMapIntensity = 1.05;

          if (obj.name === 'Stage1_Jacket') {
            std.map = this.textures.stage1PigeonJacketGltf;
            std.color.setHex(0xffffff);
            std.roughness = 0.84;
            std.metalness = 0.0;
            std.needsUpdate = true;
          } else if (obj.name === 'Stage1_JacketDetails') {
            std.color.setHex(0x090b0f);
            std.roughness = 0.86;
            std.metalness = 0.0;
            std.needsUpdate = true;
          } else if (obj.name === 'Stage1_JacketTrim') {
            std.color.setHex(0x1f242c);
            std.roughness = 0.72;
            std.metalness = 0.0;
            std.needsUpdate = true;
          } else if (obj.name === 'Stage1_Cap') {
            std.map = this.textures.stage1WhitePyramidCapGltf;
            std.color.setHex(0xffffff);
            std.roughness = 0.72;
            std.metalness = 0.0;
            std.needsUpdate = true;
          }

          const texList = [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.metalnessMap,
            std.emissiveMap,
          ];
          for (const t of texList) {
            if (
              t &&
              t !== this.textures.stage1PigeonJacketGltf &&
              t !== this.textures.stage1WhitePyramidCapGltf &&
              !seenTextures.has(t)
            ) {
              seenTextures.add(t);
              t.anisotropy = this.quality.maxAnisotropy;
              t.needsUpdate = true;
              this.gltfTextures.push(t);
            }
          }
        }
      }

      if (
        obj.name === 'Stage1_Jacket' ||
        obj.name === 'Stage1_JacketDetails' ||
        obj.name === 'Stage1_JacketTrim'
      ) {
        this.jacketNodes.push(obj);
      } else if (obj.name === 'Stage1_Shorts') {
        this.shortsNodes.push(obj);
      } else if (obj.name === 'Stage1_Cap') {
        this.capNodes.push(obj);
      } else if (obj.name === 'Stage1_CapBadge') {
        // Hide the rectangular badge box so the green pyramid painted on the white crown is clean & flush
        obj.visible = false;
      } else if (obj.name === 'Stage1_WildHair') {
        this.wildHairNodes.push(obj);
      }
    });

    this.gltfContainer.add(scene);

    // Setup single AnimationMixer and split every clip once into disjoint Lower/Upper sub-clips
    const mixer = new THREE.AnimationMixer(scene);
    this.mixer = mixer;
    this.lowerChannel.clear();
    this.upperChannel.clear();

    const clipMap = new Map<string, THREE.AnimationClip>();
    for (const clip of gltf.animations) {
      clipMap.set(clip.name.toLowerCase(), clip);
    }

    (Object.keys(CLIP_BY_STATE) as BumpingManAnimState[]).forEach((state) => {
      const targetName = CLIP_BY_STATE[state].toLowerCase();
      // Gracefully fall back from bumpLeft/bumpRight to 'bumping' if older clip set is passed
      const clip =
        clipMap.get(targetName) ??
        ((state === 'bumpLeft' || state === 'bumpRight') ? clipMap.get('bumping') : undefined);
      if (!clip) return;

      const isLoop = LOOP_STATES.has(state);
      const lowerClip = splitClipByBones(clip, LOWER_BODY_BONES, 'lower');
      const upperClip = splitClipByBones(clip, UPPER_BODY_BONES, 'upper');

      if (lowerClip) {
        this.lowerChannel.add(state, mixer.clipAction(lowerClip), clip.duration, isLoop);
      }
      if (upperClip) {
        this.upperChannel.add(state, mixer.clipAction(upperClip), clip.duration, isLoop);
      }
    });

    this.lowerChannel.forceImmediate('idle');
    this.upperChannel.forceImmediate('idle');
    this.currentState = 'idle';
    mixer.update(0.016);

    // Hide fallback rig geometry once GLB rig is active (keeping shadow plane intact)
    this.fallbackChar.rig.visible = false;
    this.gltfContainer.visible = true;
    this.gltfLoaded = true;
    this.syncClothesToGltf();

    return true;
  }

  public setClothVisible(piece: Stage1ClothPiece, visible: boolean): void {
    this.clothesState[piece] = visible;
    if (this.fallbackChar.stage1Clothes?.[piece]) {
      this.fallbackChar.stage1Clothes[piece].visible = visible;
    }
    this.syncClothesToGltf();
  }

  public resetClothes(): void {
    this.clothesState = { cap: true, jacket: true, shorts: true };
    if (this.fallbackChar.stage1Clothes) {
      this.fallbackChar.stage1Clothes.cap.visible = true;
      this.fallbackChar.stage1Clothes.jacket.visible = true;
      this.fallbackChar.stage1Clothes.shorts.visible = true;
    }
    this.syncClothesToGltf();
  }

  private syncClothesToGltf(): void {
    if (!this.gltfLoaded) return;
    for (const n of this.jacketNodes) n.visible = this.clothesState.jacket;
    for (const n of this.shortsNodes) n.visible = this.clothesState.shorts;
    for (const n of this.capNodes) n.visible = this.clothesState.cap;
    for (const n of this.wildHairNodes) n.visible = !this.clothesState.cap;
  }

  public applyQuality(options: BumpingManQualityOptions): void {
    this.quality = { ...options };
    for (const mesh of this.gltfMeshes) {
      mesh.castShadow = options.enableShadows;
      mesh.receiveShadow = options.enableShadows;
    }
    for (const tex of this.gltfTextures) {
      if (tex.anisotropy !== options.maxAnisotropy) {
        tex.anisotropy = options.maxAnisotropy;
        tex.needsUpdate = true;
      }
    }
  }

  public resetTransformsAndIdle(): void {
    this.wasGrounded = true;
    this.landingTimer = 0;
    this.lastBumpSeq = 0;
    this.activeBumpState = 'bumpRight';
    this.currentState = 'idle';
    this.gltfContainer.position.set(0, 0, 0);
    this.gltfContainer.rotation.set(0, 0, 0);
    this.lowerChannel.forceImmediate('idle');
    this.upperChannel.forceImmediate('idle');
    this.mixer?.update(0.016);
  }

  public update(sim: BumpingManSimTelemetry): void {
    if (!this.gltfLoaded || !this.mixer) return;
    if (sim.mode === 'paused') return;

    const dt = Math.min(0.05, Math.max(0, sim.delta));

    // Landing edge trigger when touching ground from a jump/drop
    if (!this.wasGrounded && sim.isGrounded && sim.slideTimer <= 0 && sim.dashTimer <= 0) {
      this.landingTimer = 0.24;
    }
    this.wasGrounded = sim.isGrounded;

    if (this.landingTimer > 0) {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }

    // Track bump impact re-trigger sequence & left/right shoulder side
    const bumpSeq = sim.bumpVisualSeq ?? 0;
    let forceBumpRetrigger = false;
    if (bumpSeq !== this.lastBumpSeq) {
      this.lastBumpSeq = bumpSeq;
      if (bumpSeq > 0) {
        forceBumpRetrigger = true;
        this.activeBumpState = (sim.bumpVisualSide ?? 1) < 0 ? 'bumpLeft' : 'bumpRight';
      }
    } else if (sim.bumpVisualSide !== undefined && (sim.dashTimer > 0 || (sim.bumpVisualTimer ?? 0) > 0)) {
      this.activeBumpState = sim.bumpVisualSide < 0 ? 'bumpLeft' : 'bumpRight';
    }

    const isBumpActive = sim.dashTimer > 0 || (sim.bumpVisualTimer ?? 0) > 0;

    // 1. Determine Lower-Body locomotion state strictly from existing simulation telemetry
    let lowerTarget: BumpingManAnimState = 'idle';
    let lowerLambda = 16; // snappy ~0.12-0.18s smooth exponential blend
    let lowerTimeScale = 1.0;

    if (sim.finalePhase && sim.finalePhase !== 'none') {
      if (sim.finalePhase === 'hop') {
        lowerTarget = 'jump';
        lowerLambda = 20;
      } else if (sim.finalePhase === 'walk') {
        lowerTarget = 'run';
        lowerLambda = 14;
        lowerTimeScale = 0.72;
      } else if (sim.finalePhase === 'wave') {
        lowerTarget = 'wave';
        lowerLambda = 12;
      } else {
        lowerTarget = 'stumble';
        lowerLambda = 14;
        lowerTimeScale = 0.65;
      }
    } else if (sim.trackFallPhase && sim.trackFallPhase !== 'none') {
      lowerTarget = 'fall';
      lowerLambda = 22;
      lowerTimeScale = 1.15;
    } else if (sim.mode === 'menu' || sim.mode === 'gameover') {
      lowerTarget = 'idle';
      lowerLambda = 10;
      lowerTimeScale = 1.0;
    } else if (sim.slideTimer > 0) {
      lowerTarget = 'slide';
      lowerLambda = 26; // brisk tuck under low barriers without snapping
      lowerTimeScale = 1.0;
    } else if (!sim.isGrounded) {
      lowerTarget = 'jump';
      lowerLambda = 22;
      // Match airborne arc progression dynamically to vertical velocity
      lowerTimeScale =
        sim.playerVy > 3.5 ? 1.18 : sim.playerVy < -3.5 ? 1.12 : 0.72;
    } else if (sim.stumbleTimer > 0) {
      lowerTarget = 'stumble';
      lowerLambda = 22;
      lowerTimeScale = 1.2;
    } else if (this.landingTimer > 0) {
      lowerTarget = 'land';
      lowerLambda = 28;
      lowerTimeScale = 1.18;
    } else if (sim.forwardSpeed > 0.2) {
      const isSprint =
        sim.sprintActive || sim.feverActive || sim.forwardSpeed >= 11.4;
      lowerTarget = isSprint ? 'sprint' : 'run';
      lowerLambda = 14;
      lowerTimeScale = isSprint
        ? THREE.MathUtils.clamp(sim.forwardSpeed / 12.6, 0.85, 1.45)
        : THREE.MathUtils.clamp(sim.forwardSpeed / 9.0, 0.74, 1.38);
    } else {
      lowerTarget = 'idle';
      lowerLambda = 10;
    }

    // 2. Determine Upper-Body channel: follows Lower-Body cleanly EXCEPT during shoulder-bump impacts!
    // During slides/falls/finales, preserve full-body slide/fall/wave readability.
    let upperTarget: BumpingManAnimState = lowerTarget;
    let upperLambda = lowerLambda;
    let upperTimeScale = lowerTimeScale;

    const allowUpperBumpOverride =
      sim.mode === 'playing' &&
      (!sim.finalePhase || sim.finalePhase === 'none') &&
      (!sim.trackFallPhase || sim.trackFallPhase === 'none') &&
      sim.slideTimer <= 0 &&
      isBumpActive;

    if (allowUpperBumpOverride) {
      upperTarget = this.activeBumpState;
      upperLambda = 32; // explosive arcade snap-in (~0.06s smooth ramp)
      upperTimeScale = 1.08;
    } else if (sim.stumbleTimer > 0 && lowerTarget === 'stumble') {
      upperTarget = 'stumble';
      upperLambda = 22;
      upperTimeScale = 1.2;
    }

    // Update both disjoint bone channels with zero heap allocations
    this.lowerChannel.update(lowerTarget, lowerLambda, lowerTimeScale, dt, false);

    const syncUpperPhase =
      !allowUpperBumpOverride &&
      (upperTarget === 'run' || upperTarget === 'sprint') &&
      (lowerTarget === 'run' || lowerTarget === 'sprint')
        ? this.lowerChannel.getActiveNormalizedTime()
        : undefined;

    this.upperChannel.update(
      upperTarget,
      upperLambda,
      upperTimeScale,
      dt,
      allowUpperBumpOverride && forceBumpRetrigger,
      syncUpperPhase
    );

    this.currentState = allowUpperBumpOverride ? 'bump' : this.lowerChannel.activeState;

    // Subtle procedural secondary root tilt matching lane banking, slopes & track-falls
    if (sim.trackFallPhase === 'falling') {
      const sideSign = sim.trackFallSide === 'left' ? -1 : 1;
      this.gltfContainer.rotation.z -= sideSign * dt * 11.5;
      this.gltfContainer.rotation.x += dt * 5.8;
    } else if (sim.trackFallPhase === 'train_hit') {
      this.gltfContainer.rotation.y += dt * 20;
      this.gltfContainer.rotation.z += dt * 16;
      this.gltfContainer.rotation.x += dt * 13;
    } else {
      const targetRoll =
        sim.mode === 'playing' && sim.isGrounded && sim.slideTimer <= 0
          ? THREE.MathUtils.clamp(-sim.lateralVelocity * 0.028, -0.22, 0.22)
          : 0;
      const targetPitch =
        sim.mode === 'playing' && sim.isGrounded ? sim.groundSlope * 0.45 : 0;
      this.gltfContainer.rotation.z = THREE.MathUtils.damp(
        this.gltfContainer.rotation.z,
        targetRoll,
        14,
        dt
      );
      this.gltfContainer.rotation.x = THREE.MathUtils.damp(
        this.gltfContainer.rotation.x,
        targetPitch,
        12,
        dt
      );
      this.gltfContainer.rotation.y = THREE.MathUtils.damp(
        this.gltfContainer.rotation.y,
        0,
        14,
        dt
      );
    }

    if (dt > 0) {
      this.mixer.update(dt);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.lowerChannel.clear();
    this.upperChannel.clear();
    for (const mesh of this.gltfMeshes) {
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        mat?.dispose();
      }
    }
    for (const tex of this.gltfTextures) {
      tex.dispose();
    }
    this.gltfMeshes = [];
    this.gltfTextures = [];
  }
}
