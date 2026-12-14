import * as THREE from 'three';
import { RoomAesthetic, SeatingStyle } from '../types/museum';
import { hexToNumber, isLightAesthetic, mixHex } from '../utils/theme';

export interface BuildSeatingOptions {
  style: SeatingStyle;
  aesthetic: RoomAesthetic;
  contactTex: THREE.CanvasTexture;
  bayIndex: number;
  track: <T extends { dispose: () => void }>(item: T) => T;
}

function resolveVelvetHex(aesthetic: RoomAesthetic, lightMode: boolean): string {
  if (lightMode) {
    // Rich museum royal garnet / navy-slate accent in white cube rooms
    return aesthetic.presetId === 'parisian-stone' ? '#4A3237' : '#6A1B29';
  }
  const preset = aesthetic.presetId;
  if (preset === 'ultramarine-sanctum') return '#16286B';
  if (preset === 'moss-limestone' || preset === 'baroque-gallery') return '#183C2E';
  if (preset === 'vampire-salon') return '#5C0E1B';
  if (preset === 'renaissance-palazzo') return '#661A20';
  return mixHex('#5E1220', aesthetic.accentColor, 0.28);
}

function createSharedFurnitureMaterials(
  aesthetic: RoomAesthetic,
  lightMode: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T
) {
  const velvetHex = resolveVelvetHex(aesthetic, lightMode);
  const velvetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: hexToNumber(velvetHex),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.92,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(mixHex(velvetHex, '#FFFFFF', 0.42)),
      envMapIntensity: lightMode ? 0.16 : 0.35,
    })
  );

  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xbfa05a : 0xd4b063,
      roughness: 0.28,
      metalness: 0.86,
      envMapIntensity: lightMode ? 0.45 : 0.85,
    })
  );

  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0x3b281d : 0x241711,
      roughness: 0.56,
      metalness: 0.05,
      envMapIntensity: lightMode ? 0.15 : 0.25,
    })
  );

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xe9e4da : 0xcfc8ba,
      roughness: 0.68,
      metalness: 0.02,
      envMapIntensity: lightMode ? 0.12 : 0.25,
    })
  );

  const darkStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xcac3b6 : hexToNumber(mixHex('#18191D', aesthetic.floorColor, 0.4)),
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: lightMode ? 0.1 : 0.22,
    })
  );

  const jewelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: hexToNumber(aesthetic.accentColor),
      emissive: hexToNumber(aesthetic.accentColor),
      emissiveIntensity: lightMode ? 0.08 : 0.22,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 1.0,
    })
  );

  return { velvetMat, goldMat, woodMat, stoneMat, darkStoneMat, jewelMat };
}

function createTurnedLegGeo(
  height: number,
  radius: number,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.9, 0.015 * height),
    new THREE.Vector2(radius * 0.65, 0.09 * height),
    new THREE.Vector2(radius * 1.15, 0.26 * height),
    new THREE.Vector2(radius * 0.6, 0.48 * height),
    new THREE.Vector2(radius * 1.25, 0.72 * height),
    new THREE.Vector2(radius * 0.85, 0.9 * height),
    new THREE.Vector2(radius * 1.05, height),
    new THREE.Vector2(0, height),
  ];
  return track(new THREE.LatheGeometry(pts, 14));
}

