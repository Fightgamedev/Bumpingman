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

export interface StationTextureSet {
  floorTile: THREE.CanvasTexture;
  tactileYellow: THREE.CanvasTexture;
  jrOverheadSign: THREE.CanvasTexture;
  departureBoard: THREE.CanvasTexture;
  kioskSign: THREE.CanvasTexture;
  sakuraBillboard: THREE.CanvasTexture;
  vendingBlue: THREE.CanvasTexture;
  vendingRed: THREE.CanvasTexture;
  pigeonShirt: THREE.CanvasTexture;
  camoShorts: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  starburst: THREE.CanvasTexture;
  adPosterTrain: THREE.CanvasTexture;
  shinkansenBody: THREE.CanvasTexture;
  ramenShopSign: THREE.CanvasTexture;
  bentoShopSign: THREE.CanvasTexture;
  escalatorChevron: THREE.CanvasTexture;
  blurredTrainSide: THREE.CanvasTexture;
  lightStreak: THREE.CanvasTexture;
  dispose: () => void;
}

export function createStationTextures(maxAnisotropy: number): StationTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Station cream/beige floor tiles
  const [floorCanvas, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#ddd7ca';
  fctx.fillRect(0, 0, 512, 512);
  const tile = 128;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = 212 + Math.floor(((x * 7 + y * 13) % 14) - 7);
      fctx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 15})`;
      fctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      // subtle mineral flecks
      fctx.fillStyle = 'rgba(130, 125, 115, 0.14)';
      for (let i = 0; i < 18; i++) {
        const fx = x + 8 + ((i * 37 + x) % (tile - 16));
        const fy = y + 8 + ((i * 53 + y) % (tile - 16));
        fctx.fillRect(fx, fy, 3, 3);
      }
    }
  }
  fctx.strokeStyle = '#b4ad9f';
  fctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += tile) {
    fctx.beginPath();
    fctx.moveTo(i, 0);
    fctx.lineTo(i, 512);
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(0, i);
    fctx.lineTo(512, i);
    fctx.stroke();
  }
  const floorTile = finalizeColorTexture(floorCanvas, aniso, 16, 22);

  // 2. Yellow tactile paving (Tenji blocks)
  const [tacCanvas, tctx] = makeCanvas(128, 256);
  tctx.fillStyle = '#facc15';
  tctx.fillRect(0, 0, 128, 256);
  tctx.strokeStyle = '#ca8a04';
  tctx.lineWidth = 4;
  tctx.strokeRect(2, 2, 124, 124);
  tctx.strokeRect(2, 130, 124, 124);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = 18 + col * 30;
      const cy = 18 + row * 31;
      tctx.fillStyle = '#fef08a';
      tctx.beginPath();
      tctx.arc(cx, cy, 7, 0, Math.PI * 2);
      tctx.fill();
      tctx.strokeStyle = '#b45309';
      tctx.lineWidth = 1.5;
      tctx.stroke();
    }
  }
  const tactileYellow = finalizeColorTexture(tacCanvas, aniso, 1, 24);

  // 3. JR Tokyo Station Main Overhead Sign
  const [signCanvas, sctx] = makeCanvas(1024, 256);
  sctx.fillStyle = '#1f2937';
  sctx.fillRect(0, 0, 1024, 256);
  // Top green JR accent strip
  sctx.fillStyle = '#16a34a';
  sctx.fillRect(0, 0, 1024, 16);
  // Left Panel: JR Tokyo Station
  sctx.fillStyle = '#15803d';
  sctx.fillRect(28, 42, 104, 104);
  sctx.fillStyle = '#ffffff';
  sctx.font = '900 54px sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('JR', 80, 112);

  sctx.textAlign = 'left';
  sctx.fillStyle = '#ffffff';
  sctx.font = '900 72px "Noto Sans JP", sans-serif';
  sctx.fillText('東京駅', 152, 118);
  sctx.fillStyle = '#cbd5e1';
  sctx.font = '700 32px sans-serif';
  sctx.fillText('Tokyo Station', 156, 170);

  // Divider
  sctx.fillStyle = '#475569';
  sctx.fillRect(468, 34, 4, 188);

  // Middle Panel: Tracks 1-14
  sctx.fillStyle = '#ffffff';
  sctx.font = '900 72px sans-serif';
  sctx.fillText('↑', 494, 132);
  sctx.font = '800 44px "Noto Sans JP", sans-serif';
  sctx.fillText('上りホーム', 558, 108);
  sctx.fillStyle = '#cbd5e1';
  sctx.font = '700 28px sans-serif';
  sctx.fillText('Tracks 1–14', 560, 156);

  // Divider
  sctx.fillStyle = '#475569';
  sctx.fillRect(782, 34, 4, 188);

  // Right Panel: Shinkansen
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
  const jrOverheadSign = finalizeColorTexture(signCanvas, aniso);

  // 4. LED Departure Board
  const [depCanvas, dctx] = makeCanvas(512, 256);
  dctx.fillStyle = '#090d16';
  dctx.fillRect(0, 0, 512, 256);
  dctx.strokeStyle = '#334155';
  dctx.lineWidth = 8;
  dctx.strokeRect(4, 4, 504, 248);
  dctx.fillStyle = '#1e293b';
  dctx.fillRect(12, 12, 488, 36);
  dctx.fillStyle = '#f8fafc';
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
  const departureBoard = finalizeColorTexture(depCanvas, aniso);

  // 5. KIOSK Sign
  const [kioskCanvas, kctx] = makeCanvas(512, 128);
  const kGrad = kctx.createLinearGradient(0, 0, 512, 0);
  kGrad.addColorStop(0, '#16a34a');
  kGrad.addColorStop(0.5, '#22c55e');
  kGrad.addColorStop(1, '#15803d');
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

  // 6. Sakura "Tokyo" Billboard
  const [sakCanvas, skctx] = makeCanvas(256, 512);
  const skyGrad = skctx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#38bdf8');
  skyGrad.addColorStop(0.6, '#bae6fd');
  skyGrad.addColorStop(1, '#fbcfe8');
  skctx.fillStyle = skyGrad;
  skctx.fillRect(0, 0, 256, 512);
  // Cherry blossom clusters
  const blossomColors = ['#f472b6', '#f9a8d4', '#fbcfe8', '#ec4899'];
  for (let i = 0; i < 65; i++) {
    skctx.fillStyle = blossomColors[i % blossomColors.length];
    const bx = 25 + ((i * 61) % 210);
    const by = 25 + ((i * 47) % 270);
    skctx.beginPath();
    skctx.arc(bx, by, 12 + (i % 16), 0, Math.PI * 2);
    skctx.fill();
  }
  skctx.fillStyle = '#ffffff';
  skctx.font = 'italic 900 68px sans-serif';
  skctx.textAlign = 'center';
  skctx.shadowColor = 'rgba(190, 24, 93, 0.7)';
  skctx.shadowBlur = 12;
  skctx.fillText('Tokyo', 128, 370);
  skctx.shadowBlur = 0;
  skctx.font = '700 22px "Noto Sans JP", sans-serif';
  skctx.fillStyle = '#1e293b';
  skctx.fillText('春・東京観光キャンペーン', 128, 420);
  const sakuraBillboard = finalizeColorTexture(sakCanvas, aniso);

  // 7. Japanese Vending Machines
  const makeVending = (primary: string, accent: string) => {
    const [vc, vctx] = makeCanvas(256, 512);
    vctx.fillStyle = primary;
    vctx.fillRect(0, 0, 256, 512);
    // Display window
    vctx.fillStyle = '#f8fafc';
    vctx.fillRect(20, 24, 216, 230);
    const drinkColors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#06b6d4', '#8b5cf6'];
    for (let r = 0; r < 3; r++) {
      vctx.fillStyle = '#cbd5e1';
      vctx.fillRect(26, 86 + r * 70, 204, 8);
      for (let c = 0; c < 6; c++) {
        vctx.fillStyle = drinkColors[(r * 6 + c) % drinkColors.length];
        vctx.fillRect(32 + c * 33, 38 + r * 70, 22, 42);
        vctx.fillStyle = '#ffffff';
        vctx.fillRect(35 + c * 33, 48 + r * 70, 16, 10);
      }
    }
    // Glowing push buttons & pickup slot
    vctx.fillStyle = accent;
    vctx.fillRect(20, 270, 216, 62);
    vctx.fillStyle = '#0f172a';
    vctx.fillRect(28, 370, 200, 95);
    vctx.fillStyle = '#ffffff';
    vctx.font = '900 22px "Noto Sans JP", sans-serif';
    vctx.textAlign = 'center';
    vctx.fillText('つめたい・あたたかい', 128, 308);
    return finalizeColorTexture(vc, aniso);
  };
  const vendingBlue = makeVending('#1d4ed8', '#0ea5e9');
  const vendingRed = makeVending('#dc2626', '#f97316');

  // 8. Player Pigeon T-Shirt Back Texture
  const [sc, shctx] = makeCanvas(256, 256);
  shctx.fillStyle = '#1e293b';
  shctx.fillRect(0, 0, 256, 256);
  // Cartoon pigeon body
  shctx.fillStyle = '#e2e8f0';
  shctx.beginPath();
  shctx.ellipse(128, 108, 34, 24, -0.35, 0, Math.PI * 2);
  shctx.fill();
  shctx.beginPath();
  shctx.arc(150, 76, 16, 0, Math.PI * 2);
  shctx.fill();
  // Wing & tail
  shctx.fillStyle = '#94a3b8';
  shctx.beginPath();
  shctx.ellipse(120, 108, 22, 12, -0.2, 0, Math.PI * 2);
  shctx.fill();
  shctx.fillStyle = '#64748b';
  shctx.beginPath();
  shctx.moveTo(96, 118);
  shctx.lineTo(74, 134);
  shctx.lineTo(86, 142);
  shctx.closePath();
  shctx.fill();
  // Beak & eye
  shctx.fillStyle = '#f59e0b';
  shctx.beginPath();
  shctx.moveTo(164, 74);
  shctx.lineTo(178, 79);
  shctx.lineTo(164, 84);
  shctx.closePath();
  shctx.fill();
  shctx.fillStyle = '#0f172a';
  shctx.beginPath();
  shctx.arc(154, 73, 3, 0, Math.PI * 2);
  shctx.fill();
  // Text "PATTAYA"
  shctx.fillStyle = '#f8fafc';
  shctx.font = '900 32px sans-serif';
  shctx.textAlign = 'center';
  shctx.fillText('PATTAYA', 128, 182);
  const pigeonShirt = finalizeColorTexture(sc, aniso);

  // 9. Camo shorts texture
  const [cc, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#78714a';
  cctx.fillRect(0, 0, 128, 128);
  const camoPalette = ['#4d4a2d', '#a39b6e', '#363b22', '#8c7a53'];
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
  rad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  rad.addColorStop(0.6, 'rgba(15, 23, 42, 0.24)');
  rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = rad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeColorTexture(shadC, aniso);

  // 12. Comic Impact Starburst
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
  adCtx.fillStyle = '#0ea5e9';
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
  adCtx.fillStyle = '#fef08a';
  adCtx.font = '700 22px sans-serif';
  adCtx.fillText('WATCH YOUR', 128, 260);
  adCtx.fillText('SHOULDERS!', 128, 290);
  const adPosterTrain = finalizeColorTexture(adC, aniso);

  // 14. Shinkansen Bullet Train Stripe Texture
  const [shkC, shkCtx] = makeCanvas(512, 128);
  shkCtx.fillStyle = '#f8fafc';
  shkCtx.fillRect(0, 0, 512, 128);
  shkCtx.fillStyle = '#1d4ed8';
  shkCtx.fillRect(0, 74, 512, 22);
  shkCtx.fillRect(0, 102, 512, 8);
  // Windows
  shkCtx.fillStyle = '#1e293b';
  for (let i = 0; i < 12; i++) {
    shkCtx.beginPath();
    shkCtx.roundRect(22 + i * 40, 26, 28, 32, 6);
    shkCtx.fill();
  }
  const shinkansenBody = finalizeColorTexture(shkC, aniso, 2, 1);

  // 15. Underground Shopping Neon Signs (Ramen & Bento)
  const makeShopSign = (bg: string, accent: string, jp: string, en: string) => {
    const [c, cx] = makeCanvas(512, 160);
    cx.fillStyle = bg;
    cx.fillRect(0, 0, 512, 160);
    cx.strokeStyle = accent;
    cx.lineWidth = 10;
    cx.strokeRect(8, 8, 496, 144);
    cx.fillStyle = '#ffffff';
    cx.font = '900 56px "Noto Sans JP", sans-serif';
    cx.textAlign = 'center';
    cx.fillText(jp, 256, 78);
    cx.fillStyle = accent;
    cx.font = '800 30px sans-serif';
    cx.fillText(en, 256, 128);
    return finalizeColorTexture(c, aniso);
  };
  const ramenShopSign = makeShopSign('#7f1d1d', '#fde047', '東京らーめん横丁', 'TOKYO RAMEN ALLEY');
  const bentoShopSign = makeShopSign('#0f172a', '#38bdf8', '駅弁・お土産', 'EKIBEN & SOUVENIRS');

  // 16. Scrolling Escalator Chevron Strip Texture
  const [escC, escCtx] = makeCanvas(128, 256);
  escCtx.fillStyle = '#0369a1';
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

  // 17. Motion-Blurred Express Train Side (Passing Background Trains)
  const [btC, btCtx] = makeCanvas(512, 128);
  btCtx.fillStyle = '#cbd5e1';
  btCtx.fillRect(0, 0, 512, 128);
  // Roof dark band & lower chassis
  btCtx.fillStyle = '#334155';
  btCtx.fillRect(0, 0, 512, 14);
  btCtx.fillRect(0, 108, 512, 20);
  // JR Yamanote-inspired bright emerald speed stripe (smeared horizontally)
  const stripeGrad = btCtx.createLinearGradient(0, 0, 512, 0);
  stripeGrad.addColorStop(0, '#16a34a');
  stripeGrad.addColorStop(0.5, '#4ade80');
  stripeGrad.addColorStop(1, '#16a34a');
  btCtx.fillStyle = stripeGrad;
  btCtx.fillRect(0, 84, 512, 16);
  // Blurred glowing passenger cabin windows
  for (let i = 0; i < 6; i++) {
    const wx = 12 + i * 84;
    const winGrad = btCtx.createLinearGradient(wx - 18, 0, wx + 86, 0);
    winGrad.addColorStop(0, 'rgba(254, 249, 195, 0)');
    winGrad.addColorStop(0.2, 'rgba(254, 240, 138, 0.92)');
    winGrad.addColorStop(0.5, '#ffffff');
    winGrad.addColorStop(0.8, 'rgba(186, 230, 253, 0.92)');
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

  const all = [
    floorTile,
    tactileYellow,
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
  ];

  return {
    floorTile,
    tactileYellow,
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
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
