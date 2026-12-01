import * as THREE from 'three';
import { NPC_PROFILES, NpcArchetype } from '../types/game';
import { StationTextureSet } from './textures';

export interface ArticulatedCharacter {
  root: THREE.Group;
  rig: THREE.Group;
  head: THREE.Group;
  torso: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  indicatorRing?: THREE.Mesh;
  prop?: THREE.Group;
  zzzGroup?: THREE.Group;
  ramenBowl?: THREE.Group;
  dollyCart?: THREE.Group;
}

const SKIN_TONES = [0xf6c9a5, 0xf2bf99, 0xe8b28c, 0xf8d4b8];

function makeMat(
  color: number,
  roughness = 0.65,
  metalness = 0.05,
  map?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    map: map ?? null,
  });
}

function createCartoonFace(
  headGroup: THREE.Group,
  options: {
    sunglasses?: boolean;
    glasses?: boolean;
    blush?: boolean;
    browsAngry?: boolean;
    sleeping?: boolean;
    surprisedMouth?: boolean;
  } = {}
): void {
  const eyeMat = makeMat(0x0f172a, 0.2, 0.1);
  const whiteMat = makeMat(0xffffff, 0.3, 0.0);

  if (options.sleeping) {
    // Closed sleepy crescent/line eyes
    [-0.072, 0.072].forEach((x) => {
      const closed = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), eyeMat);
      closed.position.set(x, 0.015, 0.21);
      headGroup.add(closed);
    });
  } else if (options.sunglasses) {
    const lensMat = makeMat(0x090d16, 0.12, 0.4);
    const frameMat = makeMat(0x1e293b, 0.3, 0.6);
    const leftLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.04), lensMat);
    leftLens.position.set(-0.075, 0.02, 0.21);
    const rightLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.04), lensMat);
    rightLens.position.set(0.075, 0.02, 0.21);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.035), frameMat);
    bridge.position.set(0, 0.03, 0.215);
    headGroup.add(leftLens, rightLens, bridge);
  } else {
    [-0.072, 0.072].forEach((x) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), whiteMat);
      sclera.scale.set(1, 1.15, 0.55);
      sclera.position.set(x, 0.02, 0.205);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), eyeMat);
      pupil.position.set(x, 0.02, 0.224);
      headGroup.add(sclera, pupil);
    });

    if (options.glasses) {
      const rimMat = makeMat(0x1e293b, 0.25, 0.7);
      [-0.072, 0.072].forEach((x) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 6, 16), rimMat);
        rim.position.set(x, 0.02, 0.222);
        headGroup.add(rim);
      });
    }
  }

  // Expressive eyebrows
  const browMat = makeMat(0x1e1b18, 0.7, 0.0);
  [-1, 1].forEach((side) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), browMat);
    brow.position.set(side * 0.072, 0.075, 0.215);
    if (options.browsAngry) {
      brow.rotation.z = side * -0.34;
    }
    headGroup.add(brow);
  });

  // Mouth (open comical 'O' for sleeping/surprised, or regular mouth)
  const mouth = options.sleeping || options.surprisedMouth
    ? new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), makeMat(0x7c2d12, 0.5, 0))
    : new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.02), makeMat(0x7c2d12, 0.5, 0));
  mouth.position.set(0, -0.075, 0.21);
  headGroup.add(mouth);

  if (options.blush) {
    const blushMat = makeMat(0xfb7185, 0.8, 0);
    [-0.12, 0.12].forEach((x) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), blushMat);
      b.scale.set(1, 0.65, 0.35);
      b.position.set(x, -0.025, 0.195);
      headGroup.add(b);
    });
  }
}

