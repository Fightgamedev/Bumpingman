import * as THREE from 'three';
import {
  DrunkGearPiece,
  GaijinGearPiece,
  NPC_PROFILES,
  NpcArchetype,
  SamuraiArmorPiece,
  Stage1ClothPiece,
  Stage2ClothPiece,
} from '../types/game';
import { StationTextureSet } from './textures';

export interface ArticulatedCharacter {
  root: THREE.Group;
  rig: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow?: THREE.Group;
  rightElbow?: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee?: THREE.Group;
  rightKnee?: THREE.Group;
  upperBody?: THREE.Group;
  lowerBody?: THREE.Group;
  sliceCapTop?: THREE.Mesh;
  sliceCapBottom?: THREE.Mesh;
  sliceCapNeckTop?: THREE.Mesh;
  sliceCapNeckBottom?: THREE.Mesh;
  katanaGroup?: THREE.Group;
  slashArc?: THREE.Mesh;
  dizzyStars?: THREE.Group;
  gaijinGear?: Record<GaijinGearPiece, THREE.Group>;
  gaijinFootball?: THREE.Group;
  samuraiArmor?: Record<SamuraiArmorPiece, THREE.Group>;
  stage1Clothes?: Record<Stage1ClothPiece, THREE.Group>;
  stage2Clothes?: Record<Stage2ClothPiece, THREE.Group>;
  stage2SetUnderwearPrint?: (index: number) => void;
  drunkGear?: Record<DrunkGearPiece, THREE.Group>;
  otakuHypeGroup?: THREE.Group;
  policeBlaster?: THREE.Group;
  indicatorRing?: THREE.Mesh;
  prop?: THREE.Group;
  zzzGroup?: THREE.Group;
  ramenBowl?: THREE.Group;
  dollyCart?: THREE.Group;
  comedianBeacon?: THREE.Mesh;
}

const SKIN_TONES = [0xe8b896, 0xdeb08c, 0xd4a17d, 0xf0c7a8];

function makeSkinMat(color: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xffcdb2),
  });
}

function makeFabricMat(
  color: number,
  textures: StationTextureSet,
  options: {
    map?: THREE.Texture;
    roughness?: number;
    sheen?: number;
    sheenColor?: number;
  } = {}
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map: options.map ?? null,
    normalMap: textures.fabricNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: options.roughness ?? 0.82,
    metalness: 0.02,
    sheen: options.sheen ?? 0.5,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(options.sheenColor ?? 0xdbeafe),
  });
}

function makeLeatherMat(color: number, roughness = 0.28): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.06,
    clearcoat: 0.45,
    clearcoatRoughness: 0.26,
  });
}

function makeChromeMat(color = 0xcbd5e1, textures?: StationTextureSet): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    normalMap: textures?.metalNormal ?? null,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.18,
    metalness: 0.88,
  });
}

function makeEmissiveMat(
  color: number,
  emissive: number,
  emissiveIntensity: number,
  roughness = 0.2,
  metalness = 0.25
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness,
    metalness,
  });
}

function createRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.06,
  bevel = 0.024
): THREE.ExtrudeGeometry {
  const w = Math.max(0.02, width - bevel * 2);
  const h = Math.max(0.02, height - bevel * 2);
  const d = Math.max(0.01, depth - bevel * 2);
  const r = Math.min(radius, w * 0.45, h * 0.45);
  const hw = w / 2;
  const hh = h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function createAnatomicalTorsoGeo(
  hipR: number,
  waistR: number,
  chestR: number,
  height: number,
  depthRatio = 0.62
): THREE.LatheGeometry {
  const h2 = height / 2;
  const pts = [
    new THREE.Vector2(0.001, -h2),
    new THREE.Vector2(hipR, -h2 + 0.02),
    new THREE.Vector2(waistR, -h2 * 0.3),
    new THREE.Vector2(chestR, h2 * 0.56),
    new THREE.Vector2(chestR * 0.9, h2 * 0.85),
    new THREE.Vector2(0.11, h2),
    new THREE.Vector2(0.001, h2),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1, 1, depthRatio);
  geo.computeVertexNormals();
  return geo;
}

function createAnatomicalHeadGeo(radius = 0.215): THREE.LatheGeometry {
  // Sculpted human cranium tapering into chin & jawline instead of a round ball
  const pts = [
    new THREE.Vector2(0.001, -radius * 1.15), // chin bottom
    new THREE.Vector2(radius * 0.52, -radius * 0.96), // jaw angle
    new THREE.Vector2(radius * 0.84, -radius * 0.48), // cheeks
    new THREE.Vector2(radius * 0.96, radius * 0.08), // temples
    new THREE.Vector2(radius * 0.94, radius * 0.56), // forehead/crown
    new THREE.Vector2(radius * 0.65, radius * 0.96),
    new THREE.Vector2(0.001, radius * 1.08),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(0.92, 1, 1.02);
  geo.computeVertexNormals();
  return geo;
}

function createPleatedSkirtGeo(
  topR: number,
  botR: number,
  height: number,
  pleats = 16
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(topR, botR, height, pleats * 2, 1, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const angle = Math.atan2(z, x);
      const wave = 1 + Math.sin(angle * pleats) * 0.068;
      pos.setX(i, x * wave);
      pos.setZ(i, z * wave);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createTieGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.022, 0.16);
  shape.lineTo(0.022, 0.16);
  shape.lineTo(0.038, -0.09);
  shape.lineTo(0, -0.17);
  shape.lineTo(-0.038, -0.09);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.005,
    bevelThickness: 0.005,
  });
  geo.center();
  return geo;
}

function createLapelGeo(side: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.18);
  shape.lineTo(side * 0.1, 0.16);
  shape.lineTo(side * 0.06, -0.08);
  shape.lineTo(0, -0.14);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  geo.center();
  return geo;
}

function createRamenBowlGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.095),
    new THREE.Vector2(0.115, -0.095),
    new THREE.Vector2(0.145, -0.055),
    new THREE.Vector2(0.215, 0.015),
    new THREE.Vector2(0.255, 0.088),
    new THREE.Vector2(0.238, 0.088),
    new THREE.Vector2(0.195, 0.015),
    new THREE.Vector2(0.105, -0.068),
    new THREE.Vector2(0.001, -0.068),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  geo.computeVertexNormals();
  return geo;
}

function createRealisticHair(
  headGroup: THREE.Group,
  hairColor: number,
  style: 'textured' | 'bob' | 'bun' | 'parted' | 'topknot'
): void {
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairColor,
    roughness: 0.42,
    metalness: 0.05,
    sheen: 0.65,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0x94a3b8),
  });

  if (style === 'topknot') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    cap.scale.set(0.94, 1, 1.04);
    cap.position.y = 0.032;
    const knotBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.085, 6, 10), hairMat);
    knotBase.position.set(0, 0.24, -0.01);
    knotBase.rotation.x = 0.42;
    headGroup.add(cap, knotBase);
    return;
  }

  if (style === 'bob') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.218, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    cap.scale.set(0.96, 1, 1.06);
    cap.position.y = 0.032;
    [-1, 1].forEach((s) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.17, 6, 8), hairMat);
      lock.position.set(s * 0.175, -0.05, 0.06);
      lock.rotation.z = s * 0.14;
      headGroup.add(lock);
    });
    const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.38, 12), hairMat);
    ponytail.position.set(0, -0.01, -0.24);
    ponytail.rotation.x = -0.62;
    headGroup.add(cap, ponytail);
    return;
  }

  if (style === 'bun') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    cap.scale.set(0.95, 1, 1.05);
    cap.position.y = 0.035;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), hairMat);
    bun.position.set(0, 0.12, -0.205);
    headGroup.add(cap, bun);
    return;
  }

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.216, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  cap.scale.set(0.95, 1, 1.05);
  cap.position.y = 0.034;
  cap.rotation.x = -0.14;
  headGroup.add(cap);

  const strandCount = style === 'textured' ? 5 : 3;
  for (let i = 0; i < strandCount; i++) {
    const t = i - (strandCount - 1) / 2;
    const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.1, 4, 8), hairMat);
    strand.position.set(t * 0.068, 0.16, 0.14 - Math.abs(t) * 0.03);
    strand.rotation.x = 0.85;
    strand.rotation.z = -t * 0.25;
    headGroup.add(strand);
  }
}

function createRealisticFace(
  headGroup: THREE.Group,
  skinMat: THREE.Material,
  options: {
    sunglasses?: boolean;
    glasses?: boolean;
    blush?: boolean;
    browsAngry?: boolean;
    sleeping?: boolean;
    surprisedMouth?: boolean;
  } = {}
): { glassesGroup?: THREE.Group } {
  let glassesGroup: THREE.Group | undefined;

  // Sculpted Ears + Nose Bridge (breaks toy-sphere look immediately!)
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
    ear.scale.set(0.45, 1.15, 0.72);
    ear.position.set(side * 0.198, -0.01, -0.01);
    headGroup.add(ear);
  });
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.042, 4, 8), skinMat);
  nose.position.set(0, -0.018, 0.208);
  nose.rotation.x = -0.25;
  headGroup.add(nose);

  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1b18,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });

  if (options.sleeping) {
    [-0.066, 0.066].forEach((x) => {
      const closed = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.008, 0.045, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.6 })
      );
      closed.rotation.z = Math.PI / 2;
      closed.position.set(x, 0.02, 0.198);
      headGroup.add(closed);
    });
  } else if (options.sunglasses) {
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x090d16,
      roughness: 0.05,
      metalness: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const frameMat = makeChromeMat(0x334155);
    const leftLens = new THREE.Mesh(createRoundedBoxGeo(0.11, 0.068, 0.03, 0.025, 0.008), lensMat);
    leftLens.position.set(-0.068, 0.024, 0.2);
    leftLens.rotation.y = -0.18;
    const rightLens = new THREE.Mesh(createRoundedBoxGeo(0.11, 0.068, 0.03, 0.025, 0.008), lensMat);
    rightLens.position.set(0.068, 0.024, 0.2);
    rightLens.rotation.y = 0.18;
    const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.042, 4, 6), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.034, 0.21);
    headGroup.add(leftLens, rightLens, bridge);
  } else {
    [-0.066, 0.066].forEach((x) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), whiteMat);
      sclera.scale.set(1.05, 0.88, 0.55);
      sclera.position.set(x, 0.022, 0.192);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), irisMat);
      pupil.position.set(x, 0.022, 0.207);
      headGroup.add(sclera, pupil);
    });

    if (options.glasses) {
      glassesGroup = new THREE.Group();
      const rimMat = makeChromeMat(0x475569);
      [-0.066, 0.066].forEach((x) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 18), rimMat);
        rim.position.set(x, 0.022, 0.208);
        glassesGroup!.add(rim);
      });
      const glassesBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.028, 4, 6), rimMat);
      glassesBridge.rotation.z = Math.PI / 2;
      glassesBridge.position.set(0, 0.026, 0.21);
      glassesGroup.add(glassesBridge);
      headGroup.add(glassesGroup);
    }
  }

  // Eyebrows
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.75 });
  [-1, 1].forEach((side) => {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.052, 4, 8), browMat);
    brow.position.set(side * 0.068, 0.072, 0.2);
    brow.rotation.z = Math.PI / 2 + (options.browsAngry ? side * -0.32 : side * 0.05);
    headGroup.add(brow);
  });

  // Mouth
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x883a2c, roughness: 0.45 });
  if (options.sleeping || options.surprisedMouth) {
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), mouthMat);
    mouth.scale.set(0.9, 1.15, 0.45);
    mouth.position.set(0, -0.092, 0.194);
    headGroup.add(mouth);
  } else {
    const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.048, 4, 8), mouthMat);
    mouth.rotation.z = Math.PI / 2;
    mouth.position.set(0, -0.092, 0.196);
    headGroup.add(mouth);
  }

  if (options.blush) {
    const blushMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.85,
      transparent: true,
      opacity: 0.45,
    });
    [-0.105, 0.105].forEach((x) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), blushMat);
      b.scale.set(1.1, 0.62, 0.35);
      b.position.set(x, -0.03, 0.184);
      headGroup.add(b);
    });
  }

  return { glassesGroup };
}

