import * as THREE from 'three';
import {
  DrunkGearPiece,
  GaijinGearPiece,
  NpcArchetype,
  ResolvedQualityTier,
  SamuraiArmorPiece,
  Stage1ClothPiece,
  Stage2ClothPiece,
  StationZoneId,
} from '../types/game';
import { buildNpcModel } from './characterFactory';
import { pickRandomDialogue } from './npcDialogue';
import { LANE_XS, RunnerObstacle } from './runnerWorld';
import { StationTextureSet } from './textures';
import { createNpcPhysicsConfig } from './npcConfig';
import { pickSafeSpawnLane, updateNpcAi } from './npcAi';
import {
  NPCPhysicsController,
  PairCollisionEvent,
} from './npcPhysics';
import { updateNpcAnimation } from './npcAnimation';
import { DensitySnapshot, NPCDensityController } from './npcDensity';
import {
  ComedianGagVariant,
  EnemyProjectile,
  NPCPhysicsConfig,
  NpcStageRuleFlags,
  RunnerNpc,
} from './npcTypes';
import {
  isStage1UpgradedNpcArchetype,
  type NpcVisualQualityOptions,
  preloadAllStage1NpcGltfs,
  Stage1NpcVisualAdapter,
} from './stage1NpcVisualAdapter';

export type { DensitySnapshot, CrowdDensityTier } from './npcDensity';

export type {
  RunnerNpc,
  NpcBehaviorClass,
  NpcStatsConfig,
  NPCPhysicsConfig,
  EnemyProjectile,
} from './npcTypes';
export { NPCPhysicsController } from './npcPhysics';
export type { PairCollisionEvent } from './npcPhysics';

interface DroppedProp {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  duration: number;
}

const COMEDIAN_GAGS: readonly ComedianGagVariant[] = [
  'helicopter_spin',
  'briefcase_explosion',
  'exaggerated_stumble',
  'dramatic_knees',
  'combo_jackpot',
  'backflip_recovery',
];

const POOL_RECIPE: [NpcArchetype, number][] = [
  ['salaryman', 7],
  ['headphone_guy', 5],
  ['tourist', 5],
  ['sleeping_salaryman', 3],
  ['sumo', 3],
  ['ramen_customer', 4],
  ['ninja', 6],
  ['chikan_otoko', 4],
  ['schoolgirl', 5],
  ['elderly_woman', 3],
  ['station_staff', 5],
  ['security_guard', 3],
  ['delivery_worker', 3],
  ['angry_commuter', 4],
  ['comedian', 3],
];

export class NpcManager {
  private scene: THREE.Scene;
  private pool: RunnerNpc[] = [];
  public readonly densityController = new NPCDensityController();
  private projectiles: EnemyProjectile[] = [];
  private droppedProps: DroppedProp[] = [];
  private shockwaveRing: THREE.Mesh;
  private shockwaveAge = -1;
  private nextSpawnZ = -28;
  private hitTokenSeq = 1;
  private comedianGagSeq = 0;
  private qualityTier: ResolvedQualityTier = 'high';
  private visualQuality: NpcVisualQualityOptions = { enableShadows: true, maxAnisotropy: 4 };
  private chainImpactCounts = new Map<number, number>();

  private ruleFlags: NpcStageRuleFlags = {
    onlyStaffFoul: false,
    staffBumpable: false,
    chikanInstantLose: false,
    isSamuraiStage: false,
    isDrunkStage: false,
    isGaijinStage: false,
    isStage1: false,
  };
  private indicatorsEnabled = true;
  private totalDistance = 520;
  private groundYFn: (z: number) => number = () => 0;