export function buildPlayerModel(textures: StationTextureSet): ArticulatedCharacter {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = makeMat(0xf0be96, 0.72, 0.02);
  const shirtMat = makeMat(0x1f2937, 0.85, 0.02);
  const shirtBackMat = new THREE.MeshStandardMaterial({
    map: textures.pigeonShirt,
    roughness: 0.85,
    metalness: 0.02,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    map: textures.camoShorts,
    roughness: 0.8,
    metalness: 0.02,
  });
  const shoeMat = makeMat(0x111827, 0.45, 0.15);
  const soleMat = makeMat(0xf8fafc, 0.6, 0.05);

  const torsoGeo = new THREE.BoxGeometry(0.76, 0.76, 0.46);
  const torso = new THREE.Mesh(torsoGeo, [
    shirtMat,
    shirtMat,
    shirtMat,
    shirtMat,
    shirtMat,
    shirtBackMat, // -Z faces camera
  ]);
  torso.position.y = 1.12;
  torso.castShadow = true;
  rig.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.42), shortsMat);
  pelvis.position.y = 0.68;
  pelvis.castShadow = true;
  rig.add(pelvis);

  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), skinMat);
  skull.castShadow = true;
  head.add(skull);
  createCartoonFace(head, { browsAngry: true });

  const capMat = makeMat(0x0f172a, 0.55, 0.08);
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capMat
  );
  capDome.position.y = 0.04;
  capDome.rotation.x = -0.18;
  head.add(capDome);

  const capBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.03, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    capMat
  );
  capBrim.position.set(0, 0.06, -0.2);
  capBrim.rotation.y = Math.PI;
  capBrim.rotation.x = 0.12;
  head.add(capBrim);
  rig.add(head);

  const makeArm = (side: number, hasWatch: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.48, 1.42, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.24, 10), shirtMat);
    sleeve.position.y = -0.1;
    armPivot.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.32, 6, 10), skinMat);
    forearm.position.y = -0.35;
    forearm.castShadow = true;
    armPivot.add(forearm);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), skinMat);
    fist.position.y = -0.58;
    armPivot.add(fist);
    if (hasWatch) {
      const watch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.06, 12),
        makeMat(0x0f172a, 0.2, 0.7)
      );
      watch.position.y = -0.47;
      armPivot.add(watch);
    }
    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1, true);
  const rightArm = makeArm(1, false);

  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.2, 0.62, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.3, 10), shortsMat);
    thigh.position.y = -0.14;
    legPivot.add(thigh);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.26, 10), skinMat);
    calf.position.y = -0.4;
    legPivot.add(calf);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.32), shoeMat);
    shoe.position.set(0, -0.55, 0.04);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.04, 0.33), soleMat);
    sole.position.set(0, -0.6, 0.04);
    legPivot.add(shoe, sole);
    rig.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return { root, rig, head, torso, leftArm, rightArm, leftLeg, rightLeg };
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

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(isSumo ? 1.85 : 1.15, isSumo ? 1.85 : 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Color-coded ground indicator ring for instant visual readability at speed
  let ringColor = 0xfacc15; // normal target
  let ringOpacity = 0.28;
  if (profile.category === 'dangerous') {
    ringColor = 0xef4444;
    ringOpacity = 0.55;
  } else if (profile.category === 'chaser') {
    ringColor = 0xff1e42;
    ringOpacity = 0.65;
  } else if (profile.category === 'obstacle') {
    ringColor = 0xf97316;
    ringOpacity = 0.52;
  } else if (archetype === 'chikan_otoko') {
    ringColor = 0xe879f9; // vivid magenta-gold rare VIP target ring
    ringOpacity = 0.72;
  } else if (profile.category === 'bonus') {
    ringColor = 0xfbbf24;
    ringOpacity = 0.42;
  }

  const ringRadius = isSumo ? 0.85 : 0.54;
  const indicatorRing = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius, ringRadius + 0.13, 24),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: ringOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  indicatorRing.rotation.x = -Math.PI / 2;
  indicatorRing.position.y = 0.03;
  root.add(indicatorRing);

  const skinColor = SKIN_TONES[variantIndex % SKIN_TONES.length];
  const skinMat = makeMat(skinColor, 0.72, 0.02);

  let torsoColor = 0x334155;
  let legColor = 0x1e293b;
  let hairColor = 0x18181b;
  let scaleFactor = 1.0;

  switch (archetype) {
    case 'salaryman':
      torsoColor = variantIndex % 2 === 0 ? 0x1e293b : 0x334155;
      legColor = torsoColor;
      break;
    case 'headphone_guy':
      torsoColor = [0x111827, 0x7c3aed, 0x0f766e][variantIndex % 3];
      legColor = 0x2563eb;
      break;
    case 'tourist':
      torsoColor = [0xfbbf24, 0xec4899, 0x14b8a6][variantIndex % 3];
      legColor = 0xd6d3d1;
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
      torsoColor = [0xf97316, 0xb91c1c, 0x0284c7][variantIndex % 3];
      legColor = 0x1e293b;
      break;
    case 'schoolgirl':
      torsoColor = 0xf8fafc;
      legColor = 0x1e3a8a;
      scaleFactor = 0.92;
      break;
    case 'elderly_woman':
      torsoColor = 0xa855f7;
      legColor = 0x44403c;
      hairColor = 0xe5e7eb;
      scaleFactor = 0.87;
      break;
    case 'security_guard':
      torsoColor = 0x1d4ed8;
      legColor = 0x1e3a8a;
      scaleFactor = 1.04;
      break;
    case 'delivery_worker':
      torsoColor = 0x84cc16;
      legColor = 0x334155;
      break;
    case 'chikan_otoko':
      torsoColor = 0xb4956a; // classic khaki trench coat
      legColor = 0x1e293b;
      break;
  }

  rig.scale.setScalar(scaleFactor);

  const torsoMat = makeMat(torsoColor, 0.68, 0.04);
  const legMat = makeMat(legColor, 0.7, 0.04);
  const shoeMat = makeMat(0x0f172a, 0.4, 0.2);

  // Torso (wider & rounder for Sumo!)
  const torso = isSumo
    ? new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), skinMat)
    : new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.34), torsoMat);
  if (isSumo) {
    torso.scale.set(1.15, 0.92, 0.95);
    torso.position.y = 1.04;
  } else {
    torso.position.y = 1.08;
  }
  torso.castShadow = true;
  rig.add(torso);

  // Sumo Mawashi Belt (royal blue silk belt!)
  if (isSumo) {
    const mawashi = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.52, 0.28, 16),
      makeMat(0x1d4ed8, 0.35, 0.1)
    );
    mawashi.position.y = 0.78;
    const knot = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.24, 0.16),
      makeMat(0xfacc15, 0.35, 0.2)
    );
    knot.position.set(0, 0.8, 0.5);
    rig.add(mawashi, knot);
  }

  // Dress shirt & tie
  if (
    archetype === 'salaryman' ||
    archetype === 'sleeping_salaryman' ||
    archetype === 'security_guard'
  ) {
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.42, 0.04),
      makeMat(0xf8fafc, 0.5, 0)
    );
    shirt.position.set(0, 1.18, 0.17);
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.34, 0.05),
      makeMat(
        archetype === 'security_guard'
          ? 0x0f172a
          : archetype === 'sleeping_salaryman'
            ? 0xef4444
            : 0x2563eb,
        0.4,
        0.1
      )
    );
    tie.position.set(0, 1.15, 0.18);
    if (archetype === 'sleeping_salaryman') tie.rotation.z = 0.35;
    rig.add(shirt, tie);
  }

  // Schoolgirl red bow + pleated skirt
  if (archetype === 'schoolgirl') {
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.36),
      makeMat(0x1e3a8a, 0.7, 0.02)
    );
    collar.position.set(0, 1.4, 0);
    const bow = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.06),
      makeMat(0xdc2626, 0.45, 0.05)
    );
    bow.position.set(0, 1.32, 0.19);
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 0.38, 14),
      makeMat(0x1e3a8a, 0.75, 0.02)
    );
    skirt.position.y = 0.62;
    rig.add(collar, bow, skirt);
  }

  // Elderly woman cardigan & long skirt
  if (archetype === 'elderly_woman') {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 0.52, 12),
      makeMat(0x57534e, 0.85, 0.02)
    );
    skirt.position.y = 0.52;
    rig.add(skirt);
  }

  // Delivery worker high-vis safety stripe
  if (archetype === 'delivery_worker') {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.12, 0.36),
      makeMat(0xfef08a, 0.4, 0.1)
    );
    stripe.position.y = 1.04;
    rig.add(stripe);
  }

  // Chikan Otoko: trenchcoat flared lower coat, upturned collar & sneaky belt
  if (archetype === 'chikan_otoko') {
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.4, 0.56, 12),
      makeMat(0xa18258, 0.78, 0.02)
    );
    coatSkirt.position.y = 0.58;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.25, 0.16, 12, 1, true),
      makeMat(0x8c6d46, 0.75, 0.02)
    );
    collar.position.y = 1.46;
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.08, 0.38),
      makeMat(0x451a03, 0.5, 0.1)
    );
    belt.position.y = 0.88;
    rig.add(coatSkirt, collar, belt);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, isSumo ? 1.62 : 1.66, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), skinMat);
  skull.castShadow = true;
  head.add(skull);

  createCartoonFace(head, {
    sunglasses:
      archetype === 'headphone_guy' ||
      archetype === 'tourist' ||
      archetype === 'chikan_otoko',
    glasses:
      archetype === 'salaryman' ||
      archetype === 'security_guard' ||
      archetype === 'elderly_woman',
    blush: archetype === 'schoolgirl',
    browsAngry: archetype === 'security_guard' || archetype === 'sumo',
    sleeping: archetype === 'sleeping_salaryman',
    surprisedMouth: archetype === 'ramen_customer',
  });

  // Hair / Hat / Topknot
  const hairMat = makeMat(hairColor, 0.78, 0.02);
  if (archetype === 'security_guard') {
    const capMat = makeMat(0x1e3a8a, 0.45, 0.15);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.21, 0.13, 16), capMat);
    crown.position.y = 0.16;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.18), makeMat(0x090d16, 0.2, 0.5));
    visor.position.set(0, 0.1, 0.19);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10), makeMat(0xfacc15, 0.25, 0.85));
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.17, 0.23);
    head.add(crown, visor, badge);
  } else if (archetype === 'delivery_worker') {
    const capMat = makeMat(0x15803d, 0.55, 0.05);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat
    );
    dome.position.y = 0.03;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.16), capMat);
    visor.position.set(0, 0.05, 0.2);
    head.add(dome, visor);
  } else if (archetype === 'sumo') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.232, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 0.03;
    // Chonmage topknot
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.14), hairMat);
    knot.position.set(0, 0.26, 0.02);
    head.add(hair, knot);
  } else if (archetype === 'schoolgirl') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hair.position.y = 0.03;
    const ponytail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 8), hairMat);
    ponytail.position.set(0, 0.02, -0.25);
    ponytail.rotation.x = -0.6;
    head.add(hair, ponytail);
  } else if (archetype === 'elderly_woman') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.232, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.y = 0.035;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hairMat);
    bun.position.set(0, 0.14, -0.2);
    head.add(hair, bun);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.232, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hair.position.y = 0.035;
    hair.rotation.x = -0.12;
    head.add(hair);
  }

  // Chikan Otoko: sneaky fedora hat + mustache + glowing gold star beacon
  if (archetype === 'chikan_otoko') {
    const hatMat = makeMat(0x27272a, 0.55, 0.1);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 18), hatMat);
    brim.position.y = 0.12;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.18, 16), hatMat);
    crown.position.y = 0.21;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.218, 0.045, 16),
      makeMat(0xd946ef, 0.3, 0.4)
    );
    band.position.y = 0.15;
    const stache = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.03, 0.03),
      makeMat(0x18181b, 0.7, 0)
    );
    stache.position.set(0, -0.042, 0.218);
    // Floating golden diamond/star beacon so rare +1000 & +1 Life target pops!
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xfacc15,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.5,
      })
    );
    beacon.position.set(0, 0.52, 0);
    head.add(brim, crown, band, stache, beacon);
  }

  // Headphone guy: big over-ear headphones on head!
  if (archetype === 'headphone_guy') {
    const hpMat = makeMat(0xef4444, 0.3, 0.5);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.245, 0.026, 8, 18, Math.PI),
      makeMat(0x0f172a, 0.4, 0.4)
    );
    band.position.y = 0.02;
    [-0.24, 0.24].forEach((x) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 12), hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x, 0.01, 0);
      head.add(cup);
    });
    head.add(band);
  }

  // Floating "Zzz" indicator for Sleeping Salaryman
  let zzzGroup: THREE.Group | undefined;
  if (archetype === 'sleeping_salaryman') {
    zzzGroup = new THREE.Group();
    zzzGroup.position.set(0.25, 0.34, 0);
    const zMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [0, 0.14, 0.28].forEach((offset, idx) => {
      const s = 0.08 + idx * 0.025;
      const zBlock = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.35, 0.03), zMat);
      zBlock.position.set(offset * 0.6, offset, 0);
      zBlock.rotation.z = 0.2;
      zzzGroup!.add(zBlock);
    });
    head.add(zzzGroup);
  }

  rig.add(head);

  // Arms
  const armSpread = isSumo ? 0.6 : 0.37;
  const makeArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * armSpread, 1.38, 0);
    const arm = new THREE.Mesh(
      new THREE.CapsuleGeometry(isSumo ? 0.12 : 0.075, 0.42, 6, 8),
      isSumo ? skinMat : torsoMat
    );
    arm.position.y = -0.24;
    arm.castShadow = true;
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(isSumo ? 0.12 : 0.08, 8, 8),
      archetype === 'security_guard' ? makeMat(0xffffff, 0.6, 0) : skinMat
    );
    hand.position.y = -0.5;
    armPivot.add(arm, hand);
    rig.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  const legSpread = isSumo ? 0.26 : 0.15;
  const makeLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * legSpread, 0.68, 0);
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(isSumo ? 0.145 : 0.09, isSumo ? 0.13 : 0.08, 0.58, 8),
      legMat
    );
    leg.position.y = -0.29;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(isSumo ? 0.22 : 0.16, 0.1, 0.25),
      isSumo ? skinMat : shoeMat
    );
    shoe.position.set(0, -0.61, 0.04);
    legPivot.add(leg, shoe);
    rig.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Signature Props
  let prop: THREE.Group | undefined;
  let ramenBowl: THREE.Group | undefined;
  let dollyCart: THREE.Group | undefined;

  if (archetype === 'salaryman' || archetype === 'sleeping_salaryman') {
    prop = new THREE.Group();
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.32, 0.44),
      makeMat(0x271911, 0.35, 0.25)
    );
    caseMesh.castShadow = true;
    prop.add(caseMesh);
    prop.position.set(0, -0.64, 0.06);
    rightArm.add(prop);
  } else if (archetype === 'headphone_guy') {
    prop = new THREE.Group();
    const phone = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.22, 0.025),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    prop.add(phone);
    prop.position.set(0, -0.52, 0.12);
    prop.rotation.x = -0.65;
    rightArm.add(prop);
  } else if (archetype === 'tourist') {
    prop = new THREE.Group();
    const suitcase = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.56, 0.4),
      makeMat(0xef4444, 0.3, 0.4)
    );
    suitcase.position.set(0.46, 0.34, -0.35);
    suitcase.castShadow = true;
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.38, 0.04),
      makeMat(0x94a3b8, 0.3, 0.8)
    );
    handle.position.set(0.46, 0.72, -0.25);
    prop.add(suitcase, handle);
    rig.add(prop);
  } else if (archetype === 'elderly_woman') {
    prop = new THREE.Group();
    const cane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.02, 0.85, 8),
      makeMat(0x78350f, 0.5, 0.1)
    );
    cane.position.set(0, -0.55, 0.16);
    cane.rotation.x = 0.2;
    prop.add(cane);
    rightArm.add(prop);
  } else if (archetype === 'schoolgirl') {
    prop = new THREE.Group();
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.48, 0.22),
      makeMat(0x1e293b, 0.65, 0.05)
    );
    bag.position.set(0, 1.12, -0.26);
    prop.add(bag);
    rig.add(prop);
  } else if (archetype === 'security_guard') {
    // Glowing red traffic/security baton
    prop = new THREE.Group();
    const baton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.028, 0.5, 8),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    );
    baton.position.set(0, -0.52, 0.22);
    baton.rotation.x = Math.PI / 2.4;
    prop.add(baton);
    rightArm.add(prop);
  } else if (archetype === 'ramen_customer') {
    ramenBowl = new THREE.Group();
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.13, 0.18, 14),
      makeMat(0xdc2626, 0.25, 0.1)
    );
    const broth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.03, 14),
      makeMat(0xfbbf24, 0.3, 0.05)
    );
    broth.position.y = 0.07;
    const egg = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 8),
      makeMat(0xfef08a, 0.4, 0)
    );
    egg.position.set(0.07, 0.1, 0.04);
    const naruto = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.025, 10),
      makeMat(0xf472b6, 0.4, 0)
    );
    naruto.position.set(-0.07, 0.1, -0.02);
    ramenBowl.add(bowl, broth, egg, naruto);
    ramenBowl.position.set(0, 1.05, 0.42);
    rig.add(ramenBowl);
  } else if (archetype === 'delivery_worker') {
    dollyCart = new THREE.Group();
    const cartBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.1, 0.95),
      makeMat(0x1d4ed8, 0.4, 0.6)
    );
    cartBase.position.set(0, 0.16, 0.88);
    const handleBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.92, 0.06),
      makeMat(0x94a3b8, 0.3, 0.7)
    );
    handleBar.position.set(0, 0.62, 0.42);
    const boxMat = makeMat(0xc29563, 0.85, 0.02);
    const tapeMat = makeMat(0xfacc15, 0.5, 0.05);
    const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.46, 0.72), boxMat);
    box1.position.set(0, 0.44, 0.88);
    box1.castShadow = true;
    const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.58), boxMat);
    box2.position.set(0, 0.86, 0.88);
    box2.castShadow = true;
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.74), tapeMat);
    tape.position.set(0, 0.52, 0.88);
    dollyCart.add(cartBase, handleBar, box1, box2, tape);
    rig.add(dollyCart);
  }

  return {
    root,
    rig,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    indicatorRing,
    prop,
    zzzGroup,
    ramenBowl,
    dollyCart,
  };
}