function buildRoyalThroneMesh(
  mats: ReturnType<typeof createSharedFurnitureMaterials>,
  legGeo: THREE.LatheGeometry,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const chair = new THREE.Group();

  // 4 turned gilded legs
  const legOffsets: [number, number][] = [
    [-0.36, -0.32],
    [0.36, -0.32],
    [-0.36, 0.32],
    [0.36, 0.32],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, mats.goldMat);
    leg.position.set(lx, 0, lz);
    chair.add(leg);
  });

  // H-stretcher frame connecting legs
  const stretcherGeo = track(new THREE.BoxGeometry(0.72, 0.032, 0.032));
  const sideStretcherGeo = track(new THREE.BoxGeometry(0.032, 0.032, 0.64));
  const sLeft = new THREE.Mesh(sideStretcherGeo, mats.woodMat);
  sLeft.position.set(-0.36, 0.14, 0);
  const sRight = new THREE.Mesh(sideStretcherGeo, mats.woodMat);
  sRight.position.set(0.36, 0.14, 0);
  const sCenter = new THREE.Mesh(stretcherGeo, mats.goldMat);
  sCenter.position.set(0, 0.14, 0);
  chair.add(sLeft, sRight, sCenter);

  // Carved walnut seat deck + gold molding skirt
  const skirt = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.84, 0.11, 0.76)),
    mats.woodMat
  );
  skirt.position.set(0, 0.43, 0);
  const giltTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.87, 0.035, 0.79)),
    mats.goldMat
  );
  giltTrim.position.set(0, 0.47, 0);
  chair.add(skirt, giltTrim);

  // Tufted royal velvet seat cushion
  const cushion = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.78, 0.12, 0.7)),
    mats.velvetMat
  );
  cushion.position.set(0, 0.54, 0.01);
  chair.add(cushion);

  // Curved gilded armrests + velvet arm pads
  const postGeo = track(new THREE.CylinderGeometry(0.032, 0.038, 0.25, 10));
  const armRailGeo = track(new THREE.BoxGeometry(0.075, 0.048, 0.66));
  const armPadGeo = track(new THREE.BoxGeometry(0.085, 0.04, 0.38));
  const scrollGeo = track(new THREE.CylinderGeometry(0.045, 0.045, 0.078, 12));

  [-0.4, 0.4].forEach((ax) => {
    const frontPost = new THREE.Mesh(postGeo, mats.goldMat);
    frontPost.position.set(ax, 0.61, 0.27);
    const armRail = new THREE.Mesh(armRailGeo, mats.goldMat);
    armRail.position.set(ax, 0.74, -0.02);
    const armPad = new THREE.Mesh(armPadGeo, mats.velvetMat);
    armPad.position.set(ax, 0.775, 0.04);
    const scroll = new THREE.Mesh(scrollGeo, mats.goldMat);
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(ax, 0.74, 0.31);
    chair.add(frontPost, armRail, armPad, scroll);
  });

  // Tall arched royal backrest frame (ExtrudeGeometry)
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.42, 0.48);
  backShape.lineTo(0.42, 0.48);
  backShape.lineTo(0.42, 1.38);
  backShape.absarc(0, 1.38, 0.42, 0, Math.PI, false);
  backShape.lineTo(-0.42, 0.48);

  const backFrameGeo = track(
    new THREE.ExtrudeGeometry(backShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 2,
    })
  );
  const backFrame = new THREE.Mesh(backFrameGeo, mats.goldMat);
  backFrame.position.set(0, 0, -0.37);
  chair.add(backFrame);

  // Upholstered velvet backrest panel
  const padShape = new THREE.Shape();
  padShape.moveTo(-0.33, 0.54);
  padShape.lineTo(0.33, 0.54);
  padShape.lineTo(0.33, 1.36);
  padShape.absarc(0, 1.36, 0.33, 0, Math.PI, false);
  padShape.lineTo(-0.33, 0.54);

  const backPadGeo = track(
    new THREE.ExtrudeGeometry(padShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
  );
  const backPad = new THREE.Mesh(backPadGeo, mats.velvetMat);
  backPad.position.set(0, 0, -0.325);
  chair.add(backPad);

  // Gold tufting studs on backrest
  const buttonGeo = track(new THREE.SphereGeometry(0.018, 8, 8));
  const studCoords: [number, number][] = [
    [-0.16, 1.24],
    [0.16, 1.24],
    [0, 1.07],
    [-0.16, 0.9],
    [0.16, 0.9],
    [0, 0.74],
  ];
  studCoords.forEach(([sx, sy]) => {
    const stud = new THREE.Mesh(buttonGeo, mats.goldMat);
    stud.position.set(sx, sy, -0.255);
    chair.add(stud);
  });

  // Crown & crest finial at apex of throne
  const crownBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.08, 0.08, 12)),
    mats.goldMat
  );
  crownBase.position.set(0, 1.84, -0.33);
  const spireFinial = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.065, 1)),
    mats.jewelMat
  );
  spireFinial.scale.set(0.8, 1.4, 0.8);
  spireFinial.position.set(0, 1.95, -0.33);
  chair.add(crownBase, spireFinial);

  return chair;
}

