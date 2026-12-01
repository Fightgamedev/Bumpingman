import * as THREE from 'three';
import { STATION_ZONES, StationZoneDef, TOTAL_TRACK_DISTANCE } from '../types/game';
import { StationTextureSet } from './textures';

export const LANE_XS = [-4.4, -2.2, 0, 2.2, 4.4] as const;

export interface RunnerObstacle {
  id: string;
  label: string;
  lane: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'jump' | 'slide' | 'full';
}

export interface TicketGateTrigger {
  x: number;
  z: number;
}

export interface EscalatorStrip {
  lane: number;
  minZ: number;
  maxZ: number;
}

interface WorldChunk {
  centerZ: number;
  group: THREE.Group;
}

export interface RunnerWorldResult {
  group: THREE.Group;
  obstacles: RunnerObstacle[];
  gateTriggers: TicketGateTrigger[];
  escalatorStrips: EscalatorStrip[];
  getZoneAtDistance: (distMeters: number) => StationZoneDef;
  update: (playerZ: number, elapsed: number, delta: number) => void;
  updateFinaleTrain: (
    mode: 'idle' | 'caught_train' | 'missed_train',
    finaleTimer: number,
    delta: number
  ) => void;
  resetTrain: () => void;
}

export function buildRunnerWorld(textures: StationTextureSet): RunnerWorldResult {
  const group = new THREE.Group();
  const obstacles: RunnerObstacle[] = [];
  const gateTriggers: TicketGateTrigger[] = [];
  const escalatorStrips: EscalatorStrip[] = [];
  const chunks: WorldChunk[] = [];
  const animatedChevronStrips: THREE.Mesh[] = [];

  // Shared geometries & materials (pooled across chunks -> minimal VRAM & zero runtime GC)
  const chunkLen = 15;
  const floorGeo = new THREE.PlaneGeometry(16.5, chunkLen);
  const sideWalkGeo = new THREE.BoxGeometry(5.5, 0.25, chunkLen);
  const tactileGeo = new THREE.PlaneGeometry(0.65, chunkLen);
  const wallGeo = new THREE.BoxGeometry(0.9, 8.2, chunkLen);
  const lowWallGeo = new THREE.BoxGeometry(0.6, 1.25, chunkLen);
  const headerWallGeo = new THREE.BoxGeometry(0.6, 2.2, chunkLen);
  const guardRailGeo = new THREE.BoxGeometry(0.08, 0.08, chunkLen);
  const ceilingGeo = new THREE.PlaneGeometry(24, chunkLen);
  const beamGeo = new THREE.BoxGeometry(20, 0.4, 0.45);
  const lightGeo = new THREE.BoxGeometry(2.4, 0.12, 0.65);

  const floorMats = new Map<string, THREE.MeshStandardMaterial>();
  for (const zone of STATION_ZONES) {
    const m = new THREE.MeshStandardMaterial({
      color: zone.floorColor,
      map: textures.floorTile,
      roughness: 0.28,
      metalness: 0.14,
    });
    floorMats.set(zone.id, m);
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.68,
    metalness: 0.08,
  });
  const guardRailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.8,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.6,
    metalness: 0.08,
  });
  const tacMat = new THREE.MeshStandardMaterial({
    map: textures.tactileYellow,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.78,
    metalness: 0.08,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.4,
    metalness: 0.6,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const laneLineMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.35,
  });

  // Obstacle shared materials
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.75 });
  const gateBodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.75 });
  const gateFlapMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const icReaderMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
  });
  const greenLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.85,
  });
  const warnBannerMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  const warnStripeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
  });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 });
  const posterMat = new THREE.MeshStandardMaterial({
    map: textures.adPosterTrain,
    emissive: 0xffffff,
    emissiveMap: textures.adPosterTrain,
    emissiveIntensity: 0.22,
  });
  const escalatorMat = new THREE.MeshStandardMaterial({
    map: textures.escalatorChevron,
    emissive: 0x38bdf8,
    emissiveMap: textures.escalatorChevron,
    emissiveIntensity: 0.72,
    roughness: 0.26,
    metalness: 0.15,
  });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.7 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.82,
  });
  const wallRibMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.38,
    metalness: 0.55,
  });
  const ramenSignMat = new THREE.MeshStandardMaterial({
    map: textures.ramenShopSign,
    emissive: 0xffffff,
    emissiveMap: textures.ramenShopSign,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  const bentoSignMat = new THREE.MeshStandardMaterial({
    map: textures.bentoShopSign,
    emissive: 0xffffff,
    emissiveMap: textures.bentoShopSign,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  const getZoneAtDistance = (distMeters: number): StationZoneDef => {
    const d = Math.max(0, Math.min(TOTAL_TRACK_DISTANCE, distMeters));
    for (const z of STATION_ZONES) {
      if (d >= z.startDist && d <= z.endDist) return z;
    }
    return STATION_ZONES[STATION_ZONES.length - 1];
  };

  // Helper to place obstacles in a specific lane at world Z
  const addJumpBench = (cg: THREE.Group, lane: number, z: number, id: string, label: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.62), woodMat);
    seat.position.y = 0.56;
    seat.castShadow = true;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.48, 0.5), steelMat);
    legs.position.y = 0.24;
    b.add(seat, legs);
    cg.add(b);
    obstacles.push({
      id,
      label,
      lane,
      minX: x - 0.76,
      maxX: x + 0.76,
      minZ: worldZ - 0.30,
      maxZ: worldZ + 0.30,
      kind: 'jump',
    });
  };

  const addJumpLuggageStack = (cg: THREE.Group, lane: number, z: number, id: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.75), crateMat);
    c1.position.y = 0.28;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 0.55), gateFlapMat);
    c2.position.y = 0.72;
    g.add(c1, c2);
    cg.add(g);
    obstacles.push({
      id,
      label: 'Luggage Stack',
      lane,
      minX: x - 0.72,
      maxX: x + 0.72,
      minZ: worldZ - 0.34,
      maxZ: worldZ + 0.34,
      kind: 'jump',
    });
  };

  const addSlideGantry = (cg: THREE.Group, lane: number, z: number, id: string, label: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    // Two slender side posts so the lane looks clearly slide-under
    [-0.95, 0.95].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 8), steelMat);
      post.position.set(px, 1.35, 0);
      g.add(post);
    });
    // Low overhead bar (bottom at y = 1.15m -> standing player hits, sliding player clears!)
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.75, 0.36), warnBannerMat);
    bar.position.y = 1.6;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.07, 0.14, 0.38), warnStripeMat);
    trim.position.y = 1.28;
    g.add(bar, trim);
    cg.add(g);
    obstacles.push({
      id,
      label,
      lane,
      minX: x - 0.78,
      maxX: x + 0.78,
      minZ: worldZ - 0.22,
      maxZ: worldZ + 0.22,
      kind: 'slide',
    });
  };

  const addFullPillar = (cg: THREE.Group, lane: number, z: number, id: string) => {
    const x = LANE_XS[lane];
    const worldZ = cg.position.z + z;
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 7.6, 12), pillarMat);
    shaft.position.y = 3.8;
    shaft.castShadow = true;
    const ad = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.7, 1.06), posterMat);
    ad.position.y = 2.0;
    p.add(shaft, ad);
    cg.add(p);
    obstacles.push({
      id,
      label: 'Station Pillar',
      lane,
      minX: x - 0.52,
      maxX: x + 0.52,
      minZ: worldZ - 0.52,
      maxZ: worldZ + 0.52,
      kind: 'full',
    });
  };

  const addOverheadSignGantry = (cg: THREE.Group, zOffset: number, withDepartureBoard: boolean) => {
    const gantry = new THREE.Group();
    gantry.position.set(0, 5.4, zOffset);
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(11.8, 1.75, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.5 })
    );
    const signFrontMat = new THREE.MeshStandardMaterial({
      map: textures.jrOverheadSign,
      emissive: 0xffffff,
      emissiveMap: textures.jrOverheadSign,
      emissiveIntensity: 0.48,
      roughness: 0.3,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.65), signFrontMat);
    front.position.z = 0.16;
    gantry.add(signBox, front);

    if (withDepartureBoard) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 1.25, 0.25),
        new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.35 })
      );
      board.position.set(0, -1.55, 0);
      const led = new THREE.Mesh(
        new THREE.PlaneGeometry(3.85, 1.15),
        new THREE.MeshStandardMaterial({
          map: textures.departureBoard,
          emissive: 0xffffff,
          emissiveMap: textures.departureBoard,
          emissiveIntensity: 0.7,
        })
      );
      led.position.set(0, -1.55, 0.14);
      gantry.add(board, led);
    }
    cg.add(gantry);
  };

  // Build chunks from z = +15 to z = -540 (37 chunks of 15m)
  const totalChunks = 37;
  for (let i = 0; i < totalChunks; i++) {
    const centerZ = 7.5 - i * chunkLen;
    const distStart = Math.max(0, -centerZ);
    const zone = getZoneAtDistance(distStart);
    const cg = new THREE.Group();
    cg.position.set(0, 0, centerZ);

    // Main track floor
    const fMesh = new THREE.Mesh(floorGeo, floorMats.get(zone.id)!);
    fMesh.rotation.x = -Math.PI / 2;
    fMesh.receiveShadow = true;
    cg.add(fMesh);

    // Subtle lane divider lines
    [-3.3, -1.1, 1.1, 3.3].forEach((lx) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.08, chunkLen), laneLineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(lx, 0.012, 0);
      cg.add(line);
    });

    // Yellow tactile edge strips
    [-5.65, 5.65].forEach((tx) => {
      const tac = new THREE.Mesh(tactileGeo, tacMat);
      tac.rotation.x = -Math.PI / 2;
      tac.position.set(tx, 0.016, 0);
      cg.add(tac);
    });

    // Sidewalks & panoramic express-track viewing walls
    // Open windowed galleries let blurred express trains & station lights rocket past!
    const leftSide = new THREE.Mesh(sideWalkGeo, sidewalkMat);
    leftSide.position.set(-8.6, 0.125, 0);
    leftSide.receiveShadow = true;
    const leftRib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 8.2, 0.55), wallRibMat);
    leftRib.position.set(-10.6, 4.1, 0);
    if (zone.id === 'shopping_corridor') {
      const leftWall = new THREE.Mesh(wallGeo, wallMat);
      leftWall.position.set(-11.2, 4.1, 0);
      cg.add(leftSide, leftWall, leftRib);
    } else {
      const leftLow = new THREE.Mesh(lowWallGeo, wallMat);
      leftLow.position.set(-11.0, 0.625, 0);
      const leftTop = new THREE.Mesh(headerWallGeo, wallMat);
      leftTop.position.set(-11.0, 7.1, 0);
      const leftRail = new THREE.Mesh(guardRailGeo, guardRailMat);
      leftRail.position.set(-10.85, 1.55, 0);
      cg.add(leftSide, leftLow, leftTop, leftRail, leftRib);
    }

    if (zone.id !== 'platform') {
      const rightSide = new THREE.Mesh(sideWalkGeo, sidewalkMat);
      rightSide.position.set(8.6, 0.125, 0);
      rightSide.receiveShadow = true;
      const rightRib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 8.2, 0.55), wallRibMat);
      rightRib.position.set(10.6, 4.1, 0);
      if (zone.id === 'shopping_corridor') {
        const rightWall = new THREE.Mesh(wallGeo, wallMat);
        rightWall.position.set(11.2, 4.1, 0);
        cg.add(rightSide, rightWall, rightRib);
      } else {
        const rightLow = new THREE.Mesh(lowWallGeo, wallMat);
        rightLow.position.set(11.0, 0.625, 0);
        const rightTop = new THREE.Mesh(headerWallGeo, wallMat);
        rightTop.position.set(11.0, 7.1, 0);
        const rightRail = new THREE.Mesh(guardRailGeo, guardRailMat);
        rightRail.position.set(10.85, 1.55, 0);
        cg.add(rightSide, rightLow, rightTop, rightRail, rightRib);
      }
    }

    // Zone-specific ceiling height & lighting
    const ceilH =
      zone.id === 'shopping_corridor' || zone.id === 'long_corridor' ? 6.4 : 8.2;
    const roof = new THREE.Mesh(ceilingGeo, roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, ceilH, 0);
    cg.add(roof);

    // Accent light strips / beams
    const accentMat = new THREE.MeshStandardMaterial({
      color: zone.accentColor,
      emissive: zone.accentColor,
      emissiveIntensity: 0.7,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, ceilH - 0.3, 0);
    const accentTrim = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 0.25), accentMat);
    accentTrim.position.set(0, ceilH - 0.55, 0);
    cg.add(beam, accentTrim);

    [-4.2, 0, 4.2].forEach((lx) => {
      const lp = new THREE.Mesh(lightGeo, lightMat);
      lp.position.set(lx, ceilH - 0.12, -3.5);
      const lp2 = new THREE.Mesh(lightGeo, lightMat);
      lp2.position.set(lx, ceilH - 0.12, 3.5);
      cg.add(lp, lp2);
    });

    // Zone-specific architecture & obstacles
    if (zone.id === 'entrance') {
      if (i % 2 === 1) {
        // KIOSK store on left sidewalk
        const kiosk = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 2.7, 8.5),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
        );
        kiosk.position.set(-8.2, 1.35, 0);
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.25, 0.95, 8.6),
          new THREE.MeshStandardMaterial({
            map: textures.kioskSign,
            emissive: 0x16a34a,
            emissiveMap: textures.kioskSign,
            emissiveIntensity: 0.4,
          })
        );
        sign.position.set(-6.9, 2.9, 0);
        cg.add(kiosk, sign);
      } else {
        // Vending machines on right
        [-2.2, 2.2].forEach((vz, idx) => {
          const tex = idx === 0 ? textures.vendingBlue : textures.vendingRed;
          const vm = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 2.2, 1.3),
            new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 })
          );
          vm.position.set(7.4, 1.1, vz);
          cg.add(vm);
        });
      }
      if (i === 1) addOverheadSignGantry(cg, 0, true);
      if (i >= 3) {
        addJumpBench(cg, i % 5, -2, `ent-bench-${i}`, 'Entrance Bench');
        addFullPillar(cg, (i + 2) % 5, 4, `ent-pil-${i}`);
      }
    } else if (zone.id === 'ticket_gates') {
      // Automatic Ticket Gates row every second chunk
      if (i % 2 === 0) {
        const closedLane1 = (i * 2) % 5;
        const closedLane2 = (i * 2 + 3) % 5;
        // Gate dividers between lanes
        [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].forEach((gx) => {
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.0, 2.1), gateBodyMat);
          chassis.position.set(gx, 0.5, 0);
          const reader = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.32), icReaderMat);
          reader.position.set(gx, 1.03, 0.55);
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.05), greenLedMat);
          led.position.set(gx, 0.85, 1.07);
          cg.add(chassis, reader, led);
        });
        for (let l = 0; l < 5; l++) {
          const lx = LANE_XS[l];
          if (l === closedLane1 || l === closedLane2) {
            const flap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.65, 0.16), gateFlapMat);
            flap.position.set(lx, 0.42, 0);
            cg.add(flap);
            obstacles.push({
              id: `gate-flap-${i}-${l}`,
              label: 'Closed Ticket Gate',
              lane: l,
              minX: lx - 0.76,
              maxX: lx + 0.76,
              minZ: centerZ - 0.22,
              maxZ: centerZ + 0.22,
              kind: 'jump',
            });
          } else {
            gateTriggers.push({ x: lx, z: centerZ });
          }
        }
      } else if (i === 7) {
        addSlideGantry(cg, (i + 1) % 5, 0, `gate-slide-${i}`, 'Ticket Overhead Sign');
      }
    } else if (zone.id === 'shopping_corridor') {
      // Ramen stalls, red lanterns, illuminated shopfront neon signs
      [-7.5, 7.5].forEach((sx, sideIdx) => {
        const shop = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 3.1, 10),
          new THREE.MeshStandardMaterial({
            color: sideIdx === 0 ? 0xfff7ed : 0xfef2f2,
            roughness: 0.35,
          })
        );
        shop.position.set(sx, 1.55, 0);
        cg.add(shop);

        const signPanel = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 1.45),
          sideIdx === 0 ? ramenSignMat : bentoSignMat
        );
        signPanel.position.set(sx > 0 ? 6.06 : -6.06, 2.55, 0);
        signPanel.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        cg.add(signPanel);

        // Warm shop counter window glow strip
        const counterStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.22, 9.2),
          warnBannerMat
        );
        counterStrip.position.set(sx > 0 ? 6.08 : -6.08, 1.15, 0);
        cg.add(counterStrip);

        // Hanging red izakaya/ramen lanterns
        [-3.2, 0, 3.2].forEach((lz) => {
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), lanternMat);
          lantern.scale.set(0.85, 1.3, 0.85);
          lantern.position.set(sx > 0 ? 5.85 : -5.85, 3.25, lz);
          cg.add(lantern);
        });
      });
      if (i === 12) addSlideGantry(cg, i % 5, -2.5, `shop-slide-${i}`, 'Mall Sale Banner');
      if (i % 2 === 1) addJumpLuggageStack(cg, (i + 2) % 5, 3.0, `shop-lug-${i}`);
      if (i % 2 === 0) addFullPillar(cg, (i + 4) % 5, -5.0, `shop-pil-${i}`);
    } else if (zone.id === 'concourse') {
      if (i % 2 === 0) addOverheadSignGantry(cg, 0, true);
      // Sakura Tokyo illuminated side billboards
      const bb = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 4.6, 2.4),
        new THREE.MeshStandardMaterial({
          map: textures.sakuraBillboard,
          emissive: 0xffffff,
          emissiveMap: textures.sakuraBillboard,
          emissiveIntensity: 0.5,
        })
      );
      bb.position.set(6.5, 2.3, 0);
      cg.add(bb);

      if (i % 2 === 0) addFullPillar(cg, i % 5, -3.5, `conc-pil-${i}`);
      if (i % 2 === 1) addJumpBench(cg, (i + 2) % 5, 2.0, `conc-bench-${i}`, 'Concourse Bench');
      if (i === 18) addSlideGantry(cg, (i + 3) % 5, 4.5, `conc-slide-${i}`, 'Low Signage');
    } else if (zone.id === 'escalators') {
      // Glowing moving escalator boost strips on 2 lanes!
      const boostLane1 = i % 5;
      const boostLane2 = (i + 2) % 5;
      [boostLane1, boostLane2].forEach((bl) => {
        const bx = LANE_XS[bl];
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(1.75, chunkLen - 1.5),
          escalatorMat
        );
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(bx, 0.022, 0);
        cg.add(strip);
        animatedChevronStrips.push(strip);

        // Low escalator handrails
        [-0.95, 0.95].forEach((rx) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, chunkLen - 2), steelMat);
          rail.position.set(bx + rx, 0.425, 0);
          cg.add(rail);
        });

        escalatorStrips.push({
          lane: bl,
          minZ: centerZ - (chunkLen - 1.5) * 0.5,
          maxZ: centerZ + (chunkLen - 1.5) * 0.5,
        });
      });

      if (i % 2 === 1) addJumpLuggageStack(cg, (i + 3) % 5, 3.5, `esc-lug-${i}`);
    } else if (zone.id === 'long_corridor') {
      // High-intensity express corridor with clean spacing and 1 signature clearance beam
      if (i === 28) addSlideGantry(cg, i % 5, -3.5, `corr-slide1-${i}`, 'Express Beam');
      if (i % 2 === 0) addJumpBench(cg, (i + 1) % 5, 0, `corr-jump-${i}`, 'Corridor Barrier');
      if (i % 2 === 1) addFullPillar(cg, (i + 3) % 5, 3.5, `corr-pil-${i}`);
    } else if (zone.id === 'platform') {
      if (i === totalChunks - 5) addOverheadSignGantry(cg, 0, true);
      if (i % 2 === 0 && centerZ > -508) {
        addJumpLuggageStack(cg, i % 4, 0, `plat-lug-${i}`);
      }
    }

    chunks.push({ centerZ, group: cg });
    group.add(cg);
  }

  // ---------------- PLATFORM 14 & SHINKANSEN FINALE (Z = -465 to -555) ----------------
  const platformGroup = new THREE.Group();
  const trackBed = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 105),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
  );
  trackBed.rotation.x = -Math.PI / 2;
  trackBed.position.set(11.5, -1.0, -505);
  platformGroup.add(trackBed);

  [8.4, 10.1].forEach((rx) => {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.14, 105),
      steelMat
    );
    rail.position.set(rx, -0.92, -505);
    platformGroup.add(rail);
  });

  // Glowing "08:45 SHINKANSEN BOARDING" Archway at Z = -520
  const finishBannerMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    emissive: 0x22c55e,
    emissiveIntensity: 0.75,
  });
  const finishArch = new THREE.Mesh(new THREE.BoxGeometry(12, 0.85, 0.45), finishBannerMat);
  finishArch.position.set(0, 4.4, -TOTAL_TRACK_DISTANCE);
  platformGroup.add(finishArch);

  // Sleek 08:45 Shinkansen Bullet Train parked beside Platform 14 (X = 8.9, Z = -520)
  const trainGroup = new THREE.Group();
  const trainStartZ = -520;
  trainGroup.position.set(8.6, -0.82, trainStartZ);

  const trainCarMat = new THREE.MeshStandardMaterial({
    map: textures.shinkansenBody,
    roughness: 0.22,
    metalness: 0.35,
  });
  const trainWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.3,
  });

  for (let c = -1; c <= 1; c++) {
    const coach = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 13.5), trainCarMat);
    coach.position.set(0, 1.45, c * 14.1);
    coach.castShadow = true;
    trainGroup.add(coach);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.45, 5.2, 16), trainWhiteMat);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(0.98, 1, 0.88);
  nose.position.set(0, 1.22, -23.2);
  trainGroup.add(nose);

  const rearNose = nose.clone();
  rearNose.rotation.x = Math.PI / 2;
  rearNose.position.set(0, 1.22, 23.2);
  trainGroup.add(rearNose);

  // Glowing Boarding Door Portal on the left face of center coach (facing platform!)
  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  doorGlow.rotation.y = -Math.PI / 2;
  doorGlow.position.set(-1.42, 1.3, 0);
  trainGroup.add(doorGlow);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.25,
    metalness: 0.4,
  });
  const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.9), doorPanelMat);
  const doorRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.9), doorPanelMat);
  doorLeft.position.set(-1.46, 1.3, -1.25); // open position
  doorRight.position.set(-1.46, 1.3, 1.25); // open position
  trainGroup.add(doorLeft, doorRight);

  platformGroup.add(trainGroup);
  group.add(platformGroup);

  // ---------------- DYNAMIC PASSING TOKYO EXPRESS TRAINS & BLURRED LIGHTS ----------------
  interface PassingTrain {
    mesh: THREE.Group;
    x: number;
    relZ: number;
    speed: number; // +Z oncoming toward camera, -Z overtaking forward
    wrapRange: number;
  }

  const passingTrains: PassingTrain[] = [];
  const trainHullMat = new THREE.MeshStandardMaterial({
    map: textures.blurredTrainSide,
    emissive: 0xffffff,
    emissiveMap: textures.blurredTrainSide,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });
  const headStreakMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tailStreakMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cabinHaloMat = new THREE.MeshBasicMaterial({
    map: textures.lightStreak,
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const buildPassingExpress = (
    x: number,
    initialRelZ: number,
    speed: number,
    stripeTint: number
  ) => {
    const tGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, 32), trainHullMat);
    hull.position.y = 2.6;
    tGroup.add(hull);

    // Tinted blurred cabin light halo along the station-facing flank
    const sideHalo = new THREE.Mesh(new THREE.PlaneGeometry(36, 2.2), cabinHaloMat.clone());
    (sideHalo.material as THREE.MeshBasicMaterial).color.setHex(stripeTint);
    sideHalo.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
    sideHalo.position.set(x > 0 ? -1.45 : 1.45, 2.8, 0);
    tGroup.add(sideHalo);

    // Long motion-blurred headlight & tail-light streaks
    const leadZ = speed > 0 ? 18 : -18;
    const trailZ = -leadZ;
    [-0.75, 0.75].forEach((lx) => {
      const hBeam = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.15), headStreakMat);
      hBeam.rotation.y = Math.PI / 2;
      hBeam.position.set(lx, 1.75, leadZ);
      tGroup.add(hBeam);

      const tBeam = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.15), tailStreakMat);
      tBeam.rotation.y = Math.PI / 2;
      tBeam.position.set(lx, 2.1, trailZ);
      tGroup.add(tBeam);
    });

    tGroup.position.set(x, 0, initialRelZ);
    group.add(tGroup);
    passingTrains.push({
      mesh: tGroup,
      x,
      relZ: initialRelZ,
      speed,
      wrapRange: 95,
    });
  };

  // Right adjacent Yamanote / Chuo / Keihin-Tohoku express track outside the glass bays
  buildPassingExpress(13.8, -55, 36, 0x4ade80);
  buildPassingExpress(16.6, -15, -24, 0x38bdf8);
  // Left parallel express track outside left glass bays
  buildPassingExpress(-13.8, -80, 42, 0xfb923c);
  buildPassingExpress(-16.6, -25, -28, 0xf472b6);

  // Ambient high-speed neon light streaks flying past along the outer tracks for extra velocity feel
  interface AmbientLightStreak {
    mesh: THREE.Mesh;
    x: number;
    y: number;
    relZ: number;
    speed: number;
  }
  const ambientStreaks: AmbientLightStreak[] = [];
  const streakColors = [0x38bdf8, 0xfde047, 0x4ade80, 0xfb7185];
  for (let s = 0; s < 14; s++) {
    const side = s % 2 === 0 ? 1 : -1;
    const mat = new THREE.MeshBasicMaterial({
      map: textures.lightStreak,
      color: streakColors[s % streakColors.length],
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9 + (s % 4) * 3, 0.45), mat);
    m.rotation.y = Math.PI / 2;
    const sx = side * (12.4 + (s % 3) * 1.4);
    const sy = 1.6 + (s % 5) * 0.75;
    const relZ = -110 + s * 14;
    m.position.set(sx, sy, relZ);
    group.add(m);
    ambientStreaks.push({
      mesh: m,
      x: sx,
      y: sy,
      relZ,
      speed: 32 + (s % 5) * 9,
    });
  }

  return {
    group,
    obstacles,
    gateTriggers,
    escalatorStrips,
    getZoneAtDistance,
    update: (playerZ: number, elapsed: number, delta: number) => {
      // Visibility cull chunks far behind or far ahead of camera
      for (const chunk of chunks) {
        chunk.group.visible =
          chunk.centerZ <= playerZ + 28 && chunk.centerZ >= playerZ - 125;
      }
      platformGroup.visible = playerZ < -390;

      // Animate passing blurred express trains & station light streaks alongside the player
      const nearPlatformTrack = playerZ < -425;
      for (const pt of passingTrains) {
        pt.relZ += pt.speed * delta;
        if (pt.relZ > pt.wrapRange) pt.relZ = -pt.wrapRange;
        if (pt.relZ < -pt.wrapRange) pt.relZ = pt.wrapRange;
        // Keep right-side passing trains clear of the parked Shinkansen on Platform 14
        pt.mesh.visible = !(nearPlatformTrack && pt.x > 0 && pt.x < 15.5);
        pt.mesh.position.set(pt.x, 0, playerZ + pt.relZ);
      }
      for (const st of ambientStreaks) {
        st.relZ += st.speed * delta;
        if (st.relZ > 35) st.relZ = -115;
        st.mesh.position.set(st.x, st.y, playerZ + st.relZ);
      }

      // Scroll & pulse escalator boost chevron strips
      textures.escalatorChevron.offset.y -= delta * 2.2;
      const pulse = 0.55 + Math.sin(elapsed * 8) * 0.22;
      escalatorMat.emissiveIntensity = pulse;
      for (const s of animatedChevronStrips) {
        s.position.y = 0.022;
      }
    },
    updateFinaleTrain: (mode, finaleTimer, delta) => {
      if (mode === 'idle') {
        doorLeft.position.z = -1.25;
        doorRight.position.z = 1.25;
        trainGroup.position.z = trainStartZ;
        return;
      }

      // Close sliding doors cleanly over first 0.55s
      const closeT = Math.min(1, finaleTimer / 0.55);
      doorLeft.position.z = THREE.MathUtils.lerp(-1.25, -0.45, closeT);
      doorRight.position.z = THREE.MathUtils.lerp(1.25, 0.45, closeT);

      // Accelerate Shinkansen out of Platform 14 along -Z after doors shut!
      if (finaleTimer > 0.6) {
        const moveT = finaleTimer - 0.6;
        trainGroup.position.z -= (12 + moveT * 26) * delta;
      }
    },
    resetTrain: () => {
      doorLeft.position.z = -1.25;
      doorRight.position.z = 1.25;
      trainGroup.position.z = trainStartZ;
    },
  };
}
