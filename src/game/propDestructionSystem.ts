import * as THREE from 'three';
import { PropAudioClipKind, soundEngine } from '../audio/soundEngine';

export type PropMaterialKind =
  | 'concrete'
  | 'metal'
  | 'wood'
  | 'plastic_red'
  | 'luggage'
  | 'glass_spark';

export type PropDestructionKind =
  | 'overhead_sign'
  | 'departure_board'
  | 'ceiling_light'
  | 'ad_banner'
  | 'ceiling_vent'
  | 'portal'
  | 'slide_gantry'
  | 'pillar'
  | 'ticket_gate'
  | 'bench'
  | 'luggage';

export interface PropImpactContext {
  forwardSpeed: number;
  verticalVelocity: number;
  isGrounded: boolean;
  isDashing: boolean;
  isFever: boolean;
  isGaijin: boolean;
  isGaijinRaging: boolean;
  combo: number;
}

export interface PropDestructionTriggerResult {
  impactForce: number;
  screenShake: number;
  hitstop: number;
  flashColor: number;
  flashIntensity: number;
  bonusPoints: number;
  audioClip: PropAudioClipKind;
}

interface DebrisParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  duration: number;
  baseScale: number;
  active: boolean;
}

export class PropDestructionSystem {
  private scene: THREE.Scene;
  private getGroundY: (z: number) => number = () => 0;

