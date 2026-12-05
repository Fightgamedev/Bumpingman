import * as THREE from 'three';
import { NpcArchetype } from '../types/game';
import { LANE_XS, RunnerObstacle } from './runnerWorld';
import { RunnerNpc } from './npcTypes';

export interface NpcAiUpdateResult {
  chaserActive: boolean;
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
  stage2StripLevel = 0
): NpcAiUpdateResult {
  let chaserActive = false;
  const distToPlayerZ = playerPos.z - npc.pos.z; // positive when NPC is ahead (-Z)
  const dxToPlayer = playerPos.x - npc.pos.x;
  const absDist = Math.hypot(dxToPlayer, distToPlayerZ);
  const stripSpeedBoost = stage2StripLevel > 0 ? 1 + stage2StripLevel * 0.065 : 1;

  if (npc.attackCooldownTimer > 0) {
    npc.attackCooldownTimer = Math.max(0, npc.attackCooldownTimer - delta);
  }
  if (npc.panicCooldown > 0) {
    npc.panicCooldown = Math.max(0, npc.panicCooldown - delta);
  }

  // ---------------- 3. AGGRESSIVE (Security Guard Chaser + Tackle Lunge) ----------------
  if (npc.stats.behaviorClass === 'aggressive' && isPlaying) {
    if (npc.aiState === 'lunge_windup') {
      npc.stateTimer -= delta;
      npc.state = 'chasing';
      chaserActive = true;
      npc.pos.z += npc.baseSpeed * 0.25 * delta;
      npc.yaw = Math.atan2(dxToPlayer, Math.max(0.8, playerPos.z - npc.pos.z));
      if (npc.stateTimer <= 0) {
        npc.aiState = 'lunging';
        npc.stateTimer = 0.42;
        npc.lungeTargetX = THREE.MathUtils.clamp(playerPos.x, -4.6, 4.6);
      }
      return { chaserActive };
    }

    if (npc.aiState === 'lunging') {
      npc.stateTimer -= delta;
      npc.state = 'chasing';
      chaserActive = true;
      const lungeDx = npc.lungeTargetX - npc.pos.x;
      npc.pos.x += THREE.MathUtils.clamp(lungeDx * 5.2, -5.2, 5.2) * delta;
      npc.pos.z += npc.baseSpeed * 1.75 * delta;
      npc.yaw = Math.atan2(lungeDx, 3.0);
      if (npc.stateTimer <= 0) {
        npc.aiState = 'recovering';
        npc.stateTimer = npc.stats.recoveryTime;
        npc.attackCooldownTimer = npc.stats.attackCooldown;
      }
      return { chaserActive };
    }

    if (npc.aiState === 'recovering') {
      npc.stateTimer -= delta;
      npc.state = 'walking';
      npc.pos.z += npc.baseSpeed * 0.35 * delta;
      if (npc.stateTimer <= 0) {
        npc.aiState = 'patrol';
      }
      return { chaserActive };
    }

    if (distToPlayerZ < npc.stats.reactionDistance && distToPlayerZ > -5.5) {
      chaserActive = true;
      npc.aiState = 'chase';
      npc.state = 'chasing';
      if (!npc.alerted) {
        npc.alerted = true;
        onSecuritySpot();
      }

      // Telegraph tackle lunge when closing in and cooldown is ready
      if (
        distToPlayerZ < 10.5 &&
        distToPlayerZ > 2.2 &&
        Math.abs(dxToPlayer) < 2.6 &&
        npc.attackCooldownTimer <= 0
      ) {
        npc.aiState = 'lunge_windup';
        npc.stateTimer = 0.32;
        npc.lungeTargetX = playerPos.x;
        return { chaserActive };
      }

      npc.pos.x += THREE.MathUtils.clamp(dxToPlayer * 2.5, -3.5, 3.5) * delta;
      npc.pos.z += npc.baseSpeed * 0.92 * delta;
      npc.yaw = Math.atan2(dxToPlayer, Math.max(1, playerPos.z - npc.pos.z));
      return { chaserActive };
    }

    npc.aiState = 'patrol';
    npc.state = 'walking';
    npc.pos.z += npc.baseSpeed * 0.5 * delta;
    return { chaserActive };
  }

  // ---------------- 4. NERVOUS (Panic, Run Away & Unpredictable Jukes) ----------------
  if (npc.stats.behaviorClass === 'nervous') {
    if (npc.aiState === 'panicking') {
      npc.stateTimer -= delta;
      npc.pos.x = THREE.MathUtils.clamp(
        npc.pos.x + npc.panicDirX * 4.65 * delta,
        -4.6,
        4.6
      );
      if (npc.pos.x <= -4.55 || npc.pos.x >= 4.55) {
        npc.panicDirX *= -1;
      }
      // Nervous NPCs also scurry away faster along Z (-Z) when fleeing
      npc.pos.z += -npc.baseSpeed * 0.85 * delta;
      npc.yaw = Math.PI + Math.sign(npc.panicDirX) * 0.52;

      if (npc.stateTimer <= 0) {
        npc.aiState = 'patrol';
        npc.baseX = npc.pos.x;
      }
      return { chaserActive };
    }

    // Trigger panic when player approaches within reactionDistance
    if (
      isPlaying &&
      absDist < npc.stats.reactionDistance &&
      distToPlayerZ > -1.0 &&
      Math.abs(dxToPlayer) < 2.9 &&
      npc.panicCooldown <= 0
    ) {
      npc.aiState = 'panicking';
      npc.stateTimer = 0.55 + Math.random() * 0.3;
      npc.panicCooldown = 2.4;
      // Usually flees away from player, with 30% unpredictable juke
      const awaySign = dxToPlayer >= 0 ? -1 : 1;
      npc.panicDirX = Math.random() < 0.72 ? awaySign : -awaySign;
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
      return { chaserActive };
    }
  }

  // ---------------- 5. SPECIAL (Agile Lane-Darting Ninja) ----------------
  if (npc.archetype === 'ninja') {
    npc.swayPhase += delta * 4.7;
    npc.pos.x = THREE.MathUtils.clamp(
      npc.baseX + Math.sin(npc.swayPhase) * 2.25,
      -4.65,
      4.65
    );
    npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
    npc.yaw = (npc.walkDirZ > 0 ? 0 : Math.PI) + Math.cos(npc.swayPhase) * 0.45;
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
  activePool: RunnerNpc[]
): number {
  const laneClearOfObstacles: boolean[] = [true, true, true, true, true];
  let hazardCountNearZ = 0;
  const laneHasHazard: boolean[] = [false, false, false, false, false];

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
    if (Math.abs(existing.pos.z - z) > 3.2) continue;
    const cat = existing.stats.effectiveCategory;
    if (cat === 'dangerous' || cat === 'chaser' || cat === 'obstacle') {
      // Map world X to closest lane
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

  // Never block the final open escape lane with a Dangerous/Aggressive/Obstacle NPC
  if (isHazardArchetype && hazardCountNearZ >= 3) {
    return -1;
  }

  const laneOrder = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
  for (const l of laneOrder) {
    if (usedLanes.has(l)) continue;
    if (!laneClearOfObstacles[l]) continue;
    // Keep dangerous Stage 2 chikan or security guards slightly away from the very same spot as another hazard
    if (isHazardArchetype && laneHasHazard[l]) continue;
    // Keep dangerous NPCs out of extreme stage-4 edge lanes slightly less often, or safe within lanes
    if (archetype === 'delivery_worker' && !laneClearOfObstacles[l]) continue;
    return l;
  }

  return -1;
}
