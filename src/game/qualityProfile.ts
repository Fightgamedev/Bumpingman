import { QualityPreset, ResolvedQualityTier } from '../types/game';

export interface QualityProfileConfig {
  tier: ResolvedQualityTier;
  pixelRatioCap: number;
  enableShadows: boolean;
  enableReflector: boolean;
  enableBloom: boolean;
  enableDrunkShader: boolean;
  chunkLookahead: number;
  chunkBehind: number;
  cameraFar: number;
  hudInterval: number;
  maxAnisotropy: number;
  moteRatio: number;
  maxSpeedLines: number;
  showSkylineWindows: boolean;
  showAmbientStreaks: boolean;
  maxActiveNpcs: number;
}

export function detectHardwareTier(
  gpuRenderer: string,
  isSoftwareGl: boolean
): ResolvedQualityTier {
  if (isSoftwareGl) return 'low';

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|SM-S|Galaxy/i.test(ua);
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const isMobile = isMobileUa || isCoarsePointer;

  const cores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const devMem =
    typeof navigator !== 'undefined' &&
    typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number'
      ? ((navigator as { deviceMemory?: number }).deviceMemory ?? 4)
      : 4;

  if (isMobile) {
    // Flagship mobile GPUs (Galaxy S22 Adreno 730 / Xclipse 920, Apple GPU, Mali-G710+, Immortalis) -> medium (60fps target, no bloom/reflector/soft shadows)
    const isFlagshipMobileGpu =
      /Adreno.*7[2-9]\d|Adreno.*8\d\d|Xclipse 9[2-9]\d|Apple GPU|Mali-G71[0-9]|Mali-G72\d|Immortalis/i.test(
        gpuRenderer
      );
    const isOlderMobileGpu =
      /Adreno.*[3-5]\d\d|Adreno.*6[0-4]\d|Mali-G[3-6]\d|Mali-G7[0-6]|Mali-T|PowerVR/i.test(
        gpuRenderer
      );

    if (isOlderMobileGpu || cores <= 4 || devMem <= 4) {
      return 'low';
    }
    if (isFlagshipMobileGpu || (cores >= 6 && devMem >= 6)) {
      return 'medium';
    }
    return 'low';
  }

  // Desktop / laptop GPUs
  const isWeakIntegrated =
    /Intel.*(HD Graphics|UHD Graphics 6[0-2]\d|Iris\(TM\) Graphics 5)/i.test(gpuRenderer);
  if (isWeakIntegrated || cores <= 2) {
    return 'medium';
  }
  return 'high';
}

export function resolveQualityTier(
  preset: QualityPreset | undefined,
  detected: ResolvedQualityTier
): ResolvedQualityTier {
  if (!preset || preset === 'auto') return detected;
  return preset;
}

export function getQualityProfileConfig(
  tier: ResolvedQualityTier,
  isSoftwareGl: boolean
): QualityProfileConfig {
  if (tier === 'low') {
    return {
      tier: 'low',
      pixelRatioCap: 1.0,
      enableShadows: false,
      enableReflector: false,
      enableBloom: false,
      enableDrunkShader: !isSoftwareGl,
      chunkLookahead: 96,
      chunkBehind: 18,
      cameraFar: 120,
      hudInterval: 0.06,
      maxAnisotropy: 2,
      moteRatio: 0.35,
      maxSpeedLines: 8,
      showSkylineWindows: true,
      showAmbientStreaks: false,
      maxActiveNpcs: 36,
    };
  }
  if (tier === 'medium') {
    return {
      tier: 'medium',
      pixelRatioCap: 1.35,
      enableShadows: !isSoftwareGl,
      enableReflector: false,
      enableBloom: !isSoftwareGl,
      enableDrunkShader: !isSoftwareGl,
      chunkLookahead: 118,
      chunkBehind: 22,
      cameraFar: 145,
      hudInterval: 0.05,
      maxAnisotropy: 4,
      moteRatio: 0.7,
      maxSpeedLines: 12,
      showSkylineWindows: true,
      showAmbientStreaks: true,
      maxActiveNpcs: 46,
    };
  }
  return {
    tier: 'high',
    pixelRatioCap: isSoftwareGl ? 1.0 : 2.0,
    enableShadows: !isSoftwareGl,
    enableReflector: !isSoftwareGl,
    enableBloom: !isSoftwareGl,
    enableDrunkShader: !isSoftwareGl,
    chunkLookahead: 135,
    chunkBehind: 28,
    cameraFar: 165,
    hudInterval: 0.04,
    maxAnisotropy: 8,
    moteRatio: 1.0,
    maxSpeedLines: 16,
    showSkylineWindows: true,
    showAmbientStreaks: true,
    maxActiveNpcs: 54,
  };
}
