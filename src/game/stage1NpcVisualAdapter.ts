import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { NpcArchetype } from '../types/game';
import type { ArticulatedCharacter } from './characterFactory';
import type { RunnerNpc } from './npcTypes';

export const STAGE1_UPGRADED_NPC_ARCHETYPES = [
  'salaryman',
  'headphone_guy',
  'tourist',
  'ramen_customer',
] as const;

export type Stage1UpgradedNpcArchetype = (typeof STAGE1_UPGRADED_NPC_ARCHETYPES)[number];

export const STAGE1_NPC_GLB_URLS: Record<Stage1UpgradedNpcArchetype, string> = {
  salaryman: '/assets/models/npc_salaryman.glb',
  headphone_guy: '/assets/models/npc_headphone_guy.glb',
  tourist: '/assets/models/npc_tourist.glb',
  ramen_customer: '/assets/models/npc_ramen_customer.glb',
};

export function isStage1UpgradedNpcArchetype(
  archetype: NpcArchetype
): archetype is Stage1UpgradedNpcArchetype {
  return (
    archetype === 'salaryman' ||
    archetype === 'headphone_guy' ||
    archetype === 'tourist' ||
    archetype === 'ramen_customer'
  );
}

export type NpcAnimClipState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'stumble'
  | 'fall'
  | 'floorLie'
  | 'getUp';

export interface NpcVisualQualityOptions {
  enableShadows: boolean;
  maxAnisotropy: number;
}

const CLIP_BY_STATE: Record<NpcAnimClipState, string> = {
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  stumble: 'Stumble',
  fall: 'Fall',
  floorLie: 'FloorLie',
  getUp: 'GetUp',
};

const LOOP_STATES = new Set<NpcAnimClipState>([
  'idle',
  'walk',
  'run',
  'stumble',
  'fall',
  'floorLie',
]);

interface NpcChannelEntry {
  state: NpcAnimClipState;
  action: THREE.AnimationAction;
  duration: number;
  isLoop: boolean;
  weight: number;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

class NpcAnimChannelController {
  public entries: NpcChannelEntry[] = [];
  public byState = new Map<NpcAnimClipState, NpcChannelEntry>();
  public activeState: NpcAnimClipState = 'walk';

  public clear(): void {
    this.entries = [];
    this.byState.clear();
    this.activeState = 'walk';
  }

  public add(
    state: NpcAnimClipState,
    action: THREE.AnimationAction,
    duration: number,
    isLoop: boolean
  ): void {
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
    const entry: NpcChannelEntry = {
      state,
      action,
      duration: Math.max(0.05, duration),
      isLoop,
      weight: 0,
    };
    this.entries.push(entry);
    this.byState.set(state, entry);
  }

