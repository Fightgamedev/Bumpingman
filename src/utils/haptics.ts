class HapticsEngine {
  private enabled = true;
  private lastNearMissAt = 0;
  private lastChainAt = 0;
  private priorityLockUntil = 0;
  private activePriority = 0;

  public isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    );
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  private vibrateWithPriority(
    pattern: number | number[],
    priority: number,
    lockDurationMs = 0
  ): void {
    if (!this.enabled || !this.isSupported()) return;
    const now = performance.now();
    if (now < this.priorityLockUntil && priority < this.activePriority) {
      return;
    }
    if (lockDurationMs > 0) {
      this.priorityLockUntil = now + lockDurationMs;
      this.activePriority = priority;
    } else if (now >= this.priorityLockUntil) {
      this.activePriority = priority;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser/permission errors for Vibration API
    }
  }

  public stop(): void {
    this.priorityLockUntil = 0;
    this.activePriority = 0;
    if (!this.isSupported()) return;
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }

  public dash(): void {
    this.vibrateWithPriority(12, 1);
  }

  public jump(): void {
    this.vibrateWithPriority(12, 1);
  }

  public slide(): void {
    this.vibrateWithPriority(10, 1);
  }

  public sumoSmash(): void {
    this.vibrateWithPriority([50, 22, 75], 3, 200);
  }

  public gearBreak(remainingGear: number): void {
    if (remainingGear <= 0) {
      this.vibrateWithPriority([60, 24, 80, 24, 55], 3, 250);
    } else {
      this.vibrateWithPriority([50, 22, 70], 3, 220);
    }
  }

  public feverBlast(): void {
    this.vibrateWithPriority([35, 18, 55, 18, 40], 3, 210);
  }

  public shieldBreak(): void {
    this.vibrateWithPriority([40, 20, 55], 3, 180);
  }

  public heavyCrash(): void {
    this.vibrateWithPriority([45, 22, 60], 3, 200);
  }

  public fumbleDrop(): void {
    this.vibrateWithPriority([55, 25, 45], 3, 210);
  }

  public fumbleRecover(): void {
    this.vibrateWithPriority([45, 22, 85, 22, 60], 4, 280);
  }

  public foulImpact(remainingLives: number): void {
    if (remainingLives <= 1) {
      this.vibrateWithPriority([60, 28, 85], 3, 220);
    } else {
      this.vibrateWithPriority([45, 24, 65], 3, 200);
    }
  }

  public bump(isPerfect: boolean, combo: number, mass = 1.0): void {
    const boost = Math.min(combo, 5) * 2;
    const massBoost = Math.round(Math.max(0, mass - 1.0) * 14);
    if (mass >= 1.5) {
      const cappedMass = Math.min(18, massBoost);
      this.vibrateWithPriority(
        [34 + boost + cappedMass, 18, 44 + boost + cappedMass],
        2,
        140
      );
    } else if (isPerfect) {
      this.vibrateWithPriority(
        [24 + boost + massBoost, 16, 32 + boost + massBoost],
        2,
        100
      );
    } else {
      this.vibrateWithPriority(22 + boost + massBoost, 2);
    }
  }

  public chainReaction(chainImpactIndex: number): void {
    const now = performance.now();
    if (now - this.lastChainAt < 130) return;
    this.lastChainAt = now;
    const pulse = 14 + Math.min(chainImpactIndex, 3) * 3;
    this.vibrateWithPriority(pulse, 1);
  }

  public nearMiss(kind: 'obstacle' | 'protected'): void {
    const now = performance.now();
    const minInterval = kind === 'protected' ? 550 : 350;
    if (now - this.lastNearMissAt < minInterval) return;
    this.lastNearMissAt = now;

    if (kind === 'protected') {
      this.vibrateWithPriority([14, 24, 16], 1);
    } else {
      this.vibrateWithPriority([10, 18, 10], 1);
    }
  }

  public stumble(): void {
    this.vibrateWithPriority(36, 2, 110);
  }

  public gameOver(outcome: 'caught' | 'missed_train' | 'caught_train'): void {
    if (outcome === 'caught') {
      this.vibrateWithPriority([75, 45, 110, 45, 150], 4, 450);
    } else if (outcome === 'caught_train') {
      this.vibrateWithPriority([25, 25, 35, 25, 65], 4, 250);
    } else {
      this.vibrateWithPriority([40, 40, 85], 4, 250);
    }
  }

  public uiConfirm(): void {
    this.priorityLockUntil = 0;
    this.activePriority = 0;
    this.vibrateWithPriority(14, 2);
  }
}

export const haptics = new HapticsEngine();