export function buildPlayerModel(textures: StationTextureSet): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(0.92);
  root.add(rig);

  // Soft Ground Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.42),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeSkinMat(0xebb894);
  const jacketMat = makeFabricMat(0x090b0f, textures, { roughness: 0.78, sheen: 0.35 });
  const trimMat = makeFabricMat(0x1e232b, textures, { roughness: 0.65, sheen: 0.3 });
  const shirtBackMat = makeFabricMat(0xffffff, textures, {
    map: textures.pigeonShirt,
    roughness: 0.85,
  });
  const shortsMat = makeFabricMat(0xffffff, textures, {
    map: textures.camoShorts,
    roughness: 0.82,
  });
  const shoeUpperMat = makeFabricMat(0xdc2626, textures, { roughness: 0.4, sheen: 0.45 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });
  const outsoleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.58 });
  const sockMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.72 });
  const boxerMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.72, sheen: 0.45 });
  const heartRedMat = makeFabricMat(0xef4444, textures, { roughness: 0.45, sheen: 0.7 });
  const bandaidMat = makeFabricMat(0xfda4af, textures, { roughness: 0.6 });

  // Permanent Comedy Base Torso (bare chest w/ silly band-aids + heart boxers underneath!)
  const torso = new THREE.Mesh(createAnatomicalTorsoGeo(0.305, 0.28, 0.37, 0.76, 0.58), skinMat);
  torso.position.y = 1.13;
  torso.castShadow = true;
  rig.add(torso);

  // Comedy bare-back X-bandaid & soft belly button detail
  const bandaidA = new THREE.Mesh(createRoundedBoxGeo(0.14, 0.036, 0.02, 0.01, 0.004), bandaidMat);
  bandaidA.position.set(0.1, 1.24, -0.215);
  bandaidA.rotation.z = 0.52;
  const bandaidB = bandaidA.clone();
  bandaidB.rotation.z = -0.52;
  const chestStamp = new THREE.Mesh(createRoundedBoxGeo(0.16, 0.055, 0.02, 0.01, 0.004), bandaidMat);
  chestStamp.position.set(-0.08, 1.26, 0.205);
  chestStamp.rotation.z = -0.18;
  rig.add(bandaidA, bandaidB, chestStamp);

  // Comedy Red-Heart White Boxer Briefs underneath cargo shorts!
  const boxerPelvis = new THREE.Mesh(createRoundedBoxGeo(0.61, 0.22, 0.36, 0.08, 0.025), boxerMat);
  boxerPelvis.position.y = 0.67;
  const boxerWaistband = new THREE.Mesh(createRoundedBoxGeo(0.62, 0.05, 0.37, 0.04, 0.01), heartRedMat);
  boxerWaistband.position.y = 0.76;
  rig.add(boxerPelvis, boxerWaistband);
  // Giant red comedy hearts on back (-Z) & front (+Z) of boxers!
  [-0.14, 0.14].forEach((hx) => {
    const heartBack = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), heartRedMat);
    heartBack.scale.set(1.15, 1.0, 0.35);
    heartBack.position.set(hx, 0.66, -0.185);
    const heartFront = heartBack.clone();
    heartFront.position.set(hx, 0.66, 0.185);
    rig.add(heartBack, heartFront);
  });

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.15, 12), skinMat);
  neck.position.y = 1.53;
  rig.add(neck);

  // --- DETACHABLE JACKET LAYER ---
  const jacketGroup = new THREE.Group();
  const jacketShell = new THREE.Mesh(createAnatomicalTorsoGeo(0.325, 0.295, 0.395, 0.78, 0.61), jacketMat);
  jacketShell.position.y = 1.13;
  jacketShell.castShadow = true;
  const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 8, 18), trimMat);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 1.49;
  const hoodDraped = new THREE.Mesh(createRoundedBoxGeo(0.32, 0.16, 0.22, 0.06, 0.025), jacketMat);
  hoodDraped.position.set(0, 1.44, -0.17);
  hoodDraped.rotation.x = 0.42;
  hoodDraped.castShadow = true;
  const waistRib = new THREE.Mesh(new THREE.CylinderGeometry(0.328, 0.318, 0.08, 16), trimMat);
  waistRib.scale.set(1, 1, 0.63);
  waistRib.position.y = 0.77;
  // Crisp JUMP streetwear back panel (-Z faces chase camera when running -Z!)
  const backPrint = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.48), shirtBackMat);
  backPrint.rotation.y = Math.PI;
  backPrint.position.set(0, 1.13, -0.254);
  jacketGroup.add(jacketShell, collarTrim, hoodDraped, waistRib, backPrint);
  rig.add(jacketGroup);

  // --- DETACHABLE CARGO SHORTS LAYER ---
  const shortsPelvisGroup = new THREE.Group();
  const pelvis = new THREE.Mesh(createRoundedBoxGeo(0.66, 0.25, 0.4, 0.08, 0.03), shortsMat);
  pelvis.position.y = 0.67;
  pelvis.castShadow = true;
  const belt = new THREE.Mesh(
    createRoundedBoxGeo(0.67, 0.055, 0.41, 0.04, 0.01),
    makeLeatherMat(0x0f172a, 0.35)
  );
  belt.position.y = 0.75;
  shortsPelvisGroup.add(pelvis, belt);
  rig.add(shortsPelvisGroup);

  // Sculpted Realistic Head + Wild Bed-Head Hair + Detachable Backwards Snapback Cap
  const head = new THREE.Group();
  head.position.set(0, 1.69, 0);
  head.scale.setScalar(0.86);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.22), skinMat);
  skull.castShadow = true;
  head.add(skull);
  createRealisticFace(head, skinMat, { browsAngry: true });

  // Funny goofy bed-head spikes revealed when cap flies off!
  const wildHairGroup = new THREE.Group();
  const goofyHairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.72 });
  const hairBase = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    goofyHairMat
  );
  hairBase.scale.set(0.95, 1, 1.05);
  hairBase.position.y = 0.035;
  wildHairGroup.add(hairBase);
  for (let s = 0; s < 6; s++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), goofyHairMat);
    const angle = (s / 6) * Math.PI * 2;
    spike.position.set(Math.sin(angle) * 0.08, 0.25 + (s % 2) * 0.04, Math.cos(angle) * 0.08);
    spike.rotation.z = -Math.sin(angle) * 0.45;
    spike.rotation.x = Math.cos(angle) * 0.45;
    wildHairGroup.add(spike);
  }
  wildHairGroup.visible = false;
  head.add(wildHairGroup);

  const capGroup = new THREE.Group();
  const capMat = makeFabricMat(0xf4f6f9, textures, { roughness: 0.72 });
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capMat
  );
  capDome.scale.set(0.96, 1, 1.06);
  capDome.position.y = 0.045;
  capDome.rotation.x = -0.18;
  capGroup.add(capDome);

  const capBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.23, 0.028, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    capMat
  );
  capBrim.position.set(0, 0.06, -0.19);
  capBrim.rotation.y = Math.PI;
  capBrim.rotation.x = 0.12;
  capGroup.add(capBrim);

  const capPyramidMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 });
  const capBadge = new THREE.Mesh(
    new THREE.ConeGeometry(0.056, 0.085, 4),
    capPyramidMat
  );
  capBadge.rotation.y = Math.PI / 4;
  capBadge.scale.set(1, 1, 0.35);
  capBadge.position.set(0, 0.145, -0.218);
  capGroup.add(capBadge);
  head.add(capGroup);
  rig.add(head);

  const armSleeves: THREE.Group[] = [];
  const makeArm = (side: number, hasWatch: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.34, 1.38, 0);

    // Permanent bare upper arm underneath sleeve
    const bareUpperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.17, 6, 10), skinMat);
    bareUpperArm.position.y = -0.11;

    const sleeveWrap = new THREE.Group();
    const shoulderBlend = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), jacketMat);
    shoulderBlend.scale.set(0.95, 0.85, 0.95);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.21, 12), jacketMat);
    sleeve.position.y = -0.105;
    sleeve.castShadow = true;
    const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.015, 8, 14), jacketMat);
    sleeveCuff.rotation.x = Math.PI / 2;
    sleeveCuff.position.y = -0.2;
    sleeveWrap.add(shoulderBlend, sleeve, sleeveCuff);
    armSleeves.push(sleeveWrap);

    // Articulated Elbow Pivot for authentic athletic arm pump
    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.22;
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.071, 10, 8), skinMat);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.2, 6, 12), skinMat);
    forearm.position.y = -0.11;
    forearm.castShadow = true;

    // Realistic sculpted palm + thumb
    const hand = new THREE.Mesh(createRoundedBoxGeo(0.078, 0.105, 0.062, 0.028, 0.012), skinMat);
    hand.position.y = -0.26;
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.036, 4, 6), skinMat);
    thumb.position.set(-side * 0.042, -0.245, 0.032);
    thumb.rotation.z = side * 0.55;
    elbowPivot.add(elbowCap, forearm, hand, thumb);

    if (hasWatch) {
      const watchStrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.082, 0.082, 0.04, 14),
        makeChromeMat(0x1e293b, textures)
      );
      watchStrap.position.y = -0.19;
      const watchFace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.018, 12),
        makeEmissiveMat(0x0f172a, 0x38bdf8, 0.45, 0.1, 0.8)
      );
      watchFace.rotation.z = Math.PI / 2;
      watchFace.position.set(side * 0.076, -0.19, 0);
      elbowPivot.add(watchStrap, watchFace);
    }
    armPivot.add(bareUpperArm, sleeveWrap, elbowPivot);
    rig.add(armPivot);
    return { pivot: armPivot, elbow: elbowPivot };
  };
  const leftArmObj = makeArm(-1, true);
  const rightArmObj = makeArm(1, false);

  const legShortsWraps: THREE.Group[] = [];
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.62, 0);

    // Bare skin thigh underneath shorts + white boxer leg cuff
    const bareThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.088, 0.28, 12), skinMat);
    bareThigh.position.y = -0.13;
    const boxerLegCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.12, 12), boxerMat);
    boxerLegCuff.position.y = -0.06;

    const shortsThighWrap = new THREE.Group();
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.12, 0.28, 12), shortsMat);
    thigh.position.y = -0.13;
    thigh.castShadow = true;
    const cargoPocket = new THREE.Mesh(
      createRoundedBoxGeo(0.045, 0.14, 0.14, 0.018, 0.006),
      shortsMat
    );
    cargoPocket.position.set(side * 0.125, -0.15, 0);
    shortsThighWrap.add(thigh, cargoPocket);
    legShortsWraps.push(shortsThighWrap);

    // Articulated Knee Pivot for authentic sprinting knee bend & trailing heel lift
    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.26;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.084, 10, 8), skinMat);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.2, 12), skinMat);
    calf.position.y = -0.11;
    calf.castShadow = true;

    // Crisp white crew socks visible above red/white sneakers
    const crewSock = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.08, 0.12, 12), sockMat);
    crewSock.position.y = -0.23;

    // Multi-part athletic red sneaker with white midsole, dark outsole & collar accent
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.15, 6, 10), shoeUpperMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.285, 0.055);
    shoeUpper.castShadow = true;

    const midsole = new THREE.Mesh(
      createRoundedBoxGeo(0.194, 0.048, 0.33, 0.04, 0.014),
      soleMat
    );
    midsole.position.set(0, -0.336, 0.048);

    const outsole = new THREE.Mesh(
      createRoundedBoxGeo(0.198, 0.018, 0.336, 0.03, 0.006),
      outsoleMat
    );
    outsole.position.set(0, -0.362, 0.048);

    const collarAccent = new THREE.Mesh(
      createRoundedBoxGeo(0.14, 0.065, 0.068, 0.024, 0.008),
      soleMat
    );
    collarAccent.position.set(0, -0.25, -0.075);

    kneePivot.add(kneeCap, calf, crewSock, shoeUpper, midsole, outsole, collarAccent);
    legPivot.add(bareThigh, boxerLegCuff, shortsThighWrap, kneePivot);
    rig.add(legPivot);
    return { pivot: legPivot, knee: kneePivot };
  };
  const leftLegObj = makeLeg(-1);
  const rightLegObj = makeLeg(1);

  const capControllerGroup = new THREE.Group();
  let _capVisible = true;
  Object.defineProperty(capControllerGroup, 'visible', {
    get: () => _capVisible,
    set: (v: boolean) => {
      _capVisible = v;
      capGroup.visible = v;
      wildHairGroup.visible = !v;
    },
  });

  const jacketControllerGroup = new THREE.Group();
  let _jacketVisible = true;
  Object.defineProperty(jacketControllerGroup, 'visible', {
    get: () => _jacketVisible,
    set: (v: boolean) => {
      _jacketVisible = v;
      jacketGroup.visible = v;
      for (const s of armSleeves) s.visible = v;
    },
  });

  const shortsControllerGroup = new THREE.Group();
  let _shortsVisible = true;
  Object.defineProperty(shortsControllerGroup, 'visible', {
    get: () => _shortsVisible,
    set: (v: boolean) => {
      _shortsVisible = v;
      shortsPelvisGroup.visible = v;
      for (const w of legShortsWraps) w.visible = v;
    },
  });

  return {
    root,
    rig,
    head,
    torso,
    leftArm: leftArmObj.pivot,
    rightArm: rightArmObj.pivot,
    leftElbow: leftArmObj.elbow,
    rightElbow: rightArmObj.elbow,
    leftLeg: leftLegObj.pivot,
    rightLeg: rightLegObj.pivot,
    leftKnee: leftLegObj.knee,
    rightKnee: rightLegObj.knee,
    stage1Clothes: {
      cap: capControllerGroup,
      jacket: jacketControllerGroup,
      shorts: shortsControllerGroup,
    },
  };
}

