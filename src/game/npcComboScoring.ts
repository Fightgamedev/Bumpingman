import { NpcArchetype } from '../types/game';
import { ChainReactionKind } from './npcPhysics';
import { RunnerNpc } from './npcTypes';

export const COMBO_RESET_SECONDS = 4.8;

export function getComboMultiplier(combo: number): number {
  if (combo <= 1) return 1;
  return Math.min(6, 1 + Math.floor((combo - 1) / 2));
}

/**
 * Arcade combo progression callout labels for Stage 1 milestone banners & popups.
 */
export function getStage1ComboTierLabel(combo: number): string {
  if (combo >= 10) return 'LEGENDARY COMBO!!';
  if (combo >= 8) return 'STATION MAYHEM!!';
  if (combo >= 5) return 'CHAOS COMBO!!';
  if (combo >= 3) return 'TRIPLE BUMP!';
  if (combo === 2) return 'DOUBLE BUMP!';
  return 'NORMAL BUMP';
}

export interface BumpScoreResult {
  scored: boolean;
  pointsAwarded: number;
  multiplier: number;
  newCombo: number;
  unlockedShield: boolean;
  chargeGain: number;
  varietyBonus: boolean;
  tierLabel: string;
}

export interface ChainScoreResult {
  scored: boolean;
  pointsAwarded: number;
  multiplier: number;
  newCombo: number;
  chainDepth: number;
  tierLabel: string;
}

/**
 * Separated scoring & combo subsystem:
 * - Tracks 4.8s combo window & temporary Comedian multiplier bonus
 * - Prevents duplicate scoring via per-hit hitToken registry + recovered NPC guard
 * - Computes special character multipliers, collision variety bonuses, & capped NPC-to-NPC chains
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
  public comedianBonusTimer = 0;

  private lastBumpArchetype: NpcArchetype | null = null;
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
    this.comedianBonusTimer = 0;
    this.lastBumpArchetype = null;
    this.scoredTokens.clear();
  }

  public tick(delta: number): void {
    if (this.combo > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
        this.lastBumpArchetype = null;
      }
    }
    if (this.comedianBonusTimer > 0) {
      this.comedianBonusTimer = Math.max(0, this.comedianBonusTimer - delta);
    }
  }

  public resetCombo(): void {
    this.combo = 0;
    this.comboTimer = 0;
    this.lastBumpArchetype = null;
  }

  public activateComedianMultiplier(seconds = 6.0): void {
    this.comedianBonusTimer = Math.max(this.comedianBonusTimer, seconds);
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
      isStage1?: boolean;
    }
  ): BumpScoreResult {
    // Prevent duplicate collision scoring on the same knock instance OR recovered Stage 1 NPCs
    if (
      (npc.hitToken > 0 && this.scoredTokens.has(npc.hitToken)) ||
      (options.isStage1 && npc.hasScoredPlayerBump)
    ) {
      return {
        scored: false,
        pointsAwarded: 0,
        multiplier: this.getActiveMultiplier(options.feverActive),
        newCombo: this.combo,
        unlockedShield: false,
        chargeGain: 0,
        varietyBonus: false,
        tierLabel: getStage1ComboTierLabel(this.combo),
      };
    }
    if (npc.hitToken > 0) {
      this.recordToken(npc.hitToken);
    }
    if (options.isStage1) {
      npc.hasScoredPlayerBump = true;
    }

    const isVariety =
      Boolean(options.isStage1) &&
      this.lastBumpArchetype !== null &&
      this.lastBumpArchetype !== npc.archetype;
    if (options.isStage1) {
      this.lastBumpArchetype = npc.archetype;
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
    const varietyScale = isVariety ? 1.15 : 1.0;
    const basePts = npc.stats.scoreValue + (options.isPerfect ? 60 : 0);
    const dailyBonusScale = 1 + options.dailyScoreBonusPct / 100;
    const pointsAwarded = Math.round(
      basePts * specialMul * varietyScale * multiplier * dailyBonusScale
    );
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
      varietyBonus: isVariety,
      tierLabel: getStage1ComboTierLabel(this.combo),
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
      isStage1?: boolean;
      reactionKind?: ChainReactionKind;
    }
  ): ChainScoreResult {
    if (
      chainDepth > 3 ||
      chainImpactIndex > 3 ||
      victim.hitToken <= 0 ||
      this.scoredTokens.has(victim.hitToken) ||
      (options.isStage1 && (victim.hasScoredChain || victim.hasScoredPlayerBump))
    ) {
      return {
        scored: false,
        pointsAwarded: 0,
        multiplier: this.getActiveMultiplier(options.feverActive),
        newCombo: this.combo,
        chainDepth,
        tierLabel: getStage1ComboTierLabel(this.combo),
      };
    }

    this.recordToken(victim.hitToken);
    if (options.isStage1) {
      victim.hasScoredChain = true;
    }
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
    const isHeavyRicochet = options.reactionKind === 'heavy_ricochet';
    const chainScale = isHeavyRicochet
      ? 0.95 + chainDepth * 0.25
      : 0.75 + Math.max(chainDepth, chainImpactIndex) * 0.35;
    const baseScoreVal = Math.max(100, victim.stats.scoreValue || 120);
    const pointsAwarded = Math.round(
      baseScoreVal *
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
      tierLabel: getStage1ComboTierLabel(this.combo),
    };
  }

  public getActiveMultiplier(feverActive: boolean): number {
    return (
      getComboMultiplier(this.combo) +
      (feverActive ? 1 : 0) +
      (this.comedianBonusTimer > 0 ? 1 : 0)
    );
  }

  private recordToken(token: number): void {
    if (this.scoredTokens.size > 400) {
      const first = this.scoredTokens.values().next().value;
      if (first !== undefined) this.scoredTokens.delete(first);
    }
    this.scoredTokens.add(token);
  }
}