function buildRoyalSettee(
  mats: ReturnType<typeof createSharedFurnitureMaterials>,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const settee = new THREE.Group();
  const legGeo = createTurnedLegGeo(0.38, 0.042, track);

  // 6 gilded baluster legs
  const legXs = [-1.14, 0, 1.14];
  const legZs = [-0.34, 0.34];
  legXs.forEach((lx) => {
    legZs.forEach((lz) => {
      const leg = new THREE.Mesh(legGeo, mats.goldMat);
      leg.position.set(lx, 0, lz);
      settee.add(leg);
    });
  });

  // Carved walnut & gold apron
  const apron = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.44, 0.12, 0.78)),
    mats.woodMat
  );
  apron.position.set(0, 0.43, 0);
  const apronTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.48, 0.036, 0.81)),
    mats.goldMat
  );
  apronTrim.position.set(0, 0.47, 0);
  settee.add(apron, apronTrim);

  // Deep tufted bench cushion
  const seat = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.32, 0.13, 0.72)),
    mats.velvetMat
  );
  seat.position.set(0, 0.55, 0.02);
  settee.add(seat);

  // Rolled velvet bolster pillows at both ends
  const bolsterGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 14));
  const endCapGeo = track(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12));
  [-1.06, 1.06].forEach((bx) => {
    const bolster = new THREE.Mesh(bolsterGeo, mats.velvetMat);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(bx, 0.7, 0.02);
    const capF = new THREE.Mesh(endCapGeo, mats.goldMat);
    capF.rotation.x = Math.PI / 2;
    capF.position.set(bx, 0.7, 0.31);
    const capB = new THREE.Mesh(endCapGeo, mats.goldMat);
    capB.rotation.x = Math.PI / 2;
    capB.position.set(bx, 0.7, -0.27);
    settee.add(bolster, capF, capB);
  });

  // Gilded side arm frames
  const armFrameGeo = track(new THREE.BoxGeometry(0.08, 0.34, 0.74));
  [-1.22, 1.22].forEach((ax) => {
    const arm = new THREE.Mesh(armFrameGeo, mats.goldMat);
    arm.position.set(ax, 0.66, -0.01);
    settee.add(arm);
  });

  // Triple-scalloped palace backrest
  const backFrameShape = new THREE.Shape();
  backFrameShape.moveTo(-1.24, 0.48);
  backFrameShape.lineTo(1.24, 0.48);
  backFrameShape.lineTo(1.24, 1.08);
  backFrameShape.quadraticCurveTo(0.82, 1.28, 0.42, 1.15);
  backFrameShape.quadraticCurveTo(0, 1.48, -0.42, 1.15);
  backFrameShape.quadraticCurveTo(-0.82, 1.28, -1.24, 1.08);
  backFrameShape.lineTo(-1.24, 0.48);

  const frameMesh = new THREE.Mesh(
    track(
      new THREE.ExtrudeGeometry(backFrameShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.014,
        bevelSegments: 2,
      })
    ),
    mats.goldMat
  );
  frameMesh.position.set(0, 0, -0.39);
  settee.add(frameMesh);

  const backPadShape = new THREE.Shape();
  backPadShape.moveTo(-1.14, 0.54);
  backPadShape.lineTo(1.14, 0.54);
  backPadShape.lineTo(1.14, 1.03);
  backPadShape.quadraticCurveTo(0.78, 1.2, 0.4, 1.09);
  backPadShape.quadraticCurveTo(0, 1.38, -0.4, 1.09);
  backPadShape.quadraticCurveTo(-0.78, 1.2, -1.14, 1.03);
  backPadShape.lineTo(-1.14, 0.54);

  const padMesh = new THREE.Mesh(
    track(
      new THREE.ExtrudeGeometry(backPadShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      })
    ),
    mats.velvetMat
  );
  padMesh.position.set(0, 0, -0.345);
  settee.add(padMesh);

  // Center gilt crest & cabochon jewel
  const crestRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.11, 0.022, 10, 20)),
    mats.goldMat
  );
  crestRing.position.set(0, 1.38, -0.32);
  const crestGem = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.055, 1)),
    mats.jewelMat
  );
  crestGem.position.set(0, 1.38, -0.31);
  settee.add(crestRing, crestGem);

  return settee;
}