  public forceImmediate(state: NpcAnimClipState, initialPhaseRatio = 0): void {
    const target =
      this.byState.get(state) ?? this.byState.get('walk') ?? this.byState.get('idle') ?? this.entries[0];
    if (!target) return;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e === target) {
        e.weight = 1;
        e.action.enabled = true;
        e.action.paused = false;
        e.action.reset();
        if (e.isLoop && initialPhaseRatio > 0) {
          e.action.time = (initialPhaseRatio % 1) * e.duration;
        }
        e.action.setEffectiveWeight(1).play();
      } else {
        e.weight = 0;
        e.action.setEffectiveWeight(0);
        e.action.paused = true;
        e.action.enabled = false;
      }
    }
    this.activeState = target.state;
  }

  public getClipDuration(state: NpcAnimClipState): number {
    return this.byState.get(state)?.duration ?? 1.0;
  }

  public getActiveNormalizedTime(): number {
    const cur = this.byState.get(this.activeState);
    if (!cur || cur.duration <= 0) return 0;
    return (cur.action.time % cur.duration) / cur.duration;
  }

  public update(
    targetState: NpcAnimClipState,
    blendLambda: number,
    timeScale: number,
    dt: number,
    forceReset = false
  ): void {
    const resolvedTarget =
      this.byState.get(targetState) ??
      this.byState.get('walk') ??
      this.byState.get('idle') ??
      this.entries[0];
    if (!resolvedTarget) return;

    const switched = resolvedTarget.state !== this.activeState;
    if (switched || forceReset) {
      const prevNormPhase =
        (this.activeState === 'walk' || this.activeState === 'run') &&
        (resolvedTarget.state === 'walk' || resolvedTarget.state === 'run')
          ? this.getActiveNormalizedTime()
          : undefined;

      this.activeState = resolvedTarget.state;
      resolvedTarget.action.enabled = true;
      resolvedTarget.action.paused = false;

      if (!resolvedTarget.isLoop || forceReset) {
        resolvedTarget.action.reset();
      } else if (prevNormPhase !== undefined) {
        resolvedTarget.action.time = prevNormPhase * resolvedTarget.duration;
      }
      resolvedTarget.action.play();
    }

    resolvedTarget.action.timeScale = timeScale;

    let weightSum = 0;
    const len = this.entries.length;
    for (let i = 0; i < len; i++) {
      const e = this.entries[i];
      const goal = e === resolvedTarget ? 1 : 0;
      e.weight = THREE.MathUtils.damp(e.weight, goal, blendLambda, dt);
      if (e !== resolvedTarget && e.weight < 0.003) {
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

const cachedGltfPromises = new Map<Stage1UpgradedNpcArchetype, Promise<GLTF | null>>();
const sharedTemplateTextures = new Map<Stage1UpgradedNpcArchetype, THREE.Texture[]>();

/**
 * Preloads the GLB asset once per upgraded Stage 1 NPC archetype and shares the
 * parsed template + GPU textures/geometries/materials across all pooled clones.
 * Returns `null` on failure so callers keep the procedural fallback model active.
 */
export function preloadStage1NpcGltf(
  archetype: Stage1UpgradedNpcArchetype,
  url: string = STAGE1_NPC_GLB_URLS[archetype]
): Promise<GLTF | null> {
  const existing = cachedGltfPromises.get(archetype);
  if (existing) return existing;

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();

  const promise = loader
    .loadAsync(url)
    .then((gltf) => {
      if (!gltf?.scene || !gltf.animations || gltf.animations.length === 0) {
        return null;
      }
      const seenTex = new Set<THREE.Texture>();
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          std.envMapIntensity = 1.05;
          const texs = [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.metalnessMap,
            std.emissiveMap,
          ];
          for (const t of texs) {
            if (t) seenTex.add(t);
          }
        }
      });
      sharedTemplateTextures.set(archetype, Array.from(seenTex));
      return gltf;
    })
    .catch((err) => {
      console.warn(`[Stage1NpcAdapter] GLB preload failed for ${archetype}, using fallback:`, err);
      return null;
    });

  cachedGltfPromises.set(archetype, promise);
  return promise;
}

export function preloadAllStage1NpcGltfs(): Promise<(GLTF | null)[]> {
  return Promise.all(STAGE1_UPGRADED_NPC_ARCHETYPES.map((arch) => preloadStage1NpcGltf(arch)));
}

export function resetStage1NpcPreloadCacheForTest(): void {
  cachedGltfPromises.clear();
  sharedTemplateTextures.clear();
}

/**
 * Bridges a rigged GLB + `THREE.AnimationMixer` character to an existing pooled
 * `RunnerNpc` simulation (`ArticulatedCharacter`).
 *
 * - Shares geometries, materials, and textures across pooled clones of the same archetype.
 * - Activates ONLY when Stage 1 is active and the NPC is not sliced (Stages 2–5 stay 100% untouched).
 * - Preserves existing hitboxes, collision detection, AI, mass, and chain-reaction physics.
 * - Automatically falls back to the procedural model if the GLB asset fails to load.
 */
export class Stage1NpcVisualAdapter {
  public readonly archetype: Stage1UpgradedNpcArchetype;
  private readonly fallbackChar: ArticulatedCharacter;
  private readonly gltfPivot: THREE.Group;

  private clonedScene: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly channel = new NpcAnimChannelController();

  private headBone: THREE.Object3D | null = null;
  private neckBone: THREE.Object3D | null = null;
  private spineBone: THREE.Object3D | null = null;
  private ramenBowlNode: THREE.Object3D | null = null;
  private gltfMeshes: THREE.Mesh[] = [];

  private gltfLoaded = false;
  private stage1Enabled = false;
  private slicedOverride = false;
  private disposed = false;
  private quality: NpcVisualQualityOptions;
  private initialPhaseOffset: number;

