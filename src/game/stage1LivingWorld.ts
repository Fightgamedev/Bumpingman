import * as THREE from 'three';
import type { ResolvedQualityTier } from '../types/game';
import type { Stage1TrainPhase, Stage1TrainSnapshot } from './stage1LivingCrowd';
import type { StationTextureSet } from './textures';

interface AnimatedClockEntry {
  hourPivot: THREE.Group;
  minutePivot: THREE.Group;
  secondPivot: THREE.Group;
}

interface DoorBayEntry {
  leftDoor: THREE.Mesh;
  rightDoor: THREE.Mesh;
  lamp: THREE.Mesh;
}

const DEPARTURE_TICKER_TEXT =
  '▶ 13番線に山手線・渋谷・新宿方面が参ります — 黄色い点字ブロックの内側でお待ちください — 08:45発 のぞみ14号は14番線ホームへ ▶   ';

const SCHEDULE_ROWS = [
  { line: '山手線', color: '#4ade80', dest: '渋谷・新宿', time: '08:42' },
  { line: '中央線', color: '#fb923c', dest: '新宿・立川', time: '08:44' },
  { line: '新幹線', color: '#38bdf8', dest: '新大阪・博多', time: '08:45' },
  { line: '京浜東北', color: '#60a5fa', dest: '品川・横浜', time: '08:48' },
];

export class Stage1LivingWorld {
  private readonly root = new THREE.Group();
  private readonly totalDistance: number;
  private tier: ResolvedQualityTier = 'high';
  private disposed = false;

  // Dynamic CanvasTextures (cleaned up on dispose)
  public readonly departureBoardTex: THREE.CanvasTexture;
  public readonly clockDialTex: THREE.CanvasTexture;
  public readonly clockFaceMat: THREE.MeshStandardMaterial;

  private readonly depCanvas: HTMLCanvasElement;
  private readonly depCtx: CanvasRenderingContext2D;
  private depRedrawAccum = 0;
  private depTickerOffset = 0;

