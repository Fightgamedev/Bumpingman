import * as THREE from 'three';
import { NpcArchetype } from '../types/game';
import { LANE_XS, RunnerObstacle } from './runnerWorld';
import { RunnerNpc } from './npcTypes';

export interface NpcAiUpdateResult {
  chaserActive: boolean;
}

export interface NpcAiOptions {
  isStage1?: boolean;
}

function updateTurnAndLook(
  npc: RunnerNpc,
  delta: number,
  targetLookWeight: number
): void {
  let yawDiff = npc.yaw - npc.prevYaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
  const targetBank = THREE.MathUtils.clamp(-yawDiff * 2.4, -0.24, 0.24);
  npc.turnBank = THREE.MathUtils.damp(npc.turnBank, targetBank, 9, delta);
  npc.lookAtPlayerWeight = THREE.MathUtils.damp(
    npc.lookAtPlayerWeight,
    targetLookWeight,
    10,
    delta
  );
}

/**
 * Updates AI behavior for a single active non-knocked NPC based on its
 * configurable behaviorClass and reactionDistance.
 */
export function updateNpcAi(
  npc: RunnerNpc,
  delta: number,
  playerPos: THREE.Vector3,
  isPlaying: boolean,
  onSecuritySpot: () => void,
  stage2StripLevel = 0,
  options?: NpcAiOptions
): NpcAiUpdateResult {
  let chaserActive = false;
  const isStage1 = Boolean(options?.isStage1);
  const distToPlayerZ = playerPos.z - npc.pos.z; // positive when NPC is ahead (-Z)
  const dxToPlayer = playerPos.x - npc.pos.x;
  const absDist = Math.hypot(dxToPlayer, distToPlayerZ);
  const stripSpeedBoost = stage2StripLevel > 0 ? 1 + stage2StripLevel * 0.065 : 1;

  npc.prevYaw = npc.yaw;

  if (npc.attackCooldownTimer > 0) {
    npc.attackCooldownTimer = Math.max(0, npc.attackCooldownTimer - delta);
  }
  if (npc.panicCooldown > 0) {
    npc.panicCooldown = Math.max(0, npc.panicCooldown - delta);
  }
  if (npc.recoveryImmunityTimer > 0) {
    npc.recoveryImmunityTimer = Math.max(0, npc.recoveryImmunityTimer - delta);
  }

  // ---------------- 3. AGGRESSIVE (Security Guard & Stage 1 Angry Commuter) ----------------
  if (npc.stats.behaviorClass === 'aggressive' && isPlaying) {
    const isLethalChaser = npc.stats.effectiveCategory === 'chaser';
    const maxChase =
      npc.stats.maxChaseDuration > 0 ? npc.stats.maxChaseDuration : 3.1;

    if (npc.aiState === 'lunge_windup') {
      npc.stateTimer -= delta;
      npc.chaseElapsed += delta;
      npc.state = 'chasing';
      chaserActive = isLethalChaser;
      npc.pos.z += npc.baseSpeed * 0.25 * delta;
      npc.yaw = Math.atan2(dxToPlayer, Math.max(0.8, playerPos.z - npc.pos.z));
      if (npc.stateTimer <= 0) {
        npc.aiState = 'lunging';
        npc.stateTimer = 0.42;
        npc.stateDuration = 0.42;
        npc.lungeTargetX = THREE.MathUtils.clamp(playerPos.x, -4.6, 4.6);
      }
      updateTurnAndLook(npc, delta, 1);
      return { chaserActive };
    }

    if (npc.aiState === 'lunging') {
      npc.stateTimer -= delta;
      npc.chaseElapsed += delta;
      npc.state = 'chasing';
      chaserActive = isLethalChaser;
      const lungeDx = npc.lungeTargetX - npc.pos.x;
      npc.pos.x += THREE.MathUtils.clamp(lungeDx * 5.2, -5.2, 5.2) * delta;
      npc.pos.z += npc.baseSpeed * (isLethalChaser ? 1.75 : 1.55) * delta;
      npc.yaw = Math.atan2(lungeDx, 3.0);
      if (npc.stateTimer <= 0) {
        npc.aiState = 'recovering';
        npc.stateTimer = npc.stats.recoveryTime;
        npc.stateDuration = npc.stats.recoveryTime;
        npc.attackCooldownTimer = npc.stats.attackCooldown;
        npc.chaseElapsed = 0;
      }
      updateTurnAndLook(npc, delta, 1);
      return { chaserActive };
    }

    if (npc.aiState === 'recovering') {
      npc.stateTimer -= delta;
      npc.state = 'walking';
      npc.pos.z += npc.baseSpeed * 0.32 * delta;
      if (npc.stateTimer <= 0) {
        npc.aiState = 'patrol';
        npc.chaseElapsed = 0;
      }
      updateTurnAndLook(npc, delta, 0.25);
      return { chaserActive };
    }

    const canChase =
      distToPlayerZ < npc.stats.reactionDistance &&
      distToPlayerZ > -2.5 &&
      (npc.attackCooldownTimer <= 0 || npc.aiState === 'chase');

    if (canChase) {
      npc.chaseElapsed += delta;

      // Enforce capped chase duration so aggressive NPCs never chase forever or create unfair traps
      if ((isStage1 || !isLethalChaser) && npc.chaseElapsed >= maxChase) {
        npc.aiState = 'recovering';
        npc.state = 'walking';
        npc.stateTimer = npc.stats.recoveryTime;
        npc.stateDuration = npc.stats.recoveryTime;
        npc.attackCooldownTimer = Math.max(3.6, npc.stats.attackCooldown);
        npc.chaseElapsed = 0;
        updateTurnAndLook(npc, delta, 0.2);
        return { chaserActive: false };
      }

      chaserActive = isLethalChaser;
      npc.aiState = 'chase';
      npc.state = 'chasing';
      if (!npc.alerted) {
        npc.alerted = true;
        if (isLethalChaser) onSecuritySpot();
      }

      // Telegraph tackle / shoulder-check lunge when closing in and cooldown is ready
      if (
        distToPlayerZ < 10.5 &&
        distToPlayerZ > 2.2 &&
        Math.abs(dxToPlayer) < 2.6 &&
        npc.attackCooldownTimer <= 0
      ) {
        npc.aiState = 'lunge_windup';
        npc.stateTimer = 0.32;
        npc.stateDuration = 0.32;
        npc.lungeTargetX = playerPos.x;
        updateTurnAndLook(npc, delta, 1);
        return { chaserActive };
      }

      npc.pos.x = THREE.MathUtils.clamp(
        npc.pos.x + THREE.MathUtils.clamp(dxToPlayer * 2.5, -3.5, 3.5) * delta,
        -4.6,
        4.6
      );
      npc.pos.z += npc.baseSpeed * 0.92 * delta;
      npc.yaw = Math.atan2(dxToPlayer, Math.max(1, playerPos.z - npc.pos.z));
      updateTurnAndLook(npc, delta, 1);
      return { chaserActive };
    }

    npc.aiState = 'patrol';
    npc.state = 'walking';
    npc.chaseElapsed = Math.max(0, npc.chaseElapsed - delta * 0.5);
    npc.pos.z += npc.baseSpeed * 0.5 * delta;
    npc.yaw = 0;
    updateTurnAndLook(npc, delta, distToPlayerZ > 0 && distToPlayerZ < 14 ? 0.45 : 0);
    return { chaserActive };
  }

  // ---------------- 4. NERVOUS (Notice -> Surprised -> Panic Dodge & Crowd Bump) ----------------
  if (npc.stats.behaviorClass === 'nervous') {
    if (isStage1 && npc.aiState === 'surprised') {
      npc.stateTimer -= delta;
      npc.pos.z += npc.walkDirZ * npc.baseSpeed * 0.12 * delta;
      npc.yaw = Math.atan2(dxToPlayer, Math.max(0.8, distToPlayerZ));
      if (npc.stateTimer <= 0) {
        npc.aiState = 'panicking';
        npc.stateTimer = 0.62 + Math.random() * 0.34;
        npc.stateDuration = npc.stateTimer;
      }
      updateTurnAndLook(npc, delta, 1);
      return { chaserActive };
    }

    if (npc.aiState === 'panicking') {
      npc.stateTimer -= delta;
      // Occasional comical mid-panic direction change in Stage 1
      if (isStage1 && Math.abs(npc.pos.x) < 2.8 && Math.random() < delta * 0.85) {
        npc.panicDirX *= -1;
      }
      npc.pos.x = THREE.MathUtils.clamp(
        npc.pos.x + npc.panicDirX * (isStage1 ? 4.85 : 4.65) * delta,
        -4.6,
        4.6
      );
      if (npc.pos.x <= -4.55 || npc.pos.x >= 4.55) {
        npc.panicDirX *= -1;
      }
      // Nervous NPCs also scurry away faster along Z (-Z) when fleeing
      npc.pos.z += -npc.baseSpeed * (isStage1 ? 1.08 : 0.85) * delta;
      npc.yaw = Math.PI + Math.sign(npc.panicDirX) * 0.52;

      if (npc.stateTimer <= 0) {
        npc.aiState = 'patrol';
        npc.baseX = npc.pos.x;
      }
      updateTurnAndLook(npc, delta, 0.9);
      return { chaserActive };
    }

    // Trigger notice/surprise/panic when player approaches within reactionDistance
    if (
      isPlaying &&
      absDist < npc.stats.reactionDistance &&
      distToPlayerZ > (isStage1 ? 0.6 : -1.0) &&
      Math.abs(dxToPlayer) < (isStage1 ? 3.2 : 2.9) &&
      npc.panicCooldown <= 0 &&
      npc.recoveryImmunityTimer <= 0
    ) {
      // Usually flees away from player, with ~28% unpredictable juke
      const awaySign = dxToPlayer >= 0 ? -1 : 1;
      npc.panicDirX = Math.random() < 0.72 ? awaySign : -awaySign;
      npc.panicCooldown = isStage1 ? 2.8 : 2.4;

      if (isStage1 && distToPlayerZ > 4.2) {
        npc.aiState = 'surprised';
        npc.stateTimer = 0.24;
        npc.stateDuration = 0.24;
      } else {
        npc.aiState = 'panicking';
        npc.stateTimer = 0.58 + Math.random() * 0.32;
        npc.stateDuration = npc.stateTimer;
      }
      updateTurnAndLook(npc, delta, 1);
      return { chaserActive };
    }

    if (npc.archetype === 'sleeping_salaryman') {
      npc.swayPhase += delta * 2.1;
      npc.pos.x = THREE.MathUtils.clamp(
        npc.baseX + Math.sin(npc.swayPhase) * 1.8,
        -4.65,
        4.65
      );
      npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
      npc.yaw = npc.walkDirZ > 0 ? Math.cos(npc.swayPhase) * 0.35 : Math.PI;
      updateTurnAndLook(npc, delta, isStage1 && absDist < 9 ? 0.5 : 0);
      return { chaserActive };
    }

    if (npc.archetype === 'chikan_otoko') {
      const hype = Math.min(1, stage2StripLevel / 6);
      npc.swayPhase += delta * (3.2 + hype * 3.8);
      if (isPlaying && stage2StripLevel >= 1 && distToPlayerZ > 1.2 && distToPlayerZ < 22) {
        npc.baseX = THREE.MathUtils.damp(
          npc.baseX,
          playerPos.x,
          0.45 + hype * 1.65,
          delta
        );
      }
      npc.pos.x = THREE.MathUtils.clamp(
        npc.baseX + Math.sin(npc.swayPhase) * (2.05 + hype * 0.65),
        -4.6,
        4.6
      );
      npc.pos.z += -npc.baseSpeed * (0.55 + hype * 0.78) * delta;
      npc.yaw = Math.PI + Math.cos(npc.swayPhase) * (0.45 + hype * 0.25);
      updateTurnAndLook(npc, delta, isStage1 && absDist < 10 ? 0.65 : 0);
      return { chaserActive };
    }
  }

  // ---------------- 5. SPECIAL (Stage 3 Ninja & Stage 1 Comedian) ----------------
  if (npc.archetype === 'ninja') {
    npc.swayPhase += delta * 4.7;
    npc.pos.x = THREE.MathUtils.clamp(
      npc.baseX + Math.sin(npc.swayPhase) * 2.25,
      -4.65,
      4.65
    );
    npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
    npc.yaw = (npc.walkDirZ > 0 ? 0 : Math.PI) + Math.cos(npc.swayPhase) * 0.45;
    updateTurnAndLook(npc, delta, absDist < 10 ? 0.6 : 0);
    return { chaserActive };
  }

  if (npc.archetype === 'comedian') {
    npc.swayPhase += delta * 3.1;
    npc.pos.x = THREE.MathUtils.clamp(
      npc.baseX + Math.sin(npc.swayPhase) * 0.85,
      -4.55,
      4.55
    );
    npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
    npc.yaw = (npc.walkDirZ > 0 ? 0 : Math.PI) + Math.cos(npc.swayPhase) * 0.26;
    updateTurnAndLook(npc, delta, absDist < 11 ? 0.85 : 0.2);
    return { chaserActive };
  }

  // ---------------- 2. HEAVYWEIGHT & 1. LIGHTWEIGHT & 6. DANGEROUS ----------------
  if (npc.archetype === 'delivery_worker') {
    npc.pos.z += npc.baseSpeed * stripSpeedBoost * delta;
    npc.yaw = 0;
  } else {
    npc.pos.z += npc.walkDirZ * npc.baseSpeed * stripSpeedBoost * delta;
    npc.yaw = npc.walkDirZ > 0 ? 0 : Math.PI;
  }

  const shouldGlance =
    isStage1 &&
    isPlaying &&
    distToPlayerZ > 0.5 &&
    distToPlayerZ < npc.stats.reactionDistance &&
    Math.abs(dxToPlayer) < 3.6 &&
    npc.archetype !== 'headphone_guy';
  updateTurnAndLook(npc, delta, shouldGlance ? 0.72 : 0);

  return { chaserActive };
}