export function buildSchoolKidModel(textures: StationTextureSet): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(0.86); // Balanced kawaii scale so head never clips train roof
  root.add(rig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeSkinMat(0xf4cbb0);
  const sailorWhiteMat = makeFabricMat(0xf8fafc, textures, {
    roughness: 0.56,
    sheen: 0.6,
    sheenColor: 0xbae6fd,
  });
  const navyMat = makeFabricMat(0x1e3a8a, textures, {
    roughness: 0.52,
    sheen: 0.65,
    sheenColor: 0x93c5fd,
  });
  const crimsonMat = makeFabricMat(0xdc2626, textures, {
    roughness: 0.34,
    sheen: 0.85,
    sheenColor: 0xfca5a5,
  });
  const bikiniBlueMat = makeFabricMat(0x0284c7, textures, {
    roughness: 0.3,
    sheen: 0.9,
    sheenColor: 0x7dd3fc,
  });
  const bikiniTrimMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.4 });
  const pinkHeartMat = makeFabricMat(0xf472b6, textures, {
    roughness: 0.36,
    sheen: 0.85,
    sheenColor: 0xfbcfe8,
  });
  const hotHeartMat = makeFabricMat(0xf43f5e, textures, {
    roughness: 0.3,
    sheen: 0.9,
    sheenColor: 0xfda4af,
  });
  const printTextures = [
    textures.underwearDuckYellow,
    textures.underwearMouseMint,
    textures.underwearStarLavender,
    textures.underwearBerryCoral,
  ];
  const printTrimColors = [0xfacc15, 0x34d399, 0xc084fc, 0xfb7185];
  const cutePrintMat = makeFabricMat(0xffffff, textures, {
    map: printTextures[0],
    roughness: 0.42,
    sheen: 0.72,
    sheenColor: 0xfdf2f8,
  });
  const cuteTrimMat = makeFabricMat(printTrimColors[0], textures, { roughness: 0.4 });

  const loaferMat = makeLeatherMat(0x271911, 0.2);
  const sockMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.76 });
  const packMat = makeFabricMat(0x1e293b, textures, { roughness: 0.58 });
  const crestMat = new THREE.MeshStandardMaterial({
    map: textures.schoolCrest,
    roughness: 0.4,
  });
  const wristbandMat = makeEmissiveMat(0xf472b6, 0xec4899, 0.35, 0.35, 0.1);

  // Permanent Slender Base Body
  const torso = new THREE.Mesh(createAnatomicalTorsoGeo(0.242, 0.212, 0.3, 0.7, 0.55), skinMat);
  torso.position.y = 1.11;
  torso.castShadow = true;
  rig.add(torso);

  const barePelvis = new THREE.Mesh(createRoundedBoxGeo(0.495, 0.2, 0.305, 0.08, 0.024), skinMat);
  barePelvis.position.y = 0.68;
  rig.add(barePelvis);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.084, 0.13, 12), skinMat);
  neck.position.y = 1.48;
  rig.add(neck);

  // --- LAYER 6 (DEEPEST COMEDY BASE): MULTI-COLOR CUTE PATTERNED UNDERWEAR (DUCK / MOUSE / STAR / BERRY) ---
  const cutePrintsGroup = new THREE.Group();
  const cuteTopBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.272, 0.268, 0.145, 18),
    cutePrintMat
  );
  cuteTopBand.scale.set(1.06, 1, 0.61);
  cuteTopBand.position.y = 1.235;
  const cuteTopTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.276, 0.276, 0.025, 18),
    cuteTrimMat
  );
  cuteTopTrim.scale.set(1.06, 1, 0.61);
  cuteTopTrim.position.y = 1.305;
  const cuteBottom = new THREE.Mesh(
    createRoundedBoxGeo(0.515, 0.165, 0.325, 0.08, 0.02),
    cutePrintMat
  );
  cuteBottom.position.y = 0.69;
  const cuteWaistTrim = new THREE.Mesh(
    createRoundedBoxGeo(0.525, 0.03, 0.335, 0.04, 0.01),
    cuteTrimMat
  );
  cuteWaistTrim.position.y = 0.758;
  // Cute bow on back (-Z) so pattern color & mascot pop immediately from chase cam
  const cuteBackBow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), cuteTrimMat);
  cuteBackBow.position.set(0, 0.758, -0.174);
  cutePrintsGroup.add(cuteTopBand, cuteTopTrim, cuteBottom, cuteWaistTrim, cuteBackBow);
  rig.add(cutePrintsGroup);

  // --- LAYER 5: PINK HEART UNDERWEAR (over cute prints) ---
  const pinkHeartGroup = new THREE.Group();
  const pinkTopBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.278, 0.274, 0.155, 18),
    pinkHeartMat
  );
  pinkTopBand.scale.set(1.06, 1, 0.625);
  pinkTopBand.position.y = 1.24;
  const pinkBottom = new THREE.Mesh(
    createRoundedBoxGeo(0.524, 0.172, 0.334, 0.08, 0.022),
    pinkHeartMat
  );
  pinkBottom.position.y = 0.695;
  const pinkTrim = new THREE.Mesh(
    createRoundedBoxGeo(0.532, 0.03, 0.342, 0.04, 0.01),
    bikiniTrimMat
  );
  pinkTrim.position.y = 0.762;
  pinkHeartGroup.add(pinkTopBand, pinkBottom, pinkTrim);

  // Crisp 3D Red/Hot-Pink Hearts on Back (-Z) and Front (+Z)!
  [-1, 1].forEach((faceZ) => {
    const zPos = faceZ * 0.175;
    [-0.032, 0.032].forEach((lx) => {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), hotHeartMat);
      lobe.scale.set(1, 1, 0.42);
      lobe.position.set(lx, 0.695, zPos);
      pinkHeartGroup.add(lobe);
    });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.075, 10), hotHeartMat);
    tip.rotation.x = Math.PI;
    tip.scale.set(1, 1, 0.42);
    tip.position.set(0, 0.65, zPos);
    pinkHeartGroup.add(tip);

    // Mini heart on top band back/front
    const topHeart = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), hotHeartMat);
    topHeart.scale.set(1.15, 0.95, 0.4);
    topHeart.position.set(0, 1.24, faceZ * 0.176);
    pinkHeartGroup.add(topHeart);
  });
  rig.add(pinkHeartGroup);

  // --- LAYER 4: BLUE BIKINI (revealed when Sailor Uniform falls off!) ---
  const blueBikiniGroup = new THREE.Group();
  const bikiniBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.281, 0.16, 18),
    bikiniBlueMat
  );
  bikiniBand.scale.set(1.06, 1, 0.635);
  bikiniBand.position.y = 1.245;
  blueBikiniGroup.add(bikiniBand);

  [-0.09, 0.09].forEach((bx) => {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), bikiniBlueMat);
    cup.scale.set(1.05, 0.95, 0.66);
    cup.position.set(bx, 1.245, 0.12);
    const halterStrap = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.22, 4, 8), bikiniBlueMat);
    halterStrap.position.set(bx * 0.75, 1.385, -0.02);
    halterStrap.rotation.x = 0.48;
    halterStrap.rotation.z = bx < 0 ? -0.18 : 0.18;
    blueBikiniGroup.add(cup, halterStrap);
  });
  const backTieKnot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), bikiniTrimMat);
  backTieKnot.position.set(0, 1.245, -0.186);
  [-1, 1].forEach((s) => {
    const tieTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.095, 4, 6), bikiniTrimMat);
    tieTail.position.set(s * 0.036, 1.185, -0.19);
    tieTail.rotation.z = s * 0.4;
    const hipBow = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), bikiniTrimMat);
    hipBow.position.set(s * 0.278, 0.745, -0.02);
    blueBikiniGroup.add(tieTail, hipBow);
  });
  const bikiniBottom = new THREE.Mesh(
    createRoundedBoxGeo(0.532, 0.178, 0.344, 0.08, 0.024),
    bikiniBlueMat
  );
  bikiniBottom.position.y = 0.7;
  const bikiniWaistTrim = new THREE.Mesh(
    createRoundedBoxGeo(0.542, 0.032, 0.352, 0.04, 0.01),
    bikiniTrimMat
  );
  bikiniWaistTrim.position.y = 0.768;
  blueBikiniGroup.add(bikiniBottom, bikiniWaistTrim);
  rig.add(blueBikiniGroup);

  // --- LAYER 3: ORIGINAL SHINJUKU HIGH KAWAII SAILOR UNIFORM (Blouse, Collar + Twin Stripes, Crimson Bow, Pleated Skirt) ---
  const uniformTorsoGroup = new THREE.Group();
  const blouse = new THREE.Mesh(
    createAnatomicalTorsoGeo(0.264, 0.236, 0.328, 0.68, 0.59),
    sailorWhiteMat
  );
  blouse.position.y = 1.11;
  blouse.castShadow = true;

  const sailorCollar = new THREE.Mesh(
    createRoundedBoxGeo(0.49, 0.135, 0.355, 0.04, 0.015),
    navyMat
  );
  sailorCollar.position.set(0, 1.38, -0.01);
  // Crisp twin white sailor stripes on the back collar flap (-Z)!
  const collarBackFlap = new THREE.Mesh(
    createRoundedBoxGeo(0.42, 0.22, 0.04, 0.02, 0.008),
    navyMat
  );
  collarBackFlap.position.set(0, 1.3, -0.175);
  const collarStripe1 = new THREE.Mesh(
    createRoundedBoxGeo(0.39, 0.02, 0.046, 0.01, 0.004),
    sailorWhiteMat
  );
  collarStripe1.position.set(0, 1.24, -0.178);
  const collarStripe2 = collarStripe1.clone();
  collarStripe2.position.y = 1.28;

  // Crimson silk front sailor ribbon bow
  const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), crimsonMat);
  bowCenter.position.set(0, 1.27, 0.195);
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.125, 8), crimsonMat);
  bowL.rotation.z = Math.PI / 2;
  bowL.position.set(-0.072, 1.26, 0.195);
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.125, 8), crimsonMat);
  bowR.rotation.z = -Math.PI / 2;
  bowR.position.set(0.072, 1.26, 0.195);
  const bowTailL = new THREE.Mesh(createRoundedBoxGeo(0.042, 0.14, 0.018, 0.01, 0.004), crimsonMat);
  bowTailL.position.set(-0.04, 1.18, 0.2);
  bowTailL.rotation.z = -0.18;
  const bowTailR = bowTailL.clone();
  bowTailR.position.set(0.04, 1.18, 0.2);
  bowTailR.rotation.z = 0.18;

  const pleatedSkirt = new THREE.Mesh(
    createPleatedSkirtGeo(0.255, 0.455, 0.42, 18),
    navyMat
  );
  pleatedSkirt.position.y = 0.635;
  pleatedSkirt.castShadow = true;
  const skirtHemStripe = new THREE.Mesh(
    createPleatedSkirtGeo(0.435, 0.46, 0.032, 18),
    sailorWhiteMat
  );
  skirtHemStripe.position.y = 0.45;

  uniformTorsoGroup.add(
    blouse,
    sailorCollar,
    collarBackFlap,
    collarStripe1,
    collarStripe2,
    bowCenter,
    bowL,
    bowR,
    bowTailL,
    bowTailR,
    pleatedSkirt,
    skirtHemStripe
  );
  rig.add(uniformTorsoGroup);

  // --- LAYER 2: ORIGINAL VARSITY BACKPACK WITH SHINJUKU CREST & PLUSH BUNNY CHARM ---
  const backpackGroup = new THREE.Group();
  const packBody = new THREE.Mesh(
    createRoundedBoxGeo(0.42, 0.48, 0.21, 0.06, 0.022),
    packMat
  );
  packBody.position.set(0, 1.12, -0.255);
  packBody.castShadow = true;
  const packPocket = new THREE.Mesh(
    createRoundedBoxGeo(0.32, 0.22, 0.08, 0.04, 0.015),
    navyMat
  );
  packPocket.position.set(0, 1.0, -0.355);
  const packCrestPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), crestMat);
  packCrestPatch.rotation.y = Math.PI;
  packCrestPatch.position.set(0, 1.24, -0.362);
  const reflectorStrip = new THREE.Mesh(
    createRoundedBoxGeo(0.28, 0.032, 0.02, 0.01, 0.004),
    makeEmissiveMat(0xfef08a, 0xfacc15, 0.55, 0.2, 0.3)
  );
  reflectorStrip.position.set(0, 0.96, -0.4);
  // Cute pink-white bunny keychain hanging off side of backpack
  const charmHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), sailorWhiteMat);
  charmHead.position.set(0.22, 0.92, -0.34);
  [-0.022, 0.022].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.065, 4, 6), pinkHeartMat);
    ear.position.set(0.22 + ex, 0.99, -0.34);
    backpackGroup.add(ear);
  });
  [-0.14, 0.14].forEach((sx) => {
    const strap = new THREE.Mesh(
      createRoundedBoxGeo(0.065, 0.42, 0.04, 0.02, 0.008),
      packMat
    );
    strap.position.set(sx, 1.18, 0.12);
    backpackGroup.add(strap);
  });
  backpackGroup.add(packBody, packPocket, packCrestPatch, reflectorStrip, charmHead);
  rig.add(backpackGroup);

  // Cute Kawaii Head + Rosy Blush + Flowing Twin-Tails + Pink Scrunchies
  const head = new THREE.Group();
  head.position.set(0, 1.63, 0);
  head.scale.setScalar(0.86);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.215), skinMat);
  skull.castShadow = true;
  head.add(skull);
  createRealisticFace(head, skinMat, { blush: true, browsAngry: false });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: 0x2e1065,
    roughness: 0.38,
    metalness: 0.05,
    sheen: 0.8,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(0xf472b6),
  });
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.scale.set(0.97, 1, 1.06);
  hairCap.position.y = 0.032;
  head.add(hairCap);

  [-1, 1].forEach((side) => {
    const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 6, 8), hairMat);
    bang.position.set(side * 0.165, -0.04, 0.07);
    bang.rotation.z = side * 0.12;

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.48, 12), hairMat);
    tail.position.set(side * 0.24, -0.06, -0.14);
    tail.rotation.z = side * 0.34;
    tail.rotation.x = -0.35;

    const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.022, 8, 14), pinkHeartMat);
    scrunchie.position.set(side * 0.19, 0.1, -0.07);
    scrunchie.rotation.y = side * 0.5;

    head.add(bang, tail, scrunchie);
  });
  rig.add(head);

  const uniformArmSleeves: THREE.Group[] = [];
  let phoneGroup = new THREE.Group();
  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.34, 1.37, 0);

    const bareUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.18, 6, 10), skinMat);
    bareUpper.position.y = -0.11;
    const bareForearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.2, 6, 10), skinMat);
    bareForearm.position.y = -0.32;

    // Sailor short-sleeve puff wraps (toggled with uniform!)
    const sleeveWrap = new THREE.Group();
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.078, 0.22, 12),
      sailorWhiteMat
    );
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.036, 12), navyMat);
    cuff.position.y = -0.22;
    sleeveWrap.add(sleeve, cuff);
    uniformArmSleeves.push(sleeveWrap);

    const wristBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.048, 12),
      wristbandMat
    );
    wristBand.position.y = -0.42;
    const hand = new THREE.Mesh(createRoundedBoxGeo(0.072, 0.09, 0.055, 0.025, 0.012), skinMat);
    hand.position.y = -0.5;
    armPivot.add(bareUpper, bareForearm, sleeveWrap, wristBand, hand);

    // --- LAYER 1: KAWAII GLOWING SMARTPHONE IN RIGHT HAND (always checking phone!) ---
    if (side === 1) {
      phoneGroup = new THREE.Group();
      const phoneCase = new THREE.Mesh(
        createRoundedBoxGeo(0.105, 0.185, 0.024, 0.015, 0.005),
        pinkHeartMat
      );
      const phoneScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.086, 0.16),
        makeEmissiveMat(0x7dd3fc, 0x38bdf8, 1.45, 0.08, 0.1)
      );
      phoneScreen.position.z = 0.014;
      const phoneScreenBack = new THREE.Mesh(
        new THREE.PlaneGeometry(0.055, 0.055),
        makeEmissiveMat(0xfbcfe8, 0xf472b6, 0.9, 0.2, 0.1)
      );
      phoneScreenBack.rotation.y = Math.PI;
      phoneScreenBack.position.set(0, 0.03, -0.014);
      phoneGroup.add(phoneCase, phoneScreen, phoneScreenBack);
      phoneGroup.position.set(-0.02, -0.54, 0.09);
      phoneGroup.rotation.x = -0.78;
      armPivot.add(phoneGroup);
    }

    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.145, 0.6, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.26, 12), skinMat);
    thigh.position.y = -0.12;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.16, 12), skinMat);
    shin.position.y = -0.3;
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.06, 0.18, 12), sockMat);
    sock.position.y = -0.43;
    sock.castShadow = true;
    const sockStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.024, 12), navyMat);
    sockStripe.position.y = -0.36;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.125, 6, 10), loaferMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.55, 0.045);

    legPivot.add(thigh, shin, sock, sockStripe, shoe);
    rig.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const uniformControllerGroup = new THREE.Group();
  let _uniformVisible = true;
  Object.defineProperty(uniformControllerGroup, 'visible', {
    get: () => _uniformVisible,
    set: (v: boolean) => {
      _uniformVisible = v;
      uniformTorsoGroup.visible = v;
      for (const s of uniformArmSleeves) s.visible = v;
    },
  });

  const stage2SetUnderwearPrint = (index: number) => {
    const idx = ((index % printTextures.length) + printTextures.length) % printTextures.length;
    cutePrintMat.map = printTextures[idx];
    cutePrintMat.color.setHex(0xffffff);
    cutePrintMat.needsUpdate = true;
    cuteTrimMat.color.setHex(printTrimColors[idx]);
  };

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    stage2Clothes: {
      phone: phoneGroup,
      backpack: backpackGroup,
      uniform: uniformControllerGroup,
      blue_bikini: blueBikiniGroup,
      pink_heart: pinkHeartGroup,
      cute_prints: cutePrintsGroup,
    },
    stage2SetUnderwearPrint,
  };
}