function buildPalaceFauteuilPair(
  mats: ReturnType<typeof createSharedFurnitureMaterials>,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const cluster = new THREE.Group();
  const legGeo = createTurnedLegGeo(0.38, 0.034, track);
  const rimGeo = track(new THREE.TorusGeometry(0.34, 0.036, 10, 26));
  const medallionPadGeo = track(new THREE.CylinderGeometry(0.31, 0.31, 0.065, 22));
  const rosetteGeo = track(new THREE.SphereGeometry(0.032, 8, 8));

  const buildOneFauteuil = () => {
    const g = new THREE.Group();
    [
      [-0.3, -0.28],
      [0.3, -0.28],
      [-0.3, 0.28],
      [0.3, 0.28],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, mats.goldMat);
      leg.position.set(lx, 0, lz);
      g.add(leg);
    });

    const rail = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.37, 0.36, 0.085, 20)),
      mats.goldMat
    );
    rail.scale.set(1.05, 1, 0.92);
    rail.position.set(0, 0.42, 0);
    g.add(rail);

    const cushion = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.35, 0.36, 0.095, 20)),
      mats.velvetMat
    );
    cushion.scale.set(1.02, 1, 0.9);
    cushion.position.set(0, 0.49, 0.01);
    g.add(cushion);

    // Curved armrests
    [-0.34, 0.34].forEach((ax) => {
      const post = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.022, 0.026, 0.22, 8)),
        mats.goldMat
      );
      post.position.set(ax, 0.56, 0.2);
      const arm = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.052, 0.038, 0.48)),
        mats.goldMat
      );
      arm.position.set(ax, 0.67, -0.02);
      const pad = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.06, 0.032, 0.28)),
        mats.velvetMat
      );
      pad.position.set(ax, 0.7, 0.02);
      g.add(post, arm, pad);
    });

    // Oval medallion backrest
    const backRim = new THREE.Mesh(rimGeo, mats.goldMat);
    backRim.scale.set(1, 1.18, 1);
    backRim.position.set(0, 0.94, -0.3);
    const backPad = new THREE.Mesh(medallionPadGeo, mats.velvetMat);
    backPad.rotation.x = Math.PI / 2;
    backPad.scale.set(1, 1, 1.18);
    backPad.position.set(0, 0.94, -0.3);
    const crest = new THREE.Mesh(rosetteGeo, mats.goldMat);
    crest.position.set(0, 1.36, -0.3);
    g.add(backRim, backPad, crest);

    return g;
  };

  const leftChair = buildOneFauteuil();
  leftChair.position.set(-0.92, 0, 0);
  leftChair.rotation.y = 0.28;

  const rightChair = buildOneFauteuil();
  rightChair.position.set(0.92, 0, 0);
  rightChair.rotation.y = -0.28;

  // Center petite marble & brass guéridon side table
  const tablePedestal = new THREE.Mesh(
    createTurnedLegGeo(0.62, 0.055, track),
    mats.goldMat
  );
  const tableBase = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 16)),
    mats.goldMat
  );
  tableBase.position.y = 0.025;
  const tableTop = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.32, 0.3, 0.045, 20)),
    mats.stoneMat
  );
  tableTop.position.y = 0.635;
  const tableRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.32, 0.015, 8, 24)),
    mats.goldMat
  );
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.y = 0.64;

  cluster.add(leftChair, rightChair, tablePedestal, tableBase, tableTop, tableRim);
  return cluster;
}

