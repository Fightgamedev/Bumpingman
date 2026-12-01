import * as THREE from 'three';
import { NPC_PROFILES, NpcArchetype, StationZoneId } from '../types/game';
import { ArticulatedCharacter, buildNpcModel } from './characterFactory';
import { DialogueLine, pickRandomDialogue } from './npcDialogue';
import { LANE_XS, RunnerObstacle } from './runnerWorld';
import { StationTextureSet } from './textures';

export interface RunnerNpc {
  id: number;
  archetype: NpcArchetype;
  category: 'target' | 'bonus' | 'dangerous' | 'chaser' | 'obstacle';
  active: boolean;
  model: ArticulatedCharacter;
  pos: THREE.Vector3;
  baseX: number;
  yaw: number;
  walkDirZ: number; // +1 = walking toward player (+Z), -1 = walking forward (-Z)
  baseSpeed: number;
  walkPhase: number;
  swayPhase: number;
  state: 'walking' | 'chasing' | 'knocked';
  stateTimer: number;
  knockVel: THREE.Vector3;
  spinRate: number;
  alerted: boolean;
  dodgedAwarded: boolean;
  speechTimer: number;
  speechCooldown: number;
  speechLine: DialogueLine | null;
  speechStyle: 'thought' | 'speech';
  speechIsBump: boolean;
}

interface DroppedProp {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  duration: number;
}

const POOL_RECIPE: [NpcArchetype, number][] = [
  ['salaryman', 4],
  ['headphone_guy', 3],
  ['tourist', 3],
  ['sleeping_salaryman', 2],
  ['sumo', 2],
  ['ramen_customer', 3],
  ['chikan_otoko', 2],
  ['schoolgirl', 3],
  ['elderly_woman', 2],
  ['security_guard', 2],
  ['delivery_worker', 2],
];

export class NpcManager {
  private scene: THREE.Scene;
  private pool: RunnerNpc[] = [];
  private droppedProps: DroppedProp[] = [];
  private shockwaveRing: THREE.Mesh;
  private shockwaveAge = -1;
  private nextSpawnZ = -28;