export function buildSamuraiModel(textures: StationTextureSet): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(0.93);
  root.add(rig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 1.48),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeSkinMat(0xe6b48e);
  const pateMat = makeSkinMat(0xf4d2b8);
  const hairBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.72 });
  const sarashiWhiteMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.68, sheen: 0.3 });
  const fundoshiRedMat = makeFabricMat(0xdc2626, textures, { roughness: 0.45, sheen: 0.6 });
  const lacquerRedMat = makeLeatherMat(0x991b1b, 0.2);
  const ebonyArmorMat = makeLeatherMat(0x18181b, 0.24);
  const goldMat = makeChromeMat(0xf59e0b, textures);
  const hakamaMat = makeFabricMat(0x111827, textures, { roughness: 0.72, sheen: 0.5 });
  const sashMat = makeFabricMat(0xd97706, textures, { roughness: 0.35, sheen: 0.8 });
  const woodGetaMat = makeLeatherMat(0x92400e, 0.55);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.08,
    metalness: 0.96,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
  });

  // --- UNDERLYING HILARIOUS NAKED / FUNDOSHI SAMURAI BASE BODY ---
  // Bare torso + white sarashi belly wrap + bright red-white polka-dot fundoshi briefs!
  const torso = new THREE.Mesh(createAnatomicalTorsoGeo(0.28, 0.26, 0.35, 0.74, 0.6), skinMat);
  torso.position.y = 1.13;
  torso.castShadow = true;
  rig.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.1, 0.14, 12), skinMat);
  neck.position.y = 1.54;
  rig.add(neck);

  const sarashiWrap = new THREE.Mesh(
    createRoundedBoxGeo(0.56, 0.24, 0.37, 0.05, 0.015),
    sarashiWhiteMat
  );
  sarashiWrap.position.set(0, 0.96, 0);
  const chestStamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16),
    fundoshiRedMat
  );
  chestStamp.rotation.x = Math.PI / 2;
  chestStamp.position.set(0, 1.24, 0.23);

  // Bright red fundoshi briefs with hilarious giant white polka dots visible from rear chase camera!
  const fundoshiHips = new THREE.Mesh(
    createRoundedBoxGeo(0.54, 0.28, 0.37, 0.08, 0.025),
    fundoshiRedMat
  );
  fundoshiHips.position.set(0, 0.69, 0);
  const polkaGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const dotBackL = new THREE.Mesh(polkaGeo, sarashiWhiteMat);
  dotBackL.scale.set(1, 1, 0.35);
  dotBackL.position.set(-0.12, 0.7, -0.185);
  const dotBackR = dotBackL.clone();
  dotBackR.position.set(0.12, 0.66, -0.185);
  const dotBackTop = dotBackL.clone();
  dotBackTop.position.set(0.02, 0.76, -0.185);
  const dotFront = dotBackL.clone();
  dotFront.position.set(0, 0.69, 0.185);
  rig.add(sarashiWrap, chestStamp, fundoshiHips, dotBackL, dotBackR, dotBackTop, dotFront);

  // Scabbard (Saya) strapped at left hip even when bare
  const scabbard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.02, 0.95, 10),
    lacquerRedMat
  );
  scabbard.position.set(-0.32, 0.84, -0.14);
  scabbard.rotation.x = 1.18;
  scabbard.rotation.z = 0.18;
  rig.add(scabbard);

  // --- DETACHABLE PIECE 1: DO (Cuirass + Obi Sash + Back Crest + Outer Hakama Skirt) ---
  const doGroup = new THREE.Group();
  const armoredTorso = new THREE.Mesh(
    createAnatomicalTorsoGeo(0.32, 0.3, 0.4, 0.78, 0.65),
    lacquerRedMat
  );
  armoredTorso.position.y = 1.13;
  armoredTorso.castShadow = true;
  const chestPlate = new THREE.Mesh(
    createRoundedBoxGeo(0.56, 0.44, 0.39, 0.06, 0.02),
    ebonyArmorMat
  );
  chestPlate.position.set(0, 1.18, 0);
  const obiSash = new THREE.Mesh(createRoundedBoxGeo(0.64, 0.14, 0.42, 0.05, 0.015), sashMat);
  obiSash.position.set(0, 0.84, 0);
  const backCrest = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 18), goldMat);
  backCrest.rotation.x = Math.PI / 2;
  backCrest.position.set(0, 1.2, -0.22);
  const hakama = new THREE.Mesh(createPleatedSkirtGeo(0.32, 0.44, 0.56, 14), hakamaMat);
  hakama.position.y = 0.56;
  hakama.castShadow = true;
  doGroup.add(armoredTorso, chestPlate, obiSash, backCrest, hakama);
  rig.add(doGroup);

  // --- Head + Funny Shaved Chonmage Topknot & Crooked Hachimaki Headband ---
  const head = new THREE.Group();
  head.position.set(0, 1.69, 0);
  head.scale.setScalar(0.86);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.215), skinMat);
  skull.castShadow = true;
  head.add(skull);
  createRealisticFace(head, skinMat, { browsAngry: true });

  // Underlying hilarious bald shaved pate + chonmage topknot + crooked headband!
  const shavedPate = new THREE.Mesh(
    new THREE.SphereGeometry(0.214, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    pateMat
  );
  shavedPate.position.y = 0.02;
  const hairSides = new THREE.Mesh(
    new THREE.CylinderGeometry(0.218, 0.215, 0.1, 16, 1, false, Math.PI * 0.35, Math.PI * 1.3),
    hairBlackMat
  );
  hairSides.position.set(0, 0.02, -0.01);
  const chonmageStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.044, 0.14, 10),
    hairBlackMat
  );
  chonmageStem.position.set(0, 0.25, -0.04);
  chonmageStem.rotation.x = 0.48;
  const chonmagePuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.038, 0.13, 10),
    hairBlackMat
  );
  chonmagePuff.position.set(0, 0.29, 0.05);
  chonmagePuff.rotation.x = Math.PI / 2 - 0.15;
  const chonmageTie = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.012, 6, 12),
    fundoshiRedMat
  );
  chonmageTie.rotation.x = Math.PI / 2;
  chonmageTie.position.set(0, 0.27, -0.01);

  const hachimaki = new THREE.Mesh(
    new THREE.CylinderGeometry(0.222, 0.222, 0.052, 16),
    sarashiWhiteMat
  );
  hachimaki.position.y = 0.09;
  hachimaki.rotation.z = 0.08;
  const hachimakiDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.016, 10),
    fundoshiRedMat
  );
  hachimakiDot.rotation.x = Math.PI / 2;
  hachimakiDot.position.set(0, 0.09, 0.22);
  const hachiTailL = new THREE.Mesh(
    createRoundedBoxGeo(0.045, 0.18, 0.014, 0.01, 0.004),
    sarashiWhiteMat
  );
  hachiTailL.position.set(-0.07, 0.01, -0.24);
  hachiTailL.rotation.set(0.45, 0, -0.35);
  const hachiTailR = hachiTailL.clone();
  hachiTailR.position.set(0.07, 0.02, -0.24);
  hachiTailR.rotation.set(0.5, 0, 0.32);

  head.add(
    shavedPate,
    hairSides,
    chonmageStem,
    chonmagePuff,
    chonmageTie,
    hachimaki,
    hachimakiDot,
    hachiTailL,
    hachiTailR
  );

  // --- DETACHABLE PIECE 2: KABUTO (War Helmet + Golden Horns) ---
  const kabutoGroup = new THREE.Group();
  const kabutoBowl = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    ebonyArmorMat
  );
  kabutoBowl.position.y = 0.04;
  const shikoro = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.34, 0.16, 18, 1, false, Math.PI * 0.42, Math.PI * 1.16),
    lacquerRedMat
  );
  shikoro.position.set(0, 0.02, -0.02);
  const crestBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12), goldMat);
  crestBase.rotation.x = Math.PI / 2;
  crestBase.position.set(0, 0.16, 0.22);

  const hornGeo = new THREE.ConeGeometry(0.045, 0.32, 6);
  const hornL = new THREE.Mesh(hornGeo, goldMat);
  hornL.position.set(-0.14, 0.28, 0.14);
  hornL.rotation.z = 0.48;
  hornL.rotation.x = -0.2;
  const hornR = new THREE.Mesh(hornGeo, goldMat);
  hornR.position.set(0.14, 0.28, 0.14);
  hornR.rotation.z = -0.48;
  hornR.rotation.x = -0.2;

  kabutoGroup.add(kabutoBowl, shikoro, crestBase, hornL, hornR);
  head.add(kabutoGroup);
  rig.add(head);

  // --- DETACHABLE PIECE 3: SODE (Shoulder Guards & Armored Sleeves) ---
  const armSodeWraps: THREE.Group[] = [];
  const makeArm = (side: number, holdKatana: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.44, 1.4, 0);

    // Underlying bare arm + comic bandage stripes
    const bareArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.062, 0.44, 10),
      skinMat
    );
    bareArm.position.y = -0.22;
    bareArm.castShadow = true;
    const bandage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.074, 0.12, 10),
      sarashiWhiteMat
    );
    bandage.position.y = -0.32;
    const hand = new THREE.Mesh(createRoundedBoxGeo(0.085, 0.1, 0.065, 0.025, 0.012), skinMat);
    hand.position.y = -0.48;
    armPivot.add(bareArm, bandage, hand);

    const sodeWrap = new THREE.Group();
    const sode = new THREE.Mesh(
      createRoundedBoxGeo(0.22, 0.24, 0.28, 0.04, 0.015),
      lacquerRedMat
    );
    sode.position.set(side * 0.04, -0.05, 0);
    sode.rotation.z = -side * 0.2;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.085, 0.42, 12),
      ebonyArmorMat
    );
    sleeve.position.y = -0.21;
    sleeve.castShadow = true;
    sodeWrap.add(sode, sleeve);
    armPivot.add(sodeWrap);
    armSodeWraps.push(sodeWrap);

    if (holdKatana) {
      const katanaGroup = new THREE.Group();
      katanaGroup.position.set(0, -0.5, 0.06);
      katanaGroup.rotation.x = Math.PI / 2.25;

      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.26, 8), lacquerRedMat);
      hilt.position.y = -0.06;
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 14), goldMat);
      tsuba.position.y = 0.08;
      const blade = new THREE.Mesh(createRoundedBoxGeo(0.022, 1.15, 0.055, 0.008, 0.003), bladeMat);
      blade.position.y = 0.66;
      blade.castShadow = true;

      katanaGroup.add(hilt, tsuba, blade);
      armPivot.add(katanaGroup);
    }

    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1, false);
  const rightArm = makeArm(1, true);

  const sodeControllerGroup = new THREE.Group();
  let _sodeVisible = true;
  Object.defineProperty(sodeControllerGroup, 'visible', {
    get: () => _sodeVisible,
    set: (v: boolean) => {
      _sodeVisible = v;
      armSodeWraps.forEach((w) => {
        w.visible = v;
      });
    },
  });

  // Dramatic glowing katana slash arc attached to rig (shown on slash!)
  const slashArc = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.09, 8, 28, Math.PI * 0.95),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  slashArc.rotation.x = Math.PI / 2 - 0.18;
  slashArc.rotation.z = -Math.PI * 0.12;
  slashArc.position.set(0, 1.12, -0.45);
  slashArc.visible = false;
  rig.add(slashArc);

  // --- DETACHABLE PIECE 4: SUNEATE (Shin Guards) ---
  const shinGuardWraps: THREE.Group[] = [];
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.6, 0);

    // Funny bare calves + striped tabi socks + wooden geta sandals underneath!
    const bareThigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.068, 0.34, 10),
      skinMat
    );
    bareThigh.position.y = -0.17;
    const tabiSock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.065, 0.18, 10),
      sarashiWhiteMat
    );
    tabiSock.position.y = -0.42;
    const tabiStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.073, 0.05, 10),
      fundoshiRedMat
    );
    tabiStripe.position.y = -0.37;
    const getaSole = new THREE.Mesh(
      createRoundedBoxGeo(0.14, 0.04, 0.25, 0.02, 0.008),
      woodGetaMat
    );
    getaSole.position.set(0, -0.56, 0.045);
    const getaStrap = new THREE.Mesh(
      createRoundedBoxGeo(0.1, 0.03, 0.06, 0.01, 0.005),
      fundoshiRedMat
    );
    getaStrap.position.set(0, -0.53, 0.07);
    legPivot.add(bareThigh, tabiSock, tabiStripe, getaSole, getaStrap);

    const shinWrap = new THREE.Group();
    const shinGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.085, 0.48, 12),
      ebonyArmorMat
    );
    shinGuard.position.y = -0.24;
    shinGuard.castShadow = true;
    const sandal = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), sashMat);
    sandal.rotation.x = Math.PI / 2;
    sandal.position.set(0, -0.56, 0.05);
    shinWrap.add(shinGuard, sandal);
    legPivot.add(shinWrap);
    shinGuardWraps.push(shinWrap);

    rig.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const suneateControllerGroup = new THREE.Group();
  let _suneateVisible = true;
  Object.defineProperty(suneateControllerGroup, 'visible', {
    get: () => _suneateVisible,
    set: (v: boolean) => {
      _suneateVisible = v;
      shinGuardWraps.forEach((w) => {
        w.visible = v;
      });
    },
  });

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    slashArc,
    samuraiArmor: {
      kabuto: kabutoGroup,
      do: doGroup,
      sode: sodeControllerGroup,
      suneate: suneateControllerGroup,
    },
  };
}

