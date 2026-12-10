import * as THREE from 'three';
import type { StationTextureSet } from './textures';

export type TextureAssetKey = Exclude<
  keyof StationTextureSet,
  'setAnisotropy' | 'dispose'
>;

export type TextureFallbackKind = 'color' | 'normal' | 'roughness' | 'alpha';

export interface TextureManifestEntry {
  key: TextureAssetKey;
  kind: TextureFallbackKind;
  fallbackHex: number;
  repeat?: [number, number];
}

export interface AudioManifestEntry {
  id: string;
  label: string;
  required: boolean;
}

export type ManifestAssetStatus = 'verified' | 'fallback' | 'silent';

export interface ResourceManifestItemResult {
  id: string;
  category: 'texture' | 'environment' | 'audio';
  status: ManifestAssetStatus;
  detail?: string;
}

export interface ResourceManifestReport {
  checkedAt: number;
  allPrimaryAssetsAvailable: boolean;
  verifiedCount: number;
  textureFallbackCount: number;
  audioSilentFallbackCount: number;
  items: ResourceManifestItemResult[];
}

export const TEXTURE_RESOURCE_MANIFEST: TextureManifestEntry[] = [
  { key: 'floorTile', kind: 'color', fallbackHex: 0x475569, repeat: [2, 2] },
  { key: 'floorNormal', kind: 'normal', fallbackHex: 0x8080ff, repeat: [2, 2] },
  { key: 'floorRoughness', kind: 'roughness', fallbackHex: 0x808080, repeat: [2, 2] },
  { key: 'floorAO', kind: 'roughness', fallbackHex: 0xffffff, repeat: [2, 2] },
  { key: 'fabricNormal', kind: 'normal', fallbackHex: 0x8080ff, repeat: [3, 3] },
  { key: 'metalNormal', kind: 'normal', fallbackHex: 0x8080ff, repeat: [2, 2] },
  { key: 'lightShaft', kind: 'alpha', fallbackHex: 0xfef9c3 },
  { key: 'tactileYellow', kind: 'color', fallbackHex: 0xeab308, repeat: [1, 36] },
  { key: 'tactileNormal', kind: 'normal', fallbackHex: 0x8080ff, repeat: [1, 36] },
  { key: 'jrOverheadSign', kind: 'color', fallbackHex: 0x16a34a },
  { key: 'departureBoard', kind: 'color', fallbackHex: 0x0f172a },
  { key: 'kioskSign', kind: 'color', fallbackHex: 0x0284c7 },
  { key: 'sakuraBillboard', kind: 'color', fallbackHex: 0xf472b6 },
  { key: 'vendingBlue', kind: 'color', fallbackHex: 0x2563eb },
  { key: 'vendingRed', kind: 'color', fallbackHex: 0xdc2626 },
  { key: 'pigeonShirt', kind: 'color', fallbackHex: 0x090b0f },
  { key: 'stage1PigeonJacketGltf', kind: 'color', fallbackHex: 0x090b0f },
  { key: 'stage1WhitePyramidCapGltf', kind: 'color', fallbackHex: 0xf4f6f9 },
  { key: 'camoShorts', kind: 'color', fallbackHex: 0x4d7c0f },
  { key: 'clockFace', kind: 'color', fallbackHex: 0xf8fafc },
  { key: 'contactShadow', kind: 'alpha', fallbackHex: 0x020617 },
  { key: 'starburst', kind: 'alpha', fallbackHex: 0xfde047 },
  { key: 'adPosterTrain', kind: 'color', fallbackHex: 0x1e293b },
  { key: 'shinkansenBody', kind: 'color', fallbackHex: 0xe2e8f0 },
  { key: 'ramenShopSign', kind: 'color', fallbackHex: 0xb91c1c },
  { key: 'bentoShopSign', kind: 'color', fallbackHex: 0xd97706 },
  { key: 'escalatorChevron', kind: 'color', fallbackHex: 0xfacc15, repeat: [1, 6] },
  { key: 'blurredTrainSide', kind: 'color', fallbackHex: 0x94a3b8 },
  { key: 'lightStreak', kind: 'alpha', fallbackHex: 0xbae6fd },
  { key: 'shinjukuOverheadSign', kind: 'color', fallbackHex: 0x1d4ed8 },
  { key: 'shinjukuDepartureBoard', kind: 'color', fallbackHex: 0x0f172a },
  { key: 'kabukichoShopSign', kind: 'color', fallbackHex: 0xdb2777 },
  { key: 'lumineShopSign', kind: 'color', fallbackHex: 0x7c3aed },
  { key: 'romancecarBody', kind: 'color', fallbackHex: 0xe11d48 },
  { key: 'schoolCrest', kind: 'color', fallbackHex: 0x38bdf8 },
  { key: 'kawaiiOverheadSign', kind: 'color', fallbackHex: 0xec4899 },
  { key: 'kawaiiDepartureBoard', kind: 'color', fallbackHex: 0x3b0764 },
  { key: 'kawaiiCrepeSign', kind: 'color', fallbackHex: 0xf472b6 },
  { key: 'kawaiiPurikuraSign', kind: 'color', fallbackHex: 0xa855f7 },
  { key: 'kawaiiExpressBody', kind: 'color', fallbackHex: 0xf9a8d4 },
  { key: 'kawaiiPoster', kind: 'color', fallbackHex: 0xfbcfe8 },
  { key: 'samuraiOverheadSign', kind: 'color', fallbackHex: 0x991b1b },
  { key: 'samuraiDepartureBoard', kind: 'color', fallbackHex: 0x1c1917 },
  { key: 'samuraiDojoSign', kind: 'color', fallbackHex: 0xb45309 },
  { key: 'samuraiMatchaSign', kind: 'color', fallbackHex: 0x15803d },
  { key: 'samuraiTrainBody', kind: 'color', fallbackHex: 0x7f1d1d },
  { key: 'samuraiPoster', kind: 'color', fallbackHex: 0xfef3c7 },
  { key: 'osakaOverheadSign', kind: 'color', fallbackHex: 0xea580c },
  { key: 'osakaDepartureBoard', kind: 'color', fallbackHex: 0x1e1b4b },
  { key: 'osakaTakoyakiSign', kind: 'color', fallbackHex: 0xdc2626 },
  { key: 'osakaIzakayaSign', kind: 'color', fallbackHex: 0xb91c1c },
  { key: 'osakaTrainBody', kind: 'color', fallbackHex: 0xf59e0b },
  { key: 'osakaPoster', kind: 'color', fallbackHex: 0xfef08a },
  { key: 'sakeLabel', kind: 'color', fallbackHex: 0xfefce8 },
  { key: 'shibuyaOverheadSign', kind: 'color', fallbackHex: 0x15803d },
  { key: 'shibuyaDepartureBoard', kind: 'color', fallbackHex: 0x09090b },
  { key: 'yamanoteTrainBody', kind: 'color', fallbackHex: 0x22c55e },
  { key: 'shibuyaCenterGaiSign', kind: 'color', fallbackHex: 0xe11d48 },
  { key: 'shibuya109Sign', kind: 'color', fallbackHex: 0xf97316 },
  { key: 'shibuyaPoster', kind: 'color', fallbackHex: 0x1e293b },
  { key: 'beerLabel', kind: 'color', fallbackHex: 0xfacc15 },
  { key: 'weedLabel', kind: 'color', fallbackHex: 0x16a34a },
  { key: 'footballLeather', kind: 'color', fallbackHex: 0x7c2d12 },
  { key: 'underwearDuckYellow', kind: 'color', fallbackHex: 0xfef08a, repeat: [2, 1] },
  { key: 'underwearMouseMint', kind: 'color', fallbackHex: 0x6ee7b7, repeat: [2, 1] },
  { key: 'underwearStarLavender', kind: 'color', fallbackHex: 0xe9d5ff, repeat: [2, 1] },
  { key: 'underwearBerryCoral', kind: 'color', fallbackHex: 0xfecdd3, repeat: [2, 1] },
  { key: 'stage1CommuterBody', kind: 'color', fallbackHex: 0xcbd5e1 },
  { key: 'stage1CommuterNormal', kind: 'normal', fallbackHex: 0x8080ff },
  { key: 'stage1SunsetSky', kind: 'color', fallbackHex: 0xf59e0b },
  { key: 'stage1FloorTile', kind: 'color', fallbackHex: 0x2d333e, repeat: [2, 2] },
  { key: 'stage1FloorNormal', kind: 'normal', fallbackHex: 0x8080ff, repeat: [2, 2] },
  { key: 'stage1FloorRoughness', kind: 'roughness', fallbackHex: 0x606060, repeat: [2, 2] },
  { key: 'stage1TowerFacade', kind: 'color', fallbackHex: 0x0b1220, repeat: [1, 2] },
  { key: 'stage1PosterTravel', kind: 'color', fallbackHex: 0x1e3a8a },
  { key: 'stage1QueueDecal', kind: 'alpha', fallbackHex: 0x38bdf8 },
  { key: 'stage2ShinjukuSky', kind: 'color', fallbackHex: 0x3b0764 },
  { key: 'stage3KyotoSky', kind: 'color', fallbackHex: 0x450a0a },
  { key: 'stage4OsakaSky', kind: 'color', fallbackHex: 0x081026 },
  { key: 'stage5ShibuyaSky', kind: 'color', fallbackHex: 0x0a1632 },
  { key: 'shibuyaVideoBoardA', kind: 'color', fallbackHex: 0x3b0764 },
  { key: 'shibuyaVideoBoardB', kind: 'color', fallbackHex: 0x064e3b },
  { key: 'osakaCanalNeonA', kind: 'color', fallbackHex: 0x7c2d12 },
  { key: 'osakaCanalNeonB', kind: 'color', fallbackHex: 0x083344 },
  { key: 'stage1ComicBam', kind: 'alpha', fallbackHex: 0xfde047 },
  { key: 'stage1ComicDon', kind: 'alpha', fallbackHex: 0xef4444 },
  { key: 'stage1ComicChain', kind: 'alpha', fallbackHex: 0x38bdf8 },
];