function buildTuftedOttoman(
  mats: ReturnType<typeof createSharedFurnitureMaterials>,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const group = new THREE.Group();

  // Brass plinth ring base
  const plinth = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.18, 1.24, 0.14, 28)),
    mats.goldMat
  );
  plinth.position.y = 0.07;

  const woodCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.22, 1.2, 0.08, 28)),
    mats.woodMat
  );
  woodCollar.position.y = 0.18;

  // Rounded upholstered velvet drum + dome crown
  const velvetPts = [
    new THREE.Vector2(0, 0.22),
    new THREE.Vector2(1.25, 0.22),
    new THREE.Vector2(1.28, 0.34),
    new THREE.Vector2(1.22, 0.45),
    new THREE.Vector2(0.85, 0.51),
    new THREE.Vector2(0, 0.53),
  ];
  const velvetDrum = new THREE.Mesh(
    track(new THREE.LatheGeometry(velvetPts, 28)),
    mats.velvetMat
  );

  // Brass piping cord around edge
  const cord = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.23, 0.018, 8, 32)),
    mats.goldMat
  );
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.43;

  // Radial brass tuft buttons on cushion top
  const tuftGeo = track(new THREE.SphereGeometry(0.022, 8, 8));
  const centerButton = new THREE.Mesh(tuftGeo, mats.goldMat);
  centerButton.position.y = 0.535;
  group.add(plinth, woodCollar, velvetDrum, cord, centerButton);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const tuft = new THREE.Mesh(tuftGeo, mats.goldMat);
    tuft.position.set(Math.cos(angle) * 0.62, 0.515, Math.sin(angle) * 0.62);
    group.add(tuft);
  }

  return group;
}

function buildMarbleDivan(
  mats: ReturnType<typeof createSharedFurnitureMaterials>,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const group = new THREE.Group();

  // Dual carved marble console supports
  const supportShape = new THREE.Shape();
  supportShape.moveTo(-0.34, 0);
  supportShape.lineTo(0.34, 0);
  supportShape.lineTo(0.34, 0.08);
  supportShape.lineTo(0.24, 0.14);
  supportShape.lineTo(0.26, 0.38);
  supportShape.lineTo(0.34, 0.42);
  supportShape.lineTo(-0.34, 0.42);
  supportShape.lineTo(-0.26, 0.38);
  supportShape.lineTo(-0.24, 0.14);
  supportShape.lineTo(-0.34, 0.08);
  supportShape.closePath();

  const supportGeo = track(
    new THREE.ExtrudeGeometry(supportShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );

  [-0.95, 0.95].forEach((sx) => {
    const leg = new THREE.Mesh(supportGeo, mats.stoneMat);
    leg.rotation.y = Math.PI / 2;
    leg.position.set(sx - 0.11, 0, 0);
    group.add(leg);
  });

  // Stretcher beam + bronze frieze trim
  const beam = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.9, 0.09, 0.18)),
    mats.darkStoneMat
  );
  beam.position.set(0, 0.2, 0);

  const slab = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.85, 0.1, 0.86)),
    mats.stoneMat
  );
  slab.position.set(0, 0.47, 0);

  const bronzeFrieze = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.88, 0.025, 0.89)),
    mats.goldMat
  );
  bronzeFrieze.position.set(0, 0.43, 0);

  // Velvet seat runner pad on stone slab
  const velvetPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.36, 0.055, 0.7)),
    mats.velvetMat
  );
  velvetPad.position.set(0, 0.545, 0);

  group.add(beam, slab, bronzeFrieze, velvetPad);
  return group;
}

function buildOctagonalBench(
  aesthetic: RoomAesthetic,
  lightMode: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const group = new THREE.Group();

  if (!lightMode) {
    const ring = new THREE.Mesh(
      track(new THREE.RingGeometry(1.78, 1.82, 48)),
      track(
        new THREE.MeshBasicMaterial({
          color: hexToNumber(aesthetic.accentColor),
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.007;
    group.add(ring);
  }

  const plinth = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.08, 1.12, 0.26, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode
          ? 0xdedbd3
          : hexToNumber(mixHex('#020308', aesthetic.floorColor, 0.7)),
        roughness: lightMode ? 0.82 : 0.45,
        metalness: lightMode ? 0.04 : 0.55,
      })
    )
  );
  plinth.position.y = 0.13;

  const collar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.1, 1.1, 0.022, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0xcac6bc : hexToNumber(aesthetic.secondaryAccentColor),
        roughness: lightMode ? 0.65 : 0.28,
        metalness: lightMode ? 0.08 : 0.8,
      })
    )
  );
  collar.position.y = 0.27;

  const cushion = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.06, 1.09, 0.1, 8)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode
          ? 0xf4f2ed
          : hexToNumber(mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.45)),
        roughness: 0.88,
        metalness: 0.02,
      })
    )
  );
  cushion.position.y = 0.33;

  group.add(plinth, collar, cushion);
  return group;
}

