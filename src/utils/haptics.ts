class HapticsEngine {
  private enabled = true;
  private lastNearMissAt = 0;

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

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled || !this.isSupported()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser/permission errors for Vibration API
    }
  }

  public stop(): void {
    if (!this.isSupported()) return;
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }

  public dash(): void {
    this.vibrate(10);
  }

  public jump(): void {
    this.vibrate(12);
  }

  public slide(): void {
    this.vibrate(10);
  }

  public sumoSmash(): void {
    this.vibrate([45, 22, 65]);
  }

  public bump(isPerfect: boolean, combo: number): void {
    const boost = Math.min(combo, 5) * 2;
    if (isPerfect) {
      this.vibrate([22 + boost, 16, 30 + boost]);
    } else {
      this.vibrate(22 + boost);
    }
  }

  public nearMiss(kind: 'obstacle' | 'protected'): void {
    const now = performance.now();
    const minInterval = kind === 'protected' ? 550 : 350;
    if (now - this.lastNearMissAt < minInterval) return;
    this.lastNearMissAt = now;

    if (kind === 'protected') {
      this.vibrate([14, 24, 16]);
    } else {
      this.vibrate([10, 18, 10]);
    }
  }

  public stumble(): void {
    this.vibrate(34);
  }

  public gameOver(outcome: 'caught' | 'missed_train' | 'caught_train'): void {
    if (outcome === 'caught') {
      this.vibrate([75, 45, 110, 45, 150]);
    } else if (outcome === 'caught_train') {
      this.vibrate([25, 25, 35, 25, 65]);
    } else {
      this.vibrate([40, 40, 85]);
    }
  }

  public uiConfirm(): void {
    this.vibrate(14);
  }
}

export const haptics = new HapticsEngine();