export const AUDIO_RESOURCE_MANIFEST: AudioManifestEntry[] = [
  { id: 'audio_context', label: 'Web Audio Mixer', required: true },
  { id: 'station_ambience_buffer', label: 'Station Ambience Loop', required: true },
  { id: 'percussion_noise_buffer', label: 'Percussion Noise Buffer', required: true },
  { id: 'radio_lofi_station', label: '88.4 FM Eki Lo-Fi Track', required: true },
  { id: 'radio_city_pop', label: '92.8 FM Shibuya City Pop Track', required: true },
  { id: 'radio_festival_drums', label: '104.2 FM Matsuri Drums Track', required: true },
  { id: 'spatial_prop_destruction_3d', label: '3D Spatial Prop Destruction Audio', required: false },
];

/**
 * Generates an 8x8 GPU-ready low-resolution DataTexture placeholder without
 * relying on HTML 2D canvas contexts, ensuring WebGL renders safely even if
 * texture synthesis or image loading fails.
 */
export function createLowResPlaceholderTexture(
  entry: TextureManifestEntry,
  anisotropy = 1
): THREE.DataTexture {
  const size = 8;
  const data = new Uint8Array(size * size * 4);
  const r = (entry.fallbackHex >> 16) & 0xff;
  const g = (entry.fallbackHex >> 8) & 0xff;
  const b = entry.fallbackHex & 0xff;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (entry.kind === 'normal') {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
      } else if (entry.kind === 'roughness') {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      } else if (entry.kind === 'alpha') {
        const dx = (x + 0.5) / size - 0.5;
        const dy = (y + 0.5) / size - 0.5;
        const dist = Math.min(1, Math.hypot(dx, dy) * 2);
        const alpha = Math.max(0, Math.round((1 - dist) * 220));
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = alpha;
      } else {
        // Subtle 2x2 low-res checkerboard pattern so placeholder geometry remains readable
        const shade = ((x >> 1) + (y >> 1)) % 2 === 0 ? 1.0 : 0.86;
        data[idx] = Math.min(255, Math.round(r * shade));
        data[idx + 1] = Math.min(255, Math.round(g * shade));
        data[idx + 2] = Math.min(255, Math.round(b * shade));
        data[idx + 3] = 255;
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace =
    entry.kind === 'normal' || entry.kind === 'roughness'
      ? THREE.NoColorSpace
      : THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));

  if (entry.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(entry.repeat[0], entry.repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function isTextureAssetValid(tex: THREE.Texture | undefined | null): boolean {
  if (!tex || typeof tex.dispose !== 'function') return false;
  const img = tex.image as
    | { width?: number; height?: number; complete?: boolean }
    | undefined
    | null;
  if (!img) return false;
  if (typeof img.width === 'number' && img.width <= 0) return false;
  if (typeof img.height === 'number' && img.height <= 0) return false;
  if ('complete' in img && img.complete === false) return false;
  return true;
}

export function verifyAndRepairTextureSet(
  buildTextures: () => StationTextureSet,
  anisotropy: number
): {
  textures: StationTextureSet;
  items: ResourceManifestItemResult[];
  fallbackCount: number;
} {
  let rawSet: Partial<StationTextureSet> | null = null;
  let buildError: string | null = null;

  try {
    rawSet = buildTextures();
  } catch (err) {
    buildError = err instanceof Error ? err.message : 'Texture synthesis failed';
    rawSet = null;
  }

  const repaired = {} as Record<TextureAssetKey, THREE.Texture>;
  const allValidOrPlaceholder: THREE.Texture[] = [];
  const items: ResourceManifestItemResult[] = [];
  let fallbackCount = 0;

  for (const entry of TEXTURE_RESOURCE_MANIFEST) {
    const candidate = rawSet ? rawSet[entry.key] : undefined;
    if (isTextureAssetValid(candidate)) {
      repaired[entry.key] = candidate!;
      allValidOrPlaceholder.push(candidate!);
      items.push({
        id: `texture:${entry.key}`,
        category: 'texture',
        status: 'verified',
      });
    } else {
      const placeholder = createLowResPlaceholderTexture(entry, anisotropy);
      repaired[entry.key] = placeholder;
      allValidOrPlaceholder.push(placeholder);
      fallbackCount++;
      items.push({
        id: `texture:${entry.key}`,
        category: 'texture',
        status: 'fallback',
        detail: buildError ?? 'Missing or empty image buffer; using 8x8 placeholder',
      });
    }
  }

  const finalSet: StationTextureSet = {
    ...(repaired as Omit<StationTextureSet, 'setAnisotropy' | 'dispose'>),
    setAnisotropy: (nextAniso: number) => {
      const capped = Math.max(1, Math.min(8, nextAniso));
      allValidOrPlaceholder.forEach((t) => {
        if (t.anisotropy !== capped) {
          t.anisotropy = capped;
          t.needsUpdate = true;
        }
      });
    },
    dispose: () => {
      allValidOrPlaceholder.forEach((t) => {
        try {
          t.dispose();
        } catch {
          // ignore disposal errors on fallback textures
        }
      });
    },
  };

  return { textures: finalSet, items, fallbackCount };
}