export function buildDrunkSalarymanModel(
  textures: StationTextureSet
): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(0.92);
  root.add(rig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.42),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeSkinMat(0xf0b59c); // Slightly warm flushed skin tone
  const suitMat = makeFabricMat(0x1e293b, textures, { roughness: 0.78, sheen: 0.45 });
  const shirtMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.65 });
  const tieMat = makeFabricMat(0xdc2626, textures, { roughness: 0.35, sheen: 0.8 });
  const shoeMat = makeLeatherMat(0x111827, 0.22);

  // Underlying Crisp White Dress Shirt Torso (revealed when Suit Jacket falls off during Vomit Cooldown!)
  const torso = new THREE.Mesh(
    createAnatomicalTorsoGeo(0.305, 0.285, 0.37, 0.77, 0.6),
    shirtMat
  );
  torso.position.y = 1.13;
  torso.castShadow = true;
  rig.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.14, 12), skinMat);
  neck.position.y = 1.53;
  rig.add(neck);

  // Detachable Crooked Red Chest Tie
  const tieGroup = new THREE.Group();
  const chestTie = new THREE.Mesh(createTieGeo(), tieMat);
  chestTie.position.set(0.03, 1.18, 0.225);
  chestTie.rotation.z = -0.38; // Sloppy sideways drunk tie!
  tieGroup.add(chestTie);
  rig.add(tieGroup);

  // Detachable Suit Jacket Shell + Lapels
  const jacketTorsoGroup = new THREE.Group();
  const jacketShell = new THREE.Mesh(
    createAnatomicalTorsoGeo(0.322, 0.302, 0.394, 0.78, 0.64),
    suitMat
  );
  jacketShell.position.y = 1.13;
  jacketShell.castShadow = true;
  const shirtV = new THREE.Mesh(
    createRoundedBoxGeo(0.18, 0.4, 0.05, 0.03, 0.01),
    shirtMat
  );
  shirtV.position.set(0, 1.21, 0.195);
  const lapelL = new THREE.Mesh(createLapelGeo(-1), suitMat);
  lapelL.position.set(-0.08, 1.24, 0.205);
  const lapelR = new THREE.Mesh(createLapelGeo(1), suitMat);
  lapelR.position.set(0.08, 1.24, 0.205);
  jacketTorsoGroup.add(jacketShell, shirtV, lapelL, lapelR);
  rig.add(jacketTorsoGroup);

  // Pelvis & Dress Trousers
  const pelvis = new THREE.Mesh(
    createRoundedBoxGeo(0.62, 0.24, 0.38, 0.08, 0.03),
    suitMat
  );
  pelvis.position.y = 0.67;
  pelvis.castShadow = true;
  const belt = new THREE.Mesh(
    createRoundedBoxGeo(0.64, 0.055, 0.39, 0.04, 0.01),
    makeLeatherMat(0x451a03, 0.3)
  );
  belt.position.y = 0.76;
  rig.add(pelvis, belt);

  // Head + Rosy Drunken Cheeks + Detachable Glasses + Classic Red Necktie Forehead Headband (Hachimaki)
  const head = new THREE.Group();
  head.position.set(0, 1.69, 0);
  head.scale.setScalar(0.86);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.215), skinMat);
  skull.castShadow = true;
  head.add(skull);
  const faceResult = createRealisticFace(head, skinMat, { blush: true, glasses: true });
  const glassesGroup = faceResult.glassesGroup ?? new THREE.Group();
  createRealisticHair(head, 0x18181b, 'textured');

  // Forehead necktie headband with trailing knots behind head (visible to chase cam!)
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.215, 0.026, 8, 22),
    tieMat
  );
  headband.rotation.x = Math.PI / 2;
  headband.position.y = 0.095;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), tieMat);
  knot.position.set(0, 0.095, -0.22);
  [-1, 1].forEach((side) => {
    const tail = new THREE.Mesh(
      createRoundedBoxGeo(0.045, 0.24, 0.018, 0.01, 0.004),
      tieMat
    );
    tail.position.set(side * 0.06, 0.01, -0.25);
    tail.rotation.z = side * 0.35;
    tail.rotation.x = 0.38;
    head.add(tail);
  });
  head.add(headband, knot);

  // Orbiting Golden Dizzy Stars (shown brightly during Spin Bursts!)
  const dizzyStars = new THREE.Group();
  dizzyStars.position.set(0, 0.42, 0);
  const starMat = makeEmissiveMat(0xfde047, 0xfacc15, 1.35, 0.15, 0.4);
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), starMat);
    star.position.set(Math.cos(a) * 0.34, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.34);
    dizzyStars.add(star);
  }
  dizzyStars.visible = false;
  head.add(dizzyStars);
  rig.add(head);

  // Articulated Arms (Left hand clutches Sake Bottle, Right hand holds Smartphone!)
  const suitSleeves: THREE.Group[] = [];
  let phoneGroup = new THREE.Group();

  const makeArm = (side: number, holdSake: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.41, 1.4, 0);

    // Rolled-sleeve white dress shirt underneath suit sleeve
    const shirtSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.075, 0.28, 12),
      shirtMat
    );
    shirtSleeve.position.y = -0.14;
    const bareForearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.18, 6, 10),
      skinMat
    );
    bareForearm.position.y = -0.35;

    const suitSleeveWrap = new THREE.Group();
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.086, 0.44, 12),
      suitMat
    );
    sleeve.position.y = -0.21;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.04, 12),
      shirtMat
    );
    cuff.position.y = -0.43;
    suitSleeveWrap.add(sleeve, cuff);
    suitSleeves.push(suitSleeveWrap);

    const hand = new THREE.Mesh(
      createRoundedBoxGeo(0.08, 0.1, 0.06, 0.025, 0.012),
      skinMat
    );
    hand.position.y = -0.5;
    armPivot.add(shirtSleeve, bareForearm, suitSleeveWrap, hand);

    if (holdSake) {
      const bottle = new THREE.Group();
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x15803d,
        roughness: 0.12,
        metalness: 0.08,
        clearcoat: 1.0,
      });
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.072, 0.28, 12),
        glassMat
      );
      const neckB = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.064, 0.11, 12),
        glassMat
      );
      neckB.position.y = 0.19;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10),
        makeEmissiveMat(0xf59e0b, 0xd97706, 0.4, 0.2, 0.4)
      );
      cap.position.y = 0.26;
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.073, 0.073, 0.14, 12, 1, true),
        new THREE.MeshStandardMaterial({ map: textures.sakeLabel, roughness: 0.45 })
      );
      bottle.add(body, neckB, cap, label);
      bottle.position.set(0, -0.52, 0.12);
      bottle.rotation.x = 0.72;
      armPivot.add(bottle);
    } else {
      // Glowing Smartphone in right hand (drops during vomit cooldown!)
      phoneGroup = new THREE.Group();
      const phoneBody = new THREE.Mesh(
        createRoundedBoxGeo(0.095, 0.17, 0.02, 0.012, 0.004),
        makeChromeMat(0x0f172a, textures)
      );
      const phoneScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.075, 0.145),
        makeEmissiveMat(0x38bdf8, 0x0ea5e9, 1.3, 0.1, 0.1)
      );
      phoneScreen.position.z = 0.012;
      const phoneScreenBack = phoneScreen.clone();
      phoneScreenBack.rotation.y = Math.PI;
      phoneScreenBack.position.z = -0.012;
      phoneGroup.add(phoneBody, phoneScreen, phoneScreenBack);
      phoneGroup.position.set(0, -0.54, 0.08);
      phoneGroup.rotation.x = -0.45;
      armPivot.add(phoneGroup);
    }

    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1, true);
  const rightArm = makeArm(1, false);

  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.17, 0.62, 0);
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.088, 0.56, 12),
      suitMat
    );
    leg.position.y = -0.28;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.14, 6, 10),
      shoeMat
    );
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.58, 0.05);
    legPivot.add(leg, shoe);
    rig.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const jacketControllerGroup = new THREE.Group();
  let _jacketVisible = true;
  Object.defineProperty(jacketControllerGroup, 'visible', {
    get: () => _jacketVisible,
    set: (v: boolean) => {
      _jacketVisible = v;
      jacketTorsoGroup.visible = v;
      for (const s of suitSleeves) s.visible = v;
    },
  });

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    dizzyStars,
    drunkGear: {
      phone: phoneGroup,
      jacket: jacketControllerGroup,
      tie: tieGroup,
      glasses: glassesGroup,
    },
  };
}

export function buildSakeBottlePickupMesh(textures: StationTextureSet): THREE.Group {
  const g = new THREE.Group();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16a34a,
    emissive: 0x22c55e,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.72, 14), glassMat);
  body.position.y = 0.68;
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.22, 0.22, 14), glassMat);
  shoulder.position.y = 1.15;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.22, 12), glassMat);
  neck.position.y = 1.36;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.1, 12),
    makeEmissiveMat(0xfbbf24, 0xf59e0b, 0.85, 0.2, 0.5)
  );
  cap.position.y = 1.5;

  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.244, 0.244, 0.38, 14, 1, true),
    new THREE.MeshStandardMaterial({
      map: textures.sakeLabel,
      emissive: 0xfef3c7,
      emissiveMap: textures.sakeLabel,
      emissiveIntensity: 0.38,
      roughness: 0.4,
    })
  );
  label.position.y = 0.68;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.56, 22),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;

  g.add(body, shoulder, neck, cap, label, halo);
  return g;
}

export function buildAmericanFootballMesh(textures: StationTextureSet): THREE.Group {
  const footballGroup = new THREE.Group();
  const pigskinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.footballLeather,
    bumpMap: textures.footballLeather,
    bumpScale: 0.016,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.32,
    clearcoatRoughness: 0.35,
  });
  const whiteLaceMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.35, sheen: 0.3 });

  const pts: THREE.Vector2[] = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = (t - 0.5) * 0.35;
    const r = Math.pow(Math.sin(t * Math.PI), 0.72) * 0.112;
    pts.push(new THREE.Vector2(Math.max(0.001, r), z));
  }
  const ballGeo = new THREE.LatheGeometry(pts, 20);
  ballGeo.rotateX(Math.PI / 2);
  ballGeo.computeVertexNormals();
  const ballBody = new THREE.Mesh(ballGeo, pigskinMat);
  ballBody.castShadow = true;
  footballGroup.add(ballBody);

  // Twin crisp white quarter-stripes around ends
  [-0.108, 0.108].forEach((sz) => {
    const stripeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.009, 6, 20),
      whiteLaceMat
    );
    stripeRing.position.z = sz;
    footballGroup.add(stripeRing);
  });

  // Raised center lace spine + 4 raised white cross-stitches
  const laceSpine = new THREE.Mesh(
    createRoundedBoxGeo(0.014, 0.016, 0.135, 0.004, 0.002),
    whiteLaceMat
  );
  laceSpine.position.set(0, 0.109, 0);
  footballGroup.add(laceSpine);
  for (let i = 0; i < 4; i++) {
    const lz = (i - 1.5) * 0.032;
    const cross = new THREE.Mesh(
      createRoundedBoxGeo(0.048, 0.014, 0.012, 0.003, 0.002),
      whiteLaceMat
    );
    cross.position.set(0, 0.112, lz);
    footballGroup.add(cross);
  }
  return footballGroup;
}

