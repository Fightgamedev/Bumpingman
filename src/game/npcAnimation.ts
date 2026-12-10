import * as THREE from 'three';
import { RunnerNpc } from './npcTypes';

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Procedural animation subsystem separated cleanly from AI & physics state.
 * Supports walking, running, turning lean, looking at player, surprised jump-startle,
 * stumbling stagger, flying/tumbling knockback, grounded settle, getting back up,
 * aggressive shoulder-check confrontation, nervous panic, and comedian slapstick gags.
 */
export function updateNpcAnimation(
  npc: RunnerNpc,
  delta: number,
  elapsed: number,
  playerPos: THREE.Vector3,
  showIndicators: boolean,
  stage2StripLevel = 0
): void {
  // Spin Comedian overhead beacon regardless of state
  if (npc.model.comedianBeacon) {
    npc.model.comedianBeacon.rotation.y += delta * 4.2;
    npc.model.comedianBeacon.position.y = 0.54 + Math.sin(elapsed * 5 + npc.id) * 0.05;
  }

  // Stage 1 GLB + AnimationMixer visual adapter path (preserves procedural fallback & Stages 2-5)
  if (npc.stage1VisualAdapter?.isActiveVisual()) {
    npc.stage1VisualAdapter.update(npc, delta, elapsed, playerPos);

    if (npc.aiState !== 'knocked' && npc.model.indicatorRing && showIndicators) {
      const d = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
      const mat = npc.model.indicatorRing.material as THREE.MeshBasicMaterial;
      const effCat = npc.stats.effectiveCategory;
      const isAttackTelegraph = npc.aiState === 'lunge_windup' || npc.aiState === 'lunging';
      if (effCat === 'dangerous' || effCat === 'chaser' || isAttackTelegraph) {
        const pulseSpeed = isAttackTelegraph ? 22 : 12;
        mat.opacity = d < 12 ? 0.78 + Math.sin(elapsed * pulseSpeed) * 0.2 : 0.46;
      } else {
        mat.opacity = d < 8 ? 0.55 : 0.25;
      }
    }

    npc.model.root.position.copy(npc.pos);
    if (npc.aiState !== 'knocked') {
      npc.model.root.rotation.y = npc.yaw;
    }
    return;
  }

  // ---------------- KNOCKED / TUMBLING / FALLEN ----------------
  if (npc.aiState === 'knocked') {
    if (!npc.isSliced) {
      const isHeliComedian =
        npc.archetype === 'comedian' && npc.comedianGag === 'helicopter_spin';
      const isBackflipComedian =
        npc.archetype === 'comedian' && npc.comedianGag === 'backflip_recovery';

      if (isHeliComedian) {
        npc.model.rig.rotation.y = normalizeAngle(
          npc.model.rig.rotation.y + npc.spinRate * delta
        );
        npc.model.rig.rotation.x = THREE.MathUtils.damp(npc.model.rig.rotation.x, 0.12, 8, delta);
        npc.model.rig.rotation.z = THREE.MathUtils.damp(npc.model.rig.rotation.z, 0, 8, delta);
        npc.model.rig.position.y = 0;
        npc.model.leftArm.rotation.x = 0;
        npc.model.rightArm.rotation.x = 0;
        npc.model.leftArm.rotation.z = -1.32;
        npc.model.rightArm.rotation.z = 1.32;
        npc.model.leftLeg.rotation.x = -0.25;
        npc.model.rightLeg.rotation.x = 0.25;
        if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 0.5;
        if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 0.5;
      } else if (isBackflipComedian) {
        npc.model.rig.rotation.x = normalizeAngle(npc.model.rig.rotation.x - 15.5 * delta);
        npc.model.rig.rotation.y = THREE.MathUtils.damp(npc.model.rig.rotation.y, 0, 6, delta);
        npc.model.rig.rotation.z = THREE.MathUtils.damp(npc.model.rig.rotation.z, 0, 6, delta);
        npc.model.rig.position.y = 0;
        npc.model.leftLeg.rotation.x = -0.85;
        npc.model.rightLeg.rotation.x = -0.85;
        if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 1.35;
        if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 1.35;
        npc.model.leftArm.rotation.x = -1.6;
        npc.model.rightArm.rotation.x = -1.6;
      } else {
        const horizSpeed = Math.hypot(npc.knockVel.x, npc.knockVel.z);
        const isAirborneOrSliding = npc.pos.y > 0.12 || horizSpeed > 2.4;

        if (isAirborneOrSliding) {
          npc.model.rig.rotation.y = normalizeAngle(
            npc.model.rig.rotation.y + npc.spinRate * delta
          );
          npc.model.rig.rotation.x = normalizeAngle(
            npc.model.rig.rotation.x + (npc.rollRate || 9) * delta
          );
          npc.model.rig.rotation.z = normalizeAngle(
            npc.model.rig.rotation.z + (npc.rollRate || 9) * 0.6 * delta
          );
          npc.model.rig.position.y = 0;
        } else {
          // Settle naturally onto the floor before recovery (zero spinning drill on floor!)
          npc.model.rig.rotation.x = THREE.MathUtils.damp(
            npc.model.rig.rotation.x,
            Math.PI * 0.47,
            10,
            delta
          );
          npc.model.rig.rotation.z = THREE.MathUtils.damp(npc.model.rig.rotation.z, 0.15, 8, delta);
          npc.model.rig.position.y = THREE.MathUtils.damp(npc.model.rig.position.y, 0.16, 10, delta);
        }

        // Freeze walking cycle & splay limbs cleanly during fall
        npc.model.leftLeg.rotation.x = -0.25;
        npc.model.rightLeg.rotation.x = 0.32;
        npc.model.leftArm.rotation.x = -1.65;
        npc.model.rightArm.rotation.x = -1.35;
        npc.model.leftArm.rotation.z = -0.45;
        npc.model.rightArm.rotation.z = 0.45;
        if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 0.42;
        if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 0.38;
      }
      npc.model.root.position.copy(npc.pos);
    }
    return;
  }

  // ---------------- COMEDIAN DRAMATIC KNEES GAG ----------------
  if (npc.aiState === 'comedian_gag') {
    npc.model.rig.position.y = -0.34;
    npc.model.rig.rotation.x = -0.34;
    npc.model.rig.rotation.z = Math.sin(elapsed * 14) * 0.08;
    npc.model.rig.rotation.y = normalizeAngle(npc.model.rig.rotation.y + delta * 2.5);
    npc.model.head.rotation.x = -0.45;
    npc.model.leftArm.rotation.x = -2.35;
    npc.model.rightArm.rotation.x = -2.35;
    npc.model.leftArm.rotation.z = -0.42;
    npc.model.rightArm.rotation.z = 0.42;
    npc.model.leftLeg.rotation.x = -0.7;
    npc.model.rightLeg.rotation.x = -0.7;
    if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 1.48;
    if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 1.48;
    npc.model.root.position.copy(npc.pos);
    npc.model.root.rotation.y = npc.yaw;
    return;
  }

  // ---------------- GETTING BACK UP RECOVERY (NO LEG WALKING) ----------------
  if (npc.aiState === 'getting_up') {
    const dur = Math.max(0.25, npc.stateDuration || 0.55);
    const t = THREE.MathUtils.clamp(1 - npc.stateTimer / dur, 0, 1);

    npc.model.rig.rotation.y = THREE.MathUtils.damp(
      normalizeAngle(npc.model.rig.rotation.y),
      0,
      12,
      delta
    );
    if (t < 0.52) {
      npc.model.rig.rotation.x = THREE.MathUtils.damp(
        normalizeAngle(npc.model.rig.rotation.x),
        0.38,
        12,
        delta
      );
      npc.model.rig.rotation.z = THREE.MathUtils.damp(
        normalizeAngle(npc.model.rig.rotation.z),
        0,
        12,
        delta
      );
      npc.model.rig.position.y = THREE.MathUtils.damp(npc.model.rig.position.y, -0.18, 12, delta);
      const k = t / 0.52;
      npc.model.leftArm.rotation.x = THREE.MathUtils.lerp(-1.4, -0.95, k);
      npc.model.rightArm.rotation.x = THREE.MathUtils.lerp(-1.4, -0.95, k);
      npc.model.leftArm.rotation.z = -0.22;
      npc.model.rightArm.rotation.z = 0.22;
      npc.model.leftLeg.rotation.x = THREE.MathUtils.lerp(-0.3, -0.42, k);
      npc.model.rightLeg.rotation.x = THREE.MathUtils.lerp(0.2, -0.25, k);
      if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 0.92;
      if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 0.78;
    } else {
      const k = (t - 0.52) / 0.48;
      npc.model.rig.rotation.x = THREE.MathUtils.damp(npc.model.rig.rotation.x, 0, 14, delta);
      npc.model.rig.rotation.z = Math.sin(k * Math.PI * 3) * 0.1 * (1 - k);
      npc.model.rig.position.y = THREE.MathUtils.damp(npc.model.rig.position.y, 0, 14, delta);
      npc.model.leftArm.rotation.x = THREE.MathUtils.lerp(-0.95, 0, k);
      npc.model.rightArm.rotation.x = THREE.MathUtils.lerp(-0.95, 0, k);
      npc.model.leftArm.rotation.z = THREE.MathUtils.lerp(-0.22, 0, k);
      npc.model.rightArm.rotation.z = THREE.MathUtils.lerp(0.22, 0, k);
      npc.model.leftLeg.rotation.x = THREE.MathUtils.lerp(-0.42, 0, k);
      npc.model.rightLeg.rotation.x = THREE.MathUtils.lerp(-0.25, 0, k);
      if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = THREE.MathUtils.lerp(0.92, 0.14, k);
      if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = THREE.MathUtils.lerp(0.78, 0.14, k);
    }
    npc.model.head.rotation.x = 0;
    npc.model.head.rotation.y = Math.sin(t * Math.PI * 2) * 0.28;
    npc.model.root.position.copy(npc.pos);
    npc.model.root.rotation.y = npc.yaw;
    return;
  }

  // ---------------- RESET TRANSIENT RIG TRANSFORMS ----------------
  npc.model.rig.rotation.x = 0;
  npc.model.rig.rotation.y = 0;
  npc.model.rig.rotation.z = npc.turnBank;
  npc.model.rig.position.y = 0;
  npc.model.head.rotation.x = 0;
  npc.model.head.rotation.y = 0;
  npc.model.leftArm.rotation.z = 0;
  npc.model.rightArm.rotation.z = 0;

  // ---------------- SURPRISED ANTICIPATION (NO WALKING) ----------------
  if (npc.aiState === 'surprised') {
    const dur = Math.max(0.15, npc.stateDuration || 0.24);
    const t = THREE.MathUtils.clamp(1 - npc.stateTimer / dur, 0, 1);
    npc.model.rig.position.y = Math.sin(t * Math.PI) * 0.24;
    npc.model.rig.rotation.x = -0.22;
    npc.model.leftLeg.rotation.x = -0.14;
    npc.model.rightLeg.rotation.x = 0.14;
    npc.model.leftArm.rotation.x = -2.25;
    npc.model.rightArm.rotation.x = -2.25;
    npc.model.leftArm.rotation.z = -0.36;
    npc.model.rightArm.rotation.z = 0.36;
    if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 0.46;
    if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 0.46;
    if (npc.model.leftElbow) npc.model.leftElbow.rotation.x = -0.45;
    if (npc.model.rightElbow) npc.model.rightElbow.rotation.x = -0.45;

    const angleToPlayer = Math.atan2(playerPos.x - npc.pos.x, playerPos.z - npc.pos.z);
    npc.model.head.rotation.y = THREE.MathUtils.clamp(
      normalizeAngle(angleToPlayer - npc.yaw),
      -0.85,
      0.85
    );
    npc.model.root.position.copy(npc.pos);
    npc.model.root.rotation.y = npc.yaw;
    return;
  }

  // ---------------- STUMBLING / OFF-BALANCE STAGGER ----------------
  if (npc.aiState === 'stumbling') {
    const stumbleFreq = elapsed * 20 + npc.id;
    const stepShuffle = Math.sin(stumbleFreq) * 0.42;
    npc.model.rig.rotation.z = Math.sin(stumbleFreq * 0.85) * 0.32;
    npc.model.rig.rotation.x = -0.14 + Math.cos(stumbleFreq * 0.7) * 0.18;
    npc.model.rig.position.y = Math.abs(Math.sin(stumbleFreq)) * 0.06;
    npc.model.leftLeg.rotation.x = stepShuffle - 0.12;
    npc.model.rightLeg.rotation.x = -stepShuffle + 0.12;
    npc.model.leftArm.rotation.x = -1.45 + Math.sin(stumbleFreq * 1.1) * 0.85;
    npc.model.rightArm.rotation.x = -1.45 - Math.sin(stumbleFreq * 1.1) * 0.85;
    npc.model.leftArm.rotation.z = -0.58;
    npc.model.rightArm.rotation.z = 0.58;
    if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = 0.48 + Math.max(0, -stepShuffle) * 0.4;
    if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = 0.48 + Math.max(0, stepShuffle) * 0.4;
    if (npc.model.leftElbow) npc.model.leftElbow.rotation.x = -0.38;
    if (npc.model.rightElbow) npc.model.rightElbow.rotation.x = -0.38;
    npc.model.root.position.copy(npc.pos);
    npc.model.root.rotation.y = npc.yaw;
    return;
  }

  // ---------------- LOCOMOTION (WALKING / RUNNING / CHASING / PANICKING) ----------------
  const isComedianStumble = npc.archetype === 'comedian' && npc.aiState === 'patrol';
  const speedAnimScale =
    npc.aiState === 'lunging'
      ? 15
      : npc.aiState === 'chase'
        ? 12.5
        : npc.aiState === 'panicking'
          ? 14.5
          : npc.aiState === 'recovering'
            ? 2.2
            : npc.baseSpeed * 2.9;

  npc.walkPhase += delta * speedAnimScale;
  const phaseSin = Math.sin(npc.walkPhase);
  const swingAmp =
    npc.aiState === 'recovering'
      ? 0.25
      : npc.aiState === 'chase' || npc.aiState === 'panicking'
        ? 0.72
        : 0.58;
  const swing = phaseSin * swingAmp;
  npc.model.leftLeg.rotation.x = swing;
  npc.model.rightLeg.rotation.x = -swing;

  // Natural vertical bounce synchronized with stride frequency
  if (npc.aiState === 'chase' || npc.aiState === 'panicking' || npc.aiState === 'patrol') {
    npc.model.rig.position.y = Math.abs(phaseSin) * (npc.aiState === 'patrol' ? 0.025 : 0.045);
  }

  // Articulated Knee Flexion (+X bends lower leg cleanly backward)
  let leftKneeX = 0.14 + Math.max(0, -phaseSin) * (npc.aiState === 'recovering' ? 0.2 : 0.62);
  let rightKneeX = 0.14 + Math.max(0, phaseSin) * (npc.aiState === 'recovering' ? 0.2 : 0.62);
  let leftElbowX = -0.22 - Math.max(0, phaseSin) * 0.28;
  let rightElbowX = -0.22 - Math.max(0, -phaseSin) * 0.28;

  if (npc.shootPoseTimer > 0) {
    npc.shootPoseTimer = Math.max(0, npc.shootPoseTimer - delta);
  }

  if (npc.aiState === 'lunge_windup') {
    // Aggressive telegraph: crouch forward & cock shoulder/baton back
    npc.model.rig.rotation.x = 0.34;
    if (npc.archetype === 'angry_commuter') {
      npc.model.rig.rotation.y = -0.45;
      npc.model.rightArm.rotation.x = -0.8;
      npc.model.leftArm.rotation.x = -1.2;
      rightElbowX = -1.1;
      leftElbowX = -0.9;
    } else {
      npc.model.rightArm.rotation.x = -2.1;
      npc.model.leftArm.rotation.x = -0.6;
      rightElbowX = -0.65;
      leftElbowX = -0.5;
    }
    leftKneeX = 0.55;
    rightKneeX = 0.55;
  } else if (npc.aiState === 'lunging') {
    // Aggressive shoulder-check or tackle dive
    npc.model.rig.rotation.x = 0.45;
    if (npc.archetype === 'angry_commuter') {
      npc.model.rig.rotation.y = 0.48;
      npc.model.rightArm.rotation.x = -0.65;
      npc.model.rightArm.rotation.z = 0.35;
      npc.model.leftArm.rotation.x = 0.55;
      rightElbowX = -1.15;
    } else {
      npc.model.rightArm.rotation.x = -1.45;
      npc.model.leftArm.rotation.x = 0.7;
      rightElbowX = -0.4;
      leftElbowX = -0.6;
    }
  } else if (npc.aiState === 'recovering') {
    // Out-of-breath pause after lunge / long chase
    npc.model.rig.rotation.x = 0.28 + Math.sin(elapsed * 10) * 0.08;
    npc.model.leftArm.rotation.x = -0.35;
    npc.model.rightArm.rotation.x = -0.35;
    leftElbowX = -0.45;
    rightElbowX = -0.45;
  } else if (npc.aiState === 'panicking') {
    // Nervous flail! Arms waving high, head darting left/right
    npc.model.rig.rotation.z = npc.turnBank + Math.sin(elapsed * 20) * 0.16;
    npc.model.head.rotation.y = Math.sin(elapsed * 18) * 0.55;
    npc.model.leftArm.rotation.x = -2.3 + Math.sin(elapsed * 22) * 0.45;
    npc.model.rightArm.rotation.x = -2.3 - Math.sin(elapsed * 22) * 0.45;
    leftElbowX = -0.55;
    rightElbowX = -0.55;
  } else if (npc.archetype === 'angry_commuter' && npc.aiState === 'chase') {
    npc.model.rig.rotation.x = 0.24;
    npc.model.leftArm.rotation.x = -1.0 + swing * 0.9;
    npc.model.rightArm.rotation.x = -1.0 - swing * 0.9;
    leftElbowX = -0.85;
    rightElbowX = -0.85;
  } else if (isComedianStumble) {
    // Jazzy upbeat showman strut
    npc.model.rig.rotation.z = npc.turnBank + Math.sin(npc.walkPhase) * 0.12;
    npc.model.leftArm.rotation.x = -0.45 - swing * 0.95;
    npc.model.rightArm.rotation.x = -0.35 + swing * 0.95;
    npc.model.leftArm.rotation.z = -0.18;
    npc.model.rightArm.rotation.z = 0.18;
    leftElbowX = -0.48;
    rightElbowX = -0.38;
  } else if (npc.archetype === 'ninja') {
    npc.model.rig.rotation.x = 0.24;
    npc.model.leftArm.rotation.x = 0.92;
    npc.model.rightArm.rotation.x =
      npc.shootPoseTimer > 0
        ? -2.1 + (0.28 - npc.shootPoseTimer) * 8.5
        : 0.92;
    npc.model.head.rotation.x = -0.18;
    leftElbowX = -0.15;
    rightElbowX = npc.shootPoseTimer > 0 ? -0.35 : -0.15;
  } else if (npc.archetype === 'security_guard' && npc.shootPoseTimer > 0) {
    npc.model.leftArm.rotation.x = -Math.PI / 2 - 0.18 - npc.shootPoseTimer * 0.45;
    npc.model.rightArm.rotation.x = -0.95 + Math.sin(elapsed * 16) * 0.22;
    npc.model.rig.rotation.x = -0.08;
    leftElbowX = -0.16;
    rightElbowX = -0.52;
  } else if (npc.archetype === 'headphone_guy') {
    npc.model.head.rotation.x = 0.44;
    npc.model.rightArm.rotation.x = -0.48;
    rightElbowX = -0.82;
    npc.model.leftArm.rotation.x = -swing * 0.4;
  } else if (npc.archetype === 'sleeping_salaryman') {
    npc.model.head.rotation.x = 0.5 + Math.sin(elapsed * 3) * 0.12;
    npc.model.rig.rotation.z = npc.turnBank + Math.sin(npc.swayPhase) * 0.14;
    if (npc.model.zzzGroup) {
      npc.model.zzzGroup.position.y = 0.32 + Math.sin(elapsed * 4) * 0.06;
    }
    rightElbowX = -0.18;
  } else if (npc.archetype === 'ramen_customer') {
    npc.model.leftArm.rotation.x = -0.55;
    npc.model.rightArm.rotation.x = -0.55;
    leftElbowX = -0.75;
    rightElbowX = -0.75;
  } else if (npc.archetype === 'delivery_worker') {
    npc.model.leftArm.rotation.x = -0.62;
    npc.model.rightArm.rotation.x = -0.62;
    leftElbowX = -0.68;
    rightElbowX = -0.68;
  } else if (npc.archetype === 'sumo') {
    npc.model.rig.rotation.z = npc.turnBank + Math.sin(npc.walkPhase) * 0.11;
    npc.model.leftArm.rotation.x = -0.35 + swing * 0.45;
    npc.model.rightArm.rotation.x = -0.35 - swing * 0.45;
    leftElbowX = -0.45;
    rightElbowX = -0.45;
  } else if (npc.archetype === 'security_guard' && npc.aiState === 'chase') {
    npc.model.rightArm.rotation.x = -0.75 + Math.sin(elapsed * 14) * 0.35;
    npc.model.leftArm.rotation.x = swing * 0.9;
    rightElbowX = -0.65;
  } else if (npc.archetype === 'chikan_otoko') {
    const hypeRate = 6 + stage2StripLevel * 2.2;
    npc.model.head.rotation.y = Math.sin(elapsed * hypeRate) * (0.45 + stage2StripLevel * 0.06);
    npc.model.rig.rotation.x = 0.16 + stage2StripLevel * 0.03;
    npc.model.leftArm.rotation.x = -0.55 - stage2StripLevel * 0.18 + swing * 0.7;
    npc.model.rightArm.rotation.x = -0.55 - stage2StripLevel * 0.18 - swing * 0.7;
    leftElbowX = -0.55;
    rightElbowX = -0.55;
    if (npc.model.otakuHypeGroup) {
      npc.model.otakuHypeGroup.visible = stage2StripLevel >= 1;
      if (npc.model.otakuHypeGroup.visible) {
        npc.model.otakuHypeGroup.rotation.y += delta * (4.5 + stage2StripLevel * 1.8);
        const s = 1 + stage2StripLevel * 0.07 + Math.sin(elapsed * 14) * 0.14;
        npc.model.otakuHypeGroup.scale.setScalar(s);
      }
    }
  } else if (npc.archetype === 'station_staff') {
    npc.model.rightArm.rotation.x = -0.45 + Math.sin(elapsed * 5 + npc.id) * 0.25;
    npc.model.leftArm.rotation.x = -swing * 0.75;
    rightElbowX = -0.55;
  } else {
    npc.model.leftArm.rotation.x = -swing * 0.75;
    npc.model.rightArm.rotation.x = swing * 0.75;
  }

  // Blend subtle head look-at toward player when noticing/reacting
  if (npc.lookAtPlayerWeight > 0.02 && npc.aiState !== 'panicking' && npc.archetype !== 'chikan_otoko') {
    const angleToPlayer = Math.atan2(playerPos.x - npc.pos.x, playerPos.z - npc.pos.z);
    const localHeadYaw = THREE.MathUtils.clamp(
      normalizeAngle(angleToPlayer - npc.yaw),
      -0.78,
      0.78
    );
    npc.model.head.rotation.y = THREE.MathUtils.lerp(
      npc.model.head.rotation.y,
      localHeadYaw,
      npc.lookAtPlayerWeight
    );
  }

  if (npc.model.leftKnee) npc.model.leftKnee.rotation.x = leftKneeX;
  if (npc.model.rightKnee) npc.model.rightKnee.rotation.x = rightKneeX;
  if (npc.model.leftElbow) npc.model.leftElbow.rotation.x = leftElbowX;
  if (npc.model.rightElbow) npc.model.rightElbow.rotation.x = rightElbowX;

  // Indicator ring pulse (highlights lunge windup & danger proximity)
  if (npc.model.indicatorRing && showIndicators) {
    const d = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
    const mat = npc.model.indicatorRing.material as THREE.MeshBasicMaterial;
    const effCat = npc.stats.effectiveCategory;
    const isAttackTelegraph = npc.aiState === 'lunge_windup' || npc.aiState === 'lunging';
    if (effCat === 'dangerous' || effCat === 'chaser' || isAttackTelegraph) {
      const pulseSpeed = isAttackTelegraph ? 22 : 12;
      mat.opacity = d < 12 ? 0.78 + Math.sin(elapsed * pulseSpeed) * 0.2 : 0.46;
    } else {
      mat.opacity = d < 8 ? 0.55 : 0.25;
    }
  }

  npc.model.root.position.copy(npc.pos);
  npc.model.root.rotation.y = npc.yaw;
}
