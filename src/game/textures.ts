import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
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
  stage1SunsetSky: THREE.Texture;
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
  sctx.roundRect(816, 56, 48, 64, 14);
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

  // 8. Stage 1 Runner Streetwear Pullover Back Graphic ("JUMP" + Crest Mark)
  const [sc, shctx] = makeCanvas(256, 256);
  shctx.fillStyle = '#141a28';
  shctx.fillRect(0, 0, 256, 256);
  shctx.fillStyle = '#0d121e';
  shctx.fillRect(22, 24, 212, 208);
  shctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  shctx.lineWidth = 3;
  shctx.strokeRect(22, 24, 212, 208);
  // Crisp white stylized music-note / urban jump emblem
  shctx.save();
  shctx.translate(128, 108);
  shctx.fillStyle = '#f8fafc';
  shctx.beginPath();
  shctx.arc(-8, 18, 22, 0.2, Math.PI * 1.85);
  shctx.lineWidth = 10;
  shctx.strokeStyle = '#f8fafc';
  shctx.stroke();
  shctx.fillRect(8, -42, 11, 62);
  shctx.beginPath();
  shctx.moveTo(8, -42);
  shctx.quadraticCurveTo(32, -26, 36, -12);
  shctx.lineTo(26, -6);
  shctx.quadraticCurveTo(22, -16, 8, -26);
  shctx.closePath();
  shctx.fill();
  shctx.restore();
  // Cyan subtle accent shadow behind emblem
  shctx.fillStyle = '#38bdf8';
  shctx.fillRect(58, 152, 140, 3);
  shctx.fillStyle = '#f8fafc';
  shctx.font = '900 34px sans-serif';
  shctx.textAlign = 'center';
  shctx.fillText('JUMP', 128, 198);
  const pigeonShirt = finalizeColorTexture(sc, aniso);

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

  // 10. Station Clock Face
  const [clkC, clkCtx] = makeCanvas(256, 256);
  clkCtx.fillStyle = '#f8fafc';
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 120, 0, Math.PI * 2);
  clkCtx.fill();
  clkCtx.strokeStyle = '#1e293b';
  clkCtx.lineWidth = 10;
  clkCtx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    clkCtx.strokeStyle = '#0f172a';
    clkCtx.lineWidth = i % 3 === 0 ? 6 : 3;
    clkCtx.beginPath();
    clkCtx.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90);
    clkCtx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    clkCtx.stroke();
  }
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
    shkCtx.roundRect(wx, 26, 28, 32, 7);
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
  sjSctx.roundRect(816, 56, 48, 64, 14);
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
    romCtx.roundRect(wx, 22, 36, 38, 6);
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
  kwSctx.roundRect(28, 44, 112, 112, 28);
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
    kwTrCtx.roundRect(wx, 22, 36, 38, 10);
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
  kwPosCtx.roundRect(18, 22, 220, 92, 22);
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
    smTrCtx.roundRect(wx, 22, 36, 38, 5);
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
  osSctx.roundRect(26, 46, 114, 114, 20);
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
    osTrCtx.roundRect(wx, 22, 34, 38, 12);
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
  shSctx.roundRect(26, 46, 114, 114, 20);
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
    ymTrCtx.roundRect(wx, 22, 36, 38, 6);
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

  // 34. Stage 1 Parked Silver Brushed-Steel Commuter Train Exterior (Deep Steel + Blue/Gold Bands + Warm Cabin Windows)
  const [st1C, st1Ctx] = makeCanvas(512, 160);
  const st1Metal = st1Ctx.createLinearGradient(0, 0, 0, 160);
  st1Metal.addColorStop(0, '#475569');
  st1Metal.addColorStop(0.18, '#94a3b8');
  st1Metal.addColorStop(0.55, '#64748b');
  st1Metal.addColorStop(0.85, '#475569');
  st1Metal.addColorStop(1, '#1e293b');
  st1Ctx.fillStyle = st1Metal;
  st1Ctx.fillRect(0, 0, 512, 160);
  // Subtle horizontal brushed stainless rib lines
  st1Ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  for (let y = 14; y < 152; y += 6) {
    st1Ctx.fillRect(0, y, 512, 1);
  }
  // Royal-blue + golden-yellow horizontal commuter waist stripes
  st1Ctx.fillStyle = '#1e3a8a';
  st1Ctx.fillRect(0, 100, 512, 22);
  st1Ctx.fillStyle = '#eab308';
  st1Ctx.fillRect(0, 123, 512, 6);
  st1Ctx.fillStyle = '#1e3a8a';
  st1Ctx.fillRect(0, 16, 512, 7);
  // Warm illuminated interior passenger windows & stainless doors with recessed seat shadows
  for (let wIdx = 0; wIdx < 4; wIdx++) {
    const bx = 10 + wIdx * 126;
    // Double passenger door recessed bay
    st1Ctx.fillStyle = '#334155';
    st1Ctx.fillRect(bx, 28, 34, 120);
    st1Ctx.strokeStyle = '#0f172a';
    st1Ctx.lineWidth = 2.5;
    st1Ctx.strokeRect(bx, 28, 34, 120);
    st1Ctx.fillStyle = '#090d16';
    st1Ctx.fillRect(bx + 16, 28, 2.5, 120);
    // Warm lit door windows
    [bx + 3, bx + 20].forEach((dx) => {
      const dg = st1Ctx.createLinearGradient(dx, 36, dx, 84);
      dg.addColorStop(0, '#fef3c7');
      dg.addColorStop(0.55, '#fbbf24');
      dg.addColorStop(1, '#78350f');
      st1Ctx.fillStyle = dg;
      st1Ctx.fillRect(dx, 36, 11, 48);
    });
    // Wide panoramic passenger window with warm golden cabin glow + seat silhouettes
    const px = bx + 42;
    st1Ctx.fillStyle = '#0f172a';
    st1Ctx.fillRect(px - 2, 33, 78, 56);
    const wg = st1Ctx.createLinearGradient(px, 35, px, 87);
    wg.addColorStop(0, '#fef9c3');
    wg.addColorStop(0.42, '#f59e0b');
    wg.addColorStop(0.78, '#78350f');
    wg.addColorStop(1, '#1e293b');
    st1Ctx.fillStyle = wg;
    st1Ctx.fillRect(px, 35, 74, 52);
    // Hanging commuter hand straps + seat backs silhouette inside window
    st1Ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    st1Ctx.fillRect(px, 70, 74, 17);
    for (let s = 0; s < 5; s++) {
      st1Ctx.fillRect(px + 7 + s * 14, 38, 2, 11);
    }
    // Mullion divider bar
    st1Ctx.fillStyle = '#1e293b';
    st1Ctx.fillRect(px + 35, 35, 4, 52);
    // Crisp window sheen
    st1Ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    st1Ctx.beginPath();
    st1Ctx.moveTo(px, 35);
    st1Ctx.lineTo(px + 24, 35);
    st1Ctx.lineTo(px + 6, 87);
    st1Ctx.lineTo(px, 87);
    st1Ctx.closePath();
    st1Ctx.fill();
  }
  const stage1CommuterBody = finalizeColorTexture(st1C, aniso, 2, 1);

  // 35. Stage 1 Deep Navy-Twilight Sunset Horizon Sky Backdrop Texture (Rich contrast, zero washout)
  const [skyC, skyCtx] = makeCanvas(512, 512);
  const sunsetGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  sunsetGrad.addColorStop(0.0, '#040917');
  sunsetGrad.addColorStop(0.26, '#0b1a3a');
  sunsetGrad.addColorStop(0.48, '#1b2c58');
  sunsetGrad.addColorStop(0.64, '#4c345a');
  sunsetGrad.addColorStop(0.78, '#b55433');
  sunsetGrad.addColorStop(0.88, '#ea8c38');
  sunsetGrad.addColorStop(0.95, '#fbbf24');
  sunsetGrad.addColorStop(1.0, '#0b1220');
  skyCtx.fillStyle = sunsetGrad;
  skyCtx.fillRect(0, 0, 512, 512);
  // Subtle dramatic twilight cloud ribbons
  for (let c = 0; c < 14; c++) {
    const cx = ((c * 97) % 460) + 26;
    const cy = 270 + ((c * 31) % 140);
    const cw = 90 + (c % 4) * 35;
    const wisp = skyCtx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    wisp.addColorStop(0, c % 2 === 0 ? 'rgba(251, 191, 36, 0.22)' : 'rgba(234, 88, 12, 0.18)');
    wisp.addColorStop(1, 'rgba(255, 200, 120, 0)');
    skyCtx.fillStyle = wisp;
    skyCtx.fillRect(cx - cw, cy - 22, cw * 2, 44);
  }
  const stage1SunsetSky = finalizeColorTexture(skyC, aniso);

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
    stage1SunsetSky,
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
    stage1SunsetSky,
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