  constructor(
    archetype: Stage1UpgradedNpcArchetype,
    fallbackChar: ArticulatedCharacter,
    quality: NpcVisualQualityOptions = { enableShadows: true, maxAnisotropy: 4 },
    autoPreload = true
  ) {
    this.archetype = archetype;
    this.fallbackChar = fallbackChar;
    this.quality = { ...quality };
    this.initialPhaseOffset = Math.random();

    this.gltfPivot = new THREE.Group();
    this.gltfPivot.name = `Npc_${archetype}_GLB_Pivot`;
    this.gltfPivot.visible = false;
    this.fallbackChar.root.add(this.gltfPivot);

    if (autoPreload) {
      void this.loadAsync();
    }
  }

  public isUsingGltf(): boolean {
    return this.gltfLoaded;
  }

  public isActiveVisual(): boolean {
    return this.gltfLoaded && this.stage1Enabled && !this.slicedOverride;
  }

  public getCurrentAnimState(): NpcAnimClipState {
    return this.channel.activeState;
  }

  public async loadAsync(url?: string): Promise<boolean> {
    const gltf = await preloadStage1NpcGltf(this.archetype, url);
    if (this.disposed || !gltf) return false;
    return this.attachLoadedGltf(gltf);
  }

  public attachLoadedGltf(gltf: GLTF): boolean {
    if (this.disposed || this.gltfLoaded) return this.gltfLoaded;
    if (!gltf?.scene || !gltf.animations || gltf.animations.length === 0) return false;

    const cloned = SkeletonUtils.clone(gltf.scene);
    this.clonedScene = cloned;
    this.gltfMeshes = [];
    this.headBone = null;
    this.neckBone = null;
    this.spineBone = null;
    this.ramenBowlNode = null;

    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
        mesh.castShadow = this.quality.enableShadows;
        mesh.receiveShadow = this.quality.enableShadows;
        this.gltfMeshes.push(mesh);
      }
      if (obj.name === 'Head') this.headBone = obj;
      else if (obj.name === 'Neck') this.neckBone = obj;
      else if (obj.name === 'Spine') this.spineBone = obj;
      else if (obj.name === 'NpcProp_RamenBowl') this.ramenBowlNode = obj;
    });

    const texList = sharedTemplateTextures.get(this.archetype);
    if (texList) {
      for (const t of texList) {
        if (t.anisotropy !== this.quality.maxAnisotropy) {
          t.anisotropy = this.quality.maxAnisotropy;
          t.needsUpdate = true;
        }
      }
    }

    this.gltfPivot.add(cloned);

    const mixer = new THREE.AnimationMixer(cloned);
    this.mixer = mixer;
    this.channel.clear();

    const clipMap = new Map<string, THREE.AnimationClip>();
    for (const clip of gltf.animations) {
      clipMap.set(clip.name.toLowerCase(), clip);
    }

    (Object.keys(CLIP_BY_STATE) as NpcAnimClipState[]).forEach((state) => {
      const targetName = CLIP_BY_STATE[state].toLowerCase();
      const clip = clipMap.get(targetName);
      if (!clip) return;
      this.channel.add(state, mixer.clipAction(clip), clip.duration, LOOP_STATES.has(state));
    });

    this.channel.forceImmediate('walk', this.initialPhaseOffset);
    mixer.update(0.016);

    this.gltfLoaded = true;
    this.syncActiveVisibility();
    return true;
  }

  public setStage1Enabled(enabled: boolean): void {
    this.stage1Enabled = enabled;
    this.syncActiveVisibility();
  }

  public setSlicedOverride(sliced: boolean): void {
    this.slicedOverride = sliced;
    this.syncActiveVisibility();
  }

  private syncActiveVisibility(): void {
    const showGlb = this.isActiveVisual();
    this.gltfPivot.visible = showGlb;
    this.fallbackChar.rig.visible = !showGlb;
  }

  public applyQuality(options: NpcVisualQualityOptions): void {
    this.quality = { ...options };
    for (const mesh of this.gltfMeshes) {
      mesh.castShadow = options.enableShadows;
      mesh.receiveShadow = options.enableShadows;
    }
    const texList = sharedTemplateTextures.get(this.archetype);
    if (texList) {
      for (const tex of texList) {
        if (tex.anisotropy !== options.maxAnisotropy) {
          tex.anisotropy = options.maxAnisotropy;
          tex.needsUpdate = true;
        }
      }
    }
  }

  public resetToPatrol(phaseRatio?: number): void {
    this.slicedOverride = false;
    this.gltfPivot.position.set(0, 0, 0);
    this.gltfPivot.rotation.set(0, 0, 0);
    if (this.clonedScene) {
      this.clonedScene.position.set(0, 0, 0);
    }
    if (this.ramenBowlNode) {
      this.ramenBowlNode.visible = this.fallbackChar.ramenBowl
        ? this.fallbackChar.ramenBowl.visible
        : true;
    }
    if (this.gltfLoaded && this.mixer) {
      this.channel.forceImmediate('walk', phaseRatio ?? this.initialPhaseOffset);
      this.mixer.update(0.016);
    }
    this.syncActiveVisibility();
  }

  public update(npc: RunnerNpc, delta: number, elapsed: number, playerPos: THREE.Vector3): void {
    if (this.slicedOverride !== npc.isSliced) {
      this.slicedOverride = npc.isSliced;
      this.syncActiveVisibility();
    }
    if (!this.isActiveVisual() || !this.mixer || !this.clonedScene) return;

    const dt = Math.min(0.05, Math.max(0.0001, delta));

    // Sync removable ramen bowl prop when bumped
    if (this.ramenBowlNode) {
      this.ramenBowlNode.visible = this.fallbackChar.ramenBowl
        ? this.fallbackChar.ramenBowl.visible
        : true;
    }

    let targetState: NpcAnimClipState = 'walk';
    let blendLambda = 13;
    let timeScale = 1.0;

    if (npc.aiState === 'knocked') {
      const horizSpeed = Math.hypot(npc.knockVel.x, npc.knockVel.z);
      const isAirborneOrSliding = npc.pos.y > 0.12 || horizSpeed > 2.4;

      if (isAirborneOrSliding) {
        targetState = 'fall';
        blendLambda = 20;
        timeScale = 1.15;
        // Spin cleanly around hip center of mass while airborne
        this.gltfPivot.position.y = THREE.MathUtils.damp(this.gltfPivot.position.y, 0.9, 20, dt);
        this.clonedScene.position.y = -this.gltfPivot.position.y;
        this.gltfPivot.rotation.y = normalizeAngle(
          this.gltfPivot.rotation.y + npc.spinRate * dt
        );
        this.gltfPivot.rotation.x = normalizeAngle(
          this.gltfPivot.rotation.x + (npc.rollRate || 9) * dt
        );
        this.gltfPivot.rotation.z = normalizeAngle(
          this.gltfPivot.rotation.z + (npc.rollRate || 9) * 0.6 * dt
        );
      } else {
        // Settle cleanly onto floor without spinning!
        targetState = 'floorLie';
        blendLambda = 16;
        timeScale = 1.0;
        this.gltfPivot.position.y = THREE.MathUtils.damp(this.gltfPivot.position.y, 0, 16, dt);
        this.clonedScene.position.y = -this.gltfPivot.position.y;
        this.gltfPivot.rotation.x = THREE.MathUtils.damp(
          normalizeAngle(this.gltfPivot.rotation.x),
          0,
          16,
          dt
        );
        this.gltfPivot.rotation.z = THREE.MathUtils.damp(
          normalizeAngle(this.gltfPivot.rotation.z),
          0,
          16,
          dt
        );
      }
    } else if (npc.aiState === 'getting_up') {
      targetState = 'getUp';
      blendLambda = 16;
      const getUpDur = this.channel.getClipDuration('getUp');
      const simDur = Math.max(0.28, npc.stateDuration || 0.55);
      timeScale = THREE.MathUtils.clamp(getUpDur / simDur, 0.8, 2.4);

      this.gltfPivot.position.y = THREE.MathUtils.damp(this.gltfPivot.position.y, 0, 18, dt);
      this.clonedScene.position.y = -this.gltfPivot.position.y;
      this.gltfPivot.rotation.x = THREE.MathUtils.damp(
        normalizeAngle(this.gltfPivot.rotation.x),
        0,
        16,
        dt
      );
      this.gltfPivot.rotation.y = THREE.MathUtils.damp(
        normalizeAngle(this.gltfPivot.rotation.y),
        0,
        10,
        dt
      );
      this.gltfPivot.rotation.z = THREE.MathUtils.damp(
        normalizeAngle(this.gltfPivot.rotation.z),
        0,
        16,
        dt
      );
    } else {
      // Upright locomotion / stumble / surprised / recovering
      this.gltfPivot.rotation.x = THREE.MathUtils.damp(
        normalizeAngle(this.gltfPivot.rotation.x),
        0,
        18,
        dt
      );
      this.gltfPivot.rotation.y = THREE.MathUtils.damp(
        normalizeAngle(this.gltfPivot.rotation.y),
        0,
        16,
        dt
      );
      this.clonedScene.position.y = 0;

      if (npc.aiState === 'stumbling') {
        targetState = 'stumble';
        blendLambda = 20;
        timeScale = 1.2;
        this.gltfPivot.position.y = 0;
        this.gltfPivot.rotation.z = Math.sin(elapsed * 18 + npc.id) * 0.14;
      } else if (npc.aiState === 'surprised') {
        targetState = 'idle';
        blendLambda = 22;
        const dur = Math.max(0.15, npc.stateDuration || 0.24);
        const t = THREE.MathUtils.clamp(1 - npc.stateTimer / dur, 0, 1);
        this.gltfPivot.position.y = Math.sin(t * Math.PI) * 0.16;
        this.gltfPivot.rotation.z = npc.turnBank;
      } else if (npc.aiState === 'panicking' || npc.aiState === 'chase' || npc.aiState === 'lunging') {
        targetState = 'run';
        blendLambda = 16;
        timeScale = npc.aiState === 'panicking' ? 1.22 : 1.05;
        this.gltfPivot.position.y = 0;
        this.gltfPivot.rotation.z = npc.turnBank;
      } else if (npc.aiState === 'recovering') {
        targetState = 'walk';
        blendLambda = 12;
        timeScale = 0.58;
        this.gltfPivot.position.y = 0;
        this.gltfPivot.rotation.z = npc.turnBank;
      } else if (npc.baseSpeed < 0.25) {
        targetState = 'idle';
        blendLambda = 10;
        this.gltfPivot.position.y = 0;
        this.gltfPivot.rotation.z = npc.turnBank;
      } else {
        targetState = npc.baseSpeed >= 3.2 ? 'run' : 'walk';
        blendLambda = 12;
        timeScale =
          targetState === 'run'
            ? THREE.MathUtils.clamp(npc.baseSpeed / 3.8, 0.82, 1.35)
            : THREE.MathUtils.clamp(npc.baseSpeed / 2.2, 0.72, 1.38);
        this.gltfPivot.position.y = 0;
        this.gltfPivot.rotation.z = npc.turnBank;
      }
    }

    this.channel.update(targetState, blendLambda, timeScale, dt);
    this.mixer.update(dt);

    // Post-mixer procedural bone accents: smooth head look-at-player & subtle turn lean
    if (
      npc.aiState !== 'knocked' &&
      npc.aiState !== 'getting_up' &&
      npc.aiState !== 'stumbling'
    ) {
      if (this.spineBone && Math.abs(npc.turnBank) > 0.002) {
        this.spineBone.rotation.z += npc.turnBank * 0.35;
      }
      if (this.headBone && npc.lookAtPlayerWeight > 0.02 && npc.aiState !== 'panicking') {
        const angleToPlayer = Math.atan2(playerPos.x - npc.pos.x, playerPos.z - npc.pos.z);
        const localHeadYaw =
          THREE.MathUtils.clamp(normalizeAngle(angleToPlayer - npc.yaw), -0.78, 0.78) *
          npc.lookAtPlayerWeight;
        if (this.neckBone) {
          this.neckBone.rotation.y += localHeadYaw * 0.35;
        }
        this.headBone.rotation.y += localHeadYaw * 0.65;
        if (this.archetype === 'headphone_guy') {
          this.headBone.rotation.x = THREE.MathUtils.lerp(
            this.headBone.rotation.x,
            -0.04,
            npc.lookAtPlayerWeight * 0.85
          );
        }
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.channel.clear();
    this.gltfPivot.removeFromParent();
    this.gltfMeshes = [];
    this.clonedScene = null;
    this.headBone = null;
    this.neckBone = null;
    this.spineBone = null;
    this.ramenBowlNode = null;
  }
}