function buildLinearBench(
  aesthetic: RoomAesthetic,
  lightMode: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.0, 0.24, 0.76)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode
          ? 0xdcd9d1
          : hexToNumber(mixHex('#020308', aesthetic.floorColor, 0.6)),
        roughness: lightMode ? 0.82 : 0.45,
        metalness: lightMode ? 0.04 : 0.55,
      })
    )
  );
  base.position.y = 0.12;

  const trim = new THREE.Mesh(
    track(new THREE.BoxGeometry(3.03, 0.022, 0.79)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0xcac6bc : hexToNumber(aesthetic.secondaryAccentColor),
        roughness: lightMode ? 0.65 : 0.28,
        metalness: lightMode ? 0.08 : 0.8,
      })
    )
  );
  trim.position.y = 0.25;

  const seat = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.98, 0.1, 0.74)),
    track(
      new THREE.MeshStandardMaterial({
        color: lightMode
          ? 0xf4f2ed
          : hexToNumber(mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.52)),
        roughness: 0.88,
        metalness: 0.02,
      })
    )
  );
  seat.position.y = 0.31;

  group.add(base, trim, seat);
  return group;
}

export function buildGallerySeating3D({
  style,
  aesthetic,
  contactTex,
  bayIndex,
  track,
}: BuildSeatingOptions): THREE.Group {
  const lightMode = isLightAesthetic(aesthetic);
  const group = new THREE.Group();

  if (style === 'minimal-none') return group;

  const shadowSize: [number, number] =
    style === 'octagonal-benches' || style === 'tufted-ottomans'
      ? [3.4, 3.4]
      : style === 'royal-thrones' || style === 'baroque-fauteuils'
      ? [3.6, 2.2]
      : [3.8, 1.6];

  const shadowMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(shadowSize[0], shadowSize[1])),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: lightMode ? 0.2 : 0.52,
        depthWrite: false,
      })
    )
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.004;
  group.add(shadowMesh);

  if (style === 'octagonal-benches') {
    group.add(buildOctagonalBench(aesthetic, lightMode, track));
    return group;
  }

  if (style === 'linear-benches') {
    group.add(buildLinearBench(aesthetic, lightMode, track));
    return group;
  }

  const mats = createSharedFurnitureMaterials(aesthetic, lightMode, track);

  if (style === 'royal-thrones') {
    // Gold-bordered velvet dais runner beneath twin sovereign thrones
    const runnerBorder = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.92, 0.018, 1.56)),
      mats.goldMat
    );
    runnerBorder.position.y = 0.009;
    const runnerVelvet = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.8, 0.024, 1.44)),
      mats.velvetMat
    );
    runnerVelvet.position.y = 0.012;
    group.add(runnerBorder, runnerVelvet);

    const legGeo = createTurnedLegGeo(0.4, 0.042, track);
    const leftThrone = buildRoyalThroneMesh(mats, legGeo, track);
    leftThrone.position.set(-0.68, 0.024, 0);
    leftThrone.rotation.y = 0.14;

    const rightThrone = buildRoyalThroneMesh(mats, legGeo, track);
    rightThrone.position.set(0.68, 0.024, 0);
    rightThrone.rotation.y = -0.14;

    group.add(leftThrone, rightThrone);
    // Alternate North/South orientation between East and West bays
    group.rotation.y = bayIndex % 2 === 0 ? 0 : Math.PI;
    return group;
  }

  if (style === 'imperial-settees') {
    const runner = new THREE.Mesh(
      track(new THREE.BoxGeometry(3.08, 0.016, 1.46)),
      mats.goldMat
    );
    runner.position.y = 0.008;
    const settee = buildRoyalSettee(mats, track);
    settee.position.y = 0.016;
    group.add(runner, settee);
    group.rotation.y = bayIndex % 2 === 0 ? 0 : Math.PI;
    return group;
  }

  if (style === 'baroque-fauteuils') {
    group.add(buildPalaceFauteuilPair(mats, track));
    group.rotation.y = bayIndex % 2 === 0 ? 0 : Math.PI;
    return group;
  }

  if (style === 'tufted-ottomans') {
    group.add(buildTuftedOttoman(mats, track));
    return group;
  }

  if (style === 'marble-divans') {
    group.add(buildMarbleDivan(mats, track));
    return group;
  }

  return group;
}
