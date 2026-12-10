import { NPC_PROFILES, NpcArchetype } from '../types/game';
import {
  NpcBehaviorClass,
  NPCPhysicsConfig,
  NpcStageRuleFlags,
} from './npcTypes';

/**
 * Baseline physics defaults for each of the 6 NPC classes,
 * used when constructing or overriding injectable NPCPhysicsConfig objects.
 */
export const NPC_CLASS_DEFAULTS: Record<NpcBehaviorClass, Partial<NPCPhysicsConfig>> = {
  lightweight: {
    mass: 0.85,
    knockbackResistance: 0.08,
    impactSensitivity: 1.28,
    collisionStrength: 1.15,
    recoveryTime: 1.05,
    rotationResponse: 1.32,
    stumbleDuration: 0.58,
    maxReactionVelocity: 19.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  heavyweight: {
    mass: 2.6,
    knockbackResistance: 0.72,
    impactSensitivity: 0.42,
    collisionStrength: 1.35,
    recoveryTime: 1.25,
    rotationResponse: 0.36,
    stumbleDuration: 0.48,
    maxReactionVelocity: 11.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    specialMultiplier: 1.25,
    canChainCollide: false,
    instantLoseOnHit: false,
  },
  aggressive: {
    mass: 1.65,
    knockbackResistance: 0.5,
    impactSensitivity: 0.82,
    collisionStrength: 1.45,
    recoveryTime: 1.15,
    rotationResponse: 0.78,
    stumbleDuration: 0.55,
    maxReactionVelocity: 15.0,
    maxChaseDuration: 2.8,
    attackCooldown: 2.75,
    specialMultiplier: 1.0,
    canChainCollide: false,
    instantLoseOnHit: true,
  },
  nervous: {
    mass: 0.95,
    knockbackResistance: 0.12,
    impactSensitivity: 1.22,
    collisionStrength: 1.18,
    recoveryTime: 1.0,
    rotationResponse: 1.22,
    stumbleDuration: 0.56,
    maxReactionVelocity: 18.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    specialMultiplier: 1.25,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  special: {
    mass: 0.78,
    knockbackResistance: 0.08,
    impactSensitivity: 1.42,
    collisionStrength: 1.38,
    recoveryTime: 0.92,
    rotationResponse: 1.65,
    stumbleDuration: 0.82,
    maxReactionVelocity: 20.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    specialMultiplier: 1.5,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  dangerous: {
    mass: 0.9,
    knockbackResistance: 0.12,
    impactSensitivity: 1.0,
    collisionStrength: 1.05,
    recoveryTime: 1.05,
    rotationResponse: 0.9,
    stumbleDuration: 0.52,
    maxReactionVelocity: 15.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    specialMultiplier: 1.0,
    canChainCollide: false,
    instantLoseOnHit: false,
  },
};

/**
 * Configurable base physics, AI, and scoring properties for all station NPCs,
 * mapped cleanly across the 6 NPC classes:
 * LIGHTWEIGHT, HEAVYWEIGHT, AGGRESSIVE, NERVOUS, SPECIAL, and DANGEROUS.
 */
export const NPC_STATS_REGISTRY: Record<NpcArchetype, NPCPhysicsConfig> = {
  // ---------------- 1. LIGHTWEIGHT ----------------
  salaryman: {
    behaviorClass: 'lightweight',
    effectiveCategory: 'target',
    mass: 0.85,
    knockbackResistance: 0.08,
    impactSensitivity: 1.28,
    movementSpeed: NPC_PROFILES.salaryman.speed,
    reactionDistance: 6.5,
    collisionStrength: 1.15,
    recoveryTime: 0.95,
    rotationResponse: 1.3,
    stumbleDuration: 0.56,
    maxReactionVelocity: 19.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.salaryman.basePoints,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  headphone_guy: {
    behaviorClass: 'lightweight',
    effectiveCategory: 'target',
    mass: 0.8,
    knockbackResistance: 0.05,
    impactSensitivity: 1.35,
    movementSpeed: NPC_PROFILES.headphone_guy.speed,
    reactionDistance: 4.0,
    collisionStrength: 1.22,
    recoveryTime: 1.0,
    rotationResponse: 1.4,
    stumbleDuration: 0.6,
    maxReactionVelocity: 20.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.headphone_guy.basePoints,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  ramen_customer: {
    behaviorClass: 'lightweight',
    effectiveCategory: 'bonus',
    mass: 0.9,
    knockbackResistance: 0.1,
    impactSensitivity: 1.2,
    movementSpeed: NPC_PROFILES.ramen_customer.speed,
    reactionDistance: 6.0,
    collisionStrength: 1.12,
    recoveryTime: 1.05,
    rotationResponse: 1.22,
    stumbleDuration: 0.58,
    maxReactionVelocity: 18.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.ramen_customer.basePoints,
    specialMultiplier: 1.1,
    canChainCollide: true,
    instantLoseOnHit: false,
  },

  // ---------------- 2. HEAVYWEIGHT ----------------
  tourist: {
    behaviorClass: 'heavyweight',
    effectiveCategory: 'bonus',
    mass: 1.95,
    knockbackResistance: 0.52,
    impactSensitivity: 0.58,
    movementSpeed: NPC_PROFILES.tourist.speed,
    reactionDistance: 6.5,
    collisionStrength: 0.96,
    recoveryTime: 1.15,
    rotationResponse: 0.52,
    stumbleDuration: 0.52,
    maxReactionVelocity: 13.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.tourist.basePoints,
    specialMultiplier: 1.15,
    canChainCollide: false,
    instantLoseOnHit: false,
  },
  sumo: {
    behaviorClass: 'heavyweight',
    effectiveCategory: 'bonus',
    mass: 3.4,
    knockbackResistance: 0.78,
    impactSensitivity: 0.34,
    movementSpeed: NPC_PROFILES.sumo.speed,
    reactionDistance: 8.5,
    collisionStrength: 1.45,
    recoveryTime: 1.35,
    rotationResponse: 0.3,
    stumbleDuration: 0.45,
    maxReactionVelocity: 11.2,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.sumo.basePoints,
    specialMultiplier: 1.5,
    canChainCollide: false, // Unleashes Sumo Smash shockwave instead
    instantLoseOnHit: false,
  },
  delivery_worker: {
    behaviorClass: 'heavyweight',
    effectiveCategory: 'obstacle',
    mass: 3.1,
    knockbackResistance: 0.85,
    impactSensitivity: 0.3,
    movementSpeed: NPC_PROFILES.delivery_worker.speed,
    reactionDistance: 7.0,
    collisionStrength: 1.35,
    recoveryTime: 1.2,
    rotationResponse: 0.35,
    stumbleDuration: 0.45,
    maxReactionVelocity: 12.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: 120,
    specialMultiplier: 1.0,
    canChainCollide: false,
    instantLoseOnHit: false,
  },

  // ---------------- 3. AGGRESSIVE ----------------
  security_guard: {
    behaviorClass: 'aggressive',
    effectiveCategory: 'chaser',
    mass: 1.75,
    knockbackResistance: 0.58,
    impactSensitivity: 0.72,
    movementSpeed: NPC_PROFILES.security_guard.speed,
    reactionDistance: 24.0,
    collisionStrength: 1.45,
    recoveryTime: 1.15,
    rotationResponse: 0.75,
    stumbleDuration: 0.55,
    maxReactionVelocity: 15.0,
    maxChaseDuration: 3.1,
    attackCooldown: 2.75,
    scoreValue: 0,
    specialMultiplier: 1.0,
    canChainCollide: false,
    instantLoseOnHit: true,
  },
  angry_commuter: {
    behaviorClass: 'aggressive',
    effectiveCategory: 'target',
    mass: 1.52,
    knockbackResistance: 0.38,
    impactSensitivity: 0.92,
    movementSpeed: NPC_PROFILES.angry_commuter.speed,
    reactionDistance: 16.5,
    collisionStrength: 1.38,
    recoveryTime: 1.05,
    rotationResponse: 0.92,
    stumbleDuration: 0.6,
    maxReactionVelocity: 16.5,
    maxChaseDuration: 2.25,
    attackCooldown: 3.4,
    scoreValue: NPC_PROFILES.angry_commuter.basePoints,
    specialMultiplier: 1.25,
    canChainCollide: true,
    instantLoseOnHit: false,
  },

  // ---------------- 4. NERVOUS ----------------
  sleeping_salaryman: {
    behaviorClass: 'nervous',
    effectiveCategory: 'bonus',
    mass: 0.95,
    knockbackResistance: 0.12,
    impactSensitivity: 1.24,
    movementSpeed: NPC_PROFILES.sleeping_salaryman.speed,
    reactionDistance: 10.5,
    collisionStrength: 1.12,
    recoveryTime: 1.05,
    rotationResponse: 1.22,
    stumbleDuration: 0.58,
    maxReactionVelocity: 18.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.sleeping_salaryman.basePoints,
    specialMultiplier: 1.2,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  chikan_otoko: {
    behaviorClass: 'nervous',
    effectiveCategory: 'bonus',
    mass: 1.0,
    knockbackResistance: 0.14,
    impactSensitivity: 1.25,
    movementSpeed: NPC_PROFILES.chikan_otoko.speed,
    reactionDistance: 12.5,
    collisionStrength: 1.28,
    recoveryTime: 1.02,
    rotationResponse: 1.3,
    stumbleDuration: 0.58,
    maxReactionVelocity: 19.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.chikan_otoko.basePoints,
    specialMultiplier: 1.5,
    canChainCollide: true,
    instantLoseOnHit: false,
  },

  // ---------------- 5. SPECIAL ----------------
  ninja: {
    behaviorClass: 'special',
    effectiveCategory: 'bonus',
    mass: 0.78,
    knockbackResistance: 0.1,
    impactSensitivity: 1.38,
    movementSpeed: NPC_PROFILES.ninja.speed,
    reactionDistance: 11.5,
    collisionStrength: 1.38,
    recoveryTime: 0.95,
    rotationResponse: 1.5,
    stumbleDuration: 0.55,
    maxReactionVelocity: 20.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.ninja.basePoints,
    specialMultiplier: 1.4,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  comedian: {
    behaviorClass: 'special',
    effectiveCategory: 'bonus',
    mass: 0.82,
    knockbackResistance: 0.08,
    impactSensitivity: 1.45,
    movementSpeed: NPC_PROFILES.comedian.speed,
    reactionDistance: 10.5,
    collisionStrength: 1.36,
    recoveryTime: 0.88,
    rotationResponse: 1.75,
    stumbleDuration: 0.86,
    maxReactionVelocity: 20.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.comedian.basePoints,
    specialMultiplier: 1.75,
    canChainCollide: true,
    instantLoseOnHit: false,
  },

  // ---------------- 6. DANGEROUS ----------------
  schoolgirl: {
    behaviorClass: 'dangerous',
    effectiveCategory: 'dangerous',
    mass: 0.76,
    knockbackResistance: 0.05,
    impactSensitivity: 1.0,
    movementSpeed: NPC_PROFILES.schoolgirl.speed,
    reactionDistance: 9.0,
    collisionStrength: 1.05,
    recoveryTime: 1.0,
    rotationResponse: 0.95,
    stumbleDuration: 0.5,
    maxReactionVelocity: 15.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.schoolgirl.basePoints,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  elderly_woman: {
    behaviorClass: 'dangerous',
    effectiveCategory: 'dangerous',
    mass: 0.72,
    knockbackResistance: 0.05,
    impactSensitivity: 0.95,
    movementSpeed: NPC_PROFILES.elderly_woman.speed,
    reactionDistance: 7.0,
    collisionStrength: 1.0,
    recoveryTime: 1.05,
    rotationResponse: 0.85,
    stumbleDuration: 0.5,
    maxReactionVelocity: 14.5,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: NPC_PROFILES.elderly_woman.basePoints,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
  station_staff: {
    behaviorClass: 'dangerous',
    effectiveCategory: 'dangerous',
    mass: 1.25,
    knockbackResistance: 0.25,
    impactSensitivity: 0.9,
    movementSpeed: NPC_PROFILES.station_staff.speed,
    reactionDistance: 8.5,
    collisionStrength: 1.15,
    recoveryTime: 1.05,
    rotationResponse: 0.88,
    stumbleDuration: 0.52,
    maxReactionVelocity: 15.0,
    maxChaseDuration: 0,
    attackCooldown: 0,
    scoreValue: 160,
    specialMultiplier: 1.0,
    canChainCollide: true,
    instantLoseOnHit: false,
  },
};

/**
 * Resolves stage-specific overrides (e.g. Stage 2 Kawaii Schoolgirl, Daily Staff-Only-Foul)
 * cleanly without duplicating AI/physics logic.
 */
export function resolveNpcStats(
  archetype: NpcArchetype,
  rules: NpcStageRuleFlags
): NPCPhysicsConfig {
  const base = NPC_STATS_REGISTRY[archetype];

  if (rules.isGaijinStage) {
    const isHighBonus =
      archetype === 'sumo' ||
      archetype === 'ninja' ||
      archetype === 'chikan_otoko' ||
      archetype === 'security_guard' ||
      archetype === 'delivery_worker' ||
      archetype === 'tourist';
    const gaijinBehaviorClass =
      archetype === 'schoolgirl'
        ? 'nervous'
        : archetype === 'elderly_woman' || archetype === 'station_staff'
          ? 'lightweight'
          : base.behaviorClass;
    return {
      ...base,
      behaviorClass: gaijinBehaviorClass,
      effectiveCategory: isHighBonus ? 'bonus' : 'target',
      knockbackResistance: Math.min(0.42, base.knockbackResistance * 0.55),
      scoreValue:
        archetype === 'security_guard'
          ? 280
          : archetype === 'delivery_worker'
            ? 260
            : archetype === 'station_staff'
              ? 180
              : Math.max(120, base.scoreValue),
      canChainCollide:
        gaijinBehaviorClass === 'lightweight' ||
        gaijinBehaviorClass === 'nervous' ||
        gaijinBehaviorClass === 'special',
      instantLoseOnHit: false,
    };
  }

  if (rules.chikanInstantLose) {
    if (archetype === 'chikan_otoko') {
      return {
        ...base,
        behaviorClass: 'dangerous',
        effectiveCategory: 'dangerous',
        instantLoseOnHit: true,
        canChainCollide: false,
      };
    }
    if (archetype === 'station_staff' || archetype === 'security_guard') {
      return {
        ...base,
        behaviorClass: 'lightweight',
        effectiveCategory: 'target',
        mass: 1.1,
        knockbackResistance: 0.16,
        scoreValue: 170,
        instantLoseOnHit: false,
        canChainCollide: true,
      };
    }
    if (archetype === 'schoolgirl') {
      return {
        ...base,
        behaviorClass: 'nervous',
        effectiveCategory: 'bonus',
        instantLoseOnHit: false,
        canChainCollide: true,
      };
    }
    if (archetype === 'elderly_woman') {
      return {
        ...base,
        behaviorClass: 'lightweight',
        effectiveCategory: 'bonus',
        instantLoseOnHit: false,
        canChainCollide: true,
      };
    }
  }

  if (rules.staffBumpable && archetype === 'station_staff') {
    return {
      ...base,
      behaviorClass: 'lightweight',
      effectiveCategory: 'target',
      mass: 1.1,
      knockbackResistance: 0.16,
      scoreValue: 160,
      instantLoseOnHit: false,
      canChainCollide: true,
    };
  }

  if (rules.onlyStaffFoul) {
    if (archetype === 'schoolgirl') {
      return {
        ...base,
        behaviorClass: 'nervous',
        effectiveCategory: 'bonus',
        instantLoseOnHit: false,
        canChainCollide: true,
      };
    }
    if (archetype === 'elderly_woman') {
      return {
        ...base,
        behaviorClass: 'lightweight',
        effectiveCategory: 'bonus',
        instantLoseOnHit: false,
        canChainCollide: true,
      };
    }
  }

  return base;
}

/**
 * Creates a fresh, injectable NPCPhysicsConfig instance for an NPC,
 * combining stage rules and optional per-instance property overrides.
 */
export function createNpcPhysicsConfig(
  archetype: NpcArchetype,
  rules: NpcStageRuleFlags,
  overrides?: Partial<NPCPhysicsConfig>
): NPCPhysicsConfig {
  const resolved = resolveNpcStats(archetype, rules);
  const classDefaults = NPC_CLASS_DEFAULTS[resolved.behaviorClass];
  return {
    ...classDefaults,
    ...resolved,
    ...overrides,
  };
}
