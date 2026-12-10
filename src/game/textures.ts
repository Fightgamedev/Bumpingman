import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const maybeRoundRect = (ctx as unknown as { roundRect?: (...args: number[]) => void })
    .roundRect;
  if (typeof maybeRoundRect === 'function') {
    maybeRoundRect.call(ctx, x, y, w, h, r);
    return;
  }
  const rad = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const out = outCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  return outCanvas;
}

export interface StationTextureSet {
  floorTile: THREE.Texture;
  floorNormal: THREE.Texture;
  floorRoughness: THREE.Texture;
  floorAO: THREE.Texture;
  fabricNormal: THREE.Texture;
  metalNormal: THREE.Texture;
  lightShaft: THREE.Texture;
  tactileYellow: THREE.Texture;
  tactileNormal: THREE.Texture;
  jrOverheadSign: THREE.Texture;
  departureBoard: THREE.Texture;
  kioskSign: THREE.Texture;
  sakuraBillboard: THREE.Texture;
  vendingBlue: THREE.Texture;
  vendingRed: THREE.Texture;
  pigeonShirt: THREE.Texture;
  stage1PigeonJacketGltf: THREE.Texture;
  stage1WhitePyramidCapGltf: THREE.Texture;
  camoShorts: THREE.Texture;
  clockFace: THREE.Texture;
  contactShadow: THREE.Texture;
  starburst: THREE.Texture;
  adPosterTrain: THREE.Texture;
  shinkansenBody: THREE.Texture;
  ramenShopSign: THREE.Texture;
  bentoShopSign: THREE.Texture;
  escalatorChevron: THREE.Texture;
  blurredTrainSide: THREE.Texture;
  lightStreak: THREE.Texture;
  shinjukuOverheadSign: THREE.Texture;
  shinjukuDepartureBoard: THREE.Texture;
  kabukichoShopSign: THREE.Texture;
  lumineShopSign: THREE.Texture;
  romancecarBody: THREE.Texture;
  schoolCrest: THREE.Texture;
  kawaiiOverheadSign: THREE.Texture;
  kawaiiDepartureBoard: THREE.Texture;
  kawaiiCrepeSign: THREE.Texture;
  kawaiiPurikuraSign: THREE.Texture;
  kawaiiExpressBody: THREE.Texture;
  kawaiiPoster: THREE.Texture;
  samuraiOverheadSign: THREE.Texture;
  samuraiDepartureBoard: THREE.Texture;
  samuraiDojoSign: THREE.Texture;
  samuraiMatchaSign: THREE.Texture;
  samuraiTrainBody: THREE.Texture;
  samuraiPoster: THREE.Texture;
  osakaOverheadSign: THREE.Texture;
  osakaDepartureBoard: THREE.Texture;
  osakaTakoyakiSign: THREE.Texture;
  osakaIzakayaSign: THREE.Texture;
  osakaTrainBody: THREE.Texture;
  osakaPoster: THREE.Texture;
  sakeLabel: THREE.Texture;
  shibuyaOverheadSign: THREE.Texture;
  shibuyaDepartureBoard: THREE.Texture;
  yamanoteTrainBody: THREE.Texture;
  shibuyaCenterGaiSign: THREE.Texture;
  shibuya109Sign: THREE.Texture;
  shibuyaPoster: THREE.Texture;
  beerLabel: THREE.Texture;
  weedLabel: THREE.Texture;
  footballLeather: THREE.Texture;
  underwearDuckYellow: THREE.Texture;
  underwearMouseMint: THREE.Texture;
  underwearStarLavender: THREE.Texture;
  underwearBerryCoral: THREE.Texture;
  stage1CommuterBody: THREE.Texture;
  stage1CommuterNormal: THREE.Texture;
  stage1SunsetSky: THREE.Texture;
  stage1FloorTile: THREE.Texture;
  stage1FloorNormal: THREE.Texture;
  stage1FloorRoughness: THREE.Texture;
  stage1TowerFacade: THREE.Texture;
  stage1PosterTravel: THREE.Texture;
  stage1QueueDecal: THREE.Texture;
  stage2ShinjukuSky: THREE.Texture;
  stage3KyotoSky: THREE.Texture;
  stage4OsakaSky: THREE.Texture;
  stage5ShibuyaSky: THREE.Texture;
  shibuyaVideoBoardA: THREE.Texture;
  shibuyaVideoBoardB: THREE.Texture;
  osakaCanalNeonA: THREE.Texture;
  osakaCanalNeonB: THREE.Texture;
  stage1ComicBam: THREE.Texture;
  stage1ComicDon: THREE.Texture;
  stage1ComicChain: THREE.Texture;
  setAnisotropy: (anisotropy: number) => void;
  dispose: () => void;
}

