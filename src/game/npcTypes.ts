import * as THREE from 'three';
import { NpcArchetype, NpcCategory } from '../types/game';
import { ArticulatedCharacter } from './characterFactory';
import { DialogueLine } from './npcDialogue';
import type { NPCPhysicsController } from './npcPhysics';
import type { Stage1NpcVisualAdapter } from './stage1NpcVisualAdapter';

export type NpcBehaviorClass =
  | 'lightweight'
  | 'heavyweight'
  | 'aggressive'
  | 'nervous'
  | 'special'
  | 'dangerous';

export type NpcAiState =
  | 'patrol'
  | 'surprised'
  | 'chase'
  | 'lunge_windup'
  | 'lunging'
  | 'stumbling'
  | 'getting_up'
  | 'recovering'
  | 'panicking'
  | 'comedian_gag'
  | 'knocked';

export type ComedianGagVariant =
  | 'helicopter_spin'
  | 'briefcase_explosion'
  | 'exaggerated_stumble'
  | 'dramatic_knees'
  | 'combo_jackpot'
  | 'backflip_recovery';

/**
 * Injectable physics, AI, and scoring configuration object per NPC instance.
 */
export interface NPCPhysicsConfig {
  behaviorClass: NpcBehaviorClass;
  effectiveCategory: NpcCategory;
  mass: number;
  knockbackResistance: number; // 0 = ragdolls easily, 0.9 = immovable tank
  impactSensitivity: number; // scales knockback & chain impact responsiveness
  movementSpeed: number;
  reactionDistance: number;
  collisionStrength: number;
  recoveryTime: number;
  rotationResponse: number; // angular spin/roll multiplier on impact
  stumbleDuration: number; // duration of stumbling stagger before recovering or falling
  maxReactionVelocity: number; // velocity clamp preventing tunneling/explosive launches
  maxChaseDuration: number; // max chase window before aggressive NPC gives up
  attackCooldown: number;
  scoreValue: number;
  specialMultiplier: number;
  canChainCollide: boolean;
  instantLoseOnHit: boolean;
}

export type NpcStatsConfig = NPCPhysicsConfig;

export interface NpcStageRuleFlags {
  onlyStaffFoul: boolean;
  staffBumpable: boolean;
  chikanInstantLose: boolean;
  isSamuraiStage: boolean;
  isDrunkStage: boolean;
  isGaijinStage: boolean;
  isStage1?: boolean;
}

export interface RunnerNpc {
  id: number;
  archetype: NpcArchetype;
  category: NpcCategory;
  active: boolean;
  model: ArticulatedCharacter;
  stage1VisualAdapter?: Stage1NpcVisualAdapter;
  pos: THREE.Vector3;
  baseX: number;
  yaw: number;
  prevYaw: number;
  turnBank: number;
  walkDirZ: number; // +1 = walking toward player (+Z), -1 = walking forward (-Z)
  baseSpeed: number;
  walkPhase: number;
  swayPhase: number;

  // Separated AI / Physics / Scoring state
  aiState: NpcAiState;
  state: 'walking' | 'chasing' | 'knocked'; // legacy mirror for HUD/external checks
  stateTimer: number;
  stateDuration: number;
  chaseElapsed: number;
  attackCooldownTimer: number;
  lungeTargetX: number;
  panicDirX: number;
  panicCooldown: number;
  recoveryImmunityTimer: number;
  lookAtPlayerWeight: number;
  comedianGag: ComedianGagVariant;
  comedianGagTriggered: boolean;
  hasScoredPlayerBump: boolean;
  hasScoredChain: boolean;
  lodAccum: number;
  stats: NPCPhysicsConfig;
  physicsController: NPCPhysicsController;

  // Physics & Chain-reaction state
  knockVel: THREE.Vector3;
  knockVelY: number;
  spinRate: number;
  rollRate: number;
  chainDepth: number;
  chainRootToken: number;
  canChainCollide: boolean;
  hitToken: number;

  // Samurai Katana 3-Piece Chop & Stage 3 Projectile state
  isSliced: boolean;
  headVel: THREE.Vector3;
  upperVel: THREE.Vector3;
  lowerVel: THREE.Vector3;
  headRotVel: THREE.Vector3;
  upperRotVel: THREE.Vector3;
  lowerRotVel: THREE.Vector3;
  projCooldown: number;
  shootPoseTimer: number;

  // Alerts, Dodge & Speech Bubbles
  alerted: boolean;
  dodgedAwarded: boolean;
  speechTimer: number;
  speechCooldown: number;
  speechLine: DialogueLine | null;
  speechStyle: 'thought' | 'speech';
  speechIsBump: boolean;
}

export interface EnemyProjectile {
  id: number;
  kind: 'shuriken' | 'bullet';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  active: boolean;
  age: number;
  deflected: boolean;
  dodgedAwarded: boolean;
}