/**
 * Guarantees dangerous/aggressive/obstacle NPCs never spawn in an unavoidable 5-lane wall.
 * Returns a valid lane index (0..4) or -1 if no safe lane exists.
 */
export function pickSafeSpawnLane(
  z: number,
  archetype: NpcArchetype,
  isHazardArchetype: boolean,
  usedLanes: Set<number>,
  obstacles: RunnerObstacle[],
  activePool: RunnerNpc[],
  isStage1 = false
): number {
  const laneClearOfObstacles: boolean[] = [true, true, true, true, true];
  let hazardCountNearZ = 0;
  const laneHasHazard: boolean[] = [false, false, false, false, false];
  const zCheckWindow = isStage1 ? 4.4 : 3.2;

  for (let l = 0; l < LANE_XS.length; l++) {
    const lx = LANE_XS[l];
    for (const obs of obstacles) {
      if (
        lx > obs.minX - 0.5 &&
        lx < obs.maxX + 0.5 &&
        z > obs.minZ - 2.0 &&
        z < obs.maxZ + 2.0
      ) {
        if (obs.kind === 'full') {
          laneClearOfObstacles[l] = false;
          laneHasHazard[l] = true;
        } else {
          laneClearOfObstacles[l] = false;
        }
        break;
      }
    }
  }

  for (const existing of activePool) {
    if (!existing.active) continue;
    if (Math.abs(existing.pos.z - z) > zCheckWindow) continue;
    const cat = existing.stats.effectiveCategory;
    if (cat === 'dangerous' || cat === 'chaser' || cat === 'obstacle') {
      let bestLane = 2;
      let bestDist = Infinity;
      for (let l = 0; l < LANE_XS.length; l++) {
        const d = Math.abs(existing.pos.x - LANE_XS[l]);
        if (d < bestDist) {
          bestDist = d;
          bestLane = l;
        }
      }
      laneHasHazard[bestLane] = true;
    }
  }

  for (let l = 0; l < 5; l++) {
    if (laneHasHazard[l]) hazardCountNearZ++;
  }

  // Never block the final open escape lane(s) with a Dangerous/Chaser/Obstacle NPC
  if (isHazardArchetype && hazardCountNearZ >= (isStage1 ? 2 : 3)) {
    return -1;
  }

  const laneOrder = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
  for (const l of laneOrder) {
    if (usedLanes.has(l)) continue;
    if (!laneClearOfObstacles[l]) continue;
    if (isHazardArchetype && laneHasHazard[l]) continue;
    if (archetype === 'delivery_worker' && !laneClearOfObstacles[l]) continue;
    return l;
  }

  return -1;
}