export function createStationTextures(maxAnisotropy: number): StationTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Photorealistic 1024x1024 Polished Tokyo Granite Concourse Tiles + Normal + Roughness + AO
  const [floorCanvas, fctx] = makeCanvas(1024, 1024);
  const [floorHeightCanvas, fhctx] = makeCanvas(1024, 1024);
  const [floorRoughCanvas, frctx] = makeCanvas(1024, 1024);
  const [floorAoCanvas, faoctx] = makeCanvas(1024, 1024);

  fctx.fillStyle = '#121824';
  fctx.fillRect(0, 0, 1024, 1024);
  fhctx.fillStyle = '#202020';
  fhctx.fillRect(0, 0, 1024, 1024);
  frctx.fillStyle = '#e4e4e4';
  frctx.fillRect(0, 0, 1024, 1024);
  faoctx.fillStyle = '#4a4a4a';
  faoctx.fillRect(0, 0, 1024, 1024);

  const tile = 128;
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const x = tx * tile;
      const y = ty * tile;
      const seed = (tx * 37 + ty * 73) % 29;
      const checker = (tx + ty) % 2 === 0;
      const base = (checker ? 66 : 54) + (seed % 11) - 5;
      const warmTint = ((tx * 13 + ty * 19) % 7) - 3;
      const grad = fctx.createLinearGradient(x, y, x + tile, y + tile);
      grad.addColorStop(0, `rgb(${base + 8 + warmTint}, ${base + 10}, ${base + 18 - warmTint})`);
      grad.addColorStop(0.55, `rgb(${base + warmTint}, ${base + 3}, ${base + 10 - warmTint})`);
      grad.addColorStop(1, `rgb(${base - 8 + warmTint}, ${base - 6}, ${base + 2 - warmTint})`);
      fctx.fillStyle = grad;
      fctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);

      // Chamfered raised stone slab height + crisp glossy dark granite roughness
      fhctx.fillStyle = '#9a9a9a';
      fhctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      fhctx.fillStyle = '#e6e6e6';
      fhctx.fillRect(x + 6, y + 6, tile - 12, tile - 12);

      const rVal = (checker ? 24 : 36) + (seed % 12);
      frctx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      frctx.fillRect(x + 4, y + 4, tile - 8, tile - 8);

      // Clean bright center in AO map with soft beveled seam shadow near edges
      faoctx.fillStyle = '#cfcfcf';
      faoctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      faoctx.fillStyle = '#ffffff';
      faoctx.fillRect(x + 9, y + 9, tile - 18, tile - 18);

      // Granite mineral flecks & organic stone polish variation
      for (let i = 0; i < 48; i++) {
        const fx = x + 6 + ((i * 43 + x * 7 + ty * 13) % (tile - 14));
        const fy = y + 6 + ((i * 67 + y * 11 + tx * 17) % (tile - 14));
        const sz = (i % 3) + 1.4;
        fctx.fillStyle =
          i % 4 === 0
            ? 'rgba(148, 163, 184, 0.22)'
            : i % 3 === 0
              ? 'rgba(9, 13, 24, 0.36)'
              : 'rgba(100, 116, 139, 0.18)';
        fctx.fillRect(fx, fy, sz, sz);

        // Micro specular polish / wear patches
        frctx.fillStyle = i % 2 === 0 ? 'rgba(84,84,84,0.14)' : 'rgba(12,12,12,0.16)';
        frctx.fillRect(fx, fy, sz * 3.0, sz * 1.4);
      }

      // Subtle mineral vein
      fctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
      fctx.lineWidth = 1.3;
      fctx.beginPath();
      fctx.moveTo(x + 10, y + ((x * 3 + 28) % 90));
      fctx.bezierCurveTo(
        x + 48,
        y + 30,
        x + 84,
        y + 92,
        x + tile - 8,
        y + ((y * 5 + 70) % 105)
      );
      fctx.stroke();

      // Crisp chamfer edge catchlight along top/left tile edge
      fctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      fctx.lineWidth = 1.4;
      fctx.beginPath();
      fctx.moveTo(x + 4, y + tile - 4);
      fctx.lineTo(x + 4, y + 4);
      fctx.lineTo(x + tile - 4, y + 4);
      fctx.stroke();
    }
  }

  // Deep recessed obsidian-navy grout joints
  fctx.strokeStyle = '#0d121c';
  fctx.lineWidth = 5;
  fhctx.strokeStyle = '#181818';
  fhctx.lineWidth = 6;
  frctx.strokeStyle = '#ececec';
  frctx.lineWidth = 6;
  faoctx.strokeStyle = '#404040';
  faoctx.lineWidth = 6;
  for (let i = 0; i <= 1024; i += tile) {
    [fctx, fhctx, frctx, faoctx].forEach((c) => {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 1024);
      c.stroke();
      c.beginPath();
      c.moveTo(0, i);
      c.lineTo(1024, i);
      c.stroke();
    });
  }
  const floorTile = finalizeColorTexture(floorCanvas, aniso, 2, 2);
  const floorNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(floorHeightCanvas, 3.4),
    aniso,
    2,
    2
  );
  const floorRoughness = finalizeLinearTexture(floorRoughCanvas, aniso, 2, 2);
  const floorAO = finalizeLinearTexture(floorAoCanvas, aniso, 2, 2);

  // 1b. Woven Fabric Micro-Normal Map (for realistic clothing & suits)
  const [fabHCanvas, fabHCtx] = makeCanvas(128, 128);
  fabHCtx.fillStyle = '#808080';
  fabHCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      fabHCtx.fillStyle = alt ? '#a6a6a6' : '#5e5e5e';
      fabHCtx.fillRect(x, y, 2, 4);
      fabHCtx.fillStyle = alt ? '#686868' : '#9c9c9c';
      fabHCtx.fillRect(x + 2, y, 2, 4);
    }
  }
  const fabricNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(fabHCanvas, 1.35),
    aniso,
    4,
    4
  );

  // 1c. Brushed Stainless Steel Micro-Normal Map (for gates, pillars, Shinkansen)
  const [metHCanvas, metHCtx] = makeCanvas(128, 128);
  metHCtx.fillStyle = '#808080';
  metHCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const v = 112 + ((y * 37) % 34);
    metHCtx.fillStyle = `rgb(${v},${v},${v})`;
    metHCtx.fillRect(0, y, 128, 1);
  }
  const metalNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(metHCanvas, 0.9),
    aniso,
    2,
    2
  );

  // 1d. Soft Volumetric Light Shaft Gradient
  const [shaftC, shaftCtx] = makeCanvas(128, 256);
  const sGrad = shaftCtx.createLinearGradient(0, 0, 0, 256);
  sGrad.addColorStop(0, 'rgba(224, 242, 254, 0.42)');
  sGrad.addColorStop(0.35, 'rgba(224, 242, 254, 0.16)');
  sGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  shaftCtx.fillStyle = sGrad;
  shaftCtx.fillRect(0, 0, 128, 256);
  const hMask = shaftCtx.createLinearGradient(0, 0, 128, 0);
  hMask.addColorStop(0, 'rgba(0,0,0,1)');
  hMask.addColorStop(0.35, 'rgba(0,0,0,0)');
  hMask.addColorStop(0.65, 'rgba(0,0,0,0)');
  hMask.addColorStop(1, 'rgba(0,0,0,1)');
  shaftCtx.globalCompositeOperation = 'destination-out';
  shaftCtx.fillStyle = hMask;
  shaftCtx.fillRect(0, 0, 128, 256);
  shaftCtx.globalCompositeOperation = 'source-over';
  const lightShaft = finalizeColorTexture(shaftC, aniso);

  // 2. Yellow Tactile Paving (Tenji Blocks) + Matching Raised-Dot Normal Map
  const [tacCanvas, tctx] = makeCanvas(128, 256);
  const [tacHCanvas, thctx] = makeCanvas(128, 256);
  tctx.fillStyle = '#eab308';
  tctx.fillRect(0, 0, 128, 256);
  thctx.fillStyle = '#707070';
  thctx.fillRect(0, 0, 128, 256);
  tctx.strokeStyle = '#a16207';
  tctx.lineWidth = 4;
  tctx.strokeRect(2, 2, 124, 124);
  tctx.strokeRect(2, 130, 124, 124);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 18 + col * 30;
      const cy = 18 + row * 31;
      const dotGrad = tctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 8);
      dotGrad.addColorStop(0, '#fef08a');
      dotGrad.addColorStop(1, '#ca8a04');
      tctx.fillStyle = dotGrad;
      tctx.beginPath();
      tctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
      tctx.fill();

      const hGrad = thctx.createRadialGradient(cx, cy, 2, cx, cy, 8);
      hGrad.addColorStop(0, '#ffffff');
      hGrad.addColorStop(1, '#707070');
      thctx.fillStyle = hGrad;
      thctx.beginPath();
      thctx.arc(cx, cy, 8, 0, Math.PI * 2);
      thctx.fill();
    }
  }
  const tactileYellow = finalizeColorTexture(tacCanvas, aniso, 1, 24);
  const tactileNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(tacHCanvas, 3.0),
    aniso,
    1,
    24
  );

  // 3. JR Tokyo Station Backlit Lightbox Overhead Sign
  const [signCanvas, sctx] = makeCanvas(1024, 256);
  const signBg = sctx.createLinearGradient(0, 0, 0, 256);
  signBg.addColorStop(0, '#1e293b');
  signBg.addColorStop(0.5, '#0f172a');
  signBg.addColorStop(1, '#1e293b');
  sctx.fillStyle = signBg;
  sctx.fillRect(0, 0, 1024, 256);
  sctx.fillStyle = '#16a34a';
  sctx.fillRect(0, 0, 1024, 16);
  sctx.fillStyle = '#15803d';
  sctx.fillRect(28, 42, 104, 104);
  sctx.fillStyle = '#ffffff';
  sctx.font = '900 54px sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('JR', 80, 112);

  sctx.textAlign = 'left';
  sctx.fillStyle = '#f8fafc';
  sctx.font = '900 72px "Noto Sans JP", sans-serif';
  sctx.fillText('東京駅', 152, 118);
  sctx.fillStyle = '#94a3b8';
  sctx.font = '700 32px sans-serif';
  sctx.fillText('Tokyo Station', 156, 170);

  sctx.fillStyle = '#334155';
  sctx.fillRect(468, 34, 4, 188);
  sctx.fillStyle = '#f8fafc';
  sctx.font = '900 72px sans-serif';
  sctx.fillText('↑', 494, 132);
  sctx.font = '800 44px "Noto Sans JP", sans-serif';
  sctx.fillText('上りホーム', 558, 108);
  sctx.fillStyle = '#94a3b8';
  sctx.font = '700 28px sans-serif';
  sctx.fillText('Tracks 1–14', 560, 156);

  sctx.fillStyle = '#334155';
  sctx.fillRect(782, 34, 4, 188);
  sctx.fillStyle = '#2563eb';
  sctx.fillRect(804, 44, 72, 92);
  sctx.fillStyle = '#ffffff';
  sctx.beginPath();
  traceRoundRect(sctx, 816, 56, 48, 64, 14);
  sctx.fill();
  sctx.fillStyle = '#1e3a8a';
  sctx.fillRect(824, 72, 32, 18);
  sctx.fillStyle = '#ffffff';
  sctx.font = '800 34px "Noto Sans JP", sans-serif';
  sctx.fillText('新幹線', 888, 106);
  sctx.fillStyle = '#93c5fd';
  sctx.font = '700 22px sans-serif';
  sctx.fillText('Shinkansen', 888, 144);
  // Subtle glass reflection sheen across lightbox
  const glare = sctx.createLinearGradient(0, 0, 1024, 256);
  glare.addColorStop(0, 'rgba(255,255,255,0.08)');
  glare.addColorStop(0.45, 'rgba(255,255,255,0)');
  glare.addColorStop(1, 'rgba(255,255,255,0.05)');
  sctx.fillStyle = glare;
  sctx.fillRect(0, 0, 1024, 256);
  const jrOverheadSign = finalizeColorTexture(signCanvas, aniso);

  // 4. LED Departure Board with subtle LED matrix grid
  const [depCanvas, dctx] = makeCanvas(512, 256);
  dctx.fillStyle = '#05080f';
  dctx.fillRect(0, 0, 512, 256);
  dctx.strokeStyle = '#334155';
  dctx.lineWidth = 8;
  dctx.strokeRect(4, 4, 504, 248);
  dctx.fillStyle = '#1e293b';
  dctx.fillRect(12, 12, 488, 36);
  dctx.fillStyle = '#e2e8f0';
  dctx.font = '700 20px sans-serif';
  dctx.fillText('発車案内  DEPARTURES', 24, 37);

  const rows = [
    { line: '山手線', color: '#4ade80', dest: '渋谷・新宿', time: '08:42', note: '先発' },
    { line: '中央線', color: '#fb923c', dest: '新宿・立川', time: '08:44', note: '快速' },
    { line: '新幹線', color: '#38bdf8', dest: '新大阪・博多', time: '08:50', note: 'のぞみ' },
    { line: '京浜東北', color: '#60a5fa', dest: '品川・横浜', time: '08:53', note: '各駅' },
  ];
  rows.forEach((r, i) => {
    const y = 78 + i * 44;
    dctx.fillStyle = r.color;
    dctx.fillRect(20, y - 20, 14, 28);
    dctx.font = '700 24px "Noto Sans JP", sans-serif';
    dctx.fillText(r.line, 44, y + 2);
    dctx.fillStyle = '#facc15';
    dctx.fillText(r.dest, 168, y + 2);
    dctx.fillStyle = '#4ade80';
    dctx.fillText(r.time, 344, y + 2);
    dctx.fillStyle = '#f97316';
    dctx.fillText(r.note, 430, y + 2);
  });
  // Crisp LED scanlines
  dctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 256; y += 4) {
    dctx.fillRect(0, y, 512, 1);
  }
  const departureBoard = finalizeColorTexture(depCanvas, aniso);

  // 5. KIOSK Sign
  const [kioskCanvas, kctx] = makeCanvas(512, 128);
  const kGrad = kctx.createLinearGradient(0, 0, 512, 0);
  kGrad.addColorStop(0, '#14532d');
  kGrad.addColorStop(0.5, '#16a34a');
  kGrad.addColorStop(1, '#14532d');
  kctx.fillStyle = kGrad;
  kctx.fillRect(0, 0, 512, 128);
  kctx.fillStyle = '#ffffff';
  kctx.font = '900 72px sans-serif';
  kctx.textAlign = 'center';
  kctx.fillText('KIOSK', 256, 78);
  kctx.font = '700 24px "Noto Sans JP", sans-serif';
  kctx.fillStyle = '#dcfce7';
  kctx.fillText('キオスク ・ お弁当 ・ ドリンク', 256, 112);
  const kioskSign = finalizeColorTexture(kioskCanvas, aniso);

  // 6. Sakura "Tokyo" Illuminated Poster
  const [sakCanvas, skctx] = makeCanvas(256, 512);
  const skyGrad = skctx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#0284c7');
  skyGrad.addColorStop(0.55, '#bae6fd');
  skyGrad.addColorStop(1, '#fbcfe8');
  skctx.fillStyle = skyGrad;
  skctx.fillRect(0, 0, 256, 512);
  const blossomColors = ['#f472b6', '#f9a8d4', '#fbcfe8', '#db2777'];
  for (let i = 0; i < 65; i++) {
    skctx.fillStyle = blossomColors[i % blossomColors.length];
    const bx = 25 + ((i * 61) % 210);
    const by = 25 + ((i * 47) % 270);
    skctx.beginPath();
    skctx.arc(bx, by, 11 + (i % 14), 0, Math.PI * 2);
    skctx.fill();
  }
  skctx.fillStyle = '#ffffff';
  skctx.font = 'italic 900 66px sans-serif';
  skctx.textAlign = 'center';
  skctx.shadowColor = 'rgba(131, 24, 67, 0.75)';
  skctx.shadowBlur = 14;
  skctx.fillText('Tokyo', 128, 370);
  skctx.shadowBlur = 0;
  skctx.font = '700 22px "Noto Sans JP", sans-serif';
  skctx.fillStyle = '#0f172a';
  skctx.fillText('春・東京観光キャンペーン', 128, 420);
  const sakuraBillboard = finalizeColorTexture(sakCanvas, aniso);

  // 7. Photorealistic Japanese Vending Machines with shaded glass showcase & cans
  const makeVending = (primary: string, accent: string) => {
    const [vc, vctx] = makeCanvas(256, 512);
    const bodyGrad = vctx.createLinearGradient(0, 0, 256, 0);
    bodyGrad.addColorStop(0, '#070b14');
    bodyGrad.addColorStop(0.14, primary);
    bodyGrad.addColorStop(0.86, primary);
    bodyGrad.addColorStop(1, '#070b14');
    vctx.fillStyle = bodyGrad;
    vctx.fillRect(0, 0, 256, 512);

    const glassBg = vctx.createLinearGradient(0, 24, 0, 254);
    glassBg.addColorStop(0, '#fffbeb');
    glassBg.addColorStop(0.45, '#e2e8f0');
    glassBg.addColorStop(1, '#475569');
    vctx.fillStyle = glassBg;
    vctx.fillRect(20, 24, 216, 230);
    vctx.strokeStyle = '#0f172a';
    vctx.lineWidth = 5;
    vctx.strokeRect(20, 24, 216, 230);

    const drinkColors = ['#ef4444', '#2563eb', '#16a34a', '#d97706', '#0891b2', '#7c3aed'];
    for (let r = 0; r < 3; r++) {
      vctx.fillStyle = '#1e293b';
      vctx.fillRect(26, 86 + r * 70, 204, 8);
      for (let c = 0; c < 6; c++) {
        const cx = 32 + c * 33;
        const cy = 38 + r * 70;
        const cGrad = vctx.createLinearGradient(cx, 0, cx + 22, 0);
        const col = drinkColors[(r * 6 + c) % drinkColors.length];
        cGrad.addColorStop(0, col);
        cGrad.addColorStop(0.45, '#ffffff');
        cGrad.addColorStop(0.6, col);
        cGrad.addColorStop(1, '#0f172a');
        vctx.fillStyle = cGrad;
        vctx.fillRect(cx, cy, 22, 42);
      }
    }
    // Diagonal glass reflection
    vctx.fillStyle = 'rgba(255,255,255,0.22)';
    vctx.beginPath();
    vctx.moveTo(20, 24);
    vctx.lineTo(135, 24);
    vctx.lineTo(45, 254);
    vctx.lineTo(20, 254);
    vctx.closePath();
    vctx.fill();

    vctx.fillStyle = accent;
    vctx.fillRect(20, 270, 216, 62);
    vctx.fillStyle = '#050811';
    vctx.fillRect(28, 370, 200, 95);
    vctx.fillStyle = '#ffffff';
    vctx.font = '900 22px "Noto Sans JP", sans-serif';
    vctx.textAlign = 'center';
    vctx.fillText('つめたい・あたたかい', 128, 308);
    return finalizeColorTexture(vc, aniso);
  };
  const vendingBlue = makeVending('#172554', '#0284c7');
  const vendingRed = makeVending('#991b1b', '#c2410c');

  // 8. Stage 1 Main Character Streetwear Pullover / Tee (Black Fabric + Grey Pigeon Emblem)
  const paintBlackFleeceBase = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#090b0f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 650; i++) {
      const gx = (i * 73) % w;
      const gy = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  };

  const paintGreyPigeon = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Subtle charcoal drop-halo so grey feathers separate cleanly from black fabric
    ctx.fillStyle = 'rgba(226, 232, 240, 0.08)';
    ctx.beginPath();
    ctx.arc(0, 2, 54, 0, Math.PI * 2);
    ctx.fill();

    // Legs & feet
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 24);
    ctx.lineTo(-10, 44);
    ctx.lineTo(-19, 46);
    ctx.moveTo(-10, 44);
    ctx.lineTo(-3, 47);
    ctx.moveTo(8, 24);
    ctx.lineTo(10, 44);
    ctx.lineTo(2, 47);
    ctx.moveTo(10, 44);
    ctx.lineTo(18, 46);
    ctx.stroke();

    // Tail feathers projecting back-right
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(50, 34);
    ctx.lineTo(42, 41);
    ctx.lineTo(8, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(22, 18);
    ctx.lineTo(52, 29);
    ctx.lineTo(48, 35);
    ctx.lineTo(18, 22);
    ctx.closePath();
    ctx.fill();

    // Plump pigeon torso (mid grey)
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.bezierCurveTo(-34, 10, -24, 30, 0, 30);
    ctx.bezierCurveTo(22, 30, 32, 16, 28, -2);
    ctx.bezierCurveTo(22, -16, -8, -22, -26, -6);
    ctx.closePath();
    ctx.fill();

    // Soft light-grey breast highlight
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(-14, 6, 12, 16, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Neck & head
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.quadraticCurveTo(-26, -28, -17, -40);
    ctx.arc(-11, -39, 11, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(2, -32, 2, -10);
    ctx.closePath();
    ctx.fill();

    // Classic pigeon neck sheen collar band (subtle pale pewter)
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(-11, -22, 10, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.ellipse(-11, -17, 11, 3.5, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Folded wing silhouette + classic twin dark-grey wing bars
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.bezierCurveTo(14, -12, 34, 4, 34, 24);
    ctx.bezierCurveTo(18, 28, -2, 22, -10, 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(4, 2);
    ctx.quadraticCurveTo(17, 8, 24, 19);
    ctx.moveTo(11, -2);
    ctx.quadraticCurveTo(23, 5, 30, 17);
    ctx.stroke();

    // Upper wing light-grey highlight edge
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.quadraticCurveTo(10, -7, 22, 3);
    ctx.stroke();

    // Beak & cere
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(-20, -40, 3.6, 2.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(-21, -41);
    ctx.lineTo(-34, -37);
    ctx.lineTo(-21, -35);
    ctx.closePath();
    ctx.fill();

    // Crisp arcade eye
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-14.5, -41, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-15.2, -41, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Fallback procedural back-panel texture (standard CanvasTexture flipY = true)
  const [sc, shctx] = makeCanvas(256, 256);
  paintBlackFleeceBase(shctx, 256, 256);
  paintGreyPigeon(shctx, 128, 128, 1.72);
  const pigeonShirt = finalizeColorTexture(sc, aniso);

  // 8b. GLB Stage1_Jacket texture (512x512, flipY = false: back torso is u=[0.36..0.64], v=[0.32..0.72])
  const [jGlbCanvas, jGlbCtx] = makeCanvas(512, 512);
  paintBlackFleeceBase(jGlbCtx, 512, 512);
  paintGreyPigeon(jGlbCtx, 256, 262, 1.32);
  const stage1PigeonJacketGltf = finalizeColorTexture(jGlbCanvas, aniso);
  stage1PigeonJacketGltf.flipY = false;
  stage1PigeonJacketGltf.needsUpdate = true;

  // 8c. GLB Stage1_Cap texture (512x512, flipY = false: white twill cap + green pyramid)
  // On back crown (u ~ 0.75, v in [0.333..0.667]) and front crown (u ~ 0.25, v in [0.083..0.500]),
  // increasing v moves UPWARD in 3D, so larger y_px is UP on the crown!
  const [capGlbCanvas, capGlbCtx] = makeCanvas(512, 512);
  capGlbCtx.fillStyle = '#f4f6f9';
  capGlbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) {
    const cx = (i * 67) % 512;
    const cy = (i * 113) % 512;
    capGlbCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(203,213,225,0.22)';
    capGlbCtx.fillRect(cx, cy, 2, 2);
  }
  // Subtle cap crown 6-panel stitch seams in soft slate-white
  capGlbCtx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  capGlbCtx.lineWidth = 2;
  for (const su of [0.167, 0.333, 0.5, 0.667, 0.833]) {
    capGlbCtx.beginPath();
    capGlbCtx.moveTo(su * 512, 0);
    capGlbCtx.lineTo(su * 512, 512);
    capGlbCtx.stroke();
  }
  const paintGreenPyramidFlipYFalse = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    apexY: number,
    halfW: number
  ) => {
    // Dark forest outline backing so green pyramid edges stay crisp against white cotton
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.moveTo(cx, apexY + 4);
    ctx.lineTo(cx - halfW - 4, baseY - 3);
    ctx.lineTo(cx + halfW + 4, baseY - 3);
    ctx.closePath();
    ctx.fill();

    // Left face (bright emerald green)
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    ctx.lineTo(cx - halfW, baseY);
    ctx.lineTo(cx, baseY - 6);
    ctx.closePath();
    ctx.fill();

    // Right face (deep shaded emerald green)
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    ctx.lineTo(cx, baseY - 6);
    ctx.lineTo(cx + halfW, baseY);
    ctx.closePath();
    ctx.fill();

    // Crisp center ridge highlight
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, apexY + 2);
    ctx.lineTo(cx, baseY - 6);
    ctx.stroke();
  };
  // Back crown (-Z, facing chase camera): u = 0.75 (x=384), base y_px = 192 (v=0.375), apex y_px = 318 (v=0.621)
  paintGreenPyramidFlipYFalse(capGlbCtx, 384, 192, 318, 42);
  // Front crown (+Z): u = 0.25 (x=128), base y_px = 96 (v=0.188), apex y_px = 216 (v=0.422)
  paintGreenPyramidFlipYFalse(capGlbCtx, 128, 96, 216, 40);

  const stage1WhitePyramidCapGltf = finalizeColorTexture(capGlbCanvas, aniso);
  stage1WhitePyramidCapGltf.flipY = false;
  stage1WhitePyramidCapGltf.needsUpdate = true;

  // 9. Camo shorts texture
  const [cc, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#656145';
  cctx.fillRect(0, 0, 128, 128);
  const camoPalette = ['#3f3d28', '#8a8360', '#2b2f1c', '#736547'];
  for (let i = 0; i < 28; i++) {
    cctx.fillStyle = camoPalette[i % camoPalette.length];
    cctx.beginPath();
    cctx.ellipse(
      (i * 37) % 128,
      (i * 53) % 128,
      14 + (i % 12),
      9 + (i % 8),
      i * 0.4,
      0,
      Math.PI * 2
    );
    cctx.fill();
  }
  const camoShorts = finalizeColorTexture(cc, aniso, 2, 2);

  // 10. Station Clock Face (08:42 rush hour hands + crisp tick marks)
  const [clkC, clkCtx] = makeCanvas(256, 256);
  const clkDial = clkCtx.createRadialGradient(128, 128, 20, 128, 128, 122);
  clkDial.addColorStop(0, '#f1f5f9');
  clkDial.addColorStop(0.84, '#e2e8f0');
  clkDial.addColorStop(1, '#94a3b8');
  clkCtx.fillStyle = clkDial;
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 120, 0, Math.PI * 2);
  clkCtx.fill();
  clkCtx.strokeStyle = '#0f172a';
  clkCtx.lineWidth = 10;
  clkCtx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    clkCtx.strokeStyle = isHour ? '#0f172a' : '#64748b';
    clkCtx.lineWidth = i % 15 === 0 ? 6 : isHour ? 4 : 1.5;
    clkCtx.beginPath();
    clkCtx.moveTo(128 + Math.cos(a) * (isHour ? 86 : 98), 128 + Math.sin(a) * (isHour ? 86 : 98));
    clkCtx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    clkCtx.stroke();
  }
  // Hour hand (~8:42) & Minute hand + crisp red second sweep
  clkCtx.lineCap = 'round';
  clkCtx.strokeStyle = '#0f172a';
  clkCtx.lineWidth = 7;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128 + Math.cos(2.42) * 58, 128 + Math.sin(2.42) * 58);
  clkCtx.stroke();
  clkCtx.lineWidth = 4.5;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128 + Math.cos(2.74) * 86, 128 + Math.sin(2.74) * 86);
  clkCtx.stroke();
  clkCtx.strokeStyle = '#dc2626';
  clkCtx.lineWidth = 2.5;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128 + Math.cos(-0.4) * 92, 128 + Math.sin(-0.4) * 92);
  clkCtx.stroke();
  clkCtx.fillStyle = '#0f172a';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 7, 0, Math.PI * 2);
  clkCtx.fill();
  const clockFace = finalizeColorTexture(clkC, aniso);

  // 11. Contact shadow
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const rad = shadCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  rad.addColorStop(0, 'rgba(9, 13, 24, 0.65)');
  rad.addColorStop(0.58, 'rgba(9, 13, 24, 0.28)');
  rad.addColorStop(1, 'rgba(9, 13, 24, 0)');
  shadCtx.fillStyle = rad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeColorTexture(shadC, aniso);

  // 12. Impact Starburst
  const [starC, starCtx] = makeCanvas(256, 256);
  starCtx.translate(128, 128);
  starCtx.fillStyle = '#fde047';
  starCtx.strokeStyle = '#ea580c';
  starCtx.lineWidth = 8;
  starCtx.beginPath();
  const spikes = 14;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 116 : 52;
    const angle = (i * Math.PI) / spikes;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) starCtx.moveTo(x, y);
    else starCtx.lineTo(x, y);
  }
  starCtx.closePath();
  starCtx.fill();
  starCtx.stroke();
  const starburst = finalizeColorTexture(starC, aniso);

  // 13. Pillar Ad Poster
  const [adC, adCtx] = makeCanvas(256, 384);
  const adGrad = adCtx.createLinearGradient(0, 0, 0, 384);
  adGrad.addColorStop(0, '#0284c7');
  adGrad.addColorStop(1, '#0f172a');
  adCtx.fillStyle = adGrad;
  adCtx.fillRect(0, 0, 256, 384);
  adCtx.fillStyle = '#facc15';
  adCtx.fillRect(16, 16, 224, 90);
  adCtx.fillStyle = '#0f172a';
  adCtx.font = '900 32px "Noto Sans JP", sans-serif';
  adCtx.textAlign = 'center';
  adCtx.fillText('東京メトロ', 128, 68);
  adCtx.fillStyle = '#ffffff';
  adCtx.font = '800 30px "Noto Sans JP", sans-serif';
  adCtx.fillText('マナーを守ろう', 128, 196);
  adCtx.fillStyle = '#fde047';
  adCtx.font = '700 22px sans-serif';
  adCtx.fillText('WATCH YOUR', 128, 260);
  adCtx.fillText('SHOULDERS!', 128, 290);
  const adPosterTrain = finalizeColorTexture(adC, aniso);

  // 14. Photorealistic Shinkansen N700S Hull Paneling & Windows
  const [shkC, shkCtx] = makeCanvas(512, 128);
  const hullGrad = shkCtx.createLinearGradient(0, 0, 0, 128);
  hullGrad.addColorStop(0, '#e2e8f0');
  hullGrad.addColorStop(0.25, '#ffffff');
  hullGrad.addColorStop(0.85, '#e2e8f0');
  hullGrad.addColorStop(1, '#94a3b8');
  shkCtx.fillStyle = hullGrad;
  shkCtx.fillRect(0, 0, 512, 128);
  shkCtx.fillStyle = '#1e40af';
  shkCtx.fillRect(0, 74, 512, 20);
  shkCtx.fillRect(0, 100, 512, 7);
  // Dark tinted aerodynamic passenger windows with warm interior light bounce
  for (let i = 0; i < 12; i++) {
    const wx = 20 + i * 40;
    const wGrad = shkCtx.createLinearGradient(wx, 26, wx, 58);
    wGrad.addColorStop(0, '#090d16');
    wGrad.addColorStop(0.6, '#1e293b');
    wGrad.addColorStop(1, '#475569');
    shkCtx.fillStyle = wGrad;
    shkCtx.beginPath();
    traceRoundRect(shkCtx, wx, 26, 28, 32, 7);
    shkCtx.fill();
    shkCtx.strokeStyle = '#64748b';
    shkCtx.lineWidth = 1.5;
    shkCtx.stroke();
  }
  const shinkansenBody = finalizeColorTexture(shkC, aniso, 2, 1);

  // 15. Underground Shopping Signs (Ramen & Bento)
  const makeShopSign = (bg1: string, bg2: string, accent: string, jp: string, en: string) => {
    const [c, cx] = makeCanvas(512, 160);
    const g = cx.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, bg1);
    g.addColorStop(1, bg2);
    cx.fillStyle = g;
    cx.fillRect(0, 0, 512, 160);
    cx.strokeStyle = accent;
    cx.lineWidth = 8;
    cx.strokeRect(8, 8, 496, 144);
    cx.fillStyle = '#f8fafc';
    cx.font = '900 54px "Noto Sans JP", sans-serif';
    cx.textAlign = 'center';
    cx.fillText(jp, 256, 78);
    cx.fillStyle = accent;
    cx.font = '800 28px sans-serif';
    cx.fillText(en, 256, 128);
    return finalizeColorTexture(c, aniso);
  };
  const ramenShopSign = makeShopSign('#450a0a', '#7f1d1d', '#fde047', '東京らーめん横丁', 'TOKYO RAMEN ALLEY');
  const bentoShopSign = makeShopSign('#0f172a', '#1e293b', '#38bdf8', '駅弁・お土産', 'EKIBEN & SOUVENIRS');

  // 16. Scrolling Escalator Chevron Strip Texture
  const [escC, escCtx] = makeCanvas(128, 256);
  escCtx.fillStyle = '#0c4a6e';
  escCtx.fillRect(0, 0, 128, 256);
  escCtx.fillStyle = '#38bdf8';
  for (let y = 16; y < 256; y += 64) {
    escCtx.beginPath();
    escCtx.moveTo(16, y + 32);
    escCtx.lineTo(64, y);
    escCtx.lineTo(112, y + 32);
    escCtx.lineTo(92, y + 40);
    escCtx.lineTo(64, y + 18);
    escCtx.lineTo(36, y + 40);
    escCtx.closePath();
    escCtx.fill();
  }
  const escalatorChevron = finalizeColorTexture(escC, aniso, 1, 5);

  // 17. Motion-Blurred Express Train Side
  const [btC, btCtx] = makeCanvas(512, 128);
  btCtx.fillStyle = '#cbd5e1';
  btCtx.fillRect(0, 0, 512, 128);
  btCtx.fillStyle = '#1e293b';
  btCtx.fillRect(0, 0, 512, 14);
  btCtx.fillRect(0, 108, 512, 20);
  const stripeGrad = btCtx.createLinearGradient(0, 0, 512, 0);
  stripeGrad.addColorStop(0, '#16a34a');
  stripeGrad.addColorStop(0.5, '#4ade80');
  stripeGrad.addColorStop(1, '#16a34a');
  btCtx.fillStyle = stripeGrad;
  btCtx.fillRect(0, 84, 512, 16);
  for (let i = 0; i < 6; i++) {
    const wx = 12 + i * 84;
    const winGrad = btCtx.createLinearGradient(wx - 18, 0, wx + 86, 0);
    winGrad.addColorStop(0, 'rgba(254, 249, 195, 0)');
    winGrad.addColorStop(0.2, 'rgba(254, 240, 138, 0.88)');
    winGrad.addColorStop(0.5, '#fffbeb');
    winGrad.addColorStop(0.8, 'rgba(186, 230, 253, 0.88)');
    winGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    btCtx.fillStyle = winGrad;
    btCtx.fillRect(wx - 12, 26, 92, 46);
  }
  const blurredTrainSide = finalizeColorTexture(btC, aniso, 2, 1);

  // 18. Additive Blurred Train Light Streak
  const [lsC, lsCtx] = makeCanvas(256, 64);
  const lsH = lsCtx.createLinearGradient(0, 0, 256, 0);
  lsH.addColorStop(0, 'rgba(255,255,255,0)');
  lsH.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  lsH.addColorStop(0.5, 'rgba(255,255,255,1)');
  lsH.addColorStop(0.75, 'rgba(255,255,255,0.65)');
  lsH.addColorStop(1, 'rgba(255,255,255,0)');
  lsCtx.fillStyle = lsH;
  lsCtx.fillRect(0, 16, 256, 32);
  const lsV = lsCtx.createLinearGradient(0, 0, 0, 64);
  lsV.addColorStop(0, 'rgba(0,0,0,1)');
  lsV.addColorStop(0.32, 'rgba(0,0,0,0)');
  lsV.addColorStop(0.68, 'rgba(0,0,0,0)');
  lsV.addColorStop(1, 'rgba(0,0,0,1)');
  lsCtx.globalCompositeOperation = 'destination-out';
  lsCtx.fillStyle = lsV;
  lsCtx.fillRect(0, 0, 256, 64);
  lsCtx.globalCompositeOperation = 'source-over';
  const lightStreak = finalizeColorTexture(lsC, aniso);

  // 19. Shinjuku Station Backlit Overhead Sign (Level 2)
  const [sjSignC, sjSctx] = makeCanvas(1024, 256);
  const sjBg = sjSctx.createLinearGradient(0, 0, 0, 256);
  sjBg.addColorStop(0, '#1e1b4b');
  sjBg.addColorStop(0.5, '#090d1f');
  sjBg.addColorStop(1, '#31103a');
  sjSctx.fillStyle = sjBg;
  sjSctx.fillRect(0, 0, 1024, 256);
  sjSctx.fillStyle = '#e11d48';
  sjSctx.fillRect(0, 0, 1024, 16);
  sjSctx.fillStyle = '#be123c';
  sjSctx.fillRect(28, 42, 104, 104);
  sjSctx.fillStyle = '#ffffff';
  sjSctx.font = '900 44px sans-serif';
  sjSctx.textAlign = 'center';
  sjSctx.fillText('SJ', 80, 108);

  sjSctx.textAlign = 'left';
  sjSctx.fillStyle = '#f8fafc';
  sjSctx.font = '900 70px "Noto Sans JP", sans-serif';
  sjSctx.fillText('新宿駅', 152, 118);
  sjSctx.fillStyle = '#fda4af';
  sjSctx.font = '700 30px sans-serif';
  sjSctx.fillText('Shinjuku Terminal', 156, 170);

  sjSctx.fillStyle = '#334155';
  sjSctx.fillRect(468, 34, 4, 188);
  sjSctx.fillStyle = '#f8fafc';
  sjSctx.font = '900 70px sans-serif';
  sjSctx.fillText('↑', 494, 132);
  sjSctx.font = '800 42px "Noto Sans JP", sans-serif';
  sjSctx.fillText('特急ホーム', 558, 108);
  sjSctx.fillStyle = '#cbd5e1';
  sjSctx.font = '700 28px sans-serif';
  sjSctx.fillText('Tracks 1–16', 560, 156);

  sjSctx.fillStyle = '#334155';
  sjSctx.fillRect(782, 34, 4, 188);
  sjSctx.fillStyle = '#e11d48';
  sjSctx.fillRect(804, 44, 72, 92);
  sjSctx.fillStyle = '#fef08a';
  sjSctx.beginPath();
  traceRoundRect(sjSctx, 816, 56, 48, 64, 14);
  sjSctx.fill();
  sjSctx.fillStyle = '#881337';
  sjSctx.fillRect(824, 72, 32, 18);
  sjSctx.fillStyle = '#ffffff';
  sjSctx.font = '800 32px "Noto Sans JP", sans-serif';
  sjSctx.fillText('7番線', 888, 106);
  sjSctx.fillStyle = '#fda4af';
  sjSctx.font = '700 22px sans-serif';
  sjSctx.fillText('Limited Exp', 888, 144);
  const shinjukuOverheadSign = finalizeColorTexture(sjSignC, aniso);

  // 20. Shinjuku Night Express LED Departure Board (Level 2)
  const [sjDepC, sjDctx] = makeCanvas(512, 256);
  sjDctx.fillStyle = '#050612';
  sjDctx.fillRect(0, 0, 512, 256);
  sjDctx.strokeStyle = '#be123c';
  sjDctx.lineWidth = 8;
  sjDctx.strokeRect(4, 4, 504, 248);
  sjDctx.fillStyle = '#1e1b4b';
  sjDctx.fillRect(12, 12, 488, 36);
  sjDctx.fillStyle = '#f8fafc';
  sjDctx.font = '700 20px sans-serif';
  sjDctx.fillText('新宿発車案内  SHINJUKU NIGHT', 24, 37);

  const sjRows = [
    { line: 'ロマンス', color: '#f43f5e', dest: '箱根湯本', time: '21:15', note: '7番線' },
    { line: '山手線', color: '#4ade80', dest: '池袋・上野', time: '21:16', note: '外回り' },
    { line: '中央特快', color: '#fb923c', dest: '立川・高尾', time: '21:18', note: '特快' },
    { line: '湘南新宿', color: '#38bdf8', dest: '横浜・大船', time: '21:22', note: '快速' },
  ];
  sjRows.forEach((r, i) => {
    const y = 78 + i * 44;
    sjDctx.fillStyle = r.color;
    sjDctx.fillRect(20, y - 20, 14, 28);
    sjDctx.font = '700 23px "Noto Sans JP", sans-serif';
    sjDctx.fillText(r.line, 42, y + 2);
    sjDctx.fillStyle = '#fde047';
    sjDctx.fillText(r.dest, 168, y + 2);
    sjDctx.fillStyle = '#f43f5e';
    sjDctx.fillText(r.time, 344, y + 2);
    sjDctx.fillStyle = '#38bdf8';
    sjDctx.fillText(r.note, 426, y + 2);
  });
  sjDctx.fillStyle = 'rgba(0,0,0,0.24)';
  for (let y = 0; y < 256; y += 4) {
    sjDctx.fillRect(0, y, 512, 1);
  }
  const shinjukuDepartureBoard = finalizeColorTexture(sjDepC, aniso);

  // 21. Shinjuku Shopping Signs (Kabukicho Neon Arcade & Lumine Mall)
  const kabukichoShopSign = makeShopSign('#3b0764', '#831843', '#f472b6', '新宿・歌舞伎町横丁', 'KABUKICHO NEON');
  const lumineShopSign = makeShopSign('#0f172a', '#1e1b4b', '#38bdf8', 'ルミネ新宿・駅ナカ', 'LUMINE SHINJUKU');

  // 22. Crimson & Gold Limited Express ("Romancecar") Hull for Platform 7
  const [romC, romCtx] = makeCanvas(512, 128);
  const romGrad = romCtx.createLinearGradient(0, 0, 0, 128);
  romGrad.addColorStop(0, '#be123c');
  romGrad.addColorStop(0.28, '#e11d48');
  romGrad.addColorStop(0.76, '#9f1239');
  romGrad.addColorStop(1, '#4c0519');
  romCtx.fillStyle = romGrad;
  romCtx.fillRect(0, 0, 512, 128);
  romCtx.fillStyle = '#f8fafc';
  romCtx.fillRect(0, 74, 512, 16);
  romCtx.fillStyle = '#facc15';
  romCtx.fillRect(0, 93, 512, 6);
  for (let i = 0; i < 10; i++) {
    const wx = 18 + i * 48;
    const wGrad = romCtx.createLinearGradient(wx, 22, wx, 60);
    wGrad.addColorStop(0, '#090d16');
    wGrad.addColorStop(0.7, '#1e293b');
    wGrad.addColorStop(1, '#fbbf24');
    romCtx.fillStyle = wGrad;
    romCtx.beginPath();
    traceRoundRect(romCtx, wx, 22, 36, 38, 6);
    romCtx.fill();
    romCtx.strokeStyle = '#fda4af';
    romCtx.lineWidth = 1.5;
    romCtx.stroke();
  }
  const romancecarBody = finalizeColorTexture(romC, aniso, 2, 1);

  // 23. School Kid Varsity Backpack Patch & Crest
  const [scC, scCtx] = makeCanvas(256, 256);
  scCtx.fillStyle = '#1e293b';
  scCtx.fillRect(0, 0, 256, 256);
  scCtx.fillStyle = '#0f172a';
  scCtx.fillRect(0, 0, 256, 48);
  scCtx.fillStyle = '#facc15';
  scCtx.fillRect(0, 178, 256, 26); // High-vis reflector stripe
  scCtx.fillStyle = '#e11d48';
  scCtx.beginPath();
  scCtx.moveTo(128, 56);
  scCtx.lineTo(176, 80);
  scCtx.lineTo(164, 146);
  scCtx.lineTo(128, 166);
  scCtx.lineTo(92, 146);
  scCtx.lineTo(80, 80);
  scCtx.closePath();
  scCtx.fill();
  scCtx.strokeStyle = '#facc15';
  scCtx.lineWidth = 5;
  scCtx.stroke();
  scCtx.fillStyle = '#ffffff';
  scCtx.font = '900 32px "Noto Sans JP", sans-serif';
  scCtx.textAlign = 'center';
  scCtx.fillText('新', 128, 122);
  scCtx.fillStyle = '#0f172a';
  scCtx.font = '900 18px sans-serif';
  scCtx.fillText('SHINJUKU HIGH', 128, 197);
  const schoolCrest = finalizeColorTexture(scC, aniso);

  // 24. Kawaii Harajuku-Shinjuku Overhead Sign (Stage 2)
  const [kwSignC, kwSctx] = makeCanvas(1024, 256);
  const kwBg = kwSctx.createLinearGradient(0, 0, 1024, 256);
  kwBg.addColorStop(0, '#fbcfe8');
  kwBg.addColorStop(0.5, '#fdf2f8');
  kwBg.addColorStop(1, '#e9d5ff');
  kwSctx.fillStyle = kwBg;
  kwSctx.fillRect(0, 0, 1024, 256);
  kwSctx.fillStyle = '#ec4899';
  kwSctx.fillRect(0, 0, 1024, 20);
  kwSctx.fillRect(0, 236, 1024, 20);
  // Cute heart badge
  kwSctx.fillStyle = '#f43f5e';
  kwSctx.beginPath();
  traceRoundRect(kwSctx, 28, 44, 112, 112, 28);
  kwSctx.fill();
  kwSctx.fillStyle = '#ffffff';
  kwSctx.font = '900 54px sans-serif';
  kwSctx.textAlign = 'center';
  kwSctx.fillText('♡', 84, 116);

  kwSctx.textAlign = 'left';
  kwSctx.fillStyle = '#be185d';
  kwSctx.font = '900 66px "Noto Sans JP", sans-serif';
  kwSctx.fillText('原宿カワイイ駅', 160, 118);
  kwSctx.fillStyle = '#9333ea';
  kwSctx.font = '800 30px sans-serif';
  kwSctx.fillText('Harajuku · Kawaii Express ★', 164, 168);

  kwSctx.fillStyle = '#f472b6';
  kwSctx.fillRect(670, 38, 4, 180);
  kwSctx.fillStyle = '#db2777';
  kwSctx.font = '900 56px sans-serif';
  kwSctx.fillText('↑', 694, 128);
  kwSctx.font = '800 38px "Noto Sans JP", sans-serif';
  kwSctx.fillText('7番線ホーム', 748, 106);
  kwSctx.fillStyle = '#a855f7';
  kwSctx.font = '800 26px sans-serif';
  kwSctx.fillText('Kawaii Plat 7 ♪', 750, 154);
  const kawaiiOverheadSign = finalizeColorTexture(kwSignC, aniso);

  // 25. Kawaii Pastel Departure Board (Stage 2)
  const [kwDepC, kwDctx] = makeCanvas(512, 256);
  kwDctx.fillStyle = '#3b0764';
  kwDctx.fillRect(0, 0, 512, 256);
  kwDctx.strokeStyle = '#f472b6';
  kwDctx.lineWidth = 10;
  kwDctx.strokeRect(5, 5, 502, 246);
  kwDctx.fillStyle = '#db2777';
  kwDctx.fillRect(14, 14, 484, 38);
  kwDctx.fillStyle = '#ffffff';
  kwDctx.font = '800 21px sans-serif';
  kwDctx.fillText('♡ KAWAII EXPRESS DEPARTURES ♡', 28, 40);
  const kwRows = [
    { line: 'リボン特急', color: '#f472b6', dest: '原宿・竹下', time: '21:15', note: '7番線' },
    { line: 'サクラ急行', color: '#fda4af', dest: '渋谷・表参道', time: '21:17', note: 'カワイイ' },
    { line: 'マカロン線', color: '#5eead4', dest: '新宿・ミント', time: '21:20', note: '快速♪' },
    { line: 'ゆめかわ線', color: '#c084fc', dest: '夢の国ホーム', time: '21:24', note: '各駅' },
  ];
  kwRows.forEach((r, i) => {
    const y = 82 + i * 42;
    kwDctx.fillStyle = r.color;
    kwDctx.fillRect(20, y - 20, 14, 26);
    kwDctx.font = '700 22px "Noto Sans JP", sans-serif';
    kwDctx.fillText(r.line, 42, y + 2);
    kwDctx.fillStyle = '#fef08a';
    kwDctx.fillText(r.dest, 178, y + 2);
    kwDctx.fillStyle = '#fbcfe8';
    kwDctx.fillText(r.time, 344, y + 2);
    kwDctx.fillStyle = '#5eead4';
    kwDctx.fillText(r.note, 424, y + 2);
  });
  const kawaiiDepartureBoard = finalizeColorTexture(kwDepC, aniso);

  // 26. Kawaii Crepe & Purikura Shop Signs + Kawaii Poster + Pastel Express Train
  const kawaiiCrepeSign = makeShopSign('#9d174d', '#db2777', '#fef08a', '♡ いちごクレープ天国', 'HARAJUKU CREPE CAFE ♪');
  const kawaiiPurikuraSign = makeShopSign('#581c87', '#9333ea', '#f9a8d4', '★ プリクラ・ぬいぐるみ', 'KAWAII PURIKURA & PLUSH');

  const [kwTrC, kwTrCtx] = makeCanvas(512, 128);
  const kwTrGrad = kwTrCtx.createLinearGradient(0, 0, 0, 128);
  kwTrGrad.addColorStop(0, '#fbcfe8');
  kwTrGrad.addColorStop(0.35, '#fdf2f8');
  kwTrGrad.addColorStop(0.75, '#f9a8d4');
  kwTrGrad.addColorStop(1, '#ec4899');
  kwTrCtx.fillStyle = kwTrGrad;
  kwTrCtx.fillRect(0, 0, 512, 128);
  kwTrCtx.fillStyle = '#a855f7';
  kwTrCtx.fillRect(0, 74, 512, 15);
  kwTrCtx.fillStyle = '#5eead4';
  kwTrCtx.fillRect(0, 92, 512, 7);
  for (let i = 0; i < 10; i++) {
    const wx = 18 + i * 48;
    kwTrCtx.fillStyle = '#3b0764';
    kwTrCtx.beginPath();
    traceRoundRect(kwTrCtx, wx, 22, 36, 38, 10);
    kwTrCtx.fill();
    kwTrCtx.strokeStyle = '#f472b6';
    kwTrCtx.lineWidth = 2;
    kwTrCtx.stroke();
  }
  const kawaiiExpressBody = finalizeColorTexture(kwTrC, aniso, 2, 1);

  const [kwPosC, kwPosCtx] = makeCanvas(256, 384);
  const kwPosG = kwPosCtx.createLinearGradient(0, 0, 0, 384);
  kwPosG.addColorStop(0, '#fbcfe8');
  kwPosG.addColorStop(0.5, '#f5d0fe');
  kwPosG.addColorStop(1, '#bae6fd');
  kwPosCtx.fillStyle = kwPosG;
  kwPosCtx.fillRect(0, 0, 256, 384);
  kwPosCtx.fillStyle = '#ec4899';
  kwPosCtx.beginPath();
  traceRoundRect(kwPosCtx, 18, 22, 220, 92, 22);
  kwPosCtx.fill();
  kwPosCtx.fillStyle = '#ffffff';
  kwPosCtx.font = '900 32px "Noto Sans JP", sans-serif';
  kwPosCtx.textAlign = 'center';
  kwPosCtx.fillText('♡ カワイイ ♡', 128, 78);
  kwPosCtx.fillStyle = '#be185d';
  kwPosCtx.font = '900 28px "Noto Sans JP", sans-serif';
  kwPosCtx.fillText('きゅんっ！ダッシュ', 128, 188);
  kwPosCtx.fillStyle = '#7e22ce';
  kwPosCtx.font = '800 22px sans-serif';
  kwPosCtx.fillText('WATCH OUT FOR', 128, 258);
  kwPosCtx.fillStyle = '#e11d48';
  kwPosCtx.fillText('CHIKAN OTOKO!', 128, 290);
  const kawaiiPoster = finalizeColorTexture(kwPosC, aniso);

  // 27. Stage 3 Kyoto Samurai Overhead Sign
  const [smSignC, smSctx] = makeCanvas(1024, 256);
  const smBg = smSctx.createLinearGradient(0, 0, 0, 256);
  smBg.addColorStop(0, '#27170e');
  smBg.addColorStop(0.5, '#140c08');
  smBg.addColorStop(1, '#3b150c');
  smSctx.fillStyle = smBg;
  smSctx.fillRect(0, 0, 1024, 256);
  smSctx.fillStyle = '#dc2626';
  smSctx.fillRect(0, 0, 1024, 18);
  smSctx.fillStyle = '#f59e0b';
  smSctx.fillRect(0, 240, 1024, 16);
  // Gold Samurai crest circle
  smSctx.strokeStyle = '#f59e0b';
  smSctx.lineWidth = 7;
  smSctx.beginPath();
  smSctx.arc(82, 106, 48, 0, Math.PI * 2);
  smSctx.stroke();
  smSctx.fillStyle = '#fef08a';
  smSctx.font = '900 48px "Noto Sans JP", sans-serif';
  smSctx.textAlign = 'center';
  smSctx.fillText('侍', 82, 124);

  smSctx.textAlign = 'left';
  smSctx.fillStyle = '#fef3c7';
  smSctx.font = '900 68px "Noto Sans JP", sans-serif';
  smSctx.fillText('京都・侍駅', 152, 118);
  smSctx.fillStyle = '#fbbf24';
  smSctx.font = '700 30px sans-serif';
  smSctx.fillText('Kyoto Edo Samurai Terminal', 156, 170);

  smSctx.fillStyle = '#78350f';
  smSctx.fillRect(620, 34, 5, 188);
  smSctx.fillStyle = '#fde047';
  smSctx.font = '900 60px sans-serif';
  smSctx.fillText('↑', 648, 128);
  smSctx.fillStyle = '#f8fafc';
  smSctx.font = '800 40px "Noto Sans JP", sans-serif';
  smSctx.fillText('将軍9番線', 706, 108);
  smSctx.fillStyle = '#f59e0b';
  smSctx.font = '700 26px sans-serif';
  smSctx.fillText('Shogun Bullet Track 9', 706, 154);
  const samuraiOverheadSign = finalizeColorTexture(smSignC, aniso);

  // 28. Stage 3 Samurai Departure Board
  const [smDepC, smDctx] = makeCanvas(512, 256);
  smDctx.fillStyle = '#0c0907';
  smDctx.fillRect(0, 0, 512, 256);
  smDctx.strokeStyle = '#d97706';
  smDctx.lineWidth = 8;
  smDctx.strokeRect(4, 4, 504, 248);
  smDctx.fillStyle = '#7f1d1d';
  smDctx.fillRect(12, 12, 488, 36);
  smDctx.fillStyle = '#fef3c7';
  smDctx.font = '800 20px sans-serif';
  smDctx.fillText('京都発車案内  SHOGUN EXPRESS', 24, 37);
  const smRows = [
    { line: '将軍号', color: '#f59e0b', dest: '江戸・東京', time: '19:30', note: '9番線' },
    { line: '嵐山急行', color: '#22c55e', dest: '竹林・嵯峨', time: '19:33', note: '快速' },
    { line: '宇治特急', color: '#ef4444', dest: '伏見・奈良', time: '19:36', note: '急行' },
    { line: '忍び回送', color: '#38bdf8', dest: '大阪城前', time: '19:40', note: '特別' },
  ];
  smRows.forEach((r, i) => {
    const y = 80 + i * 42;
    smDctx.fillStyle = r.color;
    smDctx.fillRect(20, y - 20, 14, 26);
    smDctx.font = '700 23px "Noto Sans JP", sans-serif';
    smDctx.fillText(r.line, 42, y + 2);
    smDctx.fillStyle = '#fde047';
    smDctx.fillText(r.dest, 168, y + 2);
    smDctx.fillStyle = '#fb923c';
    smDctx.fillText(r.time, 344, y + 2);
    smDctx.fillStyle = '#fca5a5';
    smDctx.fillText(r.note, 426, y + 2);
  });
  const samuraiDepartureBoard = finalizeColorTexture(smDepC, aniso);

  // 29. Stage 3 Samurai Shop Signs + Train + Scroll Poster
  const samuraiDojoSign = makeShopSign('#1c1917', '#450a0a', '#fbbf24', '刀剣・剣術横丁', 'KATANA & DOJO ALLEY');
  const samuraiMatchaSign = makeShopSign('#14532d', '#1e3a1e', '#fde047', '宇治抹茶・和菓子処', 'KYOTO MATCHA & SWEETS');

  const [smTrC, smTrCtx] = makeCanvas(512, 128);
  const smTrG = smTrCtx.createLinearGradient(0, 0, 0, 128);
  smTrG.addColorStop(0, '#1c1917');
  smTrG.addColorStop(0.35, '#292524');
  smTrG.addColorStop(0.75, '#18181b');
  smTrG.addColorStop(1, '#09090b');
  smTrCtx.fillStyle = smTrG;
  smTrCtx.fillRect(0, 0, 512, 128);
  smTrCtx.fillStyle = '#d97706';
  smTrCtx.fillRect(0, 74, 512, 14);
  smTrCtx.fillStyle = '#dc2626';
  smTrCtx.fillRect(0, 92, 512, 8);
  for (let i = 0; i < 10; i++) {
    const wx = 18 + i * 48;
    smTrCtx.fillStyle = '#09090b';
    smTrCtx.beginPath();
    traceRoundRect(smTrCtx, wx, 22, 36, 38, 5);
    smTrCtx.fill();
    smTrCtx.strokeStyle = '#f59e0b';
    smTrCtx.lineWidth = 2;
    smTrCtx.stroke();
  }
  const samuraiTrainBody = finalizeColorTexture(smTrC, aniso, 2, 1);

  const [smPosC, smPosCtx] = makeCanvas(256, 384);
  const smPosG = smPosCtx.createLinearGradient(0, 0, 0, 384);
  smPosG.addColorStop(0, '#7f1d1d');
  smPosG.addColorStop(0.55, '#1c1917');
  smPosG.addColorStop(1, '#451a03');
  smPosCtx.fillStyle = smPosG;
  smPosCtx.fillRect(0, 0, 256, 384);
  smPosCtx.strokeStyle = '#f59e0b';
  smPosCtx.lineWidth = 8;
  smPosCtx.strokeRect(12, 12, 232, 360);
  smPosCtx.fillStyle = '#fef3c7';
  smPosCtx.font = '900 44px "Noto Sans JP", sans-serif';
  smPosCtx.textAlign = 'center';
  smPosCtx.fillText('一刀両断', 128, 96);
  smPosCtx.fillStyle = '#f59e0b';
  smPosCtx.font = '900 28px "Noto Sans JP", sans-serif';
  smPosCtx.fillText('忍者を斬れ！', 128, 174);
  smPosCtx.fillStyle = '#f8fafc';
  smPosCtx.font = '800 22px sans-serif';
  smPosCtx.fillText('SAMURAI SLASH', 128, 250);
  smPosCtx.fillStyle = '#fca5a5';
  smPosCtx.fillText('HUNT THE NINJA!', 128, 286);
  const samuraiPoster = finalizeColorTexture(smPosC, aniso);

  // 30. Stage 4 Midnight Osaka Dotonbori Overhead Sign
  const [osSignC, osSctx] = makeCanvas(1024, 256);
  const osBg = osSctx.createLinearGradient(0, 0, 1024, 256);
  osBg.addColorStop(0, '#0b1120');
  osBg.addColorStop(0.5, '#1e1b4b');
  osBg.addColorStop(1, '#31102f');
  osSctx.fillStyle = osBg;
  osSctx.fillRect(0, 0, 1024, 256);
  osSctx.fillStyle = '#ea580c';
  osSctx.fillRect(0, 0, 1024, 18);
  osSctx.fillStyle = '#06b6d4';
  osSctx.fillRect(0, 238, 1024, 18);
  osSctx.fillStyle = '#f59e0b';
  osSctx.beginPath();
  traceRoundRect(osSctx, 26, 46, 114, 114, 20);
  osSctx.fill();
  osSctx.fillStyle = '#0f172a';
  osSctx.font = '900 54px "Noto Sans JP", sans-serif';
  osSctx.textAlign = 'center';
  osSctx.fillText('酒', 83, 122);

  osSctx.textAlign = 'left';
  osSctx.fillStyle = '#fef3c7';
  osSctx.font = '900 66px "Noto Sans JP", sans-serif';
  osSctx.fillText('道頓堀・難波駅', 158, 118);
  osSctx.fillStyle = '#38bdf8';
  osSctx.font = '700 30px sans-serif';
  osSctx.fillText('Midnight Osaka · Dotonbori Hub', 162, 168);

  osSctx.fillStyle = '#f59e0b';
  osSctx.fillRect(635, 34, 5, 188);
  osSctx.fillStyle = '#fbbf24';
  osSctx.font = '900 58px sans-serif';
  osSctx.fillText('↑', 662, 128);
  osSctx.fillStyle = '#f8fafc';
  osSctx.font = '800 38px "Noto Sans JP", sans-serif';
  osSctx.fillText('3番線ラピート', 718, 108);
  osSctx.fillStyle = '#fb923c';
  osSctx.font = '700 25px sans-serif';
  osSctx.fillText('Namba Rapid Plat 3', 720, 154);
  const osakaOverheadSign = finalizeColorTexture(osSignC, aniso);

  // 31. Stage 4 Osaka Midnight Departure Board
  const [osDepC, osDctx] = makeCanvas(512, 256);
  osDctx.fillStyle = '#090d16';
  osDctx.fillRect(0, 0, 512, 256);
  osDctx.strokeStyle = '#ea580c';
  osDctx.lineWidth = 8;
  osDctx.strokeRect(4, 4, 504, 248);
  osDctx.fillStyle = '#9a3412';
  osDctx.fillRect(12, 12, 488, 36);
  osDctx.fillStyle = '#fef3c7';
  osDctx.font = '800 20px sans-serif';
  osDctx.fillText('難波駅 終電案内  NAMBA MIDNIGHT', 24, 37);
  const osRows = [
    { line: 'ラピート', color: '#f59e0b', dest: '関西空港行', time: '23:40', note: '3番線' },
    { line: '御堂筋線', color: '#ef4444', dest: '梅田・新大阪', time: '23:43', note: '終電!' },
    { line: '道頓堀線', color: '#06b6d4', dest: '日本橋・天王寺', time: '23:47', note: '急行' },
    { line: '居酒屋号', color: '#22c55e', dest: '通天閣・新世界', time: '23:52', note: '最終' },
  ];
  osRows.forEach((r, i) => {
    const y = 80 + i * 42;
    osDctx.fillStyle = r.color;
    osDctx.fillRect(20, y - 20, 14, 26);
    osDctx.font = '700 22px "Noto Sans JP", sans-serif';
    osDctx.fillText(r.line, 42, y + 2);
    osDctx.fillStyle = '#fef08a';
    osDctx.fillText(r.dest, 168, y + 2);
    osDctx.fillStyle = '#38bdf8';
    osDctx.fillText(r.time, 344, y + 2);
    osDctx.fillStyle = '#fb923c';
    osDctx.fillText(r.note, 426, y + 2);
  });
  const osakaDepartureBoard = finalizeColorTexture(osDepC, aniso);

  // 32. Stage 4 Osaka Dotonbori Shop Signs + Namba Rapid Express + Poster + Sake Label
  const osakaTakoyakiSign = makeShopSign('#7c2d12', '#c2410c', '#fef08a', '道頓堀 たこ焼き・かに道楽', 'DOTONBORI TAKOYAKI & CRAB');
  const osakaIzakayaSign = makeShopSign('#1e1b4b', '#312e81', '#fbbf24', '深夜居酒屋・特選日本酒', 'MIDNIGHT SAKE & IZAKAYA');

  const [osTrC, osTrCtx] = makeCanvas(512, 128);
  const osTrG = osTrCtx.createLinearGradient(0, 0, 0, 128);
  osTrG.addColorStop(0, '#0f172a');
  osTrG.addColorStop(0.45, '#1e3a8a');
  osTrG.addColorStop(0.8, '#0f172a');
  osTrG.addColorStop(1, '#020617');
  osTrCtx.fillStyle = osTrG;
  osTrCtx.fillRect(0, 0, 512, 128);
  osTrCtx.fillStyle = '#f59e0b';
  osTrCtx.fillRect(0, 74, 512, 12);
  osTrCtx.fillStyle = '#ef4444';
  osTrCtx.fillRect(0, 90, 512, 7);
  for (let i = 0; i < 10; i++) {
    const wx = 18 + i * 48;
    osTrCtx.fillStyle = '#e0f2fe';
    osTrCtx.beginPath();
    traceRoundRect(osTrCtx, wx, 22, 34, 38, 12);
    osTrCtx.fill();
    osTrCtx.strokeStyle = '#f59e0b';
    osTrCtx.lineWidth = 2;
    osTrCtx.stroke();
  }
  const osakaTrainBody = finalizeColorTexture(osTrC, aniso, 2, 1);

  const [osPosC, osPosCtx] = makeCanvas(256, 384);
  const osPosG = osPosCtx.createLinearGradient(0, 0, 0, 384);
  osPosG.addColorStop(0, '#1e1b4b');
  osPosG.addColorStop(0.5, '#7c2d12');
  osPosG.addColorStop(1, '#090d16');
  osPosCtx.fillStyle = osPosG;
  osPosCtx.fillRect(0, 0, 256, 384);
  osPosCtx.strokeStyle = '#f59e0b';
  osPosCtx.lineWidth = 7;
  osPosCtx.strokeRect(10, 10, 236, 364);
  osPosCtx.fillStyle = '#fde047';
  osPosCtx.font = '900 38px "Noto Sans JP", sans-serif';
  osPosCtx.textAlign = 'center';
  osPosCtx.fillText('飲酒注意!!', 128, 84);
  osPosCtx.fillStyle = '#f8fafc';
  osPosCtx.font = '900 28px "Noto Sans JP", sans-serif';
  osPosCtx.fillText('線路転落キケン', 128, 152);
  osPosCtx.fillStyle = '#38bdf8';
  osPosCtx.font = '800 22px sans-serif';
  osPosCtx.fillText('GRAB SAKE TO', 128, 234);
  osPosCtx.fillStyle = '#fbbf24';
  osPosCtx.fillText('STAY ON PLATFORM!', 128, 266);
  const osakaPoster = finalizeColorTexture(osPosC, aniso);

  const [skC, skCtx] = makeCanvas(128, 128);
  skCtx.fillStyle = '#fef3c7';
  skCtx.fillRect(0, 0, 128, 128);
  skCtx.strokeStyle = '#b45309';
  skCtx.lineWidth = 6;
  skCtx.strokeRect(6, 6, 116, 116);
  skCtx.fillStyle = '#991b1b';
  skCtx.fillRect(16, 18, 96, 22);
  skCtx.fillStyle = '#fef08a';
  skCtx.font = '900 16px sans-serif';
  skCtx.textAlign = 'center';
  skCtx.fillText('OSAKA SAKE', 64, 34);
  skCtx.fillStyle = '#0f172a';
  skCtx.font = '900 42px "Noto Sans JP", sans-serif';
  skCtx.fillText('酒', 64, 92);
  const sakeLabel = finalizeColorTexture(skC, aniso);

  // 33. Stage 5 Shibuya Crossing & Underground Yamanote Overhead Sign
  const [shSignC, shSctx] = makeCanvas(1024, 256);
  const shBg = shSctx.createLinearGradient(0, 0, 1024, 256);
  shBg.addColorStop(0, '#09111f');
  shBg.addColorStop(0.5, '#172554');
  shBg.addColorStop(1, '#3b0764');
  shSctx.fillStyle = shBg;
  shSctx.fillRect(0, 0, 1024, 256);
  shSctx.fillStyle = '#84cc16';
  shSctx.fillRect(0, 0, 1024, 18);
  shSctx.fillStyle = '#ef4444';
  shSctx.fillRect(0, 238, 1024, 18);
  shSctx.fillStyle = '#84cc16';
  shSctx.beginPath();
  traceRoundRect(shSctx, 26, 46, 114, 114, 20);
  shSctx.fill();
  shSctx.fillStyle = '#0f172a';
  shSctx.font = '900 50px sans-serif';
  shSctx.textAlign = 'center';
  shSctx.fillText('JY', 83, 104);
  shSctx.font = '900 28px sans-serif';
  shSctx.fillText('20', 83, 140);

  shSctx.textAlign = 'left';
  shSctx.fillStyle = '#f8fafc';
  shSctx.font = '900 64px "Noto Sans JP", sans-serif';
  shSctx.fillText('渋谷・スクランブル', 158, 116);
  shSctx.fillStyle = '#a3e635';
  shSctx.font = '700 30px sans-serif';
  shSctx.fillText('Shibuya Scramble → Subway', 162, 168);

  shSctx.fillStyle = '#84cc16';
  shSctx.fillRect(635, 34, 5, 188);
  shSctx.fillStyle = '#fde047';
  shSctx.font = '900 58px sans-serif';
  shSctx.fillText('↓', 662, 128);
  shSctx.fillStyle = '#f8fafc';
  shSctx.font = '800 38px "Noto Sans JP", sans-serif';
  shSctx.fillText('山手線 1番線', 716, 108);
  shSctx.fillStyle = '#fca5a5';
  shSctx.font = '700 25px sans-serif';
  shSctx.fillText('Yamanote Crossing Plat 1', 716, 154);
  const shibuyaOverheadSign = finalizeColorTexture(shSignC, aniso);

  // 34. Stage 5 Shibuya Departure Board
  const [shDepC, shDctx] = makeCanvas(512, 256);
  shDctx.fillStyle = '#060a12';
  shDctx.fillRect(0, 0, 512, 256);
  shDctx.strokeStyle = '#84cc16';
  shDctx.lineWidth = 8;
  shDctx.strokeRect(4, 4, 504, 248);
  shDctx.fillStyle = '#365314';
  shDctx.fillRect(12, 12, 488, 36);
  shDctx.fillStyle = '#ecfccb';
  shDctx.font = '800 20px sans-serif';
  shDctx.fillText('渋谷地下ホーム  SHIBUYA YAMANOTE', 22, 37);
  const shRows = [
    { line: '山手線', color: '#84cc16', dest: '新宿・池袋', time: '22:18', note: '1番線' },
    { line: '埼京線', color: '#10b981', dest: '恵比寿・大宮', time: '22:21', note: '踏切注意' },
    { line: '銀座線', color: '#f97316', dest: '表参道・浅草', time: '22:24', note: '地下' },
    { line: '半蔵門', color: '#a855f7', dest: '永田町・押上', time: '22:27', note: '急行' },
  ];
  shRows.forEach((r, i) => {
    const y = 80 + i * 42;
    shDctx.fillStyle = r.color;
    shDctx.fillRect(20, y - 20, 14, 26);
    shDctx.font = '700 22px "Noto Sans JP", sans-serif';
    shDctx.fillText(r.line, 42, y + 2);
    shDctx.fillStyle = '#f8fafc';
    shDctx.fillText(r.dest, 168, y + 2);
    shDctx.fillStyle = '#a3e635';
    shDctx.fillText(r.time, 344, y + 2);
    shDctx.fillStyle = '#fb7185';
    shDctx.fillText(r.note, 426, y + 2);
  });
  const shibuyaDepartureBoard = finalizeColorTexture(shDepC, aniso);

  // 35. Stage 5 Shibuya Shop Signs + Yamanote Lime Express + Poster + Beer/Weed Labels
  const shibuyaCenterGaiSign = makeShopSign('#3b0764', '#9d174d', '#fde047', '渋谷センター街・109', 'SHIBUYA SCRAMBLE CROSSING');
  const shibuya109Sign = makeShopSign('#0f172a', '#1e3a8a', '#a3e635', '渋谷地下連絡通路 ↓', 'SUBWAY STAIRS · YAMANOTE');

  const [ymTrC, ymTrCtx] = makeCanvas(512, 128);
  const ymTrG = ymTrCtx.createLinearGradient(0, 0, 0, 128);
  ymTrG.addColorStop(0, '#e2e8f0');
  ymTrG.addColorStop(0.55, '#cbd5e1');
  ymTrG.addColorStop(0.85, '#94a3b8');
  ymTrG.addColorStop(1, '#475569');
  ymTrCtx.fillStyle = ymTrG;
  ymTrCtx.fillRect(0, 0, 512, 128);
  ymTrCtx.fillStyle = '#84cc16';
  ymTrCtx.fillRect(0, 72, 512, 18);
  ymTrCtx.fillStyle = '#365314';
  ymTrCtx.fillRect(0, 92, 512, 6);
  for (let i = 0; i < 10; i++) {
    const wx = 18 + i * 48;
    ymTrCtx.fillStyle = '#0f172a';
    ymTrCtx.beginPath();
    traceRoundRect(ymTrCtx, wx, 22, 36, 38, 6);
    ymTrCtx.fill();
    ymTrCtx.strokeStyle = '#84cc16';
    ymTrCtx.lineWidth = 2;
    ymTrCtx.stroke();
  }
  const yamanoteTrainBody = finalizeColorTexture(ymTrC, aniso, 2, 1);

  const [shPosC, shPosCtx] = makeCanvas(256, 384);
  const shPosG = shPosCtx.createLinearGradient(0, 0, 0, 384);
  shPosG.addColorStop(0, '#7f1d1d');
  shPosG.addColorStop(0.5, '#0f172a');
  shPosG.addColorStop(1, '#14532d');
  shPosCtx.fillStyle = shPosG;
  shPosCtx.fillRect(0, 0, 256, 384);
  shPosCtx.strokeStyle = '#84cc16';
  shPosCtx.lineWidth = 7;
  shPosCtx.strokeRect(10, 10, 236, 364);
  shPosCtx.fillStyle = '#fde047';
  shPosCtx.font = '900 34px sans-serif';
  shPosCtx.textAlign = 'center';
  shPosCtx.fillText('SHIBUYA #99', 128, 78);
  shPosCtx.fillStyle = '#f8fafc';
  shPosCtx.font = '900 28px "Noto Sans JP", sans-serif';
  shPosCtx.fillText('暴走外人注意!!', 128, 146);
  shPosCtx.fillStyle = '#a3e635';
  shPosCtx.font = '800 21px sans-serif';
  shPosCtx.fillText('JUMP OVER TRAINS', 128, 228);
  shPosCtx.fillStyle = '#fb923c';
  shPosCtx.fillText('CRUSH THE CROWD!', 128, 264);
  const shibuyaPoster = finalizeColorTexture(shPosC, aniso);

  const [brC, brCtx] = makeCanvas(128, 128);
  brCtx.fillStyle = '#f59e0b';
  brCtx.fillRect(0, 0, 128, 128);
  brCtx.strokeStyle = '#78350f';
  brCtx.lineWidth = 6;
  brCtx.strokeRect(6, 6, 116, 116);
  brCtx.fillStyle = '#0f172a';
  brCtx.fillRect(14, 18, 100, 26);
  brCtx.fillStyle = '#fde047';
  brCtx.font = '900 18px sans-serif';
  brCtx.textAlign = 'center';
  brCtx.fillText('TOKYO BEER', 64, 37);
  brCtx.fillStyle = '#ffffff';
  brCtx.font = '900 34px "Noto Sans JP", sans-serif';
  brCtx.fillText('ビール', 64, 92);
  const beerLabel = finalizeColorTexture(brC, aniso);

  const [wdC, wdCtx] = makeCanvas(128, 128);
  wdCtx.fillStyle = '#064e3b';
  wdCtx.fillRect(0, 0, 128, 128);
  wdCtx.strokeStyle = '#4ade80';
  wdCtx.lineWidth = 6;
  wdCtx.strokeRect(6, 6, 116, 116);
  wdCtx.fillStyle = '#14532d';
  wdCtx.fillRect(14, 18, 100, 26);
  wdCtx.fillStyle = '#a3e635';
  wdCtx.font = '900 18px sans-serif';
  wdCtx.textAlign = 'center';
  wdCtx.fillText('SHIBUYA HAZE', 64, 37);
  wdCtx.fillStyle = '#4ade80';
  wdCtx.font = '900 30px sans-serif';
  wdCtx.fillText('WEED', 64, 92);
  const weedLabel = finalizeColorTexture(wdC, aniso);

  // 39. Pebbled Pigskin Brown Football Leather (Stage 5)
  const [fbC, fbCtx] = makeCanvas(256, 256);
  fbCtx.fillStyle = '#7c2d12';
  fbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const px = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const py = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const x = Math.abs(px) * 256;
    const y = Math.abs(py) * 256;
    fbCtx.fillStyle = i % 3 === 0 ? '#9a3412' : i % 2 === 0 ? '#5c1d0c' : '#6c2410';
    fbCtx.beginPath();
    fbCtx.arc(x, y, 1.5 + (i % 2) * 0.7, 0, Math.PI * 2);
    fbCtx.fill();
  }
  fbCtx.strokeStyle = '#451206';
  fbCtx.lineWidth = 3;
  [0, 64, 128, 192].forEach((xLine) => {
    fbCtx.beginPath();
    fbCtx.moveTo(xLine, 0);
    fbCtx.lineTo(xLine, 256);
    fbCtx.stroke();
  });
  const footballLeather = finalizeColorTexture(fbC, aniso);

  // 40. Stage 2 Cute Patterned Comedy Underwear Textures (Duck, Mouse, Star Bunny, Berry Chick)
  const makeUnderwearPrint = (
    bgHex: string,
    accentHex: string,
    motif: 'duck' | 'mouse' | 'star' | 'berry'
  ): THREE.Texture => {
    const [uc, uctx] = makeCanvas(256, 256);
    uctx.fillStyle = bgHex;
    uctx.fillRect(0, 0, 256, 256);

    // Subtle gingham/polka dot trim backdrop
    uctx.fillStyle = accentHex;
    uctx.globalAlpha = 0.25;
    for (let y = 16; y < 256; y += 32) {
      for (let x = 16; x < 256; x += 32) {
        uctx.beginPath();
        uctx.arc(x, y, 3.5, 0, Math.PI * 2);
        uctx.fill();
      }
    }
    uctx.globalAlpha = 1;

    const coords = [
      [54, 62],
      [190, 66],
      [122, 134],
      [54, 202],
      [194, 202],
    ];

    for (const [cx, cy] of coords) {
      if (motif === 'duck') {
        // Cute yellow-orange rubber duckling
        uctx.fillStyle = '#facc15';
        uctx.beginPath();
        uctx.ellipse(cx, cy + 8, 18, 13, 0, 0, Math.PI * 2);
        uctx.fill();
        uctx.beginPath();
        uctx.arc(cx - 8, cy - 8, 11, 0, Math.PI * 2);
        uctx.fill();
        uctx.strokeStyle = '#ca8a04';
        uctx.lineWidth = 2;
        uctx.stroke();
        // Orange beak
        uctx.fillStyle = '#f97316';
        uctx.beginPath();
        uctx.ellipse(cx - 20, cy - 6, 7, 4, -0.1, 0, Math.PI * 2);
        uctx.fill();
        // Eye + rosy cheek
        uctx.fillStyle = '#0f172a';
        uctx.beginPath();
        uctx.arc(cx - 11, cy - 11, 2.3, 0, Math.PI * 2);
        uctx.fill();
        uctx.fillStyle = '#fb7185';
        uctx.beginPath();
        uctx.arc(cx - 5, cy - 5, 3, 0, Math.PI * 2);
        uctx.fill();
      } else if (motif === 'mouse') {
        // Cute chubby mouse with round ears, pink nose & whiskers
        uctx.fillStyle = '#f8fafc';
        uctx.beginPath();
        uctx.arc(cx - 12, cy - 12, 8.5, 0, Math.PI * 2);
        uctx.arc(cx + 12, cy - 12, 8.5, 0, Math.PI * 2);
        uctx.fill();
        uctx.fillStyle = '#f472b6';
        uctx.beginPath();
        uctx.arc(cx - 12, cy - 12, 4.5, 0, Math.PI * 2);
        uctx.arc(cx + 12, cy - 12, 4.5, 0, Math.PI * 2);
        uctx.fill();
        uctx.fillStyle = '#ffffff';
        uctx.beginPath();
        uctx.ellipse(cx, cy + 4, 15, 13, 0, 0, Math.PI * 2);
        uctx.fill();
        uctx.strokeStyle = '#64748b';
        uctx.lineWidth = 1.8;
        uctx.stroke();
        // Eyes + pink nose + whiskers
        uctx.fillStyle = '#0f172a';
        uctx.beginPath();
        uctx.arc(cx - 5.5, cy, 2.2, 0, Math.PI * 2);
        uctx.arc(cx + 5.5, cy, 2.2, 0, Math.PI * 2);
        uctx.fill();
        uctx.fillStyle = '#ec4899';
        uctx.beginPath();
        uctx.arc(cx, cy + 5, 3.2, 0, Math.PI * 2);
        uctx.fill();
        uctx.strokeStyle = '#475569';
        uctx.lineWidth = 1.4;
        [-1, 1].forEach((s) => {
          uctx.beginPath();
          uctx.moveTo(cx + s * 6, cy + 5);
          uctx.lineTo(cx + s * 19, cy + 2);
          uctx.moveTo(cx + s * 6, cy + 7);
          uctx.lineTo(cx + s * 19, cy + 9);
          uctx.stroke();
        });
      } else if (motif === 'star') {
        // Kawaii sparkly star & mini moon
        uctx.fillStyle = '#fef08a';
        uctx.strokeStyle = '#9333ea';
        uctx.lineWidth = 2;
        uctx.beginPath();
        for (let p = 0; p < 10; p++) {
          const rad = p % 2 === 0 ? 17 : 7.5;
          const a = (p / 10) * Math.PI * 2 - Math.PI / 2;
          const sx = cx + Math.cos(a) * rad;
          const sy = cy + Math.sin(a) * rad;
          if (p === 0) uctx.moveTo(sx, sy);
          else uctx.lineTo(sx, sy);
        }
        uctx.closePath();
        uctx.fill();
        uctx.stroke();
        uctx.fillStyle = '#0f172a';
        uctx.beginPath();
        uctx.arc(cx - 4, cy - 1, 2, 0, Math.PI * 2);
        uctx.arc(cx + 4, cy - 1, 2, 0, Math.PI * 2);
        uctx.fill();
      } else {
        // Sweet strawberry & leaf
        uctx.fillStyle = '#e11d48';
        uctx.beginPath();
        uctx.moveTo(cx, cy + 16);
        uctx.bezierCurveTo(cx - 18, cy + 4, cx - 14, cy - 12, cx, cy - 10);
        uctx.bezierCurveTo(cx + 14, cy - 12, cx + 18, cy + 4, cx, cy + 16);
        uctx.fill();
        uctx.fillStyle = '#22c55e';
        uctx.beginPath();
        uctx.ellipse(cx - 5, cy - 12, 7, 3.5, -0.35, 0, Math.PI * 2);
        uctx.ellipse(cx + 5, cy - 12, 7, 3.5, 0.35, 0, Math.PI * 2);
        uctx.fill();
        uctx.fillStyle = '#fef08a';
        [[-5, -2], [5, -1], [0, 5], [-4, 8], [4, 7]].forEach(([sx, sy]) => {
          uctx.beginPath();
          uctx.arc(cx + sx, cy + sy, 1.5, 0, Math.PI * 2);
          uctx.fill();
        });
      }
    }

    const tex = finalizeColorTexture(uc, aniso);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  };

  const underwearDuckYellow = makeUnderwearPrint('#fef08a', '#f97316', 'duck');
  const underwearMouseMint = makeUnderwearPrint('#6ee7b7', '#0ea5e9', 'mouse');
  const underwearStarLavender = makeUnderwearPrint('#e9d5ff', '#ec4899', 'star');
  const underwearBerryCoral = makeUnderwearPrint('#fecdd3', '#f43f5e', 'berry');

  // 34. Stage 1 Parked Silver Brushed-Steel Commuter Train Exterior + Corrugated Door/Window Normal Map
  const [st1C, st1Ctx] = makeCanvas(1024, 256);
  const [st1H, st1HCtx] = makeCanvas(1024, 256);
  const st1Metal = st1Ctx.createLinearGradient(0, 0, 0, 256);
  st1Metal.addColorStop(0, '#475569');
  st1Metal.addColorStop(0.1, '#94a3b8');
  st1Metal.addColorStop(0.28, '#cbd5e1');
  st1Metal.addColorStop(0.55, '#8b99ab');
  st1Metal.addColorStop(0.84, '#64748b');
  st1Metal.addColorStop(1, '#1e293b');
  st1Ctx.fillStyle = st1Metal;
  st1Ctx.fillRect(0, 0, 1024, 256);
  st1HCtx.fillStyle = '#989898';
  st1HCtx.fillRect(0, 0, 1024, 256);

  // Subtle brushed stainless horizontal rib corrugations
  for (let y = 16; y < 246; y += 7) {
    st1Ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    st1Ctx.fillRect(0, y, 1024, 1.5);
    st1Ctx.fillStyle = 'rgba(248, 250, 252, 0.12)';
    st1Ctx.fillRect(0, y + 2, 1024, 1);
    st1HCtx.fillStyle = '#b4b4b4';
    st1HCtx.fillRect(0, y, 1024, 3);
  }
  // Royal-navy + warm amber-gold commuter livery bands (JR East inspired)
  st1Ctx.fillStyle = '#172554';
  st1Ctx.fillRect(0, 162, 1024, 30);
  st1Ctx.fillStyle = '#d97706';
  st1Ctx.fillRect(0, 193, 1024, 9);
  st1Ctx.fillStyle = '#1e3a8a';
  st1Ctx.fillRect(0, 20, 1024, 11);

  // 4 Double-Door Bays + Framed Smoked Passenger Windows with Subtle Warm Interior Silhouettes
  for (let wIdx = 0; wIdx < 4; wIdx++) {
    const bx = 20 + wIdx * 252;
    // Recessed stainless double passenger door
    st1Ctx.fillStyle = '#64748b';
    st1Ctx.fillRect(bx, 42, 68, 196);
    st1HCtx.fillStyle = '#5c5c5c';
    st1HCtx.fillRect(bx, 42, 68, 196);
    st1Ctx.strokeStyle = '#0f172a';
    st1Ctx.lineWidth = 3;
    st1Ctx.strokeRect(bx, 42, 68, 196);
    st1Ctx.fillStyle = '#090d16';
    st1Ctx.fillRect(bx + 32, 42, 4, 196);
    // Navy waist band continues neatly across lower door
    st1Ctx.fillStyle = '#1e3a8a';
    st1Ctx.fillRect(bx + 2, 162, 64, 28);
    st1Ctx.fillStyle = '#d97706';
    st1Ctx.fillRect(bx + 2, 191, 64, 7);

    // Dual smoked-glass door windows
    [bx + 7, bx + 40].forEach((dx) => {
      st1Ctx.fillStyle = '#0b111c';
      st1Ctx.fillRect(dx - 2, 54, 25, 86);
      const dg = st1Ctx.createLinearGradient(dx, 56, dx, 138);
      dg.addColorStop(0, '#fed7aa');
      dg.addColorStop(0.32, '#78350f');
      dg.addColorStop(0.75, '#1e293b');
      dg.addColorStop(1, '#090d16');
      st1Ctx.fillStyle = dg;
      st1Ctx.fillRect(dx, 56, 21, 82);
      st1HCtx.fillStyle = '#383838';
      st1HCtx.fillRect(dx, 56, 21, 82);
    });

    // Wide panoramic commuter window bay (between doors)
    const px = bx + 84;
    st1Ctx.fillStyle = '#0b111c';
    st1Ctx.fillRect(px - 4, 52, 156, 94);
    st1HCtx.fillStyle = '#404040';
    st1HCtx.fillRect(px - 4, 52, 156, 94);

    // Softly lit warm commuter cabin seen through dark tinted glass
    const wg = st1Ctx.createLinearGradient(px, 56, px, 142);
    wg.addColorStop(0, '#fde68a');
    wg.addColorStop(0.24, '#b45309');
    wg.addColorStop(0.62, '#1e293b');
    wg.addColorStop(1, '#090d16');
    st1Ctx.fillStyle = wg;
    st1Ctx.fillRect(px, 56, 148, 86);
    st1HCtx.fillStyle = '#242424';
    st1HCtx.fillRect(px, 56, 148, 86);

    // Interior ceiling light diffuser, hanging hand-straps (tsurikawa), and dark seat silhouettes
    st1Ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
    st1Ctx.fillRect(px + 8, 59, 132, 6);
    st1Ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
    st1Ctx.fillRect(px, 114, 148, 28);
    for (let s = 0; s < 6; s++) {
      st1Ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      st1Ctx.fillRect(px + 12 + s * 24, 65, 3, 16);
      st1Ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
      st1Ctx.beginPath();
      st1Ctx.arc(px + 13.5 + s * 24, 84, 3.5, 0, Math.PI * 2);
      st1Ctx.fill();
    }
    // Center window mullion + subtle angled glass reflection
    st1Ctx.fillStyle = '#0f172a';
    st1Ctx.fillRect(px + 71, 56, 6, 86);
    st1Ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    st1Ctx.beginPath();
    st1Ctx.moveTo(px, 56);
    st1Ctx.lineTo(px + 42, 56);
    st1Ctx.lineTo(px + 12, 142);
    st1Ctx.lineTo(px, 142);
    st1Ctx.closePath();
    st1Ctx.fill();

    // Small glowing electronic side destination LED board above waist stripe
    st1Ctx.fillStyle = '#090d16';
    st1Ctx.fillRect(px + 50, 150, 48, 10);
    st1Ctx.fillStyle = '#fb923c';
    st1Ctx.fillRect(px + 54, 153, 24, 4);
    st1Ctx.fillStyle = '#4ade80';
    st1Ctx.fillRect(px + 80, 153, 14, 4);
  }
  const stage1CommuterBody = finalizeColorTexture(st1C, aniso, 1, 1);
  const stage1CommuterNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(st1H, 2.2),
    aniso,
    1,
    1
  );

  // 35. Stage 1 Deep Indigo-to-Amber Tokyo Dusk Sunset Horizon Backdrop Texture
  const [skyC, skyCtx] = makeCanvas(1024, 512);
  const sunsetGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  sunsetGrad.addColorStop(0.0, '#040814');
  sunsetGrad.addColorStop(0.24, '#0c1a38');
  sunsetGrad.addColorStop(0.46, '#1c2f5c');
  sunsetGrad.addColorStop(0.64, '#473054');
  sunsetGrad.addColorStop(0.77, '#9a3e28');
  sunsetGrad.addColorStop(0.88, '#d97724');
  sunsetGrad.addColorStop(0.95, '#f59e0b');
  sunsetGrad.addColorStop(1.0, '#0a101d');
  skyCtx.fillStyle = sunsetGrad;
  skyCtx.fillRect(0, 0, 1024, 512);
  // Layered dusk cloud ribbons with warm sunset under-lighting
  for (let c = 0; c < 18; c++) {
    const cx = ((c * 149) % 940) + 42;
    const cy = 248 + ((c * 37) % 165);
    const cw = 120 + (c % 5) * 48;
    const wisp = skyCtx.createRadialGradient(cx, cy, 8, cx, cy, cw);
    wisp.addColorStop(0, c % 2 === 0 ? 'rgba(251, 191, 36, 0.24)' : 'rgba(234, 88, 12, 0.18)');
    wisp.addColorStop(0.6, 'rgba(71, 48, 84, 0.12)');
    wisp.addColorStop(1, 'rgba(15, 23, 42, 0)');
    skyCtx.fillStyle = wisp;
    skyCtx.fillRect(cx - cw, cy - 26, cw * 2, 52);
  }
  const stage1SunsetSky = finalizeColorTexture(skyC, aniso);

  // 35b. Stage 1 Architectural Dark-Charcoal Honed Granite Concourse Floor (Tile + Normal + Roughness)
  const [s1FloorC, s1FCtx] = makeCanvas(1024, 1024);
  const [s1FloorH, s1FHCtx] = makeCanvas(1024, 1024);
  const [s1FloorR, s1FRCtx] = makeCanvas(1024, 1024);
  s1FCtx.fillStyle = '#0c1017';
  s1FCtx.fillRect(0, 0, 1024, 1024);
  s1FHCtx.fillStyle = '#181818';
  s1FHCtx.fillRect(0, 0, 1024, 1024);
  s1FRCtx.fillStyle = '#d8d8d8';
  s1FRCtx.fillRect(0, 0, 1024, 1024);

  const slabW = 256;
  const slabH = 128;
  for (let row = 0; row < 8; row++) {
    const stagger = (row % 2) * (slabW * 0.5);
    for (let col = -1; col < 5; col++) {
      const sx = col * slabW + stagger;
      const sy = row * slabH;
      const seed = ((col + 3) * 41 + row * 89) % 31;
      const toneShift = (seed % 9) - 4;
      const rBase = 32 + toneShift + (row % 2 === 0 ? 2 : -1);
      const gBase = 34 + toneShift + (col % 2 === 0 ? 1 : 0);
      const bBase = 39 + toneShift;

      const sg = s1FCtx.createLinearGradient(sx, sy, sx + slabW, sy + slabH);
      sg.addColorStop(0, `rgb(${rBase + 4}, ${gBase + 4}, ${bBase + 4})`);
      sg.addColorStop(0.5, `rgb(${rBase}, ${gBase}, ${bBase})`);
      sg.addColorStop(1, `rgb(${rBase - 4}, ${gBase - 4}, ${bBase - 4})`);
      s1FCtx.fillStyle = sg;
      s1FCtx.fillRect(sx + 2, sy + 2, slabW - 4, slabH - 4);

      // Subtle architectural granite chamfered height
      s1FHCtx.fillStyle = '#929292';
      s1FHCtx.fillRect(sx + 2, sy + 2, slabW - 4, slabH - 4);
      s1FHCtx.fillStyle = '#dcdcdc';
      s1FHCtx.fillRect(sx + 6, sy + 5, slabW - 12, slabH - 10);

      // Honed stone satin roughness variation (0.36..0.52) -> rich reflections without plastic sky-blue glare
      const rVal = 92 + (seed % 34);
      s1FRCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      s1FRCtx.fillRect(sx + 3, sy + 3, slabW - 6, slabH - 6);

      // Organic granite quartz/mica speckles & faint wear polish
      for (let m = 0; m < 64; m++) {
        const mx = sx + 8 + ((m * 53 + row * 29 + (col + 2) * 19) % (slabW - 16));
        const my = sy + 6 + ((m * 37 + col * 17 + row * 13) % (slabH - 12));
        const sz = (m % 3) + 1.2;
        s1FCtx.fillStyle =
          m % 5 === 0
            ? 'rgba(203, 213, 225, 0.12)'
            : m % 3 === 0
              ? 'rgba(8, 10, 15, 0.36)'
              : 'rgba(148, 163, 184, 0.09)';
        s1FCtx.fillRect(mx, my, sz, sz);
        s1FRCtx.fillStyle = m % 2 === 0 ? 'rgba(142,142,142,0.16)' : 'rgba(68,68,68,0.16)';
        s1FRCtx.fillRect(mx, my, sz * 3.5, sz * 1.6);
      }

      // Subtle chamfer catchlight
      s1FCtx.strokeStyle = 'rgba(226, 232, 240, 0.06)';
      s1FCtx.lineWidth = 1.2;
      s1FCtx.beginPath();
      s1FCtx.moveTo(sx + 3, sy + slabH - 3);
      s1FCtx.lineTo(sx + 3, sy + 3);
      s1FCtx.lineTo(sx + slabW - 3, sy + 3);
      s1FCtx.stroke();
    }
  }
  // Clean recessed stone joints
  s1FCtx.strokeStyle = '#080a0f';
  s1FCtx.lineWidth = 3.5;
  s1FHCtx.strokeStyle = '#181818';
  s1FHCtx.lineWidth = 4;
  s1FRCtx.strokeStyle = '#e0e0e0';
  s1FRCtx.lineWidth = 4;
  for (let row = 0; row <= 8; row++) {
    const y = row * slabH;
    [s1FCtx, s1FHCtx, s1FRCtx].forEach((c) => {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(1024, y);
      c.stroke();
    });
  }
  for (let row = 0; row < 8; row++) {
    const stagger = (row % 2) * (slabW * 0.5);
    const y0 = row * slabH;
    const y1 = y0 + slabH;
    for (let col = 0; col <= 4; col++) {
      const x = (col * slabW + stagger) % 1024;
      [s1FCtx, s1FHCtx, s1FRCtx].forEach((c) => {
        c.beginPath();
        c.moveTo(x, y0);
        c.lineTo(x, y1);
        c.stroke();
      });
    }
  }
  const stage1FloorTile = finalizeColorTexture(s1FloorC, aniso, 2, 2);
  const stage1FloorNormal = finalizeLinearTexture(
    heightCanvasToNormalCanvas(s1FloorH, 2.4),
    aniso,
    2,
    2
  );
  const stage1FloorRoughness = finalizeLinearTexture(s1FloorR, aniso, 2, 2);

  // 35c. Stage 1 Tokyo Skyline High-Rise Window Grid Facade
  const [twC, twCtx] = makeCanvas(256, 512);
  twCtx.fillStyle = '#070b14';
  twCtx.fillRect(0, 0, 256, 512);
  for (let floor = 0; floor < 24; floor++) {
    const fy = 10 + floor * 20;
    const isMechFloor = floor === 0 || floor === 12;
    if (isMechFloor) {
      twCtx.fillStyle = '#111827';
      twCtx.fillRect(10, fy, 236, 13);
      continue;
    }
    for (let bay = 0; bay < 10; bay++) {
      const wx = 12 + bay * 23;
      const hash = (floor * 31 + bay * 17 + (floor % 5) * 11) % 23;
      if (hash < 9) {
        twCtx.fillStyle = '#0c1322';
      } else if (hash < 16) {
        twCtx.fillStyle = '#d97706';
      } else if (hash < 20) {
        twCtx.fillStyle = '#fbbf24';
      } else {
        twCtx.fillStyle = '#38bdf8';
      }
      twCtx.fillRect(wx, fy, 17, 11);
    }
  }
  const stage1TowerFacade = finalizeColorTexture(twC, aniso, 1, 2);

  // 35d. Stage 1 Travel / Railway Lightbox Poster B
  const [tpC, tpCtx] = makeCanvas(256, 384);
  const tpBg = tpCtx.createLinearGradient(0, 0, 0, 384);
  tpBg.addColorStop(0, '#1e3a8a');
  tpBg.addColorStop(0.55, '#0f172a');
  tpBg.addColorStop(1, '#7c2d12');
  tpCtx.fillStyle = tpBg;
  tpCtx.fillRect(0, 0, 256, 384);
  tpCtx.fillStyle = '#fbbf24';
  tpCtx.beginPath();
  tpCtx.arc(128, 136, 58, 0, Math.PI * 2);
  tpCtx.fill();
  // Silhouetted Mt. Fuji & Shinkansen travel graphic
  tpCtx.fillStyle = '#0f172a';
  tpCtx.beginPath();
  tpCtx.moveTo(28, 224);
  tpCtx.lineTo(104, 146);
  tpCtx.lineTo(152, 146);
  tpCtx.lineTo(228, 224);
  tpCtx.closePath();
  tpCtx.fill();
  tpCtx.fillStyle = '#f8fafc';
  tpCtx.beginPath();
  tpCtx.moveTo(104, 146);
  tpCtx.lineTo(152, 146);
  tpCtx.lineTo(168, 166);
  tpCtx.lineTo(142, 160);
  tpCtx.lineTo(128, 168);
  tpCtx.lineTo(112, 159);
  tpCtx.lineTo(88, 166);
  tpCtx.closePath();
  tpCtx.fill();
  tpCtx.fillStyle = '#f8fafc';
  tpCtx.font = '900 28px "Noto Sans JP", sans-serif';
  tpCtx.textAlign = 'center';
  tpCtx.fillText('新幹線で旅へ', 128, 280);
  tpCtx.fillStyle = '#38bdf8';
  tpCtx.font = '800 18px sans-serif';
  tpCtx.fillText('JR TOKYO EXPRESS', 128, 316);
  tpCtx.fillStyle = '#f59e0b';
  tpCtx.fillRect(28, 340, 200, 8);
  const stage1PosterTravel = finalizeColorTexture(tpC, aniso);

  // 35e. Stage 1 Platform Boarding Queue Floor Decal ("乗車口" along Train Edge)
  const [qdC, qdCtx] = makeCanvas(256, 512);
  qdCtx.clearRect(0, 0, 256, 512);
  qdCtx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  qdCtx.fillRect(16, 20, 224, 472);
  qdCtx.strokeStyle = '#38bdf8';
  qdCtx.lineWidth = 6;
  qdCtx.strokeRect(20, 24, 216, 464);
  qdCtx.fillStyle = '#1e3a8a';
  qdCtx.fillRect(24, 28, 208, 110);
  qdCtx.fillStyle = '#f8fafc';
  qdCtx.font = '900 44px "Noto Sans JP", sans-serif';
  qdCtx.textAlign = 'center';
  qdCtx.fillText('乗車口', 128, 98);
  qdCtx.fillStyle = '#bae6fd';
  qdCtx.font = '800 24px sans-serif';
  qdCtx.fillText('BOARDING', 128, 184);
  qdCtx.fillStyle = '#facc15';
  qdCtx.font = '900 32px sans-serif';
  qdCtx.fillText('PLAT 14', 128, 246);
  // Double boarding lane arrows
  [84, 172].forEach((ax) => {
    qdCtx.fillStyle = '#38bdf8';
    qdCtx.beginPath();
    qdCtx.moveTo(ax, 300);
    qdCtx.lineTo(ax - 26, 355);
    qdCtx.lineTo(ax - 10, 355);
    qdCtx.lineTo(ax - 10, 445);
    qdCtx.lineTo(ax + 10, 445);
    qdCtx.lineTo(ax + 10, 355);
    qdCtx.lineTo(ax + 26, 355);
    qdCtx.closePath();
    qdCtx.fill();
  });
  const stage1QueueDecal = finalizeColorTexture(qdC, aniso);

  // 36. Stage 2 Harajuku-Shinjuku Deep Violet-Sakura Twilight Sky
  const [sky2C, sky2Ctx] = makeCanvas(512, 512);
  const sky2G = sky2Ctx.createLinearGradient(0, 0, 0, 512);
  sky2G.addColorStop(0.0, '#050414');
  sky2G.addColorStop(0.3, '#0f0a2c');
  sky2G.addColorStop(0.58, '#28114b');
  sky2G.addColorStop(0.78, '#6b1d6c');
  sky2G.addColorStop(0.9, '#db2777');
  sky2G.addColorStop(0.96, '#f472b6');
  sky2G.addColorStop(1.0, '#09071a');
  sky2Ctx.fillStyle = sky2G;
  sky2Ctx.fillRect(0, 0, 512, 512);
  for (let c = 0; c < 12; c++) {
    const cx = ((c * 103) % 450) + 32;
    const cy = 280 + ((c * 37) % 130);
    const cw = 85 + (c % 3) * 32;
    const wisp = sky2Ctx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    wisp.addColorStop(0, c % 2 === 0 ? 'rgba(244, 114, 182, 0.22)' : 'rgba(56, 189, 248, 0.16)');
    wisp.addColorStop(1, 'rgba(244, 114, 182, 0)');
    sky2Ctx.fillStyle = wisp;
    sky2Ctx.fillRect(cx - cw, cy - 20, cw * 2, 40);
  }
  const stage2ShinjukuSky = finalizeColorTexture(sky2C, aniso);

  // 37. Stage 3 Kyoto Crimson-Amber Temple Dusk Sky
  const [sky3C, sky3Ctx] = makeCanvas(512, 512);
  const sky3G = sky3Ctx.createLinearGradient(0, 0, 0, 512);
  sky3G.addColorStop(0.0, '#08050d');
  sky3G.addColorStop(0.28, '#170b18');
  sky3G.addColorStop(0.55, '#3b121c');
  sky3G.addColorStop(0.76, '#882018');
  sky3G.addColorStop(0.89, '#d97706');
  sky3G.addColorStop(0.96, '#fbbf24');
  sky3G.addColorStop(1.0, '#0c080a');
  sky3Ctx.fillStyle = sky3G;
  sky3Ctx.fillRect(0, 0, 512, 512);
  for (let c = 0; c < 12; c++) {
    const cx = ((c * 89) % 450) + 30;
    const cy = 275 + ((c * 41) % 135);
    const cw = 95 + (c % 4) * 30;
    const wisp = sky3Ctx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    wisp.addColorStop(0, c % 2 === 0 ? 'rgba(251, 191, 36, 0.2)' : 'rgba(220, 38, 38, 0.18)');
    wisp.addColorStop(1, 'rgba(251, 191, 36, 0)');
    sky3Ctx.fillStyle = wisp;
    sky3Ctx.fillRect(cx - cw, cy - 22, cw * 2, 44);
  }
  const stage3KyotoSky = finalizeColorTexture(sky3C, aniso);

  // 38. Stage 4 Midnight Osaka Dotonbori Indigo-Neon Sky
  const [sky4C, sky4Ctx] = makeCanvas(512, 512);
  const sky4G = sky4Ctx.createLinearGradient(0, 0, 0, 512);
  sky4G.addColorStop(0.0, '#02050e');
  sky4G.addColorStop(0.38, '#081026');
  sky4G.addColorStop(0.68, '#141c3b');
  sky4G.addColorStop(0.86, '#3b183a');
  sky4G.addColorStop(0.95, '#7c2d12');
  sky4G.addColorStop(1.0, '#040812');
  sky4Ctx.fillStyle = sky4G;
  sky4Ctx.fillRect(0, 0, 512, 512);
  const stage4OsakaSky = finalizeColorTexture(sky4C, aniso);

  // 39. Stage 5 Shibuya Electric Twilight-Midnight Sky
  const [sky5C, sky5Ctx] = makeCanvas(512, 512);
  const sky5G = sky5Ctx.createLinearGradient(0, 0, 0, 512);
  sky5G.addColorStop(0.0, '#030712');
  sky5G.addColorStop(0.36, '#0a1632');
  sky5G.addColorStop(0.64, '#172554');
  sky5G.addColorStop(0.84, '#1e3a5f');
  sky5G.addColorStop(0.94, '#0ea5e9');
  sky5G.addColorStop(1.0, '#060a14');
  sky5Ctx.fillStyle = sky5G;
  sky5Ctx.fillRect(0, 0, 512, 512);
  const stage5ShibuyaSky = finalizeColorTexture(sky5C, aniso);

  // 40. Shibuya Multi-Panel LED Video Billboards
  const makeMegaBillboard = (
    bgTop: string,
    bgBot: string,
    accentA: string,
    accentB: string,
    headline: string,
    sub: string,
    badge: string
  ) => {
    const [bc, bctx] = makeCanvas(512, 256);
    const bg = bctx.createLinearGradient(0, 0, 512, 256);
    bg.addColorStop(0, bgTop);
    bg.addColorStop(0.55, '#090d1a');
    bg.addColorStop(1, bgBot);
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 512, 256);
    bctx.strokeStyle = accentA;
    bctx.lineWidth = 8;
    bctx.strokeRect(8, 8, 496, 240);
    bctx.fillStyle = accentB;
    bctx.fillRect(24, 24, 150, 44);
    bctx.fillStyle = '#090d16';
    bctx.font = '900 24px sans-serif';
    bctx.textAlign = 'center';
    bctx.fillText(badge, 99, 54);
    bctx.fillStyle = '#f8fafc';
    bctx.font = '900 56px "Noto Sans JP", sans-serif';
    bctx.fillText(headline, 256, 146);
    bctx.fillStyle = accentA;
    bctx.font = '800 28px sans-serif';
    bctx.fillText(sub, 256, 206);
    bctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 256; y += 6) bctx.fillRect(0, y, 512, 2);
    return finalizeColorTexture(bc, aniso);
  };
  const shibuyaVideoBoardA = makeMegaBillboard(
    '#3b0764',
    '#0f172a',
    '#38bdf8',
    '#f43f5e',
    '渋谷109・LIVE',
    'SHIBUYA SCRAMBLE NIGHT',
    'LIVE 4K'
  );
  const shibuyaVideoBoardB = makeMegaBillboard(
    '#064e3b',
    '#1e1b4b',
    '#a3e635',
    '#facc15',
    '山手線・東京夜',
    'YAMANOTE EXPRESS VISION',
    'ON AIR'
  );
  const osakaCanalNeonA = makeMegaBillboard(
    '#7c2d12',
    '#1e1b4b',
    '#fbbf24',
    '#ef4444',
    '道頓堀・名物',
    'DOTONBORI CANAL NEON',
    'OSAKA'
  );
  const osakaCanalNeonB = makeMegaBillboard(
    '#083344',
    '#31102f',
    '#22d3ee',
    '#fb923c',
    'なんば・深夜酒場',
    'NAMBA MIDNIGHT DISTRICT',
    '24H OPEN'
  );

  // Stage 1 Dynamic Arcade Comic Impact Burst Textures
  const makeComicBurstTex = (
    primaryHex: string,
    secondaryHex: string,
    strokeHex: string,
    word: string,
    subWord: string,
    spikes: number
  ): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.save();
    ctx.translate(128, 128);

    // Outer jagged comic burst
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 116 : 64 + ((i * 7) % 15);
      const a = (i * Math.PI) / spikes;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, 114);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, secondaryHex);
    grad.addColorStop(1, primaryHex);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = strokeHex;
    ctx.stroke();

    // Inner bright highlight ring
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 78 : 42;
      const a = (i * Math.PI) / spikes + 0.12;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fill();

    // Stylized slanted arcade wordmark
    ctx.rotate(-0.14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "Arial Black", Impact, sans-serif';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeHex;
    ctx.strokeText(word, 0, -4);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(word, 0, -4);

    ctx.font = '900 22px "Noto Sans JP", "Arial Black", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(subWord, 0, 32);
    ctx.fillStyle = secondaryHex;
    ctx.fillText(subWord, 0, 32);

    ctx.restore();
    return finalizeColorTexture(c, aniso);
  };

  const stage1ComicBam = makeComicBurstTex(
    '#f97316',
    '#fde047',
    '#0f172a',
    'BAM!!',
    'ドンッ!!',
    14
  );
  const stage1ComicDon = makeComicBurstTex(
    '#dc2626',
    '#fef08a',
    '#090d16',
    'SMASH!!',
    'ドゴォ!!',
    16
  );
  const stage1ComicChain = makeComicBurstTex(
    '#db2777',
    '#38bdf8',
    '#0f172a',
    'CHAIN!!',
    '連鎖!!',
    15
  );

  const all: THREE.Texture[] = [
    floorTile,
    floorNormal,
    floorRoughness,
    floorAO,
    fabricNormal,
    metalNormal,
    lightShaft,
    tactileYellow,
    tactileNormal,
    jrOverheadSign,
    departureBoard,
    kioskSign,
    sakuraBillboard,
    vendingBlue,
    vendingRed,
    pigeonShirt,
    stage1PigeonJacketGltf,
    stage1WhitePyramidCapGltf,
    camoShorts,
    clockFace,
    contactShadow,
    starburst,
    adPosterTrain,
    shinkansenBody,
    ramenShopSign,
    bentoShopSign,
    escalatorChevron,
    blurredTrainSide,
    lightStreak,
    shinjukuOverheadSign,
    shinjukuDepartureBoard,
    kabukichoShopSign,
    lumineShopSign,
    romancecarBody,
    schoolCrest,
    kawaiiOverheadSign,
    kawaiiDepartureBoard,
    kawaiiCrepeSign,
    kawaiiPurikuraSign,
    kawaiiExpressBody,
    kawaiiPoster,
    samuraiOverheadSign,
    samuraiDepartureBoard,
    samuraiDojoSign,
    samuraiMatchaSign,
    samuraiTrainBody,
    samuraiPoster,
    osakaOverheadSign,
    osakaDepartureBoard,
    osakaTakoyakiSign,
    osakaIzakayaSign,
    osakaTrainBody,
    osakaPoster,
    sakeLabel,
    shibuyaOverheadSign,
    shibuyaDepartureBoard,
    yamanoteTrainBody,
    shibuyaCenterGaiSign,
    shibuya109Sign,
    shibuyaPoster,
    beerLabel,
    weedLabel,
    footballLeather,
    underwearDuckYellow,
    underwearMouseMint,
    underwearStarLavender,
    underwearBerryCoral,
    stage1CommuterBody,
    stage1CommuterNormal,
    stage1SunsetSky,
    stage1FloorTile,
    stage1FloorNormal,
    stage1FloorRoughness,
    stage1TowerFacade,
    stage1PosterTravel,
    stage1QueueDecal,
    stage2ShinjukuSky,
    stage3KyotoSky,
    stage4OsakaSky,
    stage5ShibuyaSky,
    shibuyaVideoBoardA,
    shibuyaVideoBoardB,
    osakaCanalNeonA,
    osakaCanalNeonB,
    stage1ComicBam,
    stage1ComicDon,
    stage1ComicChain,
  ];

  return {
    floorTile,
    floorNormal,
    floorRoughness,
    floorAO,
    fabricNormal,
    metalNormal,
    lightShaft,
    tactileYellow,
    tactileNormal,
    jrOverheadSign,
    departureBoard,
    kioskSign,
    sakuraBillboard,
    vendingBlue,
    vendingRed,
    pigeonShirt,
    stage1PigeonJacketGltf,
    stage1WhitePyramidCapGltf,
    camoShorts,
    clockFace,
    contactShadow,
    starburst,
    adPosterTrain,
    shinkansenBody,
    ramenShopSign,
    bentoShopSign,
    escalatorChevron,
    blurredTrainSide,
    lightStreak,
    shinjukuOverheadSign,
    shinjukuDepartureBoard,
    kabukichoShopSign,
    lumineShopSign,
    romancecarBody,
    schoolCrest,
    kawaiiOverheadSign,
    kawaiiDepartureBoard,
    kawaiiCrepeSign,
    kawaiiPurikuraSign,
    kawaiiExpressBody,
    kawaiiPoster,
    samuraiOverheadSign,
    samuraiDepartureBoard,
    samuraiDojoSign,
    samuraiMatchaSign,
    samuraiTrainBody,
    samuraiPoster,
    osakaOverheadSign,
    osakaDepartureBoard,
    osakaTakoyakiSign,
    osakaIzakayaSign,
    osakaTrainBody,
    osakaPoster,
    sakeLabel,
    shibuyaOverheadSign,
    shibuyaDepartureBoard,
    yamanoteTrainBody,
    shibuyaCenterGaiSign,
    shibuya109Sign,
    shibuyaPoster,
    beerLabel,
    weedLabel,
    footballLeather,
    underwearDuckYellow,
    underwearMouseMint,
    underwearStarLavender,
    underwearBerryCoral,
    stage1CommuterBody,
    stage1CommuterNormal,
    stage1SunsetSky,
    stage1FloorTile,
    stage1FloorNormal,
    stage1FloorRoughness,
    stage1TowerFacade,
    stage1PosterTravel,
    stage1QueueDecal,
    stage2ShinjukuSky,
    stage3KyotoSky,
    stage4OsakaSky,
    stage5ShibuyaSky,
    shibuyaVideoBoardA,
    shibuyaVideoBoardB,
    osakaCanalNeonA,
    osakaCanalNeonB,
    stage1ComicBam,
    stage1ComicDon,
    stage1ComicChain,
    setAnisotropy: (nextAniso: number) => {
      const capped = Math.max(1, Math.min(8, nextAniso));
      all.forEach((t) => {
        if (t.anisotropy !== capped) {
          t.anisotropy = capped;
          t.needsUpdate = true;
        }
      });
    },
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
