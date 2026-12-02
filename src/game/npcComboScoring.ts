import { RunnerNpc } from './npcTypes';

export const COMBO_RESET_SECONDS = 4.8;

export function getComboMultiplier(combo: number): number {
  if (combo <= 1) return 1;
  return Math.min(6, 1 + Math.floor((combo - 1) / 2));
}

export interface BumpScoreResult {
  scored: boolean;
  pointsAwarded: number;
  multiplier: number;
  newCombo: number;
  unlockedShield: boolean;
  chargeGain: number;
}

export interface ChainScoreResult {
  scored: boolean;
  pointsAwarded: number;
  multiplier: number;
  newCombo: number;
  chainDepth: number;
}

/**
 * Separated scoring & combo subsystem:
 * - Tracks 4.8s combo window
 * - Prevents duplicate scoring via per-hit hitToken registry
 * - Computes special character multipliers & capped NPC-to-NPC chain bonuses
 */
export class ComboScoringSystem {
  public score = 0;
  public bumps = 0;
  public chops = 0;
  public combo = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public perfectBumps = 0;
  public chainReactions = 0;

  private scoredTokens = new Set<number>();

  public reset(): void {
    this.score = 0;
    this.bumps = 0;
    this.chops = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.perfectBumps = 0;
    this.chainReactions = 0;
    this.scoredTokens.clear();
  }

  public tick(delta: number): void {
    if (this.combo > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
  }

  public resetCombo(): void {
    this.combo = 0;
    this.comboTimer = 0;
  }

  public registerPlayerBump(
    npc: RunnerNpc,
    options: {
      isPerfect: boolean;
      isSamurai: boolean;
      feverActive: boolean;
      shieldActive: boolean;
      noAbilities: boolean;
      dailyScoreBonusPct: number;
    }
  ): BumpScoreResult {
    // Prevent duplicate collision scoring on the same knock instance
    if (npc.hitToken > 0 && this.scoredTokens.has(npc.hitToken)) {
      return {
        scored: false,
        pointsAwarded: 0,
        multiplier: this.getActiveMultiplier(options.feverActive),
        newCombo: this.combo,
        unlockedShield: false,
        chargeGain: 0,
      };
    }
    if (npc.hitToken > 0) {
      this.recordToken(npc.hitToken);
    }

    this.bumps += 1;
    if (options.isSamurai) {
      this.chops += 1;
    }
    this.combo += 1;
    this.comboTimer = COMBO_RESET_SECONDS;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
    if (options.isPerfect) {
      this.perfectBumps += 1;
    }

    const unlockedShield =
      this.combo === 8 && !options.shieldActive && !options.noAbilities;

    const multiplier = this.getActiveMultiplier(options.feverActive);
    const specialMul = npc.stats.specialMultiplier;
    const basePts = npc.stats.scoreValue + (options.isPerfect ? 60 : 0);
    const dailyBonusScale = 1 + options.dailyScoreBonusPct / 100;
    const pointsAwarded = Math.round(basePts * specialMul * multiplier * dailyBonusScale);
    this.score += pointsAwarded;

    const isSpecialHigh =
      npc.stats.behaviorClass === 'special' ||
      npc.archetype === 'sumo' ||
      npc.archetype === 'chikan_otoko';
    const chargeGain = isSpecialHigh
      ? 38
      : options.isPerfect || npc.stats.effectiveCategory === 'bonus'
        ? 26
        : 18;

    return {
      scored: true,
      pointsAwarded,
      multiplier,
      newCombo: this.combo,
      unlockedShield,
      chargeGain,
    };
  }

  public registerChainReaction(
    victim: RunnerNpc,
    chainDepth: number,
    chainImpactIndex: number,
    options: {
      isSamurai: boolean;
      feverActive: boolean;
      dailyScoreBonusPct: number;
    }
  ): ChainScoreResult {
    if (
      chainDepth > 3 ||
      chainImpactIndex > 3 ||
      victim.hitToken <= 0 ||
      this.scoredTokens.has(victim.hitToken)
    ) {
      return {
        scored: false,
        pointsAwarded: 0,
        multiplier: this.getActiveMultiplier(options.feverActive),
        newCombo: this.combo,
        chainDepth,
      };
    }

    this.recordToken(victim.hitToken);
    this.bumps += 1;
    this.chainReactions += 1;
    if (options.isSamurai) {
      this.chops += 1;
    }
    this.combo += 1;
    this.comboTimer = COMBO_RESET_SECONDS;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }

    const multiplier = this.getActiveMultiplier(options.feverActive);
    const dailyBonusScale = 1 + options.dailyScoreBonusPct / 100;
    const chainScale = 0.75 + Math.max(chainDepth, chainImpactIndex) * 0.35;
    const pointsAwarded = Math.round(
      victim.stats.scoreValue *
        victim.stats.specialMultiplier *
        chainScale *
        multiplier *
        dailyBonusScale
    );
    this.score += pointsAwarded;

    return {
      scored: true,
      pointsAwarded,
      multiplier,
      newCombo: this.combo,
      chainDepth,
    };
  }

  public getActiveMultiplier(feverActive: boolean): number {
    return getComboMultiplier(this.combo) + (feverActive ? 1 : 0);
  }

  private recordToken(token: number): void {
    if (this.scoredTokens.size > 400) {
      // Keep bounded without risking recent active tokens
      const first = this.scoredTokens.values().next().value;
      if (first !== undefined) this.scoredTokens.delete(first);
    }
    this.scoredTokens.add(token);
  }
}
