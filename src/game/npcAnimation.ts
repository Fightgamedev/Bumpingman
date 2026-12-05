import * as THREE from 'three';
import { RunnerNpc } from './npcTypes';

/**
 * Procedural animation subsystem separated cleanly from AI & physics state.
 */
export function updateNpcAnimation(
  npc: RunnerNpc,
  delta: number,
  elapsed: number,
  playerPos: THREE.Vector3,
  showIndicators: boolean,
  stage2StripLevel = 0
): void {
  if (npc.aiState === 'knocked') {
    if (!npc.isSliced) {
      npc.model.rig.rotation.y += npc.spinRate * delta;
      npc.model.rig.rotation.x += (npc.rollRate || 9) * delta;
      npc.model.rig.rotation.z += (npc.rollRate || 9) * 0.6 * delta;
      npc.model.rig.position.y = 0;
    }
    return;
  }

  const speedAnimScale =
    npc.aiState === 'lunging'
      ? 15
      : npc.aiState === 'chase'
        ? 12
        : npc.aiState === 'panicking'
          ? 14
          : npc.aiState === 'recovering'
            ? 2.2
            : npc.baseSpeed * 2.9;

  npc.walkPhase += delta * speedAnimScale;
  const swing = Math.sin(npc.walkPhase) * (npc.aiState === 'recovering' ? 0.25 : 0.58);
  npc.model.leftLeg.rotation.x = swing;
  npc.model.rightLeg.rotation.x = -swing;

  if (npc.shootPoseTimer > 0) {
    npc.shootPoseTimer = Math.max(0, npc.shootPoseTimer - delta);
  }

  // Reset transient rig tilts before applying pose
  npc.model.rig.rotation.x = 0;
  npc.model.rig.rotation.z = 0;
  npc.model.head.rotation.x = 0;
  npc.model.head.rotation.y = 0;

  if (npc.aiState === 'lunge_windup') {
    // Aggressive telegraph: crouch forward & raise baton back
    npc.model.rig.rotation.x = 0.34;
    npc.model.rightArm.rotation.x = -2.1;
    npc.model.leftArm.rotation.x = -0.6;
  } else if (npc.aiState === 'lunging') {
    // Aggressive tackle dive
    npc.model.rig.rotation.x = 0.45;
    npc.model.rightArm.rotation.x = -1.45;
    npc.model.leftArm.rotation.x = 0.7;
  } else if (npc.aiState === 'recovering') {
    // Out-of-breath pause after lunge attack
    npc.model.rig.rotation.x = 0.28 + Math.sin(elapsed * 10) * 0.08;
    npc.model.leftArm.rotation.x = -0.35;
    npc.model.rightArm.rotation.x = -0.35;
  } else if (npc.aiState === 'panicking') {
    // Nervous flail! Arms waving high, head darting left/right
    npc.model.rig.rotation.z = Math.sin(elapsed * 20) * 0.16;
    npc.model.head.rotation.y = Math.sin(elapsed * 18) * 0.55;
    npc.model.leftArm.rotation.x = -2.3 + Math.sin(elapsed * 22) * 0.45;
    npc.model.rightArm.rotation.x = -2.3 - Math.sin(elapsed * 22) * 0.45;
  } else if (npc.archetype === 'ninja') {
    npc.model.rig.rotation.x = 0.24;
    npc.model.leftArm.rotation.x = 0.92;
    npc.model.rightArm.rotation.x =
      npc.shootPoseTimer > 0
        ? -2.1 + (0.28 - npc.shootPoseTimer) * 8.5
        : 0.92;
    npc.model.head.rotation.x = -0.18;
  } else if (npc.archetype === 'security_guard' && npc.shootPoseTimer > 0) {
    // Comedic Koban blaster two-hand / sideways recoil aim!
    npc.model.leftArm.rotation.x = -Math.PI / 2 - 0.18 - npc.shootPoseTimer * 0.45;
    npc.model.rightArm.rotation.x = -0.95 + Math.sin(elapsed * 16) * 0.22;
    npc.model.rig.rotation.x = -0.08;
  } else if (npc.archetype === 'headphone_guy') {
    npc.model.head.rotation.x = 0.44;
    npc.model.rightArm.rotation.x = -0.95;
    npc.model.leftArm.rotation.x = -swing * 0.4;
  } else if (npc.archetype === 'sleeping_salaryman') {
    npc.model.head.rotation.x = 0.5 + Math.sin(elapsed * 3) * 0.12;
    npc.model.rig.rotation.z = Math.sin(npc.swayPhase) * 0.14;
    if (npc.model.zzzGroup) {
      npc.model.zzzGroup.position.y = 0.32 + Math.sin(elapsed * 4) * 0.06;
    }
  } else if (npc.archetype === 'ramen_customer') {
    npc.model.leftArm.rotation.x = -0.85;
    npc.model.rightArm.rotation.x = -0.85;
  } else if (npc.archetype === 'delivery_worker') {
    npc.model.leftArm.rotation.x = -0.95;
    npc.model.rightArm.rotation.x = -0.95;
  } else if (npc.archetype === 'sumo') {
    // Heavy wide sumo stomp
    npc.model.rig.rotation.z = Math.sin(npc.walkPhase) * 0.11;
    npc.model.leftArm.rotation.x = -0.35 + swing * 0.45;
    npc.model.rightArm.rotation.x = -0.35 - swing * 0.45;
  } else if (npc.archetype === 'security_guard' && npc.aiState === 'chase') {
    npc.model.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 14) * 0.35;
    npc.model.leftArm.rotation.x = swing * 0.9;
  } else if (npc.archetype === 'chikan_otoko') {
    const hypeRate = 6 + stage2StripLevel * 2.2;
    npc.model.head.rotation.y = Math.sin(elapsed * hypeRate) * (0.45 + stage2StripLevel * 0.06);
    npc.model.rig.rotation.x = 0.16 + stage2StripLevel * 0.03;
    npc.model.leftArm.rotation.x = -0.55 - stage2StripLevel * 0.18 + swing * 0.7;
    npc.model.rightArm.rotation.x = -0.55 - stage2StripLevel * 0.18 - swing * 0.7;
    if (npc.model.otakuHypeGroup) {
      npc.model.otakuHypeGroup.visible = stage2StripLevel >= 1;
      if (npc.model.otakuHypeGroup.visible) {
        npc.model.otakuHypeGroup.rotation.y += delta * (4.5 + stage2StripLevel * 1.8);
        const s = 1 + stage2StripLevel * 0.07 + Math.sin(elapsed * 14) * 0.14;
        npc.model.otakuHypeGroup.scale.setScalar(s);
      }
    }
  } else if (npc.archetype === 'station_staff') {
    npc.model.rightArm.rotation.x = -0.65 + Math.sin(elapsed * 5 + npc.id) * 0.25;
    npc.model.leftArm.rotation.x = -swing * 0.75;
  } else {
    npc.model.leftArm.rotation.x = -swing * 0.75;
    npc.model.rightArm.rotation.x = swing * 0.75;
  }

  // Indicator ring pulse (highlights lunge windup & danger proximity)
  if (npc.model.indicatorRing && showIndicators) {
    const d = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
    const mat = npc.model.indicatorRing.material as THREE.MeshBasicMaterial;
    const effCat = npc.stats.effectiveCategory;
    if (effCat === 'dangerous' || effCat === 'chaser') {
      const pulseSpeed = npc.aiState === 'lunge_windup' || npc.aiState === 'lunging' ? 22 : 12;
      mat.opacity = d < 9 ? 0.78 + Math.sin(elapsed * pulseSpeed) * 0.2 : 0.46;
    } else {
      mat.opacity = d < 8 ? 0.55 : 0.25;
    }
  }

  npc.model.root.position.copy(npc.pos);
  npc.model.root.rotation.y = npc.yaw;
}