export function buildAmericanGaijinModel(textures: StationTextureSet): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(0.97); // Muscular yet door-friendly athlete silhouette
  root.add(rig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.65),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeSkinMat(0xf0c1a0);
  const singletMat = makeFabricMat(0xf8fafc, textures, { roughness: 0.72, sheen: 0.3 });
  const pantsMat = makeFabricMat(0x0f172a, textures, { roughness: 0.65, sheen: 0.4 });
  const sockMat = makeFabricMat(0x1e293b, textures, { roughness: 0.75 });
  const crimsonMat = makeFabricMat(0xb91c1c, textures, { roughness: 0.42, sheen: 0.75, sheenColor: 0xfca5a5 });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    roughness: 0.16,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const whiteShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const facemaskMat = makeChromeMat(0x334155, textures);
  const cleatMat = makeLeatherMat(0xb91c1c, 0.22);

  // Underlying bare athletic singlet torso (always visible even when jersey falls off!)
  const torso = new THREE.Mesh(createAnatomicalTorsoGeo(0.35, 0.33, 0.46, 0.82, 0.68), skinMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  rig.add(torso);

  const undershirt = new THREE.Mesh(createAnatomicalTorsoGeo(0.355, 0.335, 0.45, 0.62, 0.69), singletMat);
  undershirt.position.y = 1.06;
  rig.add(undershirt);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.16, 12), skinMat);
  neck.position.y = 1.56;
  rig.add(neck);

  // Football compression pants & gold belt
  const pelvis = new THREE.Mesh(createRoundedBoxGeo(0.74, 0.28, 0.46, 0.09, 0.03), pantsMat);
  pelvis.position.y = 0.67;
  pelvis.castShadow = true;
  const belt = new THREE.Mesh(createRoundedBoxGeo(0.76, 0.06, 0.47, 0.04, 0.01), goldMat);
  belt.position.y = 0.77;
  rig.add(pelvis, belt);

  // --- DETACHABLE PIECE 1: JERSEY (#99 Crimson Football Jersey) ---
  const jerseyGroup = new THREE.Group();
  const jerseyShell = new THREE.Mesh(createAnatomicalTorsoGeo(0.37, 0.35, 0.48, 0.78, 0.72), crimsonMat);
  jerseyShell.position.y = 1.13;
  jerseyShell.castShadow = true;
  const jerseyCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 18), goldMat);
  jerseyCollar.rotation.x = Math.PI / 2;
  jerseyCollar.position.y = 1.51;
  // Crisp gold #99 emblem on back (-Z faces chase camera!)
  const numBar1 = new THREE.Mesh(createRoundedBoxGeo(0.14, 0.24, 0.03, 0.01, 0.005), goldMat);
  numBar1.position.set(-0.08, 1.15, -0.34);
  const numBar2 = numBar1.clone();
  numBar2.position.set(0.08, 1.15, -0.34);
  const frontStripe = new THREE.Mesh(createRoundedBoxGeo(0.38, 0.09, 0.03, 0.01, 0.005), goldMat);
  frontStripe.position.set(0, 1.24, 0.32);
  jerseyGroup.add(jerseyShell, jerseyCollar, numBar1, numBar2, frontStripe);
  rig.add(jerseyGroup);

  // --- DETACHABLE PIECE 2: SHOULDER PADS ---
  const padsGroup = new THREE.Group();
  [-1, 1].forEach((side) => {
    const cap = new THREE.Mesh(createRoundedBoxGeo(0.34, 0.2, 0.44, 0.09, 0.03), whiteShellMat);
    cap.position.set(side * 0.4, 1.48, 0);
    cap.rotation.z = side * -0.22;
    cap.castShadow = true;
    const stripe = new THREE.Mesh(createRoundedBoxGeo(0.3, 0.045, 0.46, 0.02, 0.008), crimsonMat);
    stripe.position.set(side * 0.4, 1.56, 0);
    stripe.rotation.z = side * -0.22;
    padsGroup.add(cap, stripe);
  });
  const chestPlate = new THREE.Mesh(createRoundedBoxGeo(0.68, 0.22, 0.56, 0.08, 0.025), whiteShellMat);
  chestPlate.position.set(0, 1.44, 0);
  padsGroup.add(chestPlate);
  rig.add(padsGroup);

  // Head + Improved Bare-Head Rockstar Pompadour, USA Headband & Eye-Paint under Detachable Helmet
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  head.scale.setScalar(0.84);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.23), skinMat);
  skull.castShadow = true;
  head.add(skull);
  createRealisticFace(head, skinMat, { browsAngry: true });

  // Black NFL eye-paint grease marks & crisp white mouthguard
  const eyePaintMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.75 });
  [-0.068, 0.068].forEach((ex) => {
    const grease = new THREE.Mesh(createRoundedBoxGeo(0.068, 0.022, 0.015, 0.006, 0.003), eyePaintMat);
    grease.position.set(ex, -0.01, 0.215);
    head.add(grease);
  });
  const mouthguard = new THREE.Mesh(
    createRoundedBoxGeo(0.07, 0.022, 0.016, 0.006, 0.003),
    whiteShellMat
  );
  mouthguard.position.set(0, -0.095, 0.212);
  head.add(mouthguard);

  // Improved Bare Head Style revealed cleanly when Helmet falls off!
  const bareHeadStyleGroup = new THREE.Group();
  const blondeHairMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.08,
    sheen: 0.75,
    sheenColor: new THREE.Color(0xfef08a),
  });
  const baseHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.236, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    blondeHairMat
  );
  baseHair.scale.set(0.96, 1, 1.05);
  baseHair.position.y = 0.036;
  bareHeadStyleGroup.add(baseHair);

  // Swept golden quarterback pompadour crest & wild side spikes
  for (let i = -2; i <= 2; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.21, 7), blondeHairMat);
    spike.position.set(i * 0.055, 0.24 - Math.abs(i) * 0.02, 0.04 - Math.abs(i) * 0.02);
    spike.rotation.x = -0.35;
    spike.rotation.z = -i * 0.16;
    bareHeadStyleGroup.add(spike);
  }
  const backMane = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 10), blondeHairMat);
  backMane.position.set(0, 0.04, -0.22);
  backMane.rotation.x = -0.95;
  bareHeadStyleGroup.add(backMane);

  // Stars-and-Stripes Sweat Headband w/ trailing tails (-Z facing chase camera!)
  const usaNavyMat = makeFabricMat(0x1d4ed8, textures, { roughness: 0.5 });
  const bandanaRing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.03, 8, 24), crimsonMat);
  bandanaRing.rotation.x = Math.PI / 2;
  bandanaRing.position.y = 0.095;
  const bandanaStripe = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.012, 6, 24), whiteShellMat);
  bandanaStripe.rotation.x = Math.PI / 2;
  bandanaStripe.position.y = 0.095;
  const bandanaKnot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), usaNavyMat);
  bandanaKnot.position.set(0, 0.095, -0.235);
  const tailL = new THREE.Mesh(createRoundedBoxGeo(0.052, 0.26, 0.018, 0.01, 0.004), crimsonMat);
  tailL.position.set(-0.075, -0.01, -0.27);
  tailL.rotation.set(0.45, 0, -0.38);
  const tailR = new THREE.Mesh(createRoundedBoxGeo(0.052, 0.26, 0.018, 0.01, 0.004), usaNavyMat);
  tailR.position.set(0.075, -0.01, -0.27);
  tailR.rotation.set(0.45, 0, 0.38);
  bareHeadStyleGroup.add(bandanaRing, bandanaStripe, bandanaKnot, tailL, tailR);
  bareHeadStyleGroup.visible = false;
  head.add(bareHeadStyleGroup);

  // --- DETACHABLE PIECE 3: GOLD FOOTBALL HELMET ---
  const helmetGroup = new THREE.Group();
  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 14), goldMat);
  helmetShell.scale.set(1.0, 1.04, 1.08);
  helmetShell.position.y = 0.035;
  helmetShell.castShadow = true;
  const centerStripe = new THREE.Mesh(createRoundedBoxGeo(0.075, 0.29, 0.55, 0.03, 0.01), crimsonMat);
  centerStripe.position.set(0, 0.14, 0);
  const faceBarTop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 6, 14, Math.PI), facemaskMat);
  faceBarTop.rotation.x = Math.PI / 2;
  faceBarTop.position.set(0, -0.02, 0.14);
  const faceBarBot = faceBarTop.clone();
  faceBarBot.position.set(0, -0.095, 0.14);
  const visor = new THREE.Mesh(
    createRoundedBoxGeo(0.24, 0.08, 0.04, 0.02, 0.008),
    new THREE.MeshPhysicalMaterial({ color: 0x090d16, roughness: 0.05, metalness: 0.9, clearcoat: 1.0 })
  );
  visor.position.set(0, 0.03, 0.24);
  helmetGroup.add(helmetShell, centerStripe, faceBarTop, faceBarBot, visor);
  head.add(helmetGroup);
  rig.add(head);

  const helmetControllerGroup = new THREE.Group();
  let _helmetVisible = true;
  Object.defineProperty(helmetControllerGroup, 'visible', {
    get: () => _helmetVisible,
    set: (v: boolean) => {
      _helmetVisible = v;
      helmetGroup.visible = v;
      bareHeadStyleGroup.visible = !v;
    },
  });

  // Muscular Arms + High-Detail Prolate Brown Leather Football tucked in Right Hand!
  const footballGroup = buildAmericanFootballMesh(textures);

  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.5, 1.44, 0);
    const bicep = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.22, 6, 12), skinMat);
    bicep.position.y = -0.14;
    bicep.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.08, 12), crimsonMat);
    band.position.y = -0.25;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.24, 6, 12), skinMat);
    forearm.position.y = -0.38;
    const glove = new THREE.Mesh(createRoundedBoxGeo(0.1, 0.12, 0.075, 0.03, 0.014), whiteShellMat);
    glove.position.y = -0.56;
    armPivot.add(bicep, band, forearm, glove);
    if (side === 1) {
      footballGroup.position.set(-0.04, -0.49, 0.15);
      footballGroup.rotation.set(0.35, -0.25, 0.18);
      armPivot.add(footballGroup);
    }
    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // --- DETACHABLE PIECE 4: FOOTBALL CLEATS ---
  const cleatsGroup = new THREE.Group();
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.21, 0.62, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.128, 0.32, 12), pantsMat);
    thigh.position.y = -0.15;
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.26, 12), sockMat);
    calf.position.y = -0.4;
    // Bare foot/sock under detachable cleat
    const bareFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 6, 8), sockMat);
    bareFoot.rotation.x = Math.PI / 2;
    bareFoot.position.set(0, -0.55, 0.045);

    const cleatShell = new THREE.Group();
    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.096, 0.16, 6, 10), cleatMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.55, 0.06);
    shoeUpper.castShadow = true;
    const cleatSole = new THREE.Mesh(createRoundedBoxGeo(0.21, 0.055, 0.36, 0.04, 0.015), goldMat);
    cleatSole.position.set(0, -0.615, 0.055);
    cleatShell.add(shoeUpper, cleatSole);
    cleatsGroup.add(cleatShell);

    legPivot.add(thigh, calf, bareFoot, cleatShell);
    rig.add(legPivot);
    return { legPivot, cleatShell };
  };
  const left = makeLeg(-1);
  const right = makeLeg(1);

  // Move cleatShell references so toggling cleatsGroup.visible hides both cleats cleanly!
  left.cleatShell.removeFromParent();
  right.cleatShell.removeFromParent();
  const leftCleatWrap = left.cleatShell;
  const rightCleatWrap = right.cleatShell;
  left.legPivot.add(leftCleatWrap);
  right.legPivot.add(rightCleatWrap);

  // Create lightweight proxy group for cleats whose visibility mirrors to left & right cleats
  const cleatsControllerGroup = new THREE.Group();
  let _cleatsVisible = true;
  Object.defineProperty(cleatsControllerGroup, 'visible', {
    get: () => _cleatsVisible,
    set: (v: boolean) => {
      _cleatsVisible = v;
      leftCleatWrap.visible = v;
      rightCleatWrap.visible = v;
    },
  });

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg: left.legPivot,
    rightLeg: right.legPivot,
    gaijinFootball: footballGroup,
    gaijinGear: {
      helmet: helmetControllerGroup,
      pads: padsGroup,
      jersey: jerseyGroup,
      cleats: cleatsControllerGroup,
    },
  };
}

export function buildBeerBottlePickupMesh(textures: StationTextureSet): THREE.Group {
  const g = new THREE.Group();
  const amberMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.38,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.68, 14), amberMat);
  body.position.y = 0.66;
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.22, 0.22, 14), amberMat);
  shoulder.position.y = 1.11;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.24, 12), amberMat);
  neck.position.y = 1.34;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12),
    makeEmissiveMat(0xfef08a, 0xfacc15, 0.9, 0.2, 0.4)
  );
  cap.position.y = 1.49;

  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.236, 0.236, 0.38, 14, 1, true),
    new THREE.MeshStandardMaterial({
      map: textures.beerLabel,
      emissive: 0xfde68a,
      emissiveMap: textures.beerLabel,
      emissiveIntensity: 0.42,
      roughness: 0.35,
    })
  );
  label.position.y = 0.66;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.56, 22),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;

  g.add(body, shoulder, neck, cap, label, halo);
  return g;
}

export function buildWeedPickupMesh(textures: StationTextureSet): THREE.Group {
  const g = new THREE.Group();
  const jarMat = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    emissive: 0x22c55e,
    emissiveIntensity: 0.55,
    roughness: 0.18,
    clearcoat: 0.9,
  });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.54, 14), jarMat);
  tube.position.y = 0.62;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.1, 14),
    makeEmissiveMat(0xa3e635, 0x4ade80, 0.95, 0.25, 0.2)
  );
  lid.position.y = 0.94;

  // Stylized emerald herbal leaf crest rising above the jar
  const leafMat = makeEmissiveMat(0x22c55e, 0x4ade80, 0.85, 0.3, 0.1);
  [-0.55, 0, 0.55].forEach((ang, idx) => {
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.095, idx === 1 ? 0.52 : 0.4, 6),
      leafMat
    );
    blade.position.set(Math.sin(ang) * 0.16, 1.24 - Math.abs(ang) * 0.06, 0);
    blade.rotation.z = -ang;
    g.add(blade);
  });

  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.222, 0.222, 0.34, 14, 1, true),
    new THREE.MeshStandardMaterial({
      map: textures.weedLabel,
      emissive: 0x86efac,
      emissiveMap: textures.weedLabel,
      emissiveIntensity: 0.48,
      roughness: 0.35,
    })
  );
  label.position.y = 0.62;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.6, 22),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.05;

  g.add(tube, lid, label, halo);
  return g;
}