  private readonly clocks: AnimatedClockEntry[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  // Shared materials for opposite platform & trains
  private readonly oppDeckMat: THREE.MeshStandardMaterial;
  private readonly oppWallMat: THREE.MeshStandardMaterial;
  private readonly oppTactileMat: THREE.MeshStandardMaterial;
  private readonly oppSteelMat: THREE.MeshStandardMaterial;
  private readonly oppDarkSteelMat: THREE.MeshStandardMaterial;
  private readonly oppRoofMat: THREE.MeshStandardMaterial;
  private readonly oppLightStripMat: THREE.MeshStandardMaterial;
  private readonly oppSignMat: THREE.MeshStandardMaterial;
  private readonly oppBenchWoodMat: THREE.MeshPhysicalMaterial;

  private readonly clockHandDarkMat: THREE.MeshBasicMaterial;
  private readonly clockHandRedMat: THREE.MeshBasicMaterial;

  // Dynamic 5-Car JR Commuter Train (Track 1 at x = -8.9)
  private readonly commuterTrainGroup = new THREE.Group();
  private readonly doorBays: DoorBayEntry[] = [];
  private readonly doorOpenLampMat: THREE.MeshBasicMaterial;
  private readonly doorClosingLampMat: THREE.MeshBasicMaterial;
  private readonly doorOffLampMat: THREE.MeshBasicMaterial;
  private readonly edgeIndicatorMat: THREE.MeshStandardMaterial;
  private readonly edgeBeacons: THREE.Mesh[] = [];

  // Far-track Express Train (Track 2 at x = -11.75)
  private readonly expressTrainGroup = new THREE.Group();
  private expressRelZ = -48;

  // Train state machine
  private phase: Stage1TrainPhase = 'arriving';
  private phaseTimer = 0;
  private trainAnchorZ = -18;
  private doorOpenRatio = 0;

  constructor(
    parentGroup: THREE.Group,
    textures: StationTextureSet,
    totalDistance: number,
    maxAnisotropy = 4,
    initialTier: ResolvedQualityTier = 'high'
  ) {
    this.totalDistance = totalDistance;
    this.tier = initialTier;
    this.root.name = 'Stage1LivingWorldRoot';
    parentGroup.add(this.root);

    // 1. Live Departure Board CanvasTexture
    this.depCanvas = document.createElement('canvas');
    this.depCanvas.width = 512;
    this.depCanvas.height = 256;
    this.depCtx = this.depCanvas.getContext('2d')!;
    this.departureBoardTex = new THREE.CanvasTexture(this.depCanvas);
    this.departureBoardTex.colorSpace = THREE.SRGBColorSpace;
    this.departureBoardTex.anisotropy = maxAnisotropy;

    // 2. Clean Station Clock Dial Texture (ticks + numerals, NO frozen hands)
    const clkCanvas = document.createElement('canvas');
    clkCanvas.width = 256;
    clkCanvas.height = 256;
    const cctx = clkCanvas.getContext('2d')!;
    const dialGrad = cctx.createRadialGradient(128, 128, 20, 128, 128, 122);
    dialGrad.addColorStop(0, '#f8fafc');
    dialGrad.addColorStop(0.84, '#e2e8f0');
    dialGrad.addColorStop(1, '#94a3b8');
    cctx.fillStyle = dialGrad;
    cctx.beginPath();
    cctx.arc(128, 128, 120, 0, Math.PI * 2);
    cctx.fill();
    cctx.strokeStyle = '#0f172a';
    cctx.lineWidth = 10;
    cctx.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const isHour = i % 5 === 0;
      cctx.strokeStyle = isHour ? '#0f172a' : '#64748b';
      cctx.lineWidth = i % 15 === 0 ? 6 : isHour ? 4 : 1.5;
      cctx.beginPath();
      cctx.moveTo(
        128 + Math.cos(a) * (isHour ? 86 : 98),
        128 + Math.sin(a) * (isHour ? 86 : 98)
      );
      cctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
      cctx.stroke();
    }
    this.clockDialTex = new THREE.CanvasTexture(clkCanvas);
    this.clockDialTex.colorSpace = THREE.SRGBColorSpace;
    this.clockDialTex.anisotropy = maxAnisotropy;

    this.clockFaceMat = new THREE.MeshStandardMaterial({
      map: this.clockDialTex,
      emissive: 0xfef3c7,
      emissiveMap: this.clockDialTex,
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    this.clockHandDarkMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    this.clockHandRedMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

    // Shared Materials
    this.oppDeckMat = new THREE.MeshStandardMaterial({
      color: 0x7a8391,
      map: textures.stage1FloorTile,
      normalMap: textures.stage1FloorNormal,
      roughness: 0.56,
      metalness: 0.08,
    });
    this.oppWallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.2,
    });
    this.oppTactileMat = new THREE.MeshStandardMaterial({
      map: textures.tactileYellow,
      roughness: 0.62,
      metalness: 0.05,
    });
    this.oppSteelMat = new THREE.MeshStandardMaterial({
      color: 0x9aa6b8,
      normalMap: textures.metalNormal,
      roughness: 0.26,
      metalness: 0.82,
    });
    this.oppDarkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.56,
      metalness: 0.58,
    });
    this.oppRoofMat = new THREE.MeshStandardMaterial({
      color: 0x171f2e,
      roughness: 0.58,
      metalness: 0.42,
    });
    this.oppLightStripMat = new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xfde68a,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    this.oppSignMat = new THREE.MeshStandardMaterial({
      map: textures.jrOverheadSign,
      emissive: 0xffffff,
      emissiveMap: textures.jrOverheadSign,
      emissiveIntensity: 0.4,
      roughness: 0.22,
    });
    this.oppBenchWoodMat = new THREE.MeshPhysicalMaterial({
      color: 0x92400e,
      roughness: 0.38,
      clearcoat: 0.45,
    });

    this.doorOpenLampMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    this.doorClosingLampMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.doorOffLampMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    this.edgeIndicatorMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    this.mats.push(
      this.clockFaceMat,
      this.clockHandDarkMat,
      this.clockHandRedMat,
      this.oppDeckMat,
      this.oppWallMat,
      this.oppTactileMat,
      this.oppSteelMat,
      this.oppDarkSteelMat,
      this.oppRoofMat,
      this.oppLightStripMat,
      this.oppSignMat,
      this.oppBenchWoodMat,
      this.doorOpenLampMat,
      this.doorClosingLampMat,
      this.doorOffLampMat,
      this.edgeIndicatorMat
    );

    this.buildCommuterTrain(textures);
    this.buildExpressTrain(textures);
    this.drawDepartureBoard(0);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  public setQualityTier(tier: ResolvedQualityTier): void {
    this.tier = tier;
  }

  public attachClockHands(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    rotationY = 0
  ): THREE.Group {
    const clockRig = new THREE.Group();
    clockRig.position.set(x, y, z);
    clockRig.rotation.y = rotationY;

    const hourPivot = new THREE.Group();
    const hourGeo = this.trackGeo(new THREE.BoxGeometry(0.028, 0.14, 0.012));
    hourGeo.translate(0, 0.055, 0);
    hourPivot.add(new THREE.Mesh(hourGeo, this.clockHandDarkMat));

    const minutePivot = new THREE.Group();
    minutePivot.position.z = 0.005;
    const minGeo = this.trackGeo(new THREE.BoxGeometry(0.02, 0.21, 0.012));
    minGeo.translate(0, 0.088, 0);
    minutePivot.add(new THREE.Mesh(minGeo, this.clockHandDarkMat));

    const secondPivot = new THREE.Group();
    secondPivot.position.z = 0.01;
    const secGeo = this.trackGeo(new THREE.BoxGeometry(0.01, 0.24, 0.01));
    secGeo.translate(0, 0.092, 0);
    secondPivot.add(new THREE.Mesh(secGeo, this.clockHandRedMat));

    const centerPin = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 10)),
      this.clockHandDarkMat
    );
    centerPin.rotation.x = Math.PI / 2;
    centerPin.position.z = 0.008;

    clockRig.add(hourPivot, minutePivot, secondPivot, centerPin);
    parent.add(clockRig);
    this.clocks.push({ hourPivot, minutePivot, secondPivot });
    return clockRig;
  }

  private oppChunkAssets: {
    farBallastGeo: THREE.PlaneGeometry;
    farBallastMat: THREE.MeshStandardMaterial;
    railGeo: THREE.BoxGeometry;
    oppDeckGeo: THREE.BoxGeometry;
    oppDropWallGeo: THREE.BoxGeometry;
    oppTactileGeo: THREE.PlaneGeometry;
    oppCanopyGeo: THREE.BoxGeometry;
    oppLightStripGeo: THREE.BoxGeometry;
    oppColGeo: THREE.CylinderGeometry;
    oppSignGeo: THREE.BoxGeometry;
    oppSignFaceGeo: THREE.PlaneGeometry;
    oppClkCaseGeo: THREE.CylinderGeometry;
    oppClkDialGeo: THREE.CircleGeometry;
    benchSeatGeo: THREE.BoxGeometry;
    benchLegGeo: THREE.BoxGeometry;
    beaconGeo: THREE.BoxGeometry;
  } | null = null;

  public decoratePlatformChunk(
    cg: THREE.Group,
    chunkIndex: number,
    distStart: number,
    onClockRig?: (rig: THREE.Group) => void
  ): void {
    if (distStart >= this.totalDistance - 18) return;

    if (!this.oppChunkAssets) {
      this.oppChunkAssets = {
        farBallastGeo: this.trackGeo(new THREE.PlaneGeometry(5.6, 15)),
        farBallastMat: this.trackMat(
          new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.94 })
        ),
        railGeo: this.trackGeo(new THREE.BoxGeometry(0.11, 0.14, 15)),
        oppDeckGeo: this.trackGeo(new THREE.BoxGeometry(6.2, 1.05, 15)),
        oppDropWallGeo: this.trackGeo(new THREE.BoxGeometry(0.24, 1.05, 15)),
        oppTactileGeo: this.trackGeo(new THREE.PlaneGeometry(0.55, 15)),
        oppCanopyGeo: this.trackGeo(new THREE.BoxGeometry(6.2, 0.28, 15)),
        oppLightStripGeo: this.trackGeo(new THREE.BoxGeometry(0.45, 0.08, 12.8)),
        oppColGeo: this.trackGeo(new THREE.CylinderGeometry(0.34, 0.38, 6.35, 12)),
        oppSignGeo: this.trackGeo(new THREE.BoxGeometry(0.24, 1.05, 4.6)),
        oppSignFaceGeo: this.trackGeo(new THREE.PlaneGeometry(4.4, 0.92)),
        oppClkCaseGeo: this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 16)),
        oppClkDialGeo: this.trackGeo(new THREE.CircleGeometry(0.31, 16)),
        benchSeatGeo: this.trackGeo(new THREE.BoxGeometry(0.65, 0.14, 2.5)),
        benchLegGeo: this.trackGeo(new THREE.BoxGeometry(0.55, 0.42, 0.18)),
        beaconGeo: this.trackGeo(new THREE.BoxGeometry(0.08, 0.1, 1.4)),
      };
    }
    const a = this.oppChunkAssets;

    // 1. Track 2 (Express track between Track 1 and Opposite Platform) + Widened Ballast
    const farBallast = new THREE.Mesh(a.farBallastGeo, a.farBallastMat);
    farBallast.rotation.x = -Math.PI / 2;
    farBallast.position.set(-12.6, -1.03, 0);
    cg.add(farBallast);

    const railGeo = a.railGeo;
    [-12.5, -10.95].forEach((rx) => {
      const rail = new THREE.Mesh(railGeo, this.oppSteelMat);
      rail.position.set(rx, -0.94, 0);
      cg.add(rail);
    });

    // 2. Opposite Island Platform (Platform 12/13 at x = -13.6 .. -19.8)
    const oppDeck = new THREE.Mesh(a.oppDeckGeo, this.oppDeckMat);
    oppDeck.position.set(-16.7, -0.525, 0);
    oppDeck.receiveShadow = true;

    const oppDropWall = new THREE.Mesh(a.oppDropWallGeo, this.oppWallMat);
    oppDropWall.position.set(-13.6, -0.525, 0);

    const oppTactile = new THREE.Mesh(a.oppTactileGeo, this.oppTactileMat);
    oppTactile.rotation.x = -Math.PI / 2;
    oppTactile.position.set(-13.98, 0.015, 0);

    const oppCanopy = new THREE.Mesh(a.oppCanopyGeo, this.oppRoofMat);
    oppCanopy.position.set(-16.7, 6.45, 0);

    const oppLightStrip = new THREE.Mesh(a.oppLightStripGeo, this.oppLightStripMat);
    oppLightStrip.position.set(-15.5, 6.26, 0);

    const oppCol = new THREE.Mesh(a.oppColGeo, this.oppSteelMat);
    oppCol.position.set(-16.9, 3.18, 0);

    cg.add(oppDeck, oppDropWall, oppTactile, oppCanopy, oppLightStrip, oppCol);

    // Alternating Opposite Platform JR Sign + Clock & Bench
    if (chunkIndex % 2 === 0) {
      const oppSign = new THREE.Mesh(a.oppSignGeo, this.oppDarkSteelMat);
      oppSign.position.set(-15.3, 4.7, 0);
      const oppSignFace = new THREE.Mesh(a.oppSignFaceGeo, this.oppSignMat);
      oppSignFace.rotation.y = Math.PI / 2;
      oppSignFace.position.set(-15.17, 4.7, 0);

      const oppClkCase = new THREE.Mesh(a.oppClkCaseGeo, this.oppDarkSteelMat);
      oppClkCase.rotation.z = Math.PI / 2;
      oppClkCase.position.set(-15.22, 4.7, 2.8);
      const oppClkDial = new THREE.Mesh(a.oppClkDialGeo, this.clockFaceMat);
      oppClkDial.rotation.y = Math.PI / 2;
      oppClkDial.position.set(-15.14, 4.7, 2.8);
      const rig = this.attachClockHands(cg, -15.13, 4.7, 2.8, Math.PI / 2);
      onClockRig?.(rig);

      cg.add(oppSign, oppSignFace, oppClkCase, oppClkDial);
    } else {
      const benchSeat = new THREE.Mesh(a.benchSeatGeo, this.oppBenchWoodMat);
      benchSeat.position.set(-16.4, 0.46, 3.2);
      const benchLegF = new THREE.Mesh(a.benchLegGeo, this.oppDarkSteelMat);
      benchLegF.position.set(-16.4, 0.21, 2.25);
      const benchLegB = benchLegF.clone();
      benchLegB.position.z = 4.15;
      cg.add(benchSeat, benchLegF, benchLegB);
    }

    // Subtle Left Platform Edge Arrival Signal Beacon beside queue area
    if (chunkIndex % 2 === 0) {
      const beacon = new THREE.Mesh(a.beaconGeo, this.edgeIndicatorMat);
      beacon.position.set(-7.05, 0.04, 2.2);
      cg.add(beacon);
      this.edgeBeacons.push(beacon);
    }
  }

  private buildCommuterTrain(textures: StationTextureSet): void {
    this.commuterTrainGroup.name = 'Stage1AnimatedCommuterTrain';
    this.commuterTrainGroup.position.set(-8.9, 1.05, this.trainAnchorZ);

    const shellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb8c4d4,
        normalMap: textures.metalNormal,
        roughness: 0.22,
        metalness: 0.86,
      })
    );
    const bodyPanelMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.stage1CommuterBody,
        normalMap: textures.stage1CommuterNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        emissive: 0x38bdf8,
        emissiveMap: textures.stage1CommuterBody,
        emissiveIntensity: 0.08,
        roughness: 0.24,
        metalness: 0.74,
        clearcoat: 0.65,
      })
    );
    const yamanoteGreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7cc124,
        emissive: 0x4d7c0f,
        emissiveIntensity: 0.18,
        roughness: 0.26,
        metalness: 0.32,
      })
    );
    const cabinGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.78,
        roughness: 0.4,
      })
    );
    const cabinFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
    );
    const doorLeafMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd1dce8,
        normalMap: textures.metalNormal,
        roughness: 0.18,
        metalness: 0.88,
      })
    );
    const doorGlassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b1526,
        emissive: 0x1e3a5f,
        emissiveIntensity: 0.32,
        roughness: 0.08,
        metalness: 0.52,
      })
    );
    const headlightMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
    );
    const taillightMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );

    // Shared coach geometries
    const coreBackGeo = this.trackGeo(new THREE.BoxGeometry(1.75, 3.24, 13.4));
    const pillarWallGeo = this.trackGeo(new THREE.BoxGeometry(1.16, 3.24, 2.75));
    const headerLintelGeo = this.trackGeo(new THREE.BoxGeometry(1.16, 0.92, 1.45));
    const lowerApronGeo = this.trackGeo(new THREE.BoxGeometry(1.16, 0.28, 1.45));
    const stripeGeo = this.trackGeo(new THREE.BoxGeometry(0.06, 0.18, 2.74));
    const windowGlowGeo = this.trackGeo(new THREE.PlaneGeometry(2.15, 0.94));
    const roofGeo = this.trackGeo(new THREE.BoxGeometry(2.68, 0.3, 13.4));
    const acPodGeo = this.trackGeo(new THREE.BoxGeometry(1.55, 0.3, 3.2));
    const underSkirtGeo = this.trackGeo(new THREE.BoxGeometry(2.35, 0.56, 13.0));
    const bogieGeo = this.trackGeo(new THREE.BoxGeometry(2.15, 0.42, 2.2));
    const gangwayGeo = this.trackGeo(new THREE.BoxGeometry(1.75, 2.45, 0.7));

    // Recessed vestibule & door geometries
    const vestCeilingGeo = this.trackGeo(new THREE.BoxGeometry(1.05, 0.12, 1.38));
    const vestFloorGeo = this.trackGeo(new THREE.BoxGeometry(1.05, 0.1, 1.38));
    const vestWallGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 2.1, 1.38));
    const doorGeo = this.trackGeo(new THREE.BoxGeometry(0.06, 2.08, 0.64));
    const doorWinGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.84, 0.38));
    const lampGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.18));

    const carCount = 5;
    const carSpacing = 14.0;
    const carCenterOffset = ((carCount - 1) * carSpacing) * 0.5;
    const doorOffsets = [-4.25, 0, 4.25];
    const pillarOffsets = [-5.88, -2.12, 2.12, 5.88];

    for (let c = 0; c < carCount; c++) {
      const car = new THREE.Group();
      const carZ = c * carSpacing - carCenterOffset;
      car.position.set(0, 0, carZ);

      // Left/back core spine + right wall piers with 3 open door bays
      const coreBack = new THREE.Mesh(coreBackGeo, shellMat);
      coreBack.position.set(-0.58, 0.85, 0);
      coreBack.castShadow = true;

      // Far side facade (-X)
      const farFacade = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(13.3, 3.16)),
        bodyPanelMat
      );
      farFacade.rotation.y = -Math.PI / 2;
      farFacade.position.set(-1.47, 0.85, 0);

      car.add(coreBack, farFacade);

      for (const pz of pillarOffsets) {
        const lenScale = Math.abs(pz) > 4 ? 0.56 : 1.0;
        const wallSeg = new THREE.Mesh(pillarWallGeo, shellMat);
        wallSeg.scale.z = lenScale;
        wallSeg.position.set(0.87, 0.85, pz);

        const stripe = new THREE.Mesh(stripeGeo, yamanoteGreenMat);
        stripe.scale.z = lenScale;
        stripe.position.set(1.46, 0.28, pz);

        car.add(wallSeg, stripe);
        if (Math.abs(pz) < 4) {
          const winFrame = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(0.03, 1.04, 2.26)),
            this.oppDarkSteelMat
          );
          winFrame.position.set(1.45, 1.18, pz);
          const win = new THREE.Mesh(windowGlowGeo, doorGlassMat);
          win.rotation.y = Math.PI / 2;
          win.position.set(1.47, 1.18, pz);
          const winPost = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(0.04, 1.0, 0.08)),
            shellMat
          );
          winPost.position.set(1.475, 1.18, pz);
          car.add(winFrame, win, winPost);
        }
      }

      // Three interactive sliding double doors + glowing cabin vestibules per car!
      for (const dz of doorOffsets) {
        const header = new THREE.Mesh(headerLintelGeo, shellMat);
        header.position.set(0.87, 2.01, dz);
        const lintelStripe = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.06, 0.16, 1.45)),
          yamanoteGreenMat
        );
        lintelStripe.position.set(1.46, 1.72, dz);

        const apron = new THREE.Mesh(lowerApronGeo, shellMat);
        apron.position.set(0.87, -0.63, dz);

        const vestCeil = new THREE.Mesh(vestCeilingGeo, cabinGlowMat);
        vestCeil.position.set(0.82, 1.52, dz);
        const vestFloor = new THREE.Mesh(vestFloorGeo, cabinFloorMat);
        vestFloor.position.set(0.82, -0.45, dz);
        const vestBack = new THREE.Mesh(vestWallGeo, cabinGlowMat);
        vestBack.position.set(0.32, 0.56, dz);

        const leftDoor = new THREE.Mesh(doorGeo, doorLeafMat);
        leftDoor.position.set(1.4, 0.54, dz - 0.33);
        const leftWin = new THREE.Mesh(doorWinGeo, doorGlassMat);
        leftWin.position.set(0, 0.3, 0);
        leftDoor.add(leftWin);

        const rightDoor = new THREE.Mesh(doorGeo, doorLeafMat);
        rightDoor.position.set(1.4, 0.54, dz + 0.33);
        const rightWin = new THREE.Mesh(doorWinGeo, doorGlassMat);
        rightWin.position.set(0, 0.3, 0);
        rightDoor.add(rightWin);

        const lamp = new THREE.Mesh(lampGeo, this.doorOffLampMat);
        lamp.position.set(1.47, 2.05, dz);

        car.add(
          header,
          lintelStripe,
          apron,
          vestCeil,
          vestFloor,
          vestBack,
          leftDoor,
          rightDoor,
          lamp
        );
        this.doorBays.push({ leftDoor, rightDoor, lamp });
      }

      const roof = new THREE.Mesh(roofGeo, shellMat);
      roof.position.set(0, 2.6, 0);
      [-3.4, 3.4].forEach((az) => {
        const ac = new THREE.Mesh(acPodGeo, this.oppDarkSteelMat);
        ac.position.set(0, 2.88, az);
        car.add(ac);
      });
      const underSkirt = new THREE.Mesh(underSkirtGeo, this.oppDarkSteelMat);
      underSkirt.position.set(0, -1.06, 0);
      [-4.4, 4.4].forEach((bz) => {
        const bogie = new THREE.Mesh(bogieGeo, this.oppDarkSteelMat);
        bogie.position.set(0, -1.36, bz);
        car.add(bogie);
      });
      car.add(roof, underSkirt);

      if (c < carCount - 1) {
        const gangway = new THREE.Mesh(gangwayGeo, this.oppDarkSteelMat);
        gangway.position.set(0, 0.68, 7.0);
        car.add(gangway);
      }

      // Front cab headlights (-Z end) & rear cab taillights (+Z end)
      if (c === 0) {
        const cabFace = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(2.86, 2.95, 0.25)),
          this.oppDarkSteelMat
        );
        cabFace.position.set(0, 0.88, -6.78);
        const cabWindow = new THREE.Mesh(
          this.trackGeo(new THREE.PlaneGeometry(2.35, 1.05)),
          doorGlassMat
        );
        cabWindow.rotation.y = Math.PI;
        cabWindow.position.set(0, 1.52, -6.92);
        const destLed = new THREE.Mesh(
          this.trackGeo(new THREE.PlaneGeometry(1.15, 0.26)),
          this.doorOpenLampMat
        );
        destLed.rotation.y = Math.PI;
        destLed.position.set(-0.45, 2.15, -6.92);
        car.add(cabFace, cabWindow, destLed);
        [-0.95, 0.95].forEach((hx) => {
          const hl = new THREE.Mesh(
            this.trackGeo(new THREE.SphereGeometry(0.14, 8, 8)),
            headlightMat
          );
          hl.position.set(hx, 0.22, -6.94);
          car.add(hl);
        });
      }
      if (c === carCount - 1) {
        [-0.95, 0.95].forEach((hx) => {
          const tl = new THREE.Mesh(
            this.trackGeo(new THREE.SphereGeometry(0.13, 8, 8)),
            taillightMat
          );
          tl.position.set(hx, 0.22, 6.82);
          car.add(tl);
        });
      }

      this.commuterTrainGroup.add(car);
    }

    this.root.add(this.commuterTrainGroup);
  }

  private buildExpressTrain(textures: StationTextureSet): void {
    this.expressTrainGroup.name = 'Stage1Track2Express';
    this.expressTrainGroup.position.set(-11.75, 1.05, this.expressRelZ);

    const bodyMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.stage1CommuterBody,
        emissive: 0x38bdf8,
        emissiveMap: textures.stage1CommuterBody,
        emissiveIntensity: 0.14,
        roughness: 0.22,
        metalness: 0.76,
        clearcoat: 0.72,
      })
    );
    const coachGeo = this.trackGeo(new THREE.BoxGeometry(2.6, 3.15, 13.5));
    const headGlowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    for (let c = -1; c <= 1; c++) {
      const m = new THREE.Mesh(coachGeo, bodyMat);
      m.position.set(0, 0.82, c * 14.0);
      this.expressTrainGroup.add(m);
    }
    [-0.7, 0.7].forEach((hx) => {
      const hl = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.16, 8, 8)),
        headGlowMat
      );
      hl.position.set(hx, 0.25, 20.85);
      this.expressTrainGroup.add(hl);
    });
    this.root.add(this.expressTrainGroup);
  }

  private drawDepartureBoard(elapsed: number): void {
    const ctx = this.depCtx;
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 248);

    // Header bar with live ticking clock
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(12, 12, 488, 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('発車案内  DEPARTURES', 22, 35);

    const totalSec = Math.floor(8 * 3600 + 41 * 60 + 25 + elapsed);
    const hh = String(Math.floor(totalSec / 3600) % 24).padStart(2, '0');
    const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 18px monospace';
    ctx.fillText(`${hh}:${mm}:${ss}`, 402, 35);

    const blinkOn = Math.floor(elapsed * 2.4) % 2 === 0;
    const statusLabel =
      this.phase === 'arriving'
        ? blinkOn
          ? '接近中'
          : 'まもなく'
        : this.phase === 'doors_opening' || this.phase === 'doors_open'
          ? '停車中'
          : this.phase === 'doors_closing'
            ? blinkOn
              ? 'ドア閉'
              : '発車!!'
            : '発車済';

    const statusColor =
      this.phase === 'doors_open' || this.phase === 'doors_opening'
        ? '#4ade80'
        : this.phase === 'doors_closing'
          ? '#ef4444'
          : '#f97316';

    SCHEDULE_ROWS.forEach((r, idx) => {
      const y = 74 + idx * 36;
      ctx.fillStyle = r.color;
      ctx.fillRect(18, y - 18, 12, 24);
      ctx.font = '700 20px "Noto Sans JP", sans-serif';
      ctx.fillText(r.line, 38, y + 1);
      ctx.fillStyle = '#facc15';
      ctx.fillText(r.dest, 154, y + 1);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(r.time, 326, y + 1);

      if (idx === 0) {
        ctx.fillStyle = statusColor;
        ctx.fillText(statusLabel, 412, y + 1);
      } else if (idx === 2) {
        ctx.fillStyle = blinkOn ? '#38bdf8' : '#facc15';
        ctx.fillText('14番線', 412, y + 1);
      } else {
        ctx.fillStyle = '#f97316';
        ctx.fillText(idx === 1 ? '快速' : '各駅', 418, y + 1);
      }
    });

    // Bottom live scrolling LED ticker strip
    ctx.fillStyle = '#090e1c';
    ctx.fillRect(14, 210, 484, 34);
    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 212, 480, 30);
    ctx.clip();
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 18px "Noto Sans JP", sans-serif';
    const textWidth = ctx.measureText(DEPARTURE_TICKER_TEXT).width || 720;
    const xPos = 496 - (this.depTickerOffset % (textWidth + 40));
    ctx.fillText(DEPARTURE_TICKER_TEXT, xPos, 233);
    ctx.fillText(DEPARTURE_TICKER_TEXT, xPos + textWidth + 24, 233);
    ctx.restore();

    // Subtle LED scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 256; y += 4) {
      ctx.fillRect(0, y, 512, 1);
    }
    this.departureBoardTex.needsUpdate = true;
  }

  public getTrainSnapshot(): Stage1TrainSnapshot {
    return {
      phase: this.phase,
      trainCenterZ: this.commuterTrainGroup.position.z,
      doorOpenRatio: this.doorOpenRatio,
    };
  }

  public reset(playerZ = 0): void {
    this.phase = 'arriving';
    this.phaseTimer = 0;
    this.trainAnchorZ = playerZ - 18;
    this.doorOpenRatio = 0;
    this.commuterTrainGroup.visible = true;
    this.commuterTrainGroup.position.z = this.trainAnchorZ + 22;
    this.expressRelZ = -48;
    this.expressTrainGroup.position.z = playerZ + this.expressRelZ;
    this.depTickerOffset = 0;
    this.depRedrawAccum = 0;
    this.drawDepartureBoard(0);
  }

  public update(playerZ: number, elapsed: number, delta: number): void {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.0001, delta));

    // 1. Update animated station clocks (start at 08:41:25)
    const clockTime = 8 * 3600 + 41 * 60 + 25 + elapsed;
    const secAngle = -((clockTime % 60) / 60) * Math.PI * 2;
    const minAngle = -(((clockTime / 60) % 60) / 60) * Math.PI * 2;
    const hourAngle = -(((clockTime / 3600) % 12) / 12) * Math.PI * 2;
    for (const clk of this.clocks) {
      clk.secondPivot.rotation.z = secAngle;
      clk.minutePivot.rotation.z = minAngle;
      clk.hourPivot.rotation.z = hourAngle;
      clk.secondPivot.updateMatrix();
      clk.minutePivot.updateMatrix();
      clk.hourPivot.updateMatrix();
    }

    // 2. Update live scrolling Departure Board (throttled per quality tier)
    this.depTickerOffset += dt * 78;
    this.depRedrawAccum += dt;
    const depInterval =
      this.tier === 'low' ? 0.25 : this.tier === 'medium' ? 0.12 : 0.065;
    if (this.depRedrawAccum >= depInterval) {
      this.depRedrawAccum = 0;
      this.drawDepartureBoard(elapsed);
    }

    // 3. Update Track 1 Dynamic Commuter Train (Arrival -> Open Doors -> Dwell -> Close Doors -> Departure)
    this.phaseTimer += dt;
    const nearFinale = playerZ < -(this.totalDistance - 68);

    // If player outran the current parked train, bring the next incoming train cleanly ahead
    if (
      !nearFinale &&
      playerZ < this.trainAnchorZ - 46 &&
      this.phase !== 'arriving'
    ) {
      this.phase = 'arriving';
      this.phaseTimer = 0;
      this.doorOpenRatio = 0;
      this.trainAnchorZ = Math.max(-(this.totalDistance - 90), playerZ - 26);
    }

    if (this.phase === 'arriving') {
      const dur = 1.9;
      const t = Math.min(1, this.phaseTimer / dur);
      const easeOut = 1 - Math.pow(1 - t, 3);
      this.commuterTrainGroup.visible = true;
      this.commuterTrainGroup.position.z = THREE.MathUtils.lerp(
        this.trainAnchorZ + 24,
        this.trainAnchorZ,
        easeOut
      );
      this.doorOpenRatio = 0;
      if (t >= 1) {
        this.phase = 'doors_opening';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'doors_opening') {
      const dur = 0.85;
      const t = Math.min(1, this.phaseTimer / dur);
      this.doorOpenRatio = t * t * (3 - 2 * t);
      this.commuterTrainGroup.position.z = this.trainAnchorZ;
      if (t >= 1) {
        this.phase = 'doors_open';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'doors_open') {
      this.doorOpenRatio = 1;
      this.commuterTrainGroup.position.z = this.trainAnchorZ;
      if (this.phaseTimer >= 4.2 || nearFinale) {
        this.phase = 'doors_closing';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'doors_closing') {
      const dur = 1.0;
      const t = Math.min(1, this.phaseTimer / dur);
      this.doorOpenRatio = 1 - t * t * (3 - 2 * t);
      this.commuterTrainGroup.position.z = this.trainAnchorZ;
      if (t >= 1) {
        this.phase = 'departing';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'departing') {
      const dur = 3.0;
      const t = Math.min(1, this.phaseTimer / dur);
      this.doorOpenRatio = 0;
      const accelDist = t * t * t * 62;
      this.commuterTrainGroup.position.z = this.trainAnchorZ - accelDist;
      if (t >= 1) {
        this.phase = 'gap';
        this.phaseTimer = 0;
        this.commuterTrainGroup.visible = false;
      }
    } else {
      // 'gap' — brief open view across tracks to Opposite Platform before next arrival
      this.doorOpenRatio = 0;
      if (!nearFinale && this.phaseTimer >= 1.2) {
        this.phase = 'arriving';
        this.phaseTimer = 0;
        this.trainAnchorZ = Math.max(-(this.totalDistance - 90), playerZ - 24);
      }
    }

    // Apply door slide offsets & door status lamps
    const slideDist = this.doorOpenRatio * 0.56;
    const blinkAmber = Math.sin(elapsed * 18) > 0;
    const lampMat =
      this.phase === 'doors_open' || this.phase === 'doors_opening'
        ? this.doorOpenLampMat
        : this.phase === 'doors_closing'
          ? blinkAmber
            ? this.doorClosingLampMat
            : this.doorOffLampMat
          : this.doorOffLampMat;

    for (let i = 0; i < this.doorBays.length; i++) {
      const bay = this.doorBays[i];
      const bayIndexInCar = i % 3;
      const baseZ = bayIndexInCar === 0 ? -4.25 : bayIndexInCar === 1 ? 0 : 4.25;
      bay.leftDoor.position.z = baseZ - 0.33 - slideDist;
      bay.rightDoor.position.z = baseZ + 0.33 + slideDist;
      bay.lamp.material = lampMat;
    }

    // Platform safety signal beacon pulse
    if (this.phase === 'arriving' || this.phase === 'doors_closing') {
      this.edgeIndicatorMat.color.setHex(0xf59e0b);
      this.edgeIndicatorMat.emissive.setHex(0xf59e0b);
      this.edgeIndicatorMat.emissiveIntensity = 0.45 + Math.max(0, Math.sin(elapsed * 10)) * 0.75;
    } else if (this.phase === 'doors_open' || this.phase === 'doors_opening') {
      this.edgeIndicatorMat.color.setHex(0x4ade80);
      this.edgeIndicatorMat.emissive.setHex(0x22c55e);
      this.edgeIndicatorMat.emissiveIntensity = 0.9;
    } else {
      this.edgeIndicatorMat.emissiveIntensity = 0.22;
    }

    // 4. Update Track 2 Far Express Train
    this.expressRelZ += dt * 34;
    if (this.expressRelZ > 85) {
      this.expressRelZ = -105;
    }
    this.expressTrainGroup.visible = !nearFinale;
    this.expressTrainGroup.position.z = playerZ + this.expressRelZ;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.departureBoardTex.dispose();
    this.clockDialTex.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
    this.clocks.length = 0;
    this.doorBays.length = 0;
    this.edgeBeacons.length = 0;
  }
}