  // Shared geometries/materials for dropped ramen, delivery boxes & crash debris (zero leak)
  private bowlGeo = new THREE.CylinderGeometry(0.24, 0.13, 0.18, 12);
  private bowlMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
  private noodleGeo = new THREE.SphereGeometry(0.08, 8, 8);
  private noodleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
  private boxGeo = new THREE.BoxGeometry(0.46, 0.34, 0.48);
  private boxMat = new THREE.MeshStandardMaterial({ color: 0xc29563, roughness: 0.85 });
  private paperGeo = new THREE.BoxGeometry(0.22, 0.015, 0.3);
  private paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
  private briefcaseGeo = new THREE.BoxGeometry(0.42, 0.3, 0.14);
  private briefcaseMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.55 });
  private phoneGeo = new THREE.BoxGeometry(0.14, 0.24, 0.03);
  private phoneMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  private suitcaseGeo = new THREE.BoxGeometry(0.44, 0.56, 0.26);
  private suitcaseMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  private sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  private sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  private dustGeo = new THREE.DodecahedronGeometry(0.16, 0);
  private dustMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.95 });
  private shieldFragMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private gearHelmetGeo = new THREE.SphereGeometry(0.27, 14, 10);
  private gearPadGeo = new THREE.BoxGeometry(0.42, 0.16, 0.34);
  private gearJerseyGeo = new THREE.BoxGeometry(0.68, 0.52, 0.34);
  private gearCleatGeo = new THREE.BoxGeometry(0.22, 0.14, 0.36);
  private gearGoldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.45 });
  private gearCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });
  private gearWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  // Samurai armor debris & Stage 3 projectile shared geometries/materials
  private armorKabutoGeo = new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
  private armorHornGeo = new THREE.ConeGeometry(0.05, 0.28, 6);
  private armorDoGeo = new THREE.BoxGeometry(0.56, 0.44, 0.36);
  private armorSodeGeo = new THREE.BoxGeometry(0.24, 0.26, 0.28);
  private armorSuneateGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.44, 10);
  private armorLacquerMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.3 });
  private armorEbonyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.32 });

  // Stage 1, 2 & 4 comedic clothing / item debris shared geometries/materials
  private stage2StripLevel = 0;
  private clothCapGeo = new THREE.SphereGeometry(0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  private clothJacketGeo = new THREE.BoxGeometry(0.58, 0.48, 0.32);
  private clothShortsGeo = new THREE.BoxGeometry(0.56, 0.32, 0.32);
  private clothDressGeo = new THREE.ConeGeometry(0.42, 0.62, 14);
  private clothBoleroGeo = new THREE.BoxGeometry(0.46, 0.22, 0.28);
  private clothPackGeo = new THREE.BoxGeometry(0.4, 0.46, 0.22);
  private clothTieGeo = new THREE.BoxGeometry(0.08, 0.36, 0.03);
  private clothGlassesGeo = new THREE.BoxGeometry(0.22, 0.07, 0.05);
  private clothSlateMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72 });
  private clothWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.72 });
  private clothShortsMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
  private clothBlackMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.48 });
  private clothNavyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 });
  private clothBikiniMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38 });
  private clothPinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 });
  private clothYellowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 });
  private clothRoseMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });
  private clothTieMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

  private shurikenBladeGeo = new THREE.BoxGeometry(0.52, 0.032, 0.12);
  private shurikenCoreGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.045, 10);
  private shurikenMetalMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.18,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
  });
  private shurikenGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  private bulletBodyGeo = new THREE.CapsuleGeometry(0.085, 0.26, 6, 10);
  private bulletTrailGeo = new THREE.CylinderGeometry(0.11, 0.02, 0.46, 10);
  private bulletGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  private bulletGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.8,
  });

  constructor(scene: THREE.Scene, textures: StationTextureSet) {
    this.scene = scene;
    void preloadAllStage1NpcGltfs();

    let idSeq = 1;
    for (const [archetype, count] of POOL_RECIPE) {
      for (let i = 0; i < count; i++) {
        const injectedConfig: NPCPhysicsConfig = createNpcPhysicsConfig(
          archetype,
          this.ruleFlags
        );
        const physicsController = new NPCPhysicsController(injectedConfig);
        const model = buildNpcModel(archetype, textures, idSeq);
        model.root.visible = false;
        this.scene.add(model.root);

        const stage1VisualAdapter = isStage1UpgradedNpcArchetype(archetype)
          ? new Stage1NpcVisualAdapter(archetype, model, this.visualQuality, true)
          : undefined;

        this.pool.push({
          id: idSeq++,
          archetype,
          category: injectedConfig.effectiveCategory,
          active: false,
          model,
          stage1VisualAdapter,
          pos: new THREE.Vector3(0, 0, 50),
          baseX: 0,
          yaw: 0,
          prevYaw: 0,
          turnBank: 0,
          walkDirZ: 1,
          baseSpeed: injectedConfig.movementSpeed,
          walkPhase: Math.random() * Math.PI * 2,
          swayPhase: Math.random() * Math.PI * 2,
          aiState: 'patrol',
          state: 'walking',
          stateTimer: 0,
          stateDuration: 0,
          chaseElapsed: 0,
          attackCooldownTimer: 0,
          lungeTargetX: 0,
          panicDirX: 1,
          panicCooldown: 0,
          recoveryImmunityTimer: 0,
          lookAtPlayerWeight: 0,
          comedianGag: 'helicopter_spin',
          comedianGagTriggered: false,
          hasScoredPlayerBump: false,
          hasScoredChain: false,
          lodAccum: 0,
          stats: injectedConfig,
          physicsController,
          knockVel: new THREE.Vector3(),
          knockVelY: 0,
          spinRate: 0,
          rollRate: 0,
          chainDepth: 0,
          chainRootToken: 0,
          canChainCollide: injectedConfig.canChainCollide,
          hitToken: 0,
          isSliced: false,
          headVel: new THREE.Vector3(),
          upperVel: new THREE.Vector3(),
          lowerVel: new THREE.Vector3(),
          headRotVel: new THREE.Vector3(),
          upperRotVel: new THREE.Vector3(),
          lowerRotVel: new THREE.Vector3(),
          projCooldown: 0.8 + Math.random() * 0.9,
          shootPoseTimer: 0,
          alerted: false,
          dodgedAwarded: false,
          speechTimer: 0,
          speechCooldown: 0,
          speechLine: null,
          speechStyle: 'thought',
          speechIsBump: false,
        });
      }
    }

    // Pre-allocate Stage 3 Projectile Pool (10 Ninja Shurikens + 10 Police Koban Rounds)
    let projSeq = 1;
    for (let i = 0; i < 10; i++) {
      const shurikenGroup = new THREE.Group();
      const b1 = new THREE.Mesh(this.shurikenBladeGeo, this.shurikenMetalMat);
      const b2 = new THREE.Mesh(this.shurikenBladeGeo, this.shurikenMetalMat);
      b2.rotation.y = Math.PI / 2;
      const core = new THREE.Mesh(this.shurikenCoreGeo, this.shurikenGlowMat);
      shurikenGroup.add(b1, b2, core);
      shurikenGroup.visible = false;
      this.scene.add(shurikenGroup);
      this.projectiles.push({
        id: projSeq++,
        kind: 'shuriken',
        mesh: shurikenGroup,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        active: false,
        age: 0,
        deflected: false,
        dodgedAwarded: false,
      });

      const bulletGroup = new THREE.Group();
      const slug = new THREE.Mesh(this.bulletBodyGeo, this.bulletGoldMat);
      slug.rotation.x = Math.PI / 2;
      const trail = new THREE.Mesh(this.bulletTrailGeo, this.bulletGlowMat);
      trail.rotation.x = -Math.PI / 2;
      trail.position.z = -0.3;
      bulletGroup.add(slug, trail);
      bulletGroup.visible = false;
      this.scene.add(bulletGroup);
      this.projectiles.push({
        id: projSeq++,
        kind: 'bullet',
        mesh: bulletGroup,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        active: false,
        age: 0,
        deflected: false,
        dodgedAwarded: false,
      });
    }

    // Reusable Sumo Smash golden shockwave ring
    this.shockwaveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.35, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shockwaveRing.rotation.x = -Math.PI / 2;
    this.shockwaveRing.visible = false;
    this.scene.add(this.shockwaveRing);
  }

  public allocHitToken(): number {
    return this.hitTokenSeq++;
  }

  public getAllNpcs(): RunnerNpc[] {
    return this.pool;
  }

  public getEffectiveCategory(npc: RunnerNpc): RunnerNpc['category'] {
    return npc.stats.effectiveCategory;
  }

  public setGroundHeightProvider(fn: (z: number) => number): void {
    this.groundYFn = fn;
  }

  public setMaxActiveCap(cap: number): void {
    this.densityController.setQualityTierCap(cap);
  }

  public setQualityTier(tier: ResolvedQualityTier): void {
    this.qualityTier = tier;
  }

  public setVisualQualityOptions(options: NpcVisualQualityOptions): void {
    this.visualQuality = { ...options };
    for (const npc of this.pool) {
      npc.stage1VisualAdapter?.applyQuality(this.visualQuality);
    }
  }

  public getDensitySnapshot(): DensitySnapshot {
    return this.densityController.getSnapshot();
  }

  public setLevelRules(
    onlyStaffFoul: boolean,
    totalDistance: number,
    options?: {
      staffBumpable?: boolean;
      chikanInstantLose?: boolean;
      isSamuraiStage?: boolean;
      isDrunkStage?: boolean;
      isGaijinStage?: boolean;
      isStage1?: boolean;
    }
  ): void {
    this.ruleFlags = {
      onlyStaffFoul,
      staffBumpable: Boolean(options?.staffBumpable),
      chikanInstantLose: Boolean(options?.chikanInstantLose),
      isSamuraiStage: Boolean(options?.isSamuraiStage),
      isDrunkStage: Boolean(options?.isDrunkStage),
      isGaijinStage: Boolean(options?.isGaijinStage),
      isStage1: Boolean(options?.isStage1),
    };
    this.totalDistance = totalDistance;

    for (const npc of this.pool) {
      const injectedConfig = createNpcPhysicsConfig(npc.archetype, this.ruleFlags);
      npc.physicsController.configure(injectedConfig, npc);
      npc.stage1VisualAdapter?.setStage1Enabled(Boolean(this.ruleFlags.isStage1));
      if (npc.model.policeBlaster) {
        npc.model.policeBlaster.visible = this.ruleFlags.isSamuraiStage;
      }

      if (!npc.model.indicatorRing) continue;
      const mat = npc.model.indicatorRing.material as THREE.MeshBasicMaterial;
      const effCat = npc.stats.effectiveCategory;
      if (effCat === 'dangerous' || effCat === 'chaser') {
        mat.color.setHex(0xff1e42);
      } else if (effCat === 'obstacle') {
        mat.color.setHex(0xf97316);
      } else if (npc.archetype === 'chikan_otoko') {
        mat.color.setHex(0xe879f9);
      } else if (npc.archetype === 'comedian') {
        mat.color.setHex(0x22d3ee);
      } else if (npc.archetype === 'angry_commuter') {
        mat.color.setHex(0xf97316);
      } else if (npc.archetype === 'ninja') {
        mat.color.setHex(0x38bdf8);
      } else if (effCat === 'bonus') {
        mat.color.setHex(0xfbbf24);
      } else {
        mat.color.setHex(0xfacc15);
      }
    }
  }

  public setIndicatorsVisible(visible: boolean): void {
    this.indicatorsEnabled = visible;
    for (const npc of this.pool) {
      if (npc.model.indicatorRing) {
        npc.model.indicatorRing.visible = visible;
      }
    }
  }

  public getProjectiles(): readonly EnemyProjectile[] {
    return this.projectiles;
  }

  public consumeProjectile(proj: EnemyProjectile): void {
    proj.active = false;
    proj.mesh.visible = false;
  }

  public deflectProjectile(proj: EnemyProjectile, dxFromPlayer: number): void {
    proj.deflected = true;
    proj.age = 0;
    const side = dxFromPlayer >= 0 ? 1 : -1;
    proj.vel.set(side * (6.5 + Math.random() * 3.5), 11.5, -24);
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      p.active = false;
      p.deflected = false;
      p.age = 0;
      p.mesh.visible = false;
    }
  }

  public resetForNewRun(obstacles: RunnerObstacle[], totalDistance = 520): void {
    this.totalDistance = totalDistance;
    this.densityController.reset();
    this.clearDroppedProps();
    this.clearProjectiles();
    this.chainImpactCounts.clear();
    NPCPhysicsController.clearPairCooldowns();
    this.shockwaveAge = -1;
    this.shockwaveRing.visible = false;

    for (const npc of this.pool) {
      this.deactivate(npc);
    }

    this.nextSpawnZ = -28;
    while (this.nextSpawnZ > -84) {
      this.spawnWaveAt(this.nextSpawnZ, 'entrance', 0, obstacles, 0, 1, 36, 0);
      this.nextSpawnZ -= 10;
    }
  }

  public seedMenuPreview(obstacles: RunnerObstacle[], totalDistance = 520): void {
    this.resetForNewRun(obstacles, totalDistance);
  }

  private resetSliceState(npc: RunnerNpc): void {
    npc.isSliced = false;
    npc.headVel.set(0, 0, 0);
    npc.upperVel.set(0, 0, 0);
    npc.lowerVel.set(0, 0, 0);
    npc.headRotVel.set(0, 0, 0);
    npc.upperRotVel.set(0, 0, 0);
    npc.lowerRotVel.set(0, 0, 0);
    npc.model.head.position.set(0, 1.66, 0);
    npc.model.head.rotation.set(0, 0, 0);
    if (npc.model.upperBody) {
      npc.model.upperBody.position.set(0, 0, 0);
      npc.model.upperBody.rotation.set(0, 0, 0);
    }
    if (npc.model.lowerBody) {
      npc.model.lowerBody.position.set(0, 0, 0);
      npc.model.lowerBody.rotation.set(0, 0, 0);
    }
    if (npc.model.sliceCapTop) npc.model.sliceCapTop.visible = false;
    if (npc.model.sliceCapBottom) npc.model.sliceCapBottom.visible = false;
    if (npc.model.sliceCapNeckTop) npc.model.sliceCapNeckTop.visible = false;
    if (npc.model.sliceCapNeckBottom) npc.model.sliceCapNeckBottom.visible = false;
    if (npc.model.indicatorRing) {
      npc.model.indicatorRing.visible = this.indicatorsEnabled;
    }
  }

  private deactivate = (npc: RunnerNpc): void => {
    npc.active = false;
    npc.aiState = 'patrol';
    npc.state = 'walking';
    npc.stateTimer = 0;
    npc.stateDuration = 0;
    npc.chaseElapsed = 0;
    npc.attackCooldownTimer = 0;
    npc.panicCooldown = 0;
    npc.recoveryImmunityTimer = 0;
    npc.lookAtPlayerWeight = 0;
    npc.prevYaw = 0;
    npc.turnBank = 0;
    npc.comedianGagTriggered = false;
    npc.hasScoredPlayerBump = false;
    npc.hasScoredChain = false;
    npc.lodAccum = 0;
    npc.projCooldown = 0.9 + Math.random() * 0.9;
    npc.shootPoseTimer = 0;
    npc.knockVel.set(0, 0, 0);
    npc.knockVelY = 0;
    npc.rollRate = 0;
    npc.chainDepth = 0;
    npc.chainRootToken = 0;
    npc.hitToken = 0;
    npc.alerted = false;
    npc.dodgedAwarded = false;
    npc.speechTimer = 0;
    npc.speechLine = null;
    npc.speechIsBump = false;
    this.resetSliceState(npc);
    npc.stage1VisualAdapter?.resetToPatrol();
    npc.model.root.visible = false;
    npc.model.rig.rotation.set(0, 0, 0);
    npc.model.rig.position.set(0, 0, 0);
    if (npc.model.ramenBowl) npc.model.ramenBowl.visible = true;
    if (npc.model.dollyCart) npc.model.dollyCart.visible = true;
  };

  public sliceNpc(
    npc: RunnerNpc,
    hitDirX: number,
    hitDirZ: number,
    keepChainCollide = false
  ): void {
    npc.aiState = 'knocked';
    npc.state = 'knocked';
    npc.stateTimer = 1.22;
    npc.isSliced = true;
    npc.stage1VisualAdapter?.setSlicedOverride(true);
    npc.canChainCollide = keepChainCollide;
    const sideSign = hitDirX >= 0 ? 1 : -1;
    // Piece 1: Head pops high & spins like a comedic cork!
    npc.headVel.set(
      (Math.random() - 0.5) * 3.8,
      11.6 + Math.random() * 2.6,
      hitDirZ * 2.4 - 2.4
    );
    // Piece 2: Upper torso + arms blasts sideways!
    npc.upperVel.set(
      sideSign * (4.6 + Math.random() * 2.4),
      8.0 + Math.random() * 2.1,
      hitDirZ * 4.5 - 3.6
    );
    // Piece 3: Lower hips + legs kicks the opposite way!
    npc.lowerVel.set(
      -sideSign * (3.6 + Math.random() * 2.0),
      4.0 + Math.random() * 1.6,
      hitDirZ * 2.0 - 1.4
    );
    npc.headRotVel.set(14 + Math.random() * 5, sideSign * 16, -sideSign * 12);
    npc.upperRotVel.set(7 + Math.random() * 4, sideSign * 9, -sideSign * 8);
    npc.lowerRotVel.set(-6, -sideSign * 7, sideSign * 7);
    if (npc.model.sliceCapTop) npc.model.sliceCapTop.visible = true;
    if (npc.model.sliceCapBottom) npc.model.sliceCapBottom.visible = true;
    if (npc.model.sliceCapNeckTop) npc.model.sliceCapNeckTop.visible = true;
    if (npc.model.sliceCapNeckBottom) npc.model.sliceCapNeckBottom.visible = true;
    if (npc.model.indicatorRing) npc.model.indicatorRing.visible = false;
  }

  private pickZoneArchetype(zoneId: StationZoneId, hazardBias = 0): NpcArchetype {
    const r = Math.random();

    // High-combo risk escalation: inject stage-relevant hazards/challengers proportionally
    const effectiveBias =
      this.ruleFlags.chikanInstantLose && this.stage2StripLevel > 0
        ? Math.min(0.95, hazardBias + this.stage2StripLevel * 0.09)
        : hazardBias;
    if (effectiveBias > 0 && Math.random() < effectiveBias) {
      const hr = Math.random();
      if (this.ruleFlags.chikanInstantLose) {
        const chikanShare = Math.min(0.76, 0.44 + this.stage2StripLevel * 0.06);
        if (hr < chikanShare) return 'chikan_otoko';
        if (hr < chikanShare + 0.18) return 'delivery_worker';
        return 'station_staff';
      }
      if (this.ruleFlags.isSamuraiStage) {
        if (hr < 0.38) return 'ninja';
        if (hr < 0.68) return 'security_guard';
        if (hr < 0.86) return 'station_staff';
        return 'delivery_worker';
      }
      if (this.ruleFlags.isGaijinStage) {
        if (hr < 0.35) return 'sumo';
        if (hr < 0.68) return 'security_guard';
        return 'delivery_worker';
      }
      if (this.ruleFlags.onlyStaffFoul) {
        if (hr < 0.5) return 'station_staff';
        if (hr < 0.82) return 'security_guard';
        return 'delivery_worker';
      }
      if (hr < 0.34) return 'station_staff';
      if (hr < 0.58) return 'security_guard';
      if (hr < 0.74) return 'delivery_worker';
      if (hr < 0.9) return 'schoolgirl';
      return 'elderly_woman';
    }

    if (this.ruleFlags.chikanInstantLose) {
      const chikanFloor = Math.max(0.72, 0.84 - this.stage2StripLevel * 0.04);
      if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
        if (r < 0.14) return 'salaryman';
        if (r < 0.28) return 'schoolgirl';
        if (r < 0.4) return 'headphone_guy';
        if (r < 0.52) return 'tourist';
        if (r < 0.62) return 'elderly_woman';
        if (r < chikanFloor) return 'station_staff';
        if (r < 0.95) return 'chikan_otoko';
        return 'ramen_customer';
      }
      if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
        if (r < 0.14) return 'salaryman';
        if (r < 0.27) return 'schoolgirl';
        if (r < 0.38) return 'headphone_guy';
        if (r < 0.48) return 'ramen_customer';
        if (r < 0.58) return 'tourist';
        if (r < 0.66) return 'elderly_woman';
        if (r < 0.72) return 'sumo';
        if (r < 0.85) return 'station_staff';
        if (r < 0.96) return 'chikan_otoko';
        return 'delivery_worker';
      }
      if (r < 0.13) return 'salaryman';
      if (r < 0.24) return 'schoolgirl';
      if (r < 0.34) return 'headphone_guy';
      if (r < 0.43) return 'elderly_woman';
      if (r < 0.51) return 'tourist';
      if (r < 0.58) return 'sumo';
      if (r < 0.74) return 'station_staff';
      if (r < 0.92) return 'chikan_otoko';
      return 'delivery_worker';
    }

    if (this.ruleFlags.isSamuraiStage) {
      if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
        if (r < 0.22) return 'ninja';
        if (r < 0.42) return 'salaryman';
        if (r < 0.58) return 'tourist';
        if (r < 0.7) return 'headphone_guy';
        if (r < 0.8) return 'ramen_customer';
        if (r < 0.88) return 'schoolgirl';
        if (r < 0.94) return 'elderly_woman';
        return 'station_staff';
      }
      if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
        if (r < 0.24) return 'ninja';
        if (r < 0.39) return 'salaryman';
        if (r < 0.51) return 'tourist';
        if (r < 0.6) return 'ramen_customer';
        if (r < 0.68) return 'sumo';
        if (r < 0.74) return 'chikan_otoko';
        if (r < 0.82) return 'schoolgirl';
        if (r < 0.88) return 'elderly_woman';
        if (r < 0.94) return 'station_staff';
        if (r < 0.97) return 'delivery_worker';
        return 'security_guard';
      }
      if (r < 0.26) return 'ninja';
      if (r < 0.4) return 'salaryman';
      if (r < 0.5) return 'tourist';
      if (r < 0.58) return 'sumo';
      if (r < 0.65) return 'chikan_otoko';
      if (r < 0.74) return 'delivery_worker';
      if (r < 0.82) return 'schoolgirl';
      if (r < 0.88) return 'elderly_woman';
      if (r < 0.94) return 'station_staff';
      return 'security_guard';
    }

    if (this.ruleFlags.isGaijinStage) {
      if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
        if (r < 0.2) return 'tourist';
        if (r < 0.36) return 'salaryman';
        if (r < 0.5) return 'schoolgirl';
        if (r < 0.62) return 'headphone_guy';
        if (r < 0.75) return 'security_guard';
        if (r < 0.87) return 'sumo';
        if (r < 0.94) return 'ramen_customer';
        return 'station_staff';
      }
      if (r < 0.16) return 'sumo';
      if (r < 0.32) return 'security_guard';
      if (r < 0.48) return 'delivery_worker';
      if (r < 0.62) return 'tourist';
      if (r < 0.74) return 'salaryman';
      if (r < 0.84) return 'headphone_guy';
      if (r < 0.92) return 'station_staff';
      return 'schoolgirl';
    }

    if (this.ruleFlags.onlyStaffFoul) {
      if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
        if (r < 0.18) return 'salaryman';
        if (r < 0.34) return 'schoolgirl';
        if (r < 0.48) return 'headphone_guy';
        if (r < 0.6) return 'tourist';
        if (r < 0.7) return 'elderly_woman';
        if (r < 0.78) return 'ramen_customer';
        if (r < 0.94) return 'station_staff';
        return 'sleeping_salaryman';
      }
      if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
        if (r < 0.14) return 'salaryman';
        if (r < 0.27) return 'schoolgirl';
        if (r < 0.38) return 'headphone_guy';
        if (r < 0.48) return 'ramen_customer';
        if (r < 0.58) return 'tourist';
        if (r < 0.66) return 'elderly_woman';
        if (r < 0.72) return 'sumo';
        if (r < 0.78) return 'chikan_otoko';
        if (r < 0.91) return 'station_staff';
        if (r < 0.96) return 'delivery_worker';
        return 'security_guard';
      }
      if (r < 0.13) return 'salaryman';
      if (r < 0.24) return 'schoolgirl';
      if (r < 0.34) return 'headphone_guy';
      if (r < 0.43) return 'elderly_woman';
      if (r < 0.51) return 'tourist';
      if (r < 0.59) return 'sumo';
      if (r < 0.66) return 'chikan_otoko';
      if (r < 0.82) return 'station_staff';
      if (r < 0.91) return 'delivery_worker';
      return 'security_guard';
    }

    // Stage 1 Exclusive Crowd Distribution (all 6 personality classes + angry_commuter + rare comedian)
    if (this.ruleFlags.isStage1) {
      if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
        if (r < 0.25) return 'salaryman';
        if (r < 0.43) return 'headphone_guy';
        if (r < 0.56) return 'tourist';
        if (r < 0.65) return 'ramen_customer';
        if (r < 0.73) return 'sleeping_salaryman';
        if (r < 0.8) return 'angry_commuter';
        if (r < 0.85) return 'comedian';
        if (r < 0.91) return 'schoolgirl';
        if (r < 0.96) return 'elderly_woman';
        return 'station_staff';
      }
      if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
        if (r < 0.16) return 'salaryman';
        if (r < 0.28) return 'headphone_guy';
        if (r < 0.39) return 'ramen_customer';
        if (r < 0.49) return 'tourist';
        if (r < 0.57) return 'sleeping_salaryman';
        if (r < 0.64) return 'sumo';
        if (r < 0.73) return 'angry_commuter';
        if (r < 0.79) return 'comedian';
        if (r < 0.84) return 'chikan_otoko';
        if (r < 0.89) return 'schoolgirl';
        if (r < 0.94) return 'elderly_woman';
        if (r < 0.97) return 'station_staff';
        if (r < 0.985) return 'delivery_worker';
        return 'security_guard';
      }
      if (r < 0.14) return 'salaryman';
      if (r < 0.24) return 'headphone_guy';
      if (r < 0.34) return 'tourist';
      if (r < 0.42) return 'ramen_customer';
      if (r < 0.5) return 'sleeping_salaryman';
      if (r < 0.58) return 'sumo';
      if (r < 0.67) return 'angry_commuter';
      if (r < 0.73) return 'comedian';
      if (r < 0.79) return 'chikan_otoko';
      if (r < 0.84) return 'delivery_worker';
      if (r < 0.89) return 'schoolgirl';
      if (r < 0.94) return 'elderly_woman';
      if (r < 0.97) return 'station_staff';
      return 'security_guard';
    }

    if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
      if (r < 0.28) return 'salaryman';
      if (r < 0.49) return 'headphone_guy';
      if (r < 0.64) return 'tourist';
      if (r < 0.74) return 'ramen_customer';
      if (r < 0.84) return 'schoolgirl';
      if (r < 0.91) return 'sleeping_salaryman';
      if (r < 0.96) return 'elderly_woman';
      return 'station_staff';
    }
    if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
      if (r < 0.17) return 'salaryman';
      if (r < 0.3) return 'headphone_guy';
      if (r < 0.42) return 'ramen_customer';
      if (r < 0.53) return 'tourist';
      if (r < 0.62) return 'sleeping_salaryman';
      if (r < 0.69) return 'sumo';
      if (r < 0.75) return 'chikan_otoko';
      if (r < 0.83) return 'schoolgirl';
      if (r < 0.89) return 'elderly_woman';
      if (r < 0.94) return 'station_staff';
      if (r < 0.97) return 'delivery_worker';
      return 'security_guard';
    }
    if (r < 0.14) return 'salaryman';
    if (r < 0.24) return 'headphone_guy';
    if (r < 0.34) return 'tourist';
    if (r < 0.42) return 'ramen_customer';
    if (r < 0.5) return 'sleeping_salaryman';
    if (r < 0.58) return 'sumo';
    if (r < 0.65) return 'chikan_otoko';
    if (r < 0.74) return 'delivery_worker';
    if (r < 0.82) return 'schoolgirl';
    if (r < 0.88) return 'elderly_woman';
    if (r < 0.94) return 'station_staff';
    return 'security_guard';
  }

  private countActiveNpcs(): number {
    let count = 0;
    for (const n of this.pool) {
      if (n.active) count++;
    }
    return count;
  }

  private spawnWaveAt(
    z: number,
    zoneId: StationZoneId,
    progressRatio: number,
    obstacles: RunnerObstacle[],
    hazardBias = 0,
    forcedCount?: number,
    targetActiveCap = 36,
    playerPosZ?: number
  ): void {
    if (z < -(this.totalDistance - 12)) return;

    let activeCount = this.countActiveNpcs();
    if (activeCount >= targetActiveCap) return;

    const countInWave =
      forcedCount ?? this.densityController.pickWaveSize(progressRatio);
    const usedLanes = new Set<number>();

    for (let w = 0; w < countInWave; w++) {
      if (activeCount >= targetActiveCap) return;
      const targetArchetype = this.pickZoneArchetype(zoneId, hazardBias);
      let candidate = this.pool.find(
        (n) => !n.active && n.archetype === targetArchetype
      );
      if (!candidate) {
        candidate = this.pool.find(
          (n) =>
            !n.active &&
            (!this.ruleFlags.chikanInstantLose || n.archetype !== 'security_guard') &&
            (this.ruleFlags.isSamuraiStage || n.archetype !== 'ninja') &&
            (this.ruleFlags.isStage1 || (n.archetype !== 'angry_commuter' && n.archetype !== 'comedian'))
        );
      }
      if (!candidate) return;

      const stats = createNpcPhysicsConfig(candidate.archetype, this.ruleFlags);
      const isHazard =
        stats.effectiveCategory === 'dangerous' ||
        stats.effectiveCategory === 'chaser' ||
        stats.effectiveCategory === 'obstacle';

      // Fair Stage 1 guard: never spawn Dangerous / Chaser / Obstacle NPCs close in front of player
      if (
        this.ruleFlags.isStage1 &&
        isHazard &&
        playerPosZ !== undefined &&
        z > playerPosZ - 22
      ) {
        continue;
      }

      const chosenLane = pickSafeSpawnLane(
        z,
        candidate.archetype,
        isHazard,
        usedLanes,
        obstacles,
        this.pool,
        Boolean(this.ruleFlags.isStage1)
      );
      if (chosenLane === -1) continue;
      usedLanes.add(chosenLane);

      const lx = LANE_XS[chosenLane];
      candidate.physicsController.configure(stats, candidate);
      candidate.active = true;
      candidate.aiState = 'patrol';
      candidate.state = 'walking';
      candidate.stateTimer = 0;
      candidate.stateDuration = 0;
      candidate.chaseElapsed = 0;
      candidate.attackCooldownTimer = 0;
      candidate.panicCooldown = 0;
      candidate.recoveryImmunityTimer = 0;
      candidate.lookAtPlayerWeight = 0;
      candidate.turnBank = 0;
      candidate.comedianGag = COMEDIAN_GAGS[this.comedianGagSeq++ % COMEDIAN_GAGS.length];
      candidate.comedianGagTriggered = false;
      candidate.hasScoredPlayerBump = false;
      candidate.hasScoredChain = false;
      candidate.lodAccum = 0;
      candidate.projCooldown = 0.75 + Math.random() * 0.85;
      candidate.shootPoseTimer = 0;
      candidate.chainDepth = 0;
      candidate.chainRootToken = 0;
      candidate.canChainCollide = stats.canChainCollide;
      candidate.hitToken = 0;
      candidate.alerted = false;
      candidate.dodgedAwarded = false;
      this.resetSliceState(candidate);

      const spawnZ = z + (Math.random() - 0.5) * 2.2;
      candidate.pos.set(lx, this.groundYFn(spawnZ), spawnZ);
      candidate.baseX = lx;
      candidate.walkDirZ =
        candidate.archetype === 'security_guard' ||
        candidate.archetype === 'delivery_worker' ||
        candidate.archetype === 'angry_commuter'
          ? 1
          : Math.random() < 0.72
            ? 1
            : -1;
      candidate.yaw = candidate.walkDirZ > 0 ? 0 : Math.PI;
      candidate.prevYaw = candidate.yaw;
      candidate.baseSpeed = stats.movementSpeed * (0.9 + Math.random() * 0.22);
      candidate.speechTimer = 0;
      candidate.speechCooldown = Math.random() * 2.0;
      candidate.speechLine = null;
      candidate.speechIsBump = false;

      candidate.model.rig.rotation.set(0, 0, 0);
      candidate.model.rig.position.set(0, 0, 0);
      if (candidate.model.ramenBowl) candidate.model.ramenBowl.visible = true;
      if (candidate.model.dollyCart) candidate.model.dollyCart.visible = true;
      candidate.stage1VisualAdapter?.resetToPatrol();
      if (candidate.model.otakuHypeGroup) {
        candidate.model.otakuHypeGroup.visible =
          candidate.archetype === 'chikan_otoko' && this.stage2StripLevel >= 1;
      }
      candidate.model.root.position.copy(candidate.pos);
      candidate.model.root.rotation.y = candidate.yaw;
      candidate.model.root.visible = true;
      activeCount += 1;
    }
  }

  public setStage2StripLevel(level: number): void {
    this.stage2StripLevel = Math.max(0, level);
  }

  public spawnRamenExplosion(pos: THREE.Vector3): void {
    const gy = this.groundYFn(pos.z);
    const bowl = new THREE.Mesh(this.bowlGeo, this.bowlMat);
    bowl.position.set(pos.x, gy + 1.15, pos.z);
    this.scene.add(bowl);
    this.droppedProps.push({
      mesh: bowl,
      vel: new THREE.Vector3((Math.random() - 0.5) * 4, 5.2, -3.5),
      rotVel: new THREE.Vector3(7, 9, 5),
      age: 0,
      duration: 1.35,
    });

    for (let i = 0; i < 6; i++) {
      const noodle = new THREE.Mesh(this.noodleGeo, this.noodleMat);
      noodle.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(noodle);
      this.droppedProps.push({
        mesh: noodle,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          3.6 + Math.random() * 3.0,
          (Math.random() - 0.5) * 6.5 - 2
        ),
        rotVel: new THREE.Vector3(10, 12, 8),
        age: 0,
        duration: 1.15,
      });
    }
  }

  public spawnBoxScatter(pos: THREE.Vector3): void {
    const gy = this.groundYFn(pos.z);
    for (let i = 0; i < 3; i++) {
      const box = new THREE.Mesh(this.boxGeo, this.boxMat);
      box.position.set(pos.x, gy + 0.7 + i * 0.3, pos.z);
      this.scene.add(box);
      this.droppedProps.push({
        mesh: box,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.0,
          3.8 + Math.random() * 2.2,
          -2 - Math.random() * 4
        ),
        rotVel: new THREE.Vector3(6, 7, 6),
        age: 0,
        duration: 1.3,
      });
    }
  }

  public spawnCrashDebris(
    pos: THREE.Vector3,
    kind: 'briefcase' | 'phone' | 'suitcase' | 'sparks' | 'shield'
  ): void {
    const gy = this.groundYFn(pos.z);
    if (kind === 'briefcase') {
      const bag = new THREE.Mesh(this.briefcaseGeo, this.briefcaseMat);
      bag.position.set(pos.x, gy + 0.9, pos.z);
      this.scene.add(bag);
      this.droppedProps.push({
        mesh: bag,
        vel: new THREE.Vector3((Math.random() - 0.5) * 7, 5.2, -3.2),
        rotVel: new THREE.Vector3(8, 10, 9),
        age: 0,
        duration: 1.35,
      });
      for (let i = 0; i < 6; i++) {
        const paper = new THREE.Mesh(this.paperGeo, this.paperMat);
        paper.position.set(pos.x, gy + 1.15, pos.z);
        this.scene.add(paper);
        this.droppedProps.push({
          mesh: paper,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 7.5,
            4.2 + Math.random() * 2.8,
            (Math.random() - 0.5) * 5.5 - 2
          ),
          rotVel: new THREE.Vector3(9, 11, 13),
          age: 0,
          duration: 1.4,
        });
      }
    } else if (kind === 'phone') {
      const phone = new THREE.Mesh(this.phoneGeo, this.phoneMat);
      phone.position.set(pos.x, gy + 1.25, pos.z);
      this.scene.add(phone);
      this.droppedProps.push({
        mesh: phone,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6, 6.2, -3.5),
        rotVel: new THREE.Vector3(14, 18, 12),
        age: 0,
        duration: 1.25,
      });
      this.spawnCrashDebris(pos, 'sparks');
    } else if (kind === 'suitcase') {
      const bag = new THREE.Mesh(this.suitcaseGeo, this.suitcaseMat);
      bag.position.set(pos.x, gy + 0.65, pos.z);
      this.scene.add(bag);
      this.droppedProps.push({
        mesh: bag,
        vel: new THREE.Vector3((Math.random() - 0.5) * 6.5, 5.4, -3.8),
        rotVel: new THREE.Vector3(7, 9, 8),
        age: 0,
        duration: 1.35,
      });
    } else if (kind === 'shield') {
      for (let i = 0; i < 10; i++) {
        const frag = new THREE.Mesh(this.sparkGeo, this.shieldFragMat);
        frag.position.set(pos.x, gy + 1.0, pos.z);
        this.scene.add(frag);
        const angle = (i / 10) * Math.PI * 2;
        this.droppedProps.push({
          mesh: frag,
          vel: new THREE.Vector3(
            Math.cos(angle) * (5 + Math.random() * 3),
            3.5 + Math.random() * 3.5,
            Math.sin(angle) * (5 + Math.random() * 3)
          ),
          rotVel: new THREE.Vector3(14, 16, 12),
          age: 0,
          duration: 0.75,
        });
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const isSpark = i < 5;
        const mesh = new THREE.Mesh(
          isSpark ? this.sparkGeo : this.dustGeo,
          isSpark ? this.sparkMat : this.dustMat
        );
        mesh.position.set(pos.x, gy + 0.75 + Math.random() * 0.45, pos.z);
        this.scene.add(mesh);
        this.droppedProps.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 8.5,
            3.2 + Math.random() * 4.5,
            (Math.random() - 0.5) * 7.5 - 1.5
          ),
          rotVel: new THREE.Vector3(12, 15, 10),
          age: 0,
          duration: isSpark ? 0.65 : 0.9,
        });
      }
    }
  }

  public spawnGaijinGearDebris(pos: THREE.Vector3, piece: GaijinGearPiece): void {
    const gy = this.groundYFn(pos.z);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (piece === 'helmet') {
      const mesh = new THREE.Mesh(this.gearHelmetGeo, this.gearGoldMat);
      mesh.position.set(pos.x, gy + 1.85, pos.z);
      this.scene.add(mesh);
      this.droppedProps.push({
        mesh,
        vel: new THREE.Vector3(side * (4.5 + Math.random() * 2.5), 7.8, 2.2),
        rotVel: new THREE.Vector3(12, 16, 10),
        age: 0,
        duration: 1.45,
      });
    } else if (piece === 'pads') {
      [-1, 1].forEach((s) => {
        const pad = new THREE.Mesh(this.gearPadGeo, this.gearWhiteMat);
        pad.position.set(pos.x + s * 0.35, gy + 1.48, pos.z);
        this.scene.add(pad);
        this.droppedProps.push({
          mesh: pad,
          vel: new THREE.Vector3(s * (4.8 + Math.random() * 2.0), 6.2, 1.5),
          rotVel: new THREE.Vector3(11, 14, 13),
          age: 0,
          duration: 1.4,
        });
      });
    } else if (piece === 'jersey') {
      const jersey = new THREE.Mesh(this.gearJerseyGeo, this.gearCrimsonMat);
      jersey.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(jersey);
      this.droppedProps.push({
        mesh: jersey,
        vel: new THREE.Vector3(side * 4.2, 5.8, 2.6),
        rotVel: new THREE.Vector3(9, 13, 11),
        age: 0,
        duration: 1.4,
      });
    } else {
      [-1, 1].forEach((s) => {
        const cleat = new THREE.Mesh(this.gearCleatGeo, this.gearGoldMat);
        cleat.position.set(pos.x + s * 0.22, gy + 0.35, pos.z);
        this.scene.add(cleat);
        this.droppedProps.push({
          mesh: cleat,
          vel: new THREE.Vector3(s * (4.0 + Math.random() * 2.0), 5.6, 1.8),
          rotVel: new THREE.Vector3(15, 11, 14),
          age: 0,
          duration: 1.35,
        });
      });
    }
  }

  public spawnSamuraiArmorDebris(pos: THREE.Vector3, piece: SamuraiArmorPiece): void {
    const gy = this.groundYFn(pos.z);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (piece === 'kabuto') {
      const helmet = new THREE.Mesh(this.armorKabutoGeo, this.armorEbonyMat);
      helmet.position.set(pos.x, gy + 1.82, pos.z);
      this.scene.add(helmet);
      this.droppedProps.push({
        mesh: helmet,
        vel: new THREE.Vector3(side * (4.2 + Math.random() * 2.2), 8.2, 2.0),
        rotVel: new THREE.Vector3(12, 16, 11),
        age: 0,
        duration: 1.45,
      });
      [-1, 1].forEach((s) => {
        const horn = new THREE.Mesh(this.armorHornGeo, this.gearGoldMat);
        horn.position.set(pos.x + s * 0.14, gy + 1.98, pos.z);
        this.scene.add(horn);
        this.droppedProps.push({
          mesh: horn,
          vel: new THREE.Vector3(s * 5.2, 8.8, 1.4),
          rotVel: new THREE.Vector3(15, 18, 14),
          age: 0,
          duration: 1.35,
        });
      });
    } else if (piece === 'do') {
      const cuirass = new THREE.Mesh(this.armorDoGeo, this.armorLacquerMat);
      cuirass.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(cuirass);
      this.droppedProps.push({
        mesh: cuirass,
        vel: new THREE.Vector3(side * 4.5, 6.4, 2.4),
        rotVel: new THREE.Vector3(9, 13, 10),
        age: 0,
        duration: 1.45,
      });
    } else if (piece === 'sode') {
      [-1, 1].forEach((s) => {
        const sode = new THREE.Mesh(this.armorSodeGeo, this.armorLacquerMat);
        sode.position.set(pos.x + s * 0.42, gy + 1.42, pos.z);
        this.scene.add(sode);
        this.droppedProps.push({
          mesh: sode,
          vel: new THREE.Vector3(s * (5.0 + Math.random() * 1.8), 6.8, 1.5),
          rotVel: new THREE.Vector3(12, 15, 12),
          age: 0,
          duration: 1.4,
        });
      });
    } else {
      [-1, 1].forEach((s) => {
        const shin = new THREE.Mesh(this.armorSuneateGeo, this.armorEbonyMat);
        shin.position.set(pos.x + s * 0.2, gy + 0.45, pos.z);
        this.scene.add(shin);
        this.droppedProps.push({
          mesh: shin,
          vel: new THREE.Vector3(s * (4.0 + Math.random() * 2.0), 5.8, 1.9),
          rotVel: new THREE.Vector3(14, 11, 15),
          age: 0,
          duration: 1.35,
        });
      });
    }
  }

  public spawnStage1ClothDebris(pos: THREE.Vector3, piece: Stage1ClothPiece): void {
    const gy = this.groundYFn(pos.z);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (piece === 'cap') {
      const cap = new THREE.Mesh(this.clothCapGeo, this.clothWhiteMat);
      cap.position.set(pos.x, gy + 1.8, pos.z);
      this.scene.add(cap);
      this.droppedProps.push({
        mesh: cap,
        vel: new THREE.Vector3(side * (4.4 + Math.random() * 2), 8.2, 2.1),
        rotVel: new THREE.Vector3(12, 16, 10),
        age: 0,
        duration: 1.45,
      });
    } else if (piece === 'jacket') {
      const jacket = new THREE.Mesh(this.clothJacketGeo, this.clothBlackMat);
      jacket.position.set(pos.x, gy + 1.2, pos.z);
      this.scene.add(jacket);
      this.droppedProps.push({
        mesh: jacket,
        vel: new THREE.Vector3(side * 4.6, 6.2, 2.5),
        rotVel: new THREE.Vector3(9, 13, 11),
        age: 0,
        duration: 1.45,
      });
    } else {
      const shorts = new THREE.Mesh(this.clothShortsGeo, this.clothShortsMat);
      shorts.position.set(pos.x, gy + 0.65, pos.z);
      this.scene.add(shorts);
      this.droppedProps.push({
        mesh: shorts,
        vel: new THREE.Vector3(side * 4.2, 5.4, 2.4),
        rotVel: new THREE.Vector3(11, 14, 12),
        age: 0,
        duration: 1.4,
      });
    }
  }

  public spawnStage2ClothDebris(pos: THREE.Vector3, piece: Stage2ClothPiece): void {
    const gy = this.groundYFn(pos.z);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (piece === 'phone') {
      const phone = new THREE.Mesh(this.phoneGeo, this.clothPinkMat);
      phone.position.set(pos.x + 0.32, gy + 1.15, pos.z);
      this.scene.add(phone);
      this.droppedProps.push({
        mesh: phone,
        vel: new THREE.Vector3(side * 3.6, 6.2, -1.6),
        rotVel: new THREE.Vector3(15, 17, 13),
        age: 0,
        duration: 1.35,
      });
    } else if (piece === 'backpack') {
      const pack = new THREE.Mesh(this.clothPackGeo, this.clothNavyMat);
      pack.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(pack);
      this.droppedProps.push({
        mesh: pack,
        vel: new THREE.Vector3(side * 4.4, 6.4, 2.4),
        rotVel: new THREE.Vector3(9, 13, 11),
        age: 0,
        duration: 1.5,
      });
    } else if (piece === 'uniform') {
      const skirt = new THREE.Mesh(this.clothDressGeo, this.clothNavyMat);
      skirt.position.set(pos.x, gy + 0.9, pos.z);
      this.scene.add(skirt);
      this.droppedProps.push({
        mesh: skirt,
        vel: new THREE.Vector3(side * 4.8, 6.6, 2.5),
        rotVel: new THREE.Vector3(8, 12, 10),
        age: 0,
        duration: 1.55,
      });
      const bow = new THREE.Mesh(this.clothTieGeo, this.clothTieMat);
      bow.position.set(pos.x - side * 0.15, gy + 1.2, pos.z);
      this.scene.add(bow);
      this.droppedProps.push({
        mesh: bow,
        vel: new THREE.Vector3(-side * 4.0, 7.2, 1.8),
        rotVel: new THREE.Vector3(14, 16, 12),
        age: 0,
        duration: 1.45,
      });
    } else if (piece === 'blue_bikini') {
      const top = new THREE.Mesh(this.clothBoleroGeo, this.clothBikiniMat);
      top.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(top);
      this.droppedProps.push({
        mesh: top,
        vel: new THREE.Vector3(side * 4.6, 6.8, 2.2),
        rotVel: new THREE.Vector3(12, 15, 13),
        age: 0,
        duration: 1.45,
      });
    } else if (piece === 'pink_heart') {
      const heartSet = new THREE.Mesh(this.clothBoleroGeo, this.clothPinkMat);
      heartSet.position.set(pos.x, gy + 0.95, pos.z);
      this.scene.add(heartSet);
      this.droppedProps.push({
        mesh: heartSet,
        vel: new THREE.Vector3(side * 4.9, 7.0, 2.1),
        rotVel: new THREE.Vector3(14, 16, 12),
        age: 0,
        duration: 1.45,
      });
    } else {
      const cuteUndies = new THREE.Mesh(this.clothShortsGeo, this.clothYellowMat);
      cuteUndies.position.set(pos.x, gy + 0.85, pos.z);
      this.scene.add(cuteUndies);
      this.droppedProps.push({
        mesh: cuteUndies,
        vel: new THREE.Vector3(side * 4.6, 6.5, 2.0),
        rotVel: new THREE.Vector3(13, 15, 14),
        age: 0,
        duration: 1.4,
      });
    }
  }

  public spawnDrunkGearDebris(pos: THREE.Vector3, piece: DrunkGearPiece): void {
    const gy = this.groundYFn(pos.z);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (piece === 'phone') {
      const phone = new THREE.Mesh(this.phoneGeo, this.phoneMat);
      phone.position.set(pos.x + 0.4, gy + 1.05, pos.z - 0.1);
      this.scene.add(phone);
      this.droppedProps.push({
        mesh: phone,
        vel: new THREE.Vector3(2.8 + Math.random() * 1.6, 5.2, -1.6),
        rotVel: new THREE.Vector3(14, 16, 12),
        age: 0,
        duration: 1.4,
      });
    } else if (piece === 'jacket') {
      const jacket = new THREE.Mesh(this.clothJacketGeo, this.clothSlateMat);
      jacket.position.set(pos.x, gy + 1.15, pos.z);
      this.scene.add(jacket);
      this.droppedProps.push({
        mesh: jacket,
        vel: new THREE.Vector3(side * 3.8, 5.6, 1.4),
        rotVel: new THREE.Vector3(9, 12, 10),
        age: 0,
        duration: 1.5,
      });
    } else if (piece === 'tie') {
      const tie = new THREE.Mesh(this.clothTieGeo, this.clothTieMat);
      tie.position.set(pos.x, gy + 1.18, pos.z - 0.15);
      this.scene.add(tie);
      this.droppedProps.push({
        mesh: tie,
        vel: new THREE.Vector3(side * 3.2, 5.8, -1.8),
        rotVel: new THREE.Vector3(15, 13, 14),
        age: 0,
        duration: 1.4,
      });
    } else {
      const glasses = new THREE.Mesh(this.clothGlassesGeo, this.phoneMat);
      glasses.position.set(pos.x, gy + 1.68, pos.z - 0.2);
      this.scene.add(glasses);
      this.droppedProps.push({
        mesh: glasses,
        vel: new THREE.Vector3(side * 3.0, 6.2, -2.0),
        rotVel: new THREE.Vector3(16, 18, 12),
        age: 0,
        duration: 1.35,
      });
    }
  }

  public triggerSumoShockwave(pos: THREE.Vector3, colorHex = 0xfacc15): void {
    this.shockwaveRing.position.set(pos.x, this.groundYFn(pos.z) + 0.08, pos.z);
    this.shockwaveRing.scale.set(1, 1, 1);
    const mat = this.shockwaveRing.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.95;
    this.shockwaveRing.visible = true;
    this.shockwaveAge = 0;
  }

  private clearDroppedProps(): void {
    for (const dp of this.droppedProps) {
      this.scene.remove(dp.mesh);
    }
    this.droppedProps.length = 0;
  }

  private trySpawnProjectile(
    npc: RunnerNpc,
    kind: 'shuriken' | 'bullet',
    playerPos: THREE.Vector3
  ): boolean {
    let activeCount = 0;
    for (const p of this.projectiles) {
      if (p.active) activeCount += 1;
    }
    if (activeCount >= 5) return false;

    const slot = this.projectiles.find((p) => !p.active && p.kind === kind);
    if (!slot) return false;

    const dz = playerPos.z - npc.pos.z; // positive when ahead
    const speedZ = kind === 'bullet' ? 16.8 : 14.8;
    const estTravel = Math.max(0.35, dz / speedZ);
    const aimOffset = kind === 'bullet' ? (Math.random() - 0.5) * 1.35 : (Math.random() - 0.5) * 0.55;
    const vx = THREE.MathUtils.clamp((playerPos.x + aimOffset - npc.pos.x) / estTravel, -4.4, 4.4);

    slot.active = true;
    slot.deflected = false;
    slot.dodgedAwarded = false;
    slot.age = 0;
    slot.pos.set(npc.pos.x, npc.pos.y + 1.06, npc.pos.z + 0.65);
    slot.vel.set(vx, 0, speedZ);
    slot.mesh.position.copy(slot.pos);
    slot.mesh.rotation.set(0, Math.atan2(vx, speedZ), 0);
    slot.mesh.visible = true;
    return true;
  }

  public update(
    delta: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    zoneId: StationZoneId,
    progressRatio: number,
    obstacles: RunnerObstacle[],
    showIndicators: boolean,
    isPlaying: boolean,
    onSecuritySpot: () => void,
    onPairCollision?: (event: PairCollisionEvent) => void,
    onProjectileFired?: (kind: 'shuriken' | 'bullet', npc: RunnerNpc) => void,
    comboMultiplier = 1,
    combo = 0
  ): { chaserActive: boolean; density: DensitySnapshot } {
    const density = this.densityController.update(
      delta,
      comboMultiplier,
      combo,
      progressRatio,
      isPlaying
    );

    // 1. Spawn new waves ahead of player continuously using combo-scaled density
    if (isPlaying) {
      const spawnHorizon = playerPos.z - 86;
      const spacing = density.waveSpacing;
      while (this.nextSpawnZ > spawnHorizon && this.nextSpawnZ > -(this.totalDistance - 10)) {
        this.spawnWaveAt(
          this.nextSpawnZ,
          zoneId,
          progressRatio,
          obstacles,
          density.hazardBias,
          undefined,
          density.targetActiveNpcs,
          playerPos.z
        );
        this.nextSpawnZ -= spacing;
      }
    }

    // 2. Update Sumo Shockwave ring
    if (this.shockwaveAge >= 0) {
      this.shockwaveAge += delta;
      const t = this.shockwaveAge / 0.45;
      if (t >= 1) {
        this.shockwaveAge = -1;
        this.shockwaveRing.visible = false;
      } else {
        const s = 1 + t * 6.5;
        this.shockwaveRing.scale.set(s, s, 1);
        (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      }
    }

    // 3. Update dropped props & crash debris
    for (let i = this.droppedProps.length - 1; i >= 0; i--) {
      const dp = this.droppedProps[i];
      dp.age += delta;
      if (dp.age >= dp.duration) {
        this.scene.remove(dp.mesh);
        this.droppedProps.splice(i, 1);
        continue;
      }
      dp.vel.y -= 16 * delta;
      dp.mesh.position.addScaledVector(dp.vel, delta);
      const dpFloorY = this.groundYFn(dp.mesh.position.z) + 0.14;
      if (dp.mesh.position.y < dpFloorY) {
        dp.mesh.position.y = dpFloorY;
        dp.vel.y *= -0.4;
        dp.vel.x *= 0.7;
        dp.vel.z *= 0.7;
      }
      dp.mesh.rotation.x += dp.rotVel.x * delta;
      dp.mesh.rotation.y += dp.rotVel.y * delta;
    }

    // 3b. Update Stage 3 Enemy Projectiles (Shurikens & Police Bullets)
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.age += delta;
      p.pos.addScaledVector(p.vel, delta);
      if (p.deflected) {
        p.vel.y -= 18 * delta;
      } else {
        p.pos.y = this.groundYFn(p.pos.z) + 1.05;
      }
      p.mesh.position.copy(p.pos);
      if (p.kind === 'shuriken') {
        p.mesh.rotation.y += delta * 24;
        p.mesh.rotation.z += delta * 6;
      } else if (p.deflected) {
        p.mesh.rotation.x += delta * 14;
      }
      if (p.age > 3.0 || p.pos.z > playerPos.z + 9 || p.pos.z < playerPos.z - 55) {
        p.active = false;
        p.mesh.visible = false;
      }
    }

    // 4. Separate AI, Physics & Animation updates for all active pooled NPCs
    let chaserActive = false;
    let activeBubbleCount = 0;
    for (const n of this.pool) {
      if (n.active && n.speechTimer > 0) activeBubbleCount += 1;
    }

    const isStage1 = Boolean(this.ruleFlags.isStage1);
    const maxActiveRagdolls =
      this.qualityTier === 'low' ? 10 : this.qualityTier === 'medium' ? 16 : 24;
    const lodInterval = this.qualityTier === 'low' ? 0.05 : this.qualityTier === 'medium' ? 0.036 : 0;

    for (const npc of this.pool) {
      if (!npc.active) continue;

      if (npc.speechTimer > 0) {
        npc.speechTimer = Math.max(0, npc.speechTimer - delta);
        if (npc.speechTimer === 0) {
          npc.speechLine = null;
          npc.speechIsBump = false;
        }
      }
      if (npc.speechCooldown > 0) {
        npc.speechCooldown = Math.max(0, npc.speechCooldown - delta);
      }

      if (npc.pos.z > playerPos.z + (density.surgeRatio > 0.45 ? 9.5 : 13)) {
        this.deactivate(npc);
        continue;
      }

      const npcGroundY = this.groundYFn(npc.pos.z);

      if (
        npc.aiState === 'knocked' ||
        npc.aiState === 'stumbling' ||
        npc.aiState === 'getting_up' ||
        npc.aiState === 'comedian_gag'
      ) {
        npc.physicsController.stepMotion(npc, delta, this.deactivate, npcGroundY, {
          isStage1,
          playerPosZ: playerPos.z,
        });
        if (npc.active) {
          updateNpcAnimation(
            npc,
            delta,
            elapsed,
            playerPos,
            showIndicators,
            this.stage2StripLevel
          );
        }
        continue;
      }

      // Distant patrol LOD throttling on Low/Medium mobile tiers (zero visual pop!)
      let stepDelta = delta;
      if (
        lodInterval > 0 &&
        npc.aiState === 'patrol' &&
        Math.abs(npc.pos.z - playerPos.z) > 42
      ) {
        npc.lodAccum += delta;
        if (npc.lodAccum < lodInterval) {
          continue;
        }
        stepDelta = npc.lodAccum;
        npc.lodAccum = 0;
      }

      const aiRes = updateNpcAi(
        npc,
        stepDelta,
        playerPos,
        isPlaying,
        onSecuritySpot,
        this.stage2StripLevel,
        { isStage1 }
      );
      npc.pos.y = this.groundYFn(npc.pos.z);
      if (aiRes.chaserActive) chaserActive = true;

      // Stage 3 Ranged Attacks: Ninjas throw shurikens & Police fire Koban blasters!
      if (
        this.ruleFlags.isSamuraiStage &&
        isPlaying &&
        playerPos.z < -10 &&
        (npc.archetype === 'ninja' || npc.archetype === 'security_guard')
      ) {
        npc.projCooldown = Math.max(0, npc.projCooldown - stepDelta);
        const dzAhead = playerPos.z - npc.pos.z;
        if (
          npc.projCooldown <= 0 &&
          dzAhead > 8.5 &&
          dzAhead < 34 &&
          Math.abs(npc.pos.x - playerPos.x) < 6.2
        ) {
          const kind = npc.archetype === 'ninja' ? 'shuriken' : 'bullet';
          if (this.trySpawnProjectile(npc, kind, playerPos)) {
            npc.projCooldown =
              kind === 'shuriken' ? 2.3 + Math.random() * 0.9 : 2.0 + Math.random() * 0.85;
            npc.shootPoseTimer = 0.28;
            onProjectileFired?.(kind, npc);
          }
        }
      }

      updateNpcAnimation(
        npc,
        stepDelta,
        elapsed,
        playerPos,
        showIndicators,
        this.stage2StripLevel
      );

      // Speech / Thought Bubbles on approach
      if (isPlaying) {
        const dist = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
        if (
          dist < 8.5 &&
          npc.pos.z < playerPos.z + 1 &&
          npc.speechTimer <= 0 &&
          npc.speechCooldown <= 0 &&
          activeBubbleCount < 3
        ) {
          const effCat = npc.stats.effectiveCategory;
          npc.speechLine = pickRandomDialogue(
            npc.archetype,
            'near',
            this.ruleFlags.chikanInstantLose ? 'school_kid' : 'bumping_man',
            this.stage2StripLevel
          );
          npc.speechTimer = 2.0;
          npc.speechCooldown =
            npc.archetype === 'chikan_otoko' && this.stage2StripLevel >= 2
              ? 3.0 + Math.random() * 1.5
              : 5.5 + Math.random() * 3.0;
          npc.speechStyle =
            effCat === 'dangerous' || effCat === 'chaser' ? 'speech' : 'thought';
          npc.speechIsBump = false;
          activeBubbleCount += 1;
        }
      }
    }

    // 5. NPC-to-NPC spatial bowling, stumbling & nervous panic collisions (capped at 3 impacts per chain)
    if (isPlaying && onPairCollision) {
      if (this.chainImpactCounts.size > 250) {
        const firstKey = this.chainImpactCounts.keys().next().value;
        if (firstKey !== undefined) this.chainImpactCounts.delete(firstKey);
      }
      NPCPhysicsController.resolveCrowdBowling(
        this.pool,
        () => this.allocHitToken(),
        this.chainImpactCounts,
        onPairCollision,
        {
          isStage1,
          elapsed,
          maxActiveRagdolls,
        }
      );
    }

    return { chaserActive, density };
  }

  public dispose(): void {
    for (const npc of this.pool) {
      npc.stage1VisualAdapter?.dispose();
    }
    this.clearDroppedProps();
    this.clearProjectiles();
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;
    this.bowlGeo.dispose();
    this.bowlMat.dispose();
    this.noodleGeo.dispose();
    this.noodleMat.dispose();
    this.boxGeo.dispose();
    this.boxMat.dispose();
    this.paperGeo.dispose();
    this.paperMat.dispose();
    this.briefcaseGeo.dispose();
    this.briefcaseMat.dispose();
    this.phoneGeo.dispose();
    this.phoneMat.dispose();
    this.suitcaseGeo.dispose();
    this.suitcaseMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.shieldFragMat.dispose();
    this.gearHelmetGeo.dispose();
    this.gearPadGeo.dispose();
    this.gearJerseyGeo.dispose();
    this.gearCleatGeo.dispose();
    this.gearGoldMat.dispose();
    this.gearCrimsonMat.dispose();
    this.gearWhiteMat.dispose();
    this.armorKabutoGeo.dispose();
    this.armorHornGeo.dispose();
    this.armorDoGeo.dispose();
    this.armorSodeGeo.dispose();
    this.armorSuneateGeo.dispose();
    this.armorLacquerMat.dispose();
    this.armorEbonyMat.dispose();
    this.clothCapGeo.dispose();
    this.clothJacketGeo.dispose();
    this.clothShortsGeo.dispose();
    this.clothDressGeo.dispose();
    this.clothBoleroGeo.dispose();
    this.clothPackGeo.dispose();
    this.clothTieGeo.dispose();
    this.clothGlassesGeo.dispose();
    this.clothSlateMat.dispose();
    this.clothWhiteMat.dispose();
    this.clothShortsMat.dispose();
    this.clothBlackMat.dispose();
    this.clothNavyMat.dispose();
    this.clothBikiniMat.dispose();
    this.clothPinkMat.dispose();
    this.clothYellowMat.dispose();
    this.clothRoseMat.dispose();
    this.clothTieMat.dispose();
    this.shurikenBladeGeo.dispose();
    this.shurikenCoreGeo.dispose();
    this.shurikenMetalMat.dispose();
    this.shurikenGlowMat.dispose();
    this.bulletBodyGeo.dispose();
    this.bulletTrailGeo.dispose();
    this.bulletGoldMat.dispose();
    this.bulletGlowMat.dispose();
  }
}