  private particles: DebrisParticle[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: Record<PropMaterialKind, THREE.MeshStandardMaterial>;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    const concreteGeo = new THREE.DodecahedronGeometry(0.22, 0);
    const slabGeo = new THREE.BoxGeometry(0.32, 0.12, 0.24);
    const splinterGeo = new THREE.BoxGeometry(0.42, 0.08, 0.14);
    const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.geos.push(concreteGeo, slabGeo, splinterGeo, shardGeo);

    this.mats = {
      concrete: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.84,
        metalness: 0.12,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.22,
        metalness: 0.86,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.62,
        metalness: 0.05,
      }),
      plastic_red: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.38,
        roughness: 0.3,
      }),
      luggage: new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xb45309,
        emissiveIntensity: 0.2,
        roughness: 0.35,
      }),
      glass_spark: new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.85,
        roughness: 0.15,
      }),
    };

    // Pre-allocate 72 pooled debris meshes for zero-GC runtime bursts
    const geoChoices = [concreteGeo, slabGeo, splinterGeo, shardGeo];
    for (let i = 0; i < 72; i++) {
      const geo = geoChoices[i % geoChoices.length];
      const mesh = new THREE.Mesh(geo, this.mats.concrete);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        age: 0,
        duration: 1.2,
        baseScale: 1,
        active: false,
      });
    }
  }

  public setGroundHeightProvider(fn: (z: number) => number): void {
    this.getGroundY = fn;
  }

  /**
   * Computes normalized impact force from forward speed, jump/fall velocity, and character power states.
   */
  public computeImpactForce(ctx: PropImpactContext): number {
    const speedFactor = THREE.MathUtils.clamp(ctx.forwardSpeed / 10.5, 0.75, 1.85);
    const verticalForce = !ctx.isGrounded
      ? THREE.MathUtils.clamp(Math.abs(ctx.verticalVelocity) / 13.5, 0, 0.85)
      : 0;
    let force = speedFactor + verticalForce * 0.65;
    if (ctx.isGaijin) force += 0.48;
    if (ctx.isGaijinRaging) force += 0.62;
    if (ctx.isDashing) force += 0.55;
    if (ctx.isFever) force += 0.5;
    return THREE.MathUtils.clamp(force, 0.8, 2.8);
  }

  /**
   * Determines whether the player's current momentum / jump force / character traits shatter the prop.
   */
  public canBreakProp(ctx: PropImpactContext, obsKind: 'jump' | 'slide' | 'full'): boolean {
    if (ctx.isGaijin || ctx.isFever || ctx.isDashing) return true;
    const highSpeed = ctx.forwardSpeed >= 12.1;
    const highJumpForce = !ctx.isGrounded && Math.abs(ctx.verticalVelocity) >= 7.5;
    if (obsKind === 'full') {
      // Heavy station pillars require Dash, Fever, Football character, or combined high sprint + jump force
      return highSpeed && (highJumpForce || ctx.combo >= 4);
    }
    return highSpeed || highJumpForce;
  }

  /**
   * Maps an environmental prop type (and fallback material) to its spatial 3D audio clip.
   */
  public resolveAudioClip(
    propKind: PropDestructionKind | undefined,
    materialKind: PropMaterialKind
  ): PropAudioClipKind {
    if (propKind === 'pillar') return 'stone_crack';
    if (propKind === 'ceiling_light' || propKind === 'ad_banner') return 'glass_shatter';
    if (
      propKind === 'overhead_sign' ||
      propKind === 'departure_board' ||
      propKind === 'ceiling_vent' ||
      propKind === 'portal' ||
      propKind === 'slide_gantry'
    ) {
      return 'metallic_bend';
    }
    if (propKind === 'ticket_gate') return 'gate_crush';
    if (propKind === 'bench') return 'wood_splinter';
    if (propKind === 'luggage') return 'luggage_burst';

    switch (materialKind) {
      case 'concrete':
        return 'stone_crack';
      case 'glass_spark':
        return 'glass_shatter';
      case 'metal':
        return 'metallic_bend';
      case 'plastic_red':
        return 'gate_crush';
      case 'luggage':
        return 'luggage_burst';
      case 'wood':
      default:
        return 'wood_splinter';
    }
  }

  /**
   * Triggers 3D debris particles and spatialized prop-destruction audio, returning scaled camera/FX feedback.
   */
  public triggerBreak(
    pos: { x: number; y: number; z: number },
    materialKind: PropMaterialKind,
    ctx: PropImpactContext,
    basePoints: number,
    lateralBias = 0,
    options?: { propKind?: PropDestructionKind; electric?: boolean }
  ): PropDestructionTriggerResult {
    const impactForce = this.computeImpactForce(ctx);
    const debrisCount = Math.round(THREE.MathUtils.clamp(9 + impactForce * 6.5, 10, 24));
    this.spawnDebrisBurst(pos, materialKind, impactForce, lateralBias, debrisCount);

    // Extra glowing sparks on metallic / electrical / high-force impacts
    if (materialKind === 'metal' || materialKind === 'plastic_red' || impactForce >= 1.75) {
      this.spawnDebrisBurst(pos, 'glass_spark', impactForce * 0.9, lateralBias, 6);
    }

    const audioClip = this.resolveAudioClip(options?.propKind, materialKind);
    soundEngine.playPropDestruction3D(audioClip, pos, impactForce, {
      electric: options?.electric,
      combo: ctx.combo,
    });

    const heavyMultiplier = materialKind === 'concrete' ? 1.32 : materialKind === 'metal' ? 1.15 : 1.0;
    const screenShake = THREE.MathUtils.clamp((0.28 + impactForce * 0.17) * heavyMultiplier, 0.3, 0.88);
    const hitstop = materialKind === 'concrete' ? THREE.MathUtils.clamp(0.018 + impactForce * 0.008, 0.018, 0.042) : 0;
    const flashColor =
      materialKind === 'plastic_red' || materialKind === 'metal'
        ? 0x38bdf8
        : materialKind === 'concrete'
          ? 0xf59e0b
          : 0xfacc15;
    const flashIntensity = THREE.MathUtils.clamp(5.2 + impactForce * 1.4, 5.2, 8.5);
    const bonusPoints = Math.round(basePoints * (1 + (impactForce - 1) * 0.35));

    return {
      impactForce,
      screenShake,
      hitstop,
      flashColor,
      flashIntensity,
      bonusPoints,
      audioClip,
    };
  }

  public spawnDebrisBurst(
    pos: { x: number; y: number; z: number },
    materialKind: PropMaterialKind,
    impactForce = 1.2,
    lateralBias = 0,
    count = 14
  ): void {
    const mat = this.mats[materialKind] ?? this.mats.concrete;
    let spawned = 0;

    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.active = true;
      p.age = 0;
      p.duration = 0.85 + Math.random() * 0.55;
      p.baseScale = (0.55 + Math.random() * 0.8) * Math.min(1.35, 0.82 + impactForce * 0.22);

      p.mesh.material = mat;
      p.mesh.visible = true;
      p.mesh.scale.setScalar(p.baseScale);
      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.8,
        pos.y + 0.25 + Math.random() * 0.75,
        pos.z + (Math.random() - 0.5) * 0.55
      );
      p.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );

      const speedScale = 0.78 + impactForce * 0.38;
      p.vel.set(
        (lateralBias * 3.8 + (Math.random() - 0.5) * 10.5) * speedScale,
        (3.4 + Math.random() * 6.8) * speedScale,
        -(4.5 + Math.random() * 9.5) * speedScale
      );
      p.spin.set(
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18
      );
      spawned += 1;
    }
  }

  public update(delta: number): void {
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.duration) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.vel.y -= 28 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      const floorY = this.getGroundY(p.mesh.position.z) + 0.1;
      if (p.mesh.position.y < floorY) {
        p.mesh.position.y = floorY;
        p.vel.y = Math.abs(p.vel.y) * 0.36;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }

      const lifeT = p.age / p.duration;
      if (lifeT > 0.65) {
        const shrink = 1 - (lifeT - 0.65) / 0.35;
        p.mesh.scale.setScalar(Math.max(0.05, p.baseScale * shrink));
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.active = false;
      p.age = 0;
      p.mesh.visible = false;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.scene.remove(this.particles[i].mesh);
    }
    this.particles = [];
    this.geos.forEach((g) => g.dispose());
    this.geos = [];
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}
