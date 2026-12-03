import * as THREE from 'three';

export type CrowdDensityTier = 'NORMAL' | 'BUSY' | 'CROWDED' | 'RUSH SURGE';

export interface DensitySnapshot {
  comboMultiplier: number;
  densityMultiplier: number; // 1.0 (baseline) -> 2.35 (peak surge)
  surgeRatio: number; // 0..1 normalized escalation
  waveSpacing: number; // Z meters between waves (tightens with multiplier)
  targetActiveNpcs: number; // target concurrent active NPCs bounded by device cap
  hazardBias: number; // 0..0.36 extra probability of hazard/chaser spawns
  tierLabel: CrowdDensityTier;
}

const MIN_DENSITY_MULTIPLIER = 1.0;
const MAX_DENSITY_MULTIPLIER = 2.35;

/**
 * Dynamically scales station crowd density, wave spacing, and hazard pressure
 * in response to the player's current combo multiplier.
 *
 * - Higher multipliers pack more commuters into tighter waves and increase
 *   Station Staff / Security / hazard spawn bias for authentic risk-reward.
 * - Dropping or losing a combo eases density smoothly back toward baseline.
 * - Respects device quality caps so mobile hardware maintains smooth frame rates.
 */
export class NPCDensityController {
  private smoothedDensity = MIN_DENSITY_MULTIPLIER;
  private maxActiveCap = 46;
  private currentMultiplier = 1;
  private latestSnapshot: DensitySnapshot = {
    comboMultiplier: 1,
    densityMultiplier: 1.0,
    surgeRatio: 0,
    waveSpacing: 10.2,
    targetActiveNpcs: 18,
    hazardBias: 0,
    tierLabel: 'NORMAL',
  };

  public setQualityTierCap(cap: number): void {
    this.maxActiveCap = Math.max(24, Math.min(56, Math.round(cap)));
  }

  public reset(): void {
    this.smoothedDensity = MIN_DENSITY_MULTIPLIER;
    this.currentMultiplier = 1;
    this.latestSnapshot = {
      comboMultiplier: 1,
      densityMultiplier: 1.0,
      surgeRatio: 0,
      waveSpacing: 10.2,
      targetActiveNpcs: Math.min(this.maxActiveCap, 18),
      hazardBias: 0,
      tierLabel: 'NORMAL',
    };
  }

  public getSnapshot(): DensitySnapshot {
    return this.latestSnapshot;
  }

  /**
   * Computes target crowd density multiplier from the active combo multiplier
   * (x1..x7) plus fractional pressure within the current combo step.
   */
  public computeTargetDensityMultiplier(comboMultiplier: number, combo: number): number {
    const clampedMult = Math.max(1, Math.min(7, comboMultiplier));
    const stepBonus = clampedMult >= 2 ? Math.min(0.12, (combo % 2) * 0.06) : 0;
    const raw =
      MIN_DENSITY_MULTIPLIER + (clampedMult - 1) * 0.265 + stepBonus;
    return THREE.MathUtils.clamp(raw, MIN_DENSITY_MULTIPLIER, MAX_DENSITY_MULTIPLIER);
  }

  public update(
    delta: number,
    comboMultiplier: number,
    combo: number,
    progressRatio: number,
    isPlaying: boolean
  ): DensitySnapshot {
    this.currentMultiplier = Math.max(1, comboMultiplier);
    const targetDensity = isPlaying
      ? this.computeTargetDensityMultiplier(this.currentMultiplier, combo)
      : MIN_DENSITY_MULTIPLIER;

    // Escalate promptly as combos climb; ease back down slightly more gradually on combo loss
    const rate = targetDensity > this.smoothedDensity ? 3.1 : 1.65;
    const alpha = 1 - Math.exp(-rate * Math.max(0, delta));
    this.smoothedDensity = THREE.MathUtils.lerp(
      this.smoothedDensity,
      targetDensity,
      alpha
    );

    const densityMultiplier = THREE.MathUtils.clamp(
      this.smoothedDensity,
      MIN_DENSITY_MULTIPLIER,
      MAX_DENSITY_MULTIPLIER
    );
    const surgeRatio = THREE.MathUtils.clamp(
      (densityMultiplier - MIN_DENSITY_MULTIPLIER) /
        (MAX_DENSITY_MULTIPLIER - MIN_DENSITY_MULTIPLIER),
      0,
      1
    );

    // Base wave spacing tightens over distance (10.2 -> 6.8), then compresses further by combo surge
    const baseSpacing = THREE.MathUtils.lerp(10.2, 6.8, THREE.MathUtils.clamp(progressRatio, 0, 1));
    const waveSpacing = Math.max(
      3.85,
      baseSpacing / (1 + (densityMultiplier - 1) * 0.56)
    );

    // Scale concurrent active NPC budget from ~18-24 at x1 up to maxActiveCap at x6+
    const baselineCount = 17 + progressRatio * 5;
    const scaledCount = Math.round(
      baselineCount * (0.72 + densityMultiplier * 0.44)
    );
    const targetActiveNpcs = Math.min(this.maxActiveCap, Math.max(16, scaledCount));

    // Add tactical risk at x2+ by increasing hazard/chaser archetype weighting
    const hazardBias = THREE.MathUtils.clamp(
      (densityMultiplier - 1.16) * 0.31,
      0,
      0.36
    );

    const tierLabel: CrowdDensityTier =
      densityMultiplier >= 1.95
        ? 'RUSH SURGE'
        : densityMultiplier >= 1.55
          ? 'CROWDED'
          : densityMultiplier >= 1.22
            ? 'BUSY'
            : 'NORMAL';

    this.latestSnapshot = {
      comboMultiplier: this.currentMultiplier,
      densityMultiplier,
      surgeRatio,
      waveSpacing,
      targetActiveNpcs,
      hazardBias,
      tierLabel,
    };
    return this.latestSnapshot;
  }

  /**
   * Determines how many NPCs spawn in a single wave (1..4 across the 5 lanes),
   * scaling smoothly with progressRatio and current densityMultiplier.
   */
  public pickWaveSize(progressRatio: number): number {
    const d = this.smoothedDensity;
    const r = Math.random();

    if (d >= 2.0) {
      // x5-x7 RUSH SURGE: 3-4 commuters per wave
      return r < 0.55 ? 4 : r < 0.92 ? 3 : 2;
    }
    if (d >= 1.65) {
      // x4 CROWDED: 2-4 commuters per wave
      return r < 0.32 ? 4 : r < 0.8 ? 3 : 2;
    }
    if (d >= 1.32) {
      // x2-x3 BUSY: 2-3 commuters per wave
      return r < 0.48 ? 3 : r < 0.9 ? 2 : 1;
    }
    return progressRatio > 0.5 ? 2 : r < 0.55 ? 2 : 1;
  }
}