  // Shared geometries/materials for dropped ramen & delivery boxes (zero leak)
  private bowlGeo = new THREE.CylinderGeometry(0.24, 0.13, 0.18, 12);
  private bowlMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });
  private noodleGeo = new THREE.SphereGeometry(0.08, 8, 8);
  private noodleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
  private boxGeo = new THREE.BoxGeometry(0.46, 0.34, 0.48);
  private boxMat = new THREE.MeshStandardMaterial({ color: 0xc29563, roughness: 0.85 });

  constructor(scene: THREE.Scene, textures: StationTextureSet) {
    this.scene = scene;

    let idSeq = 1;
    for (const [archetype, count] of POOL_RECIPE) {
      const profile = NPC_PROFILES[archetype];
      for (let i = 0; i < count; i++) {
        const model = buildNpcModel(archetype, textures, idSeq);
        model.root.visible = false;
        this.scene.add(model.root);

        this.pool.push({
          id: idSeq++,
          archetype,
          category: profile.category,
          active: false,
          model,
          pos: new THREE.Vector3(0, 0, 50),
          baseX: 0,
          yaw: 0,
          walkDirZ: 1,
          baseSpeed: profile.speed,
          walkPhase: Math.random() * Math.PI * 2,
          swayPhase: Math.random() * Math.PI * 2,
          state: 'walking',
          stateTimer: 0,
          knockVel: new THREE.Vector3(),
          spinRate: 0,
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

  public getAllNpcs(): RunnerNpc[] {
    return this.pool;
  }

  public setIndicatorsVisible(visible: boolean): void {
    for (const npc of this.pool) {
      if (npc.model.indicatorRing) {
        npc.model.indicatorRing.visible = visible;
      }
    }
  }

  public resetForNewRun(obstacles: RunnerObstacle[]): void {
    this.clearDroppedProps();
    this.shockwaveAge = -1;
    this.shockwaveRing.visible = false;

    for (const npc of this.pool) {
      this.deactivate(npc);
    }

    this.nextSpawnZ = -28;
    // Pre-seed ahead of start runway so track looks bustling without instant frame-1 collisions
    while (this.nextSpawnZ > -84) {
      this.spawnWaveAt(this.nextSpawnZ, 'entrance', 0, obstacles);
      this.nextSpawnZ -= 10;
    }
  }

  public seedMenuPreview(obstacles: RunnerObstacle[]): void {
    this.resetForNewRun(obstacles);
  }

  private deactivate(npc: RunnerNpc): void {
    npc.active = false;
    npc.state = 'walking';
    npc.stateTimer = 0;
    npc.alerted = false;
    npc.dodgedAwarded = false;
    npc.speechTimer = 0;
    npc.speechLine = null;
    npc.speechIsBump = false;
    npc.model.root.visible = false;
    npc.model.rig.rotation.set(0, 0, 0);
    npc.model.rig.position.set(0, 0, 0);
    if (npc.model.ramenBowl) npc.model.ramenBowl.visible = true;
    if (npc.model.dollyCart) npc.model.dollyCart.visible = true;
  }

  private pickZoneArchetype(zoneId: StationZoneId): NpcArchetype {
    const r = Math.random();
    if (zoneId === 'entrance' || zoneId === 'ticket_gates') {
      if (r < 0.3) return 'salaryman';
      if (r < 0.52) return 'headphone_guy';
      if (r < 0.68) return 'tourist';
      if (r < 0.78) return 'ramen_customer';
      if (r < 0.88) return 'schoolgirl';
      if (r < 0.94) return 'sleeping_salaryman';
      return 'elderly_woman';
    }
    if (zoneId === 'shopping_corridor' || zoneId === 'concourse') {
      if (r < 0.18) return 'salaryman';
      if (r < 0.32) return 'headphone_guy';
      if (r < 0.44) return 'ramen_customer';
      if (r < 0.56) return 'tourist';
      if (r < 0.65) return 'sleeping_salaryman';
      if (r < 0.72) return 'sumo';
      if (r < 0.78) return 'chikan_otoko';
      if (r < 0.86) return 'schoolgirl';
      if (r < 0.93) return 'elderly_woman';
      if (r < 0.97) return 'delivery_worker';
      return 'security_guard';
    }
    // Escalators, Long Corridor, Platform -> intense late-stage mix!
    if (r < 0.15) return 'salaryman';
    if (r < 0.26) return 'headphone_guy';
    if (r < 0.36) return 'tourist';
    if (r < 0.45) return 'ramen_customer';
    if (r < 0.53) return 'sleeping_salaryman';
    if (r < 0.61) return 'sumo';
    if (r < 0.68) return 'chikan_otoko';
    if (r < 0.78) return 'delivery_worker';
    if (r < 0.87) return 'schoolgirl';
    if (r < 0.93) return 'elderly_woman';
    return 'security_guard';
  }

  private spawnWaveAt(
    z: number,
    zoneId: StationZoneId,
    progressRatio: number,
    obstacles: RunnerObstacle[]
  ): void {
    if (z < -508) return; // Keep final boarding zone open

    const countInWave = progressRatio > 0.55 ? 2 : Math.random() < 0.5 ? 2 : 1;
    const usedLanes = new Set<number>();

    for (let w = 0; w < countInWave; w++) {
      const targetArchetype = this.pickZoneArchetype(zoneId);
      let candidate = this.pool.find(
        (n) => !n.active && n.archetype === targetArchetype
      );
      if (!candidate) {
        candidate = this.pool.find((n) => !n.active);
      }
      if (!candidate) return;

      // Pick a lane clear of obstacles at this Z
      let chosenLane = -1;
      const laneOrder = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
      for (const l of laneOrder) {
        if (usedLanes.has(l)) continue;
        const lx = LANE_XS[l];
        const blocked = obstacles.some(
          (obs) =>
            lx > obs.minX - 0.5 &&
            lx < obs.maxX + 0.5 &&
            z > obs.minZ - 1.8 &&
            z < obs.maxZ + 1.8
        );
        if (!blocked) {
          chosenLane = l;
          break;
        }
      }
      if (chosenLane === -1) continue;
      usedLanes.add(chosenLane);

      const lx = LANE_XS[chosenLane];
      const profile = NPC_PROFILES[candidate.archetype];
      candidate.active = true;
      candidate.state = 'walking';
      candidate.stateTimer = 0;
      candidate.alerted = false;
      candidate.dodgedAwarded = false;
      candidate.pos.set(lx, 0, z + (Math.random() - 0.5) * 2.2);
      candidate.baseX = lx;
      // Most commuters walk toward the player (+Z) or slightly forward (-Z)
      candidate.walkDirZ =
        candidate.archetype === 'security_guard' || candidate.archetype === 'delivery_worker'
          ? 1
          : Math.random() < 0.72
            ? 1
            : -1;
      candidate.yaw = candidate.walkDirZ > 0 ? 0 : Math.PI;
      candidate.baseSpeed = profile.speed * (0.9 + Math.random() * 0.22);
      candidate.speechTimer = 0;
      candidate.speechCooldown = Math.random() * 2.0;
      candidate.speechLine = null;
      candidate.speechIsBump = false;

      candidate.model.rig.rotation.set(0, 0, 0);
      candidate.model.rig.position.set(0, 0, 0);
      if (candidate.model.ramenBowl) candidate.model.ramenBowl.visible = true;
      if (candidate.model.dollyCart) candidate.model.dollyCart.visible = true;
      candidate.model.root.position.copy(candidate.pos);
      candidate.model.root.rotation.y = candidate.yaw;
      candidate.model.root.visible = true;
    }
  }

  public spawnRamenExplosion(pos: THREE.Vector3): void {
    const bowl = new THREE.Mesh(this.bowlGeo, this.bowlMat);
    bowl.position.set(pos.x, 1.15, pos.z);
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
      noodle.position.set(pos.x, 1.15, pos.z);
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
    for (let i = 0; i < 3; i++) {
      const box = new THREE.Mesh(this.boxGeo, this.boxMat);
      box.position.set(pos.x, 0.7 + i * 0.3, pos.z);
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

  public triggerSumoShockwave(pos: THREE.Vector3): void {
    this.shockwaveRing.position.set(pos.x, 0.08, pos.z);
    this.shockwaveRing.scale.set(1, 1, 1);
    (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.shockwaveRing.visible = true;
    this.shockwaveAge = 0;
  }

  private clearDroppedProps(): void {
    for (const dp of this.droppedProps) {
      this.scene.remove(dp.mesh);
    }
    this.droppedProps.length = 0;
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
    onSecuritySpot: () => void
  ): { chaserActive: boolean } {
    // 1. Spawn new waves ahead of the player continuously
    if (isPlaying) {
      const spawnHorizon = playerPos.z - 86;
      const spacing = THREE.MathUtils.lerp(10.2, 6.8, progressRatio);
      while (this.nextSpawnZ > spawnHorizon && this.nextSpawnZ > -510) {
        this.spawnWaveAt(this.nextSpawnZ, zoneId, progressRatio, obstacles);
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

    // 3. Update dropped ramen & delivery parcel particles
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
      if (dp.mesh.position.y < 0.14) {
        dp.mesh.position.y = 0.14;
        dp.vel.y *= -0.4;
        dp.vel.x *= 0.7;
        dp.vel.z *= 0.7;
      }
      dp.mesh.rotation.x += dp.rotVel.x * delta;
      dp.mesh.rotation.y += dp.rotVel.y * delta;
    }

    // 4. Update all active pooled NPCs
    let chaserActive = false;
    let activeBubbleCount = 0;
    for (const n of this.pool) {
      if (n.active && n.speechTimer > 0) activeBubbleCount += 1;
    }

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

      // Recycle once behind camera
      if (npc.pos.z > playerPos.z + 13) {
        this.deactivate(npc);
        continue;
      }

      if (npc.state === 'knocked') {
        npc.stateTimer -= delta;
        npc.pos.addScaledVector(npc.knockVel, delta);
        npc.knockVel.multiplyScalar(Math.exp(-2.8 * delta));
        npc.model.rig.rotation.y += npc.spinRate * delta;
        npc.model.rig.rotation.x = Math.sin((1 - npc.stateTimer / 0.9) * Math.PI) * -1.1;
        npc.model.rig.position.y = Math.max(
          0,
          Math.sin((1 - npc.stateTimer / 0.9) * Math.PI) * 1.85
        );
        npc.model.root.position.copy(npc.pos);
        if (npc.stateTimer <= 0) {
          this.deactivate(npc);
        }
        continue;
      }

      // Per-archetype movement AI
      const distToPlayerZ = playerPos.z - npc.pos.z; // positive when NPC is ahead (-Z)

      if (npc.archetype === 'security_guard' && isPlaying) {
        // Security Guard actively spots and steers toward player's lane!
        if (distToPlayerZ < 30 && distToPlayerZ > -6) {
          chaserActive = true;
          if (!npc.alerted) {
            npc.alerted = true;
            npc.state = 'chasing';
            onSecuritySpot();
          }
          const dx = playerPos.x - npc.pos.x;
          npc.pos.x += THREE.MathUtils.clamp(dx * 2.4, -3.4, 3.4) * delta;
          npc.pos.z += npc.baseSpeed * 0.92 * delta;
          npc.yaw = Math.atan2(playerPos.x - npc.pos.x, Math.max(1, playerPos.z - npc.pos.z));
        } else {
          npc.pos.z += npc.baseSpeed * 0.5 * delta;
        }
      } else if (npc.archetype === 'sleeping_salaryman') {
        // Sways drunkenly/sleepily across adjacent lanes!
        npc.swayPhase += delta * 2.1;
        npc.pos.x = THREE.MathUtils.clamp(
          npc.baseX + Math.sin(npc.swayPhase) * 1.8,
          -4.8,
          4.8
        );
        npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
        npc.yaw = npc.walkDirZ > 0 ? Math.cos(npc.swayPhase) * 0.35 : Math.PI;
      } else if (npc.archetype === 'chikan_otoko') {
        // Rare sneaky creep darts nervously across lanes trying to slip past!
        npc.swayPhase += delta * 3.1;
        npc.pos.x = THREE.MathUtils.clamp(
          npc.baseX + Math.sin(npc.swayPhase) * 2.1,
          -4.6,
          4.6
        );
        npc.pos.z += -npc.baseSpeed * 0.55 * delta; // scurrying ahead slightly
        npc.yaw = Math.PI + Math.cos(npc.swayPhase) * 0.45;
      } else if (npc.archetype === 'delivery_worker') {
        // Steady moving cart obstacle down its lane
        npc.pos.z += npc.baseSpeed * delta;
        npc.yaw = 0;
      } else {
        npc.pos.z += npc.walkDirZ * npc.baseSpeed * delta;
      }

      // Limb animations
      npc.walkPhase += delta * (npc.state === 'chasing' ? 12 : npc.baseSpeed * 2.9);
      const swing = Math.sin(npc.walkPhase) * 0.58;
      npc.model.leftLeg.rotation.x = swing;
      npc.model.rightLeg.rotation.x = -swing;

      if (npc.archetype === 'headphone_guy') {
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
      } else if (npc.archetype === 'security_guard' && npc.state === 'chasing') {
        npc.model.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 14) * 0.35;
        npc.model.leftArm.rotation.x = swing * 0.9;
      } else if (npc.archetype === 'chikan_otoko') {
        npc.model.head.rotation.y = Math.sin(elapsed * 6) * 0.45;
        npc.model.rig.rotation.x = 0.16;
        npc.model.leftArm.rotation.x = -0.55 + swing * 0.6;
        npc.model.rightArm.rotation.x = -0.55 - swing * 0.6;
      } else {
        npc.model.leftArm.rotation.x = -swing * 0.75;
        npc.model.rightArm.rotation.x = swing * 0.75;
      }

      // Indicator ring pulse
      if (npc.model.indicatorRing && showIndicators) {
        const d = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
        const mat = npc.model.indicatorRing.material as THREE.MeshBasicMaterial;
        if (npc.category === 'dangerous' || npc.category === 'chaser') {
          mat.opacity = d < 8 ? 0.75 + Math.sin(elapsed * 12) * 0.2 : 0.42;
        } else {
          mat.opacity = d < 8 ? 0.55 : 0.25;
        }
      }

      npc.model.root.position.copy(npc.pos);
      npc.model.root.rotation.y = npc.yaw;

      // Trigger Japanese thought/speech bubbles when player is approaching
      if (isPlaying) {
        const dist = Math.hypot(npc.pos.x - playerPos.x, npc.pos.z - playerPos.z);
        if (
          dist < 8.5 &&
          npc.pos.z < playerPos.z + 1 &&
          npc.speechTimer <= 0 &&
          npc.speechCooldown <= 0 &&
          activeBubbleCount < 3
        ) {
          npc.speechLine = pickRandomDialogue(npc.archetype, 'near');
          npc.speechTimer = 2.0;
          npc.speechCooldown = 5.5 + Math.random() * 3.0;
          npc.speechStyle =
            npc.category === 'dangerous' || npc.category === 'chaser'
              ? 'speech'
              : 'thought';
          npc.speechIsBump = false;
          activeBubbleCount += 1;
        }
      }
    }

    return { chaserActive };
  }

  public dispose(): void {
    this.clearDroppedProps();
    this.bowlGeo.dispose();
    this.bowlMat.dispose();
    this.noodleGeo.dispose();
    this.noodleMat.dispose();
    this.boxGeo.dispose();
    this.boxMat.dispose();
  }
}