export function buildNpcModel(
  archetype: NpcArchetype,
  textures: StationTextureSet,
  variantIndex: number
): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const profile = NPC_PROFILES[archetype];
  const isSumo = archetype === 'sumo';

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(isSumo ? 1.9 : 1.2, isSumo ? 1.9 : 1.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  let ringColor = 0xfacc15;
  let ringOpacity = 0.28;
  if (profile.category === 'dangerous') {
    ringColor = 0xef4444;
    ringOpacity = 0.52;
  } else if (profile.category === 'chaser') {
    ringColor = 0xff1e42;
    ringOpacity = 0.62;
  } else if (profile.category === 'obstacle') {
    ringColor = 0xf97316;
    ringOpacity = 0.48;
  } else if (archetype === 'chikan_otoko') {
    ringColor = 0xe879f9;
    ringOpacity = 0.68;
  } else if (archetype === 'comedian') {
    ringColor = 0x22d3ee;
    ringOpacity = 0.72;
  } else if (archetype === 'angry_commuter') {
    ringColor = 0xf97316;
    ringOpacity = 0.56;
  } else if (profile.category === 'bonus') {
    ringColor = 0xfbbf24;
    ringOpacity = 0.42;
  }

  const ringRadius = isSumo ? 0.85 : 0.54;
  const indicatorRing = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius, ringRadius + 0.11, 28),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: ringOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  indicatorRing.rotation.x = -Math.PI / 2;
  indicatorRing.position.y = 0.028;
  root.add(indicatorRing);

  const skinColor = SKIN_TONES[variantIndex % SKIN_TONES.length];
  const skinMat = makeSkinMat(skinColor);

  let torsoColor = 0x27303f;
  let legColor = 0x1e2530;
  let hairColor = 0x18181b;
  let scaleFactor = 1.0;

  switch (archetype) {
    case 'salaryman':
      torsoColor = variantIndex % 2 === 0 ? 0x1e293b : 0x334155;
      legColor = torsoColor;
      break;
    case 'headphone_guy':
      torsoColor = [0x18181b, 0x5b21b6, 0x0f766e][variantIndex % 3];
      legColor = 0x1e3a8a;
      break;
    case 'tourist':
      torsoColor = [0xd97706, 0xbe185d, 0x0d9488][variantIndex % 3];
      legColor = 0xc7bfb2;
      break;
    case 'sleeping_salaryman':
      torsoColor = 0x475569;
      legColor = 0x334155;
      break;
    case 'sumo':
      torsoColor = skinColor;
      legColor = skinColor;
      scaleFactor = 1.24;
      break;
    case 'ramen_customer':
      torsoColor = [0xea580c, 0x991b1b, 0x0369a1][variantIndex % 3];
      legColor = 0x1e293b;
      break;
    case 'ninja':
      torsoColor = variantIndex % 2 === 0 ? 0x111827 : 0x1e1b4b;
      legColor = 0x0f172a;
      scaleFactor = 0.98;
      break;
    case 'schoolgirl':
      torsoColor = 0xf1f5f9;
      legColor = 0x1e3a8a;
      scaleFactor = 0.92;
      break;
    case 'elderly_woman':
      torsoColor = 0x7e22ce;
      legColor = 0x44403c;
      hairColor = 0xd1d5db;
      scaleFactor = 0.87;
      break;
    case 'station_staff':
      torsoColor = 0x064e3b; // Crisp JR emerald-slate station attendant jacket
      legColor = 0x0f172a;
      scaleFactor = 1.02;
      break;
    case 'security_guard':
      torsoColor = 0x1e3a8a;
      legColor = 0x172554;
      scaleFactor = 1.04;
      break;
    case 'delivery_worker':
      torsoColor = 0x65a30d;
      legColor = 0x334155;
      break;
    case 'chikan_otoko':
      torsoColor = 0xa68a64;
      legColor = 0x1e293b;
      break;
    case 'angry_commuter':
      torsoColor = 0x2e1f27;
      legColor = 0x1f2430;
      hairColor = 0x3b1d1a;
      scaleFactor = 1.05;
      break;
    case 'comedian':
      torsoColor = [0xd946ef, 0xeab308, 0x06b6d4][variantIndex % 3];
      legColor = 0x1e1b4b;
      hairColor = 0x18181b;
      scaleFactor = 1.0;
      break;
  }

  rig.scale.setScalar(scaleFactor);

  // Split NPC rig into 3 parts (head, upperBody, lowerBody) for hilarious Samurai 3-piece chop VFX!
  const upperBody = new THREE.Group();
  const lowerBody = new THREE.Group();
  rig.add(upperBody, lowerBody);

  const sliceCapMat = makeEmissiveMat(0xf43f5e, 0xfb7185, 0.75, 0.3, 0.15);
  const capRadius = isSumo ? 0.42 : 0.25;
  const sliceCapTop = new THREE.Mesh(
    new THREE.CylinderGeometry(capRadius, capRadius, 0.04, 16),
    sliceCapMat
  );
  sliceCapTop.scale.set(1, 1, 0.65);
  sliceCapTop.position.y = 0.84;
  sliceCapTop.visible = false;
  upperBody.add(sliceCapTop);

  const sliceCapBottom = new THREE.Mesh(
    new THREE.CylinderGeometry(capRadius, capRadius, 0.04, 16),
    sliceCapMat
  );
  sliceCapBottom.scale.set(1, 1, 0.65);
  sliceCapBottom.position.y = 0.81;
  sliceCapBottom.visible = false;
  lowerBody.add(sliceCapBottom);

  const neckCapRadius = isSumo ? 0.15 : 0.1;
  const sliceCapNeckBottom = new THREE.Mesh(
    new THREE.CylinderGeometry(neckCapRadius, neckCapRadius, 0.035, 14),
    sliceCapMat
  );
  sliceCapNeckBottom.position.y = isSumo ? 1.59 : 1.54;
  sliceCapNeckBottom.visible = false;
  upperBody.add(sliceCapNeckBottom);

  const torsoMat = isSumo ? skinMat : makeFabricMat(torsoColor, textures);
  const legMat = isSumo ? skinMat : makeFabricMat(legColor, textures);
  const shoeMat = makeLeatherMat(0x0f172a, 0.22);

  // Anatomical Torso + Neck
  const torso = isSumo
    ? new THREE.Mesh(createAnatomicalTorsoGeo(0.5, 0.62, 0.48, 0.96, 0.92), skinMat)
    : new THREE.Mesh(createAnatomicalTorsoGeo(0.27, 0.24, 0.33, 0.74, 0.6), torsoMat);
  torso.position.y = isSumo ? 1.05 : 1.09;
  torso.castShadow = true;
  upperBody.add(torso);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(isSumo ? 0.14 : 0.08, isSumo ? 0.18 : 0.095, 0.14, 12),
    skinMat
  );
  neck.position.y = isSumo ? 1.54 : 1.5;
  upperBody.add(neck);

  // Sumo Royal Satin Mawashi + Sagari Cords
  if (isSumo) {
    const mawashiMat = makeFabricMat(0x1d4ed8, textures, { roughness: 0.34, sheen: 0.85 });
    const mawashi = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.26, 20), mawashiMat);
    mawashi.position.y = 0.78;
    const knot = new THREE.Mesh(
      createRoundedBoxGeo(0.28, 0.24, 0.16, 0.05, 0.02),
      makeFabricMat(0xca8a04, textures, { roughness: 0.35, sheen: 0.75 })
    );
    knot.position.set(0, 0.8, 0.5);
    lowerBody.add(mawashi, knot);
  }

  // Ninja Shinobi Sash, Trailing Scarf & Crossed Back Ninjato Scabbards
  if (archetype === 'ninja') {
    const ninjaScarMat = makeFabricMat(0xdc2626, textures, { roughness: 0.45, sheen: 0.75 });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 8, 16), ninjaScarMat);
    scarf.rotation.x = Math.PI / 2.2;
    scarf.position.set(0, 1.46, 0);
    const scarfTail = new THREE.Mesh(createRoundedBoxGeo(0.1, 0.42, 0.03, 0.02, 0.008), ninjaScarMat);
    scarfTail.position.set(0.08, 1.24, -0.22);
    scarfTail.rotation.x = 0.3;
    scarfTail.rotation.z = -0.2;

    const belt = new THREE.Mesh(
      createRoundedBoxGeo(0.56, 0.09, 0.36, 0.04, 0.012),
      ninjaScarMat
    );
    belt.position.y = 0.88;

    const scabbardMat = makeLeatherMat(0x090d16, 0.25);
    [-1, 1].forEach((side) => {
      const sword = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.018, 0.76, 8),
        scabbardMat
      );
      sword.position.set(0, 1.18, -0.21);
      sword.rotation.z = side * 0.52;
      const hilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8),
        makeChromeMat(0xf59e0b, textures)
      );
      hilt.position.set(side * -0.19, 1.5, -0.21);
      hilt.rotation.z = side * 0.52;
      upperBody.add(sword, hilt);
    });
    upperBody.add(scarf, scarfTail, belt);
  }

  // Tailored Suit Lapels, Cotton Shirt & Silk Tie
  if (
    archetype === 'salaryman' ||
    archetype === 'sleeping_salaryman' ||
    archetype === 'security_guard' ||
    archetype === 'station_staff' ||
    archetype === 'angry_commuter' ||
    archetype === 'comedian'
  ) {
    const shirt = new THREE.Mesh(
      createRoundedBoxGeo(0.16, 0.38, 0.05, 0.03, 0.01),
      makeFabricMat(0xf8fafc, textures, { roughness: 0.65 })
    );
    shirt.position.set(0, 1.22, 0.16);
    const tie = new THREE.Mesh(
      createTieGeo(),
      makeFabricMat(
        archetype === 'security_guard'
          ? 0x0f172a
          : archetype === 'station_staff'
            ? 0x10b981
            : archetype === 'sleeping_salaryman' || archetype === 'angry_commuter'
              ? 0xdc2626
              : archetype === 'comedian'
                ? 0xf43f5e
                : 0x1d4ed8,
        textures,
        { roughness: 0.32, sheen: 0.85 }
      )
    );
    tie.position.set(0, 1.19, 0.195);
    if (archetype === 'sleeping_salaryman') tie.rotation.z = 0.35;
    if (archetype === 'comedian') {
      // Oversized slapstick polka-dot bow tie accent
      const bowMat = makeEmissiveMat(0xfacc15, 0xf59e0b, 0.35, 0.25, 0.2);
      const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 6), bowMat);
      bowL.rotation.z = Math.PI / 2;
      bowL.position.set(-0.075, 1.37, 0.2);
      const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 6), bowMat);
      bowR.rotation.z = -Math.PI / 2;
      bowR.position.set(0.075, 1.37, 0.2);
      upperBody.add(bowL, bowR);
    }

    const lapelL = new THREE.Mesh(createLapelGeo(-1), torsoMat);
    lapelL.position.set(-0.075, 1.24, 0.18);
    const lapelR = new THREE.Mesh(createLapelGeo(1), torsoMat);
    lapelR.position.set(0.075, 1.24, 0.18);
    upperBody.add(shirt, tie, lapelL, lapelR);

    if (archetype === 'station_staff') {
      const sash = new THREE.Mesh(
        createRoundedBoxGeo(0.56, 0.08, 0.36, 0.04, 0.01),
        makeEmissiveMat(0x10b981, 0x34d399, 0.42, 0.3, 0.2)
      );
      sash.position.set(0, 1.38, 0);
      upperBody.add(sash);
    }
    if (archetype === 'angry_commuter') {
      // Aggressive crimson shoulder pads & sweatband vibe
      [-1, 1].forEach((side) => {
        const pad = new THREE.Mesh(
          createRoundedBoxGeo(0.16, 0.09, 0.26, 0.03, 0.01),
          makeFabricMat(0x991b1b, textures, { roughness: 0.48 })
        );
        pad.position.set(side * 0.31, 1.41, 0);
        upperBody.add(pad);
      });
    }
  }

  // Headphone guy hoodie collar
  if (archetype === 'headphone_guy') {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.07, 8, 16), torsoMat);
    hood.rotation.x = Math.PI / 2.2;
    hood.position.set(0, 1.43, -0.04);
    upperBody.add(hood);
  }

  // Schoolgirl Sailor Collar + Silk Ribbon + Pleated Skirt
  if (archetype === 'schoolgirl') {
    const navyMat = makeFabricMat(0x1e3a8a, textures);
    const collar = new THREE.Mesh(createRoundedBoxGeo(0.45, 0.12, 0.33, 0.04, 0.015), navyMat);
    collar.position.set(0, 1.4, 0);
    const bowMat = makeFabricMat(0xdc2626, textures, { roughness: 0.35, sheen: 0.8 });
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), bowMat);
    bowCenter.position.set(0, 1.32, 0.2);
    const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 6), bowMat);
    bowL.rotation.z = Math.PI / 2;
    bowL.position.set(-0.065, 1.31, 0.2);
    const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 6), bowMat);
    bowR.rotation.z = -Math.PI / 2;
    bowR.position.set(0.065, 1.31, 0.2);

    const skirt = new THREE.Mesh(createPleatedSkirtGeo(0.25, 0.43, 0.4, 16), navyMat);
    skirt.position.y = 0.62;
    upperBody.add(collar, bowCenter, bowL, bowR);
    lowerBody.add(skirt);
  }

  // Elderly woman cardigan & draped skirt
  if (archetype === 'elderly_woman') {
    const skirt = new THREE.Mesh(
      createPleatedSkirtGeo(0.27, 0.38, 0.54, 12),
      makeFabricMat(0x57534e, textures)
    );
    skirt.position.y = 0.52;
    lowerBody.add(skirt);
  }

  // Delivery worker high-vis reflective safety band
  if (archetype === 'delivery_worker') {
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.3, 0.11, 18),
      makeEmissiveMat(0xfef08a, 0xfacc15, 0.3, 0.2, 0.45)
    );
    stripe.scale.set(1, 1, 0.63);
    stripe.position.y = 1.04;
    upperBody.add(stripe);
  }

  // Chikan Otoko: Gabardine trenchcoat + belt
  if (archetype === 'chikan_otoko') {
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.43, 0.58, 18),
      makeFabricMat(0x967a54, textures)
    );
    coatSkirt.scale.set(1, 1, 0.72);
    coatSkirt.position.y = 0.58;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.24, 0.15, 14, 1, true),
      makeFabricMat(0x826744, textures)
    );
    collar.position.y = 1.46;
    const belt = new THREE.Mesh(
      createRoundedBoxGeo(0.56, 0.075, 0.35, 0.04, 0.012),
      makeLeatherMat(0x451a03, 0.35)
    );
    belt.position.y = 0.88;
    upperBody.add(collar, belt);
    lowerBody.add(coatSkirt);
  }

  // Sculpted Realistic Head
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const skull = new THREE.Mesh(createAnatomicalHeadGeo(0.205), skinMat);
  skull.castShadow = true;
  head.add(skull);

  createRealisticFace(head, skinMat, {
    sunglasses:
      archetype === 'headphone_guy' ||
      archetype === 'tourist' ||
      archetype === 'chikan_otoko' ||
      archetype === 'comedian',
    glasses:
      archetype === 'salaryman' ||
      archetype === 'security_guard' ||
      archetype === 'elderly_woman',
    blush: archetype === 'schoolgirl',
    browsAngry:
      archetype === 'security_guard' ||
      archetype === 'sumo' ||
      archetype === 'ninja' ||
      archetype === 'angry_commuter',
    sleeping: archetype === 'sleeping_salaryman',
    surprisedMouth: archetype === 'ramen_customer' || archetype === 'comedian',
  });

  // Realistic Hair / Caps / Ninja Hood
  if (archetype === 'ninja') {
    const cowlMat = makeFabricMat(0x0f172a, textures, { roughness: 0.76 });
    const hoodCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.222, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
      cowlMat
    );
    hoodCap.position.y = 0.025;
    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.185, 0.19, 18),
      cowlMat
    );
    mask.position.set(0, -0.09, 0.02);
    const headband = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.055, 18),
      makeFabricMat(0xdc2626, textures)
    );
    headband.position.y = 0.11;
    const forePlate = new THREE.Mesh(
      createRoundedBoxGeo(0.16, 0.05, 0.025, 0.01, 0.004),
      makeChromeMat(0xcbd5e1, textures)
    );
    forePlate.position.set(0, 0.11, 0.215);
    head.add(hoodCap, mask, headband, forePlate);
  } else if (archetype === 'security_guard' || archetype === 'station_staff') {
    const isStaff = archetype === 'station_staff';
    const capMat = makeFabricMat(isStaff ? 0x065f46 : 0x1e3a8a, textures, { roughness: 0.58 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.2, 0.125, 18), capMat);
    crown.position.y = 0.16;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.038, 18),
      makeEmissiveMat(
        isStaff ? 0x34d399 : 0x38bdf8,
        isStaff ? 0x10b981 : 0x0284c7,
        0.55,
        0.25,
        0.4
      )
    );
    band.position.y = 0.115;
    const visor = new THREE.Mesh(
      createRoundedBoxGeo(0.3, 0.028, 0.16, 0.03, 0.008),
      makeLeatherMat(0x090d16, 0.12)
    );
    visor.position.set(0, 0.1, 0.185);
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.018, 12),
      makeChromeMat(isStaff ? 0xe2e8f0 : 0xfacc15, textures)
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.17, 0.22);
    head.add(crown, band, visor, badge);
  } else if (archetype === 'delivery_worker') {
    const capMat = makeFabricMat(0x15803d, textures);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat
    );
    dome.scale.set(0.95, 1, 1.05);
    dome.position.y = 0.03;
    const visor = new THREE.Mesh(createRoundedBoxGeo(0.26, 0.028, 0.15, 0.03, 0.008), capMat);
    visor.position.set(0, 0.05, 0.19);
    head.add(dome, visor);
  } else if (archetype === 'sumo') {
    createRealisticHair(head, hairColor, 'topknot');
  } else if (archetype === 'schoolgirl') {
    createRealisticHair(head, hairColor, 'bob');
  } else if (archetype === 'elderly_woman') {
    createRealisticHair(head, hairColor, 'bun');
  } else if (archetype === 'headphone_guy' || archetype === 'tourist' || archetype === 'angry_commuter') {
    createRealisticHair(head, hairColor, 'textured');
  } else {
    createRealisticHair(head, hairColor, 'parted');
  }

  let comedianBeacon: THREE.Mesh | undefined;
  if (archetype === 'comedian') {
    // Quirky bright bowler hat + spinning golden comedy star beacon
    const hatMat = makeFabricMat(0x7c3aed, textures, { roughness: 0.45, sheen: 0.7 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 0.025, 20), hatMat);
    brim.position.y = 0.13;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 18), hatMat);
    crown.position.y = 0.21;
    const goldBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.198, 0.198, 0.04, 18),
      makeEmissiveMat(0xfacc15, 0xf59e0b, 0.85, 0.2, 0.3)
    );
    goldBand.position.y = 0.16;
    comedianBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.145, 0),
      makeEmissiveMat(0x22d3ee, 0xfacc15, 1.45, 0.15, 0.5)
    );
    comedianBeacon.position.set(0, 0.54, 0);
    head.add(brim, crown, goldBand, comedianBeacon);
  }

  // Chikan Otoko: Fedora + Mustache + Sleek Gold Target Halo + Otaku Escalation Heart/Camera Aura
  let otakuHypeGroup: THREE.Group | undefined;
  if (archetype === 'chikan_otoko') {
    const hatMat = makeFabricMat(0x1f2937, textures, { roughness: 0.78 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.028, 20), hatMat);
    brim.position.y = 0.12;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.17, 18), hatMat);
    crown.position.y = 0.21;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.208, 0.04, 18),
      makeFabricMat(0xa855f7, textures, { roughness: 0.35, sheen: 0.8 })
    );
    band.position.y = 0.15;
    const stache = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.012, 0.085, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75 })
    );
    stache.rotation.z = Math.PI / 2;
    stache.position.set(0, -0.056, 0.205);
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      makeEmissiveMat(0xfacc15, 0xfacc15, 1.35, 0.15, 0.6)
    );
    beacon.position.set(0, 0.52, 0);

    otakuHypeGroup = new THREE.Group();
    const hypeMat = makeEmissiveMat(0xf43f5e, 0xe879f9, 1.4, 0.15, 0.2);
    const hypeRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 8, 20), hypeMat);
    hypeRing.rotation.x = Math.PI / 2;
    hypeRing.position.set(0, 0.38, 0);
    [-0.18, 0.18].forEach((hx) => {
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), hypeMat);
      spark.position.set(hx, 0.48, 0);
      otakuHypeGroup!.add(spark);
    });
    otakuHypeGroup.add(hypeRing);
    otakuHypeGroup.visible = false;

    head.add(brim, crown, band, stache, beacon, otakuHypeGroup);
  }

  // Headphone guy studio headphones
  if (archetype === 'headphone_guy') {
    const hpMat = makeChromeMat(0xef4444, textures);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.022, 8, 20, Math.PI),
      makeChromeMat(0x1e293b, textures)
    );
    band.position.y = 0.02;
    [-0.228, 0.228].forEach((x) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.052, 16), hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x, 0.01, 0);
      head.add(cup);
    });
    head.add(band);
  }

  // Floating "Zzz" indicator
  let zzzGroup: THREE.Group | undefined;
  if (archetype === 'sleeping_salaryman') {
    zzzGroup = new THREE.Group();
    zzzGroup.position.set(0.25, 0.34, 0);
    const zMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    [0, 0.14, 0.28].forEach((offset, idx) => {
      const s = 0.085 + idx * 0.025;
      const zBlock = new THREE.Mesh(createRoundedBoxGeo(s, s * 0.36, 0.025, 0.01, 0.004), zMat);
      zBlock.position.set(offset * 0.6, offset, 0);
      zBlock.rotation.z = 0.2;
      zzzGroup!.add(zBlock);
    });
    head.add(zzzGroup);
  }

  const sliceCapNeckTop = new THREE.Mesh(
    new THREE.CylinderGeometry(neckCapRadius, neckCapRadius, 0.035, 14),
    sliceCapMat
  );
  sliceCapNeckTop.position.y = -0.175;
  sliceCapNeckTop.visible = false;
  head.add(sliceCapNeckTop);

  // Attach head directly on rig so Samurai katana splits head, torso & legs into 3 separate pieces!
  rig.add(head);

  // Articulated Arms + Elbows + Realistic Hands
  const armSpread = isSumo ? 0.57 : 0.34;
  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * armSpread, 1.38, 0);
    const upperSleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSumo ? 0.112 : 0.068, 0.18, 6, 10),
      isSumo ? skinMat : torsoMat
    );
    upperSleeve.position.y = -0.11;
    upperSleeve.castShadow = true;

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.23;
    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSumo ? 0.1 : 0.06, 0.18, 6, 10),
      isSumo ? skinMat : torsoMat
    );
    forearm.position.y = -0.11;
    forearm.castShadow = true;

    const handMat =
      archetype === 'security_guard' || archetype === 'station_staff'
        ? makeFabricMat(0xf8fafc, textures)
        : archetype === 'ninja'
          ? makeFabricMat(0x0f172a, textures)
          : skinMat;
    const hand = new THREE.Mesh(createRoundedBoxGeo(0.072, 0.095, 0.055, 0.025, 0.01), handMat);
    hand.position.y = -0.25;
    elbowPivot.add(forearm, hand);
    armPivot.add(upperSleeve, elbowPivot);
    upperBody.add(armPivot);
    return { pivot: armPivot, elbow: elbowPivot };
  };
  const leftArmObj = makeArm(-1);
  const rightArmObj = makeArm(1);
  const leftArm = leftArmObj.pivot;
  const rightArm = rightArmObj.pivot;
  const leftElbow = leftArmObj.elbow;
  const rightElbow = rightArmObj.elbow;

  // Articulated Legs + Knees + Multi-part Shoes
  const legSpread = isSumo ? 0.26 : 0.145;
  const npcSoleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 });
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * legSpread, 0.68, 0);
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(isSumo ? 0.14 : 0.088, isSumo ? 0.128 : 0.078, 0.28, 12),
      legMat
    );
    thigh.position.y = -0.14;
    thigh.castShadow = true;

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.28;
    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(isSumo ? 0.128 : 0.076, isSumo ? 0.115 : 0.064, 0.28, 12),
      legMat
    );
    calf.position.y = -0.14;
    calf.castShadow = true;

    const shoe = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSumo ? 0.09 : 0.07, 0.12, 6, 10),
      isSumo ? skinMat : shoeMat
    );
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.315, 0.045);
    kneePivot.add(calf, shoe);

    if (!isSumo) {
      const sole = new THREE.Mesh(
        createRoundedBoxGeo(0.145, 0.032, 0.24, 0.03, 0.01),
        npcSoleMat
      );
      sole.position.set(0, -0.345, 0.045);
      kneePivot.add(sole);
    }

    legPivot.add(thigh, kneePivot);
    lowerBody.add(legPivot);
    return { pivot: legPivot, knee: kneePivot };
  };
  const leftLegObj = makeLeg(-1);
  const rightLegObj = makeLeg(1);
  const leftLeg = leftLegObj.pivot;
  const rightLeg = rightLegObj.pivot;
  const leftKnee = leftLegObj.knee;
  const rightKnee = rightLegObj.knee;

  // Commuter backpacks for rich depth silhouettes when viewed from behind
  if (archetype === 'headphone_guy' || archetype === 'tourist') {
    const packColor = archetype === 'headphone_guy' ? 0x111827 : 0x1e293b;
    const pack = new THREE.Mesh(
      createRoundedBoxGeo(0.36, 0.44, 0.18, 0.055, 0.02),
      makeFabricMat(packColor, textures, { roughness: 0.72 })
    );
    pack.position.set(0, 1.15, -0.23);
    pack.castShadow = true;
    const packPocket = new THREE.Mesh(
      createRoundedBoxGeo(0.28, 0.2, 0.08, 0.035, 0.012),
      makeFabricMat(0x0f172a, textures, { roughness: 0.78 })
    );
    packPocket.position.set(0, 1.04, -0.31);
    upperBody.add(pack, packPocket);
  }

  // Realistic Props (attached to elbow forearms where held so bending stays realistic)
  let prop: THREE.Group | undefined;
  let policeBlaster: THREE.Group | undefined;
  let ramenBowl: THREE.Group | undefined;
  let dollyCart: THREE.Group | undefined;

  if (
    archetype === 'salaryman' ||
    archetype === 'sleeping_salaryman' ||
    archetype === 'angry_commuter' ||
    archetype === 'comedian'
  ) {
    prop = new THREE.Group();
    const caseColor =
      archetype === 'comedian'
        ? 0xca8a04
        : archetype === 'angry_commuter'
          ? 0x450a0a
          : 0x271911;
    const caseMesh = new THREE.Mesh(
      createRoundedBoxGeo(0.105, 0.33, 0.45, 0.035, 0.014),
      makeLeatherMat(caseColor, 0.25)
    );
    caseMesh.castShadow = true;
    const clasp = new THREE.Mesh(
      createRoundedBoxGeo(0.115, 0.04, 0.1, 0.01, 0.004),
      makeChromeMat(archetype === 'comedian' ? 0xfef08a : 0xe2e8f0, textures)
    );
    clasp.position.y = 0.14;
    prop.add(caseMesh, clasp);
    prop.position.set(0, -0.4, 0.06);
    rightElbow.add(prop);
  } else if (archetype === 'headphone_guy') {
    prop = new THREE.Group();
    const phone = new THREE.Mesh(
      createRoundedBoxGeo(0.115, 0.21, 0.02, 0.02, 0.005),
      makeEmissiveMat(0x0f172a, 0x38bdf8, 1.35, 0.08, 0.5)
    );
    prop.add(phone);
    prop.position.set(0, -0.28, 0.12);
    prop.rotation.x = -0.65;
    rightElbow.add(prop);
  } else if (archetype === 'tourist') {
    prop = new THREE.Group();
    const suitcase = new THREE.Mesh(
      createRoundedBoxGeo(0.27, 0.55, 0.39, 0.06, 0.022),
      makeLeatherMat(0xb91c1c, 0.22)
    );
    suitcase.position.set(0.46, 0.34, -0.35);
    suitcase.castShadow = true;
    const bumper = new THREE.Mesh(
      createRoundedBoxGeo(0.29, 0.075, 0.41, 0.06, 0.015),
      makeLeatherMat(0x1e293b, 0.45)
    );
    bumper.position.set(0.46, 0.34, -0.35);
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.015, 6, 12, Math.PI),
      makeChromeMat(0xcbd5e1, textures)
    );
    handle.position.set(0.46, 0.72, -0.35);
    prop.add(suitcase, bumper, handle);
    lowerBody.add(prop);
  } else if (archetype === 'elderly_woman') {
    prop = new THREE.Group();
    const caneShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.82, 10),
      makeLeatherMat(0x5c2d0c, 0.35)
    );
    caneShaft.position.set(0, -0.31, 0.16);
    caneShaft.rotation.x = 0.2;
    const caneHook = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.018, 6, 12, Math.PI),
      makeLeatherMat(0x5c2d0c, 0.35)
    );
    caneHook.position.set(0, 0.09, 0.2);
    caneHook.rotation.y = Math.PI / 2;
    prop.add(caneShaft, caneHook);
    rightElbow.add(prop);
  } else if (archetype === 'schoolgirl') {
    prop = new THREE.Group();
    const bag = new THREE.Mesh(
      createRoundedBoxGeo(0.4, 0.46, 0.2, 0.06, 0.02),
      makeFabricMat(0x1e293b, textures)
    );
    bag.position.set(0, 1.12, -0.26);
    prop.add(bag);
    upperBody.add(prop);
  } else if (archetype === 'station_staff') {
    prop = new THREE.Group();
    const clipboard = new THREE.Mesh(
      createRoundedBoxGeo(0.24, 0.32, 0.024, 0.02, 0.006),
      makeLeatherMat(0x1e293b, 0.35)
    );
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.24),
      makeFabricMat(0xf8fafc, textures, { roughness: 0.7 })
    );
    sheet.position.z = 0.014;
    const radioGlow = new THREE.Mesh(
      createRoundedBoxGeo(0.06, 0.14, 0.035, 0.01, 0.004),
      makeEmissiveMat(0x10b981, 0x34d399, 0.9, 0.2, 0.3)
    );
    radioGlow.position.set(0.14, 0.08, 0);
    prop.add(clipboard, sheet, radioGlow);
    prop.position.set(0, -0.26, 0.14);
    prop.rotation.x = -0.75;
    rightElbow.add(prop);
  } else if (archetype === 'security_guard') {
    prop = new THREE.Group();
    const baton = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.46, 6, 10),
      makeEmissiveMat(0xef4444, 0xff2d20, 1.55, 0.15, 0.1)
    );
    baton.position.set(0, -0.28, 0.22);
    baton.rotation.x = Math.PI / 2.4;
    prop.add(baton);
    rightElbow.add(prop);

    // Stage 3 Koban Blaster Pistol in left hand
    policeBlaster = new THREE.Group();
    const grip = new THREE.Mesh(
      createRoundedBoxGeo(0.05, 0.14, 0.07, 0.015, 0.005),
      makeLeatherMat(0x0f172a, 0.35)
    );
    grip.position.set(0, -0.04, 0);
    const barrel = new THREE.Mesh(
      createRoundedBoxGeo(0.065, 0.075, 0.26, 0.02, 0.006),
      makeChromeMat(0x334155, textures)
    );
    barrel.position.set(0, 0.04, 0.09);
    const muzzleGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12),
      makeEmissiveMat(0xfacc15, 0xf59e0b, 1.8, 0.1, 0.5)
    );
    muzzleGlow.rotation.x = Math.PI / 2;
    muzzleGlow.position.set(0, 0.04, 0.23);
    policeBlaster.add(grip, barrel, muzzleGlow);
    policeBlaster.position.set(0, -0.26, 0.08);
    policeBlaster.visible = false;
    leftElbow.add(policeBlaster);
  } else if (archetype === 'ramen_customer') {
    ramenBowl = new THREE.Group();
    const bowlMat = new THREE.MeshPhysicalMaterial({
      color: 0x991b1b,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const bowl = new THREE.Mesh(createRamenBowlGeo(), bowlMat);
    const broth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.03, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0xd97706,
        roughness: 0.08,
        clearcoat: 0.9,
      })
    );
    broth.position.y = 0.055;
    const egg = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 })
    );
    egg.position.set(0.07, 0.086, 0.04);
    const naruto = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.025, 12),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 })
    );
    naruto.position.set(-0.07, 0.086, -0.02);
    ramenBowl.add(bowl, broth, egg, naruto);
    ramenBowl.position.set(0, 1.05, 0.42);
    upperBody.add(ramenBowl);
  } else if (archetype === 'delivery_worker') {
    dollyCart = new THREE.Group();
    const metalMat = makeChromeMat(0x94a3b8, textures);
    const cartBase = new THREE.Mesh(
      createRoundedBoxGeo(0.76, 0.1, 0.96, 0.04, 0.015),
      makeChromeMat(0x1e40af, textures)
    );
    cartBase.position.set(0, 0.16, 0.88);
    [-0.32, 0.32].forEach((hx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.9, 8), metalMat);
      post.position.set(hx, 0.62, 0.42);
      dollyCart!.add(post);
    });
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.68, 8), metalMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 1.06, 0.42);
    dollyCart.add(crossbar);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
    [-0.3, 0.3].forEach((wx) => {
      [0.5, 1.24].forEach((wz) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.075, wz);
        dollyCart!.add(wheel);
      });
    });

    const boxMat = makeFabricMat(0xb68b5a, textures, { roughness: 0.88 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    const box1 = new THREE.Mesh(createRoundedBoxGeo(0.64, 0.46, 0.72, 0.04, 0.015), boxMat);
    box1.position.set(0, 0.44, 0.88);
    box1.castShadow = true;
    const box2 = new THREE.Mesh(createRoundedBoxGeo(0.56, 0.38, 0.58, 0.04, 0.015), boxMat);
    box2.position.set(0, 0.86, 0.88);
    box2.castShadow = true;
    const tape = new THREE.Mesh(createRoundedBoxGeo(0.65, 0.07, 0.73, 0.02, 0.008), tapeMat);
    tape.position.set(0, 0.52, 0.88);
    dollyCart.add(cartBase, box1, box2, tape);
    lowerBody.add(dollyCart);
  }

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    upperBody,
    lowerBody,
    sliceCapTop,
    sliceCapBottom,
    sliceCapNeckTop,
    sliceCapNeckBottom,
    otakuHypeGroup,
    policeBlaster,
    indicatorRing,
    prop,
    zzzGroup,
    ramenBowl,
    dollyCart,
    comedianBeacon,
  };
}
