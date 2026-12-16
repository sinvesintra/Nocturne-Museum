import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Artwork, ProceduralSculpturePreset, RoomAesthetic } from '../types/museum';
import { createArtworkPlacardTexture } from './galleryMaterials';
import { hexToNumber, isLightAesthetic, mixHex } from '../utils/theme';

export interface PedestalSculpture3DHandle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  beamMaterial: THREE.MeshBasicMaterial;
  baseBeamOpacity: number;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface BuildPedestalOptions {
  artwork: Artwork;
  aesthetic: RoomAesthetic;
  maxAnisotropy: number;
  contactShadowTex: THREE.CanvasTexture;
  beamConeTex: THREE.CanvasTexture;
  ceilingHeight: number;
}

/**
 * Builds one of the four built-in kinetic procedural 3D artworks, used both on
 * gallery display pedestals and inside the interactive 360° Sculpture Inspector.
 */
export function createProceduralSculptureGroup(
  preset: ProceduralSculpturePreset,
  accentColor: string,
  secondaryColor: string,
  track: <T extends { dispose: () => void }>(item: T) => T
): { root: THREE.Group; animate: (dt: number, elapsed: number) => void } {
  const root = new THREE.Group();
  const accentNum = hexToNumber(accentColor);
  const secondaryNum = hexToNumber(secondaryColor);

  const silverMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2cde0,
      metalness: 0.88,
      roughness: 0.22,
    })
  );

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x101424,
      metalness: 0.78,
      roughness: 0.3,
    })
  );

  const glowingCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: accentNum,
      emissive: accentNum,
      emissiveIntensity: 1.4,
      roughness: 0.24,
      metalness: 0.25,
    })
  );

  const secondaryGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: secondaryNum,
      emissive: secondaryNum,
      emissiveIntensity: 0.8,
      roughness: 0.25,
      metalness: 0.4,
    })
  );

  if (preset === 'monolith-prism') {
    const glassMat = track(
      new THREE.MeshStandardMaterial({
        color: accentNum,
        metalness: 0.15,
        roughness: 0.14,
        transparent: true,
        opacity: 0.58,
      })
    );

    const slabs: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const h = 0.86 - i * 0.14;
      const geo = track(new THREE.BoxGeometry(0.18, h, 0.34));
      const mesh = new THREE.Mesh(geo, i === 1 ? glassMat : darkMetalMat);
      mesh.position.set((i - 1) * 0.19, 0.52 + i * 0.06, (i - 1) * 0.06);
      mesh.rotation.y = (i - 1) * 0.32;
      root.add(mesh);
      slabs.push(mesh);
    }

    const coreGeo = track(new THREE.OctahedronGeometry(0.13, 0));
    const core = new THREE.Mesh(coreGeo, glowingCoreMat);
    core.position.y = 0.66;
    root.add(core);

    const haloGeo = track(new THREE.TorusGeometry(0.36, 0.012, 10, 32));
    const halo = new THREE.Mesh(haloGeo, secondaryGlowMat);
    halo.position.y = 0.62;
    halo.rotation.x = Math.PI * 0.38;
    root.add(halo);

    return {
      root,
      animate: (_dt, elapsed) => {
        core.rotation.y = elapsed * 0.9;
        core.position.y = 0.66 + Math.sin(elapsed * 1.4) * 0.04;
        halo.rotation.z = elapsed * 0.45;
        slabs.forEach((s, idx) => {
          s.position.y = 0.5 + idx * 0.06 + Math.sin(elapsed * 1.1 + idx) * 0.025;
        });
      },
    };
  }

  if (preset === 'kinetic-orrery') {
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.88,
        roughness: 0.24,
      })
    );

    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.04, 0.55, 12)),
      darkMetalMat
    );
    stem.position.y = 0.28;
    root.add(stem);

    const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.12, 16, 16)), glowingCoreMat);
    sun.position.y = 0.62;
    root.add(sun);

    const orbitPivot1 = new THREE.Group();
    orbitPivot1.position.y = 0.62;
    orbitPivot1.rotation.z = 0.24;
    const ring1 = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.32, 0.01, 8, 32)),
      brassMat
    );
    ring1.rotation.x = Math.PI / 2;
    const planet1 = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 12, 12)), silverMetalMat);
    planet1.position.x = 0.32;
    orbitPivot1.add(ring1, planet1);
    root.add(orbitPivot1);

    const orbitPivot2 = new THREE.Group();
    orbitPivot2.position.y = 0.62;
    orbitPivot2.rotation.z = -0.36;
    orbitPivot2.rotation.x = 0.25;
    const ring2 = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.46, 0.011, 8, 36)),
      silverMetalMat
    );
    ring2.rotation.x = Math.PI / 2;
    const planet2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 12, 12)), secondaryGlowMat);
    planet2.position.x = -0.46;
    orbitPivot2.add(ring2, planet2);
    root.add(orbitPivot2);

    return {
      root,
      animate: (_dt, elapsed) => {
        orbitPivot1.rotation.y = elapsed * 0.85;
        orbitPivot2.rotation.y = -elapsed * 0.52;
        sun.rotation.y = elapsed * 0.4;
      },
    };
  }

  if (preset === 'neural-coral') {
    const coralGeo = track(new THREE.TorusKnotGeometry(0.24, 0.048, 64, 12, 3, 5));
    const coralMat = track(
      new THREE.MeshStandardMaterial({
        color: secondaryNum,
        emissive: accentNum,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.35,
      })
    );
    const coralMesh = new THREE.Mesh(coralGeo, coralMat);
    coralMesh.position.y = 0.58;
    root.add(coralMesh);

    const outerCageGeo = track(new THREE.IcosahedronGeometry(0.44, 0));
    const outerCageMat = track(
      new THREE.MeshBasicMaterial({
        color: secondaryNum,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
      })
    );
    const outerCage = new THREE.Mesh(outerCageGeo, outerCageMat);
    outerCage.position.y = 0.58;
    root.add(outerCage);

    return {
      root,
      animate: (_dt, elapsed) => {
        coralMesh.rotation.y = elapsed * 0.42;
        coralMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.18;
        outerCage.rotation.y = -elapsed * 0.24;
      },
    };
  }

  if (preset === 'classical-bust') {
    const stoneMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe6e0d4,
        roughness: 0.42,
        metalness: 0.06,
      })
    );
    const bronzeTrimMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc5a253,
        roughness: 0.28,
        metalness: 0.85,
      })
    );

    const socle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.16, 0.21, 0.14, 24)),
      darkMetalMat
    );
    socle.position.y = 0.07;

    const neckRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.14, 0.014, 10, 28)),
      bronzeTrimMat
    );
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.y = 0.145;

    const shoulders = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.14, 0.28, 0.24, 24)),
      stoneMat
    );
    shoulders.scale.set(1.18, 1, 0.68);
    shoulders.position.y = 0.27;

    const neck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.068, 0.088, 0.14, 18)),
      stoneMat
    );
    neck.position.y = 0.44;

    const head = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.145, 22, 20)),
      stoneMat
    );
    head.scale.set(0.84, 1.14, 0.94);
    head.position.y = 0.62;

    const brow = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 0.028, 0.11)),
      stoneMat
    );
    brow.position.set(0, 0.64, 0.09);

    const noseBridge = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.03, 0.075, 0.045)),
      stoneMat
    );
    noseBridge.position.set(0, 0.605, 0.13);

    const laurel = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.145, 0.012, 8, 28, Math.PI * 1.35)),
      bronzeTrimMat
    );
    laurel.position.set(0, 0.68, -0.01);
    laurel.rotation.x = Math.PI / 2.2;
    laurel.rotation.z = -Math.PI * 0.18;

    const halo = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.32, 0.008, 8, 36)),
      secondaryGlowMat
    );
    halo.position.set(0, 0.62, -0.08);

    const bustGroup = new THREE.Group();
    bustGroup.add(socle, neckRing, shoulders, neck, head, brow, noseBridge, laurel, halo);
    root.add(bustGroup);

    return {
      root,
      animate: (_dt, elapsed) => {
        bustGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.22;
        halo.rotation.z = elapsed * 0.25;
      },
    };
  }

  if (preset === 'armillary-sphere') {
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.88,
        roughness: 0.22,
      })
    );

    const base = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.18, 0.24, 0.08, 24)),
      darkMetalMat
    );
    base.position.y = 0.04;

    const cradle = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.42, 0.016, 10, 32, Math.PI)),
      brassMat
    );
    cradle.position.y = 0.54;
    cradle.rotation.z = Math.PI;

    const pillar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.032, 0.16, 12)),
      brassMat
    );
    pillar.position.y = 0.12;

    const sphereGroup = new THREE.Group();
    sphereGroup.position.y = 0.56;

    const outerRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.38, 0.012, 10, 40)),
      brassMat
    );
    const eclipticRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.33, 0.014, 10, 36)),
      silverMetalMat
    );
    eclipticRing.rotation.x = Math.PI / 3;
    eclipticRing.rotation.y = 0.5;

    const innerRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.24, 0.01, 10, 32)),
      brassMat
    );
    innerRing.rotation.y = Math.PI / 2;

    const axisRod = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.008, 0.008, 0.82, 8)),
      silverMetalMat
    );
    axisRod.rotation.z = 0.32;

    const core = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.095, 1)),
      glowingCoreMat
    );

    sphereGroup.add(outerRing, eclipticRing, innerRing, axisRod, core);
    root.add(base, pillar, cradle, sphereGroup);

    return {
      root,
      animate: (_dt, elapsed) => {
        outerRing.rotation.y = elapsed * 0.25;
        eclipticRing.rotation.z = elapsed * 0.42;
        innerRing.rotation.x = -elapsed * 0.55;
        core.rotation.y = elapsed * 0.8;
      },
    };
  }

  if (preset === 'candelabra-relic') {
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.88,
        roughness: 0.24,
      })
    );
    const waxMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf4efe3,
        roughness: 0.65,
        metalness: 0.04,
      })
    );
    const flameMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffd27d,
      })
    );

    const foot = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.15, 0.24, 0.08, 20)),
      darkMetalMat
    );
    foot.position.y = 0.04;
    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.036, 0.56, 12)),
      brassMat
    );
    stem.position.y = 0.34;

    const crossBar = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.56, 0.024, 0.036)),
      brassMat
    );
    crossBar.position.y = 0.58;

    root.add(foot, stem, crossBar);

    const flames: THREE.Mesh[] = [];
    const offsets = [
      { x: -0.25, h: 0.2 },
      { x: 0, h: 0.28 },
      { x: 0.25, h: 0.2 },
    ];
    offsets.forEach(({ x, h }) => {
      const cup = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.048, 0.025, 0.03, 14)),
        brassMat
      );
      cup.position.set(x, 0.605, 0);

      const candle = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.024, 0.026, h, 12)),
        waxMat
      );
      candle.position.set(x, 0.62 + h / 2, 0);

      const flame = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.018, 0.055, 8)),
        flameMat
      );
      flame.position.set(x, 0.62 + h + 0.032, 0);
      flames.push(flame);
      root.add(cup, candle, flame);
    });

    const halo = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.36, 0.008, 8, 36)),
      secondaryGlowMat
    );
    halo.position.y = 0.72;
    root.add(halo);

    return {
      root,
      animate: (_dt, elapsed) => {
        flames.forEach((f, idx) => {
          const s = 0.88 + Math.sin(elapsed * 7.5 + idx * 2.1) * 0.16;
          f.scale.set(1, s, 1);
        });
        halo.rotation.y = elapsed * 0.28;
      },
    };
  }

  // Default: 'vesica-totem'
  const basePlate = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.22, 0.28, 0.06, 18)),
    darkMetalMat
  );
  basePlate.position.y = 0.03;
  root.add(basePlate);

  const ringA = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.018, 10, 36)),
    silverMetalMat
  );
  ringA.position.set(-0.1, 0.58, 0);

  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.018, 10, 36)),
    silverMetalMat
  );
  ringB.position.set(0.1, 0.58, 0);

  const ringC = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.46, 0.012, 10, 40)),
    secondaryGlowMat
  );
  ringC.position.y = 0.58;
  ringC.rotation.x = Math.PI * 0.35;

  const crystal = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.14, 0)),
    glowingCoreMat
  );
  crystal.position.y = 0.58;

  const totemPivot = new THREE.Group();
  totemPivot.add(ringA, ringB, ringC, crystal);
  root.add(totemPivot);

  return {
    root,
    animate: (_dt, elapsed) => {
      totemPivot.rotation.y = elapsed * 0.35;
      ringA.rotation.y = elapsed * 0.55;
      ringB.rotation.y = -elapsed * 0.55;
      ringC.rotation.z = elapsed * 0.4;
      crystal.rotation.y = -elapsed * 0.9;
      crystal.position.y = 0.58 + Math.sin(elapsed * 1.3) * 0.035;
    },
  };
}

function createOpenBookSpreadTexture(
  artwork: Artwork,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  // Warm archival parchment spread
  ctx.fillStyle = '#F5EFE2';
  ctx.fillRect(0, 0, 512, 360);

  // Subtle center spine gutter shadow
  const gutter = ctx.createLinearGradient(236, 0, 276, 0);
  gutter.addColorStop(0, 'rgba(35, 28, 18, 0)');
  gutter.addColorStop(0.5, 'rgba(35, 28, 18, 0.24)');
  gutter.addColorStop(1, 'rgba(35, 28, 18, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(236, 0, 40, 360);

  // Left page: Title / Frontispiece
  ctx.strokeStyle = 'rgba(130, 102, 54, 0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 206, 312);

  ctx.fillStyle = '#7A6337';
  ctx.font = '600 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(artwork.accessionNumber.toUpperCase(), 127, 66);

  ctx.fillStyle = '#1D1915';
  ctx.font = '600 22px Georgia, serif';
  const titleWords = artwork.title.split(' ');
  const mid = Math.ceil(titleWords.length / 2);
  const line1 = titleWords.slice(0, mid).join(' ');
  const line2 = titleWords.slice(mid).join(' ');
  ctx.fillText(line1.slice(0, 22), 127, 132);
  if (line2) {
    ctx.fillText(line2.slice(0, 22), 127, 162);
  }

  ctx.fillStyle = '#6A5B47';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText(artwork.artist.slice(0, 28), 127, 205);

  const chapterCount = artwork.bookChapters?.length ?? 1;
  ctx.fillStyle = '#8C7446';
  ctx.font = '600 10px ui-monospace, monospace';
  ctx.fillText(`${chapterCount} CHAPTER${chapterCount === 1 ? '' : 'S'} · CLICK TO READ`, 127, 294);

  // Right page: Opening chapter preview lines
  const ch1 = artwork.bookChapters?.[0];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8C7446';
  ctx.font = '600 10px ui-monospace, monospace';
  ctx.fillText('FOLIO I', 284, 52);

  ctx.fillStyle = '#1D1915';
  ctx.font = '600 16px Georgia, serif';
  ctx.fillText((ch1?.title || 'Chapter I').slice(0, 24), 284, 82);

  ctx.fillStyle = 'rgba(29, 25, 21, 0.52)';
  const body = ch1?.body || artwork.artistNote || 'Open volume to read and add chapters.';
  const words = body.split(/\s+/);
  let line = '';
  let y = 114;
  for (let i = 0; i < words.length && y < 312; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (test.length > 26) {
      ctx.font = '12px Georgia, serif';
      ctx.fillText(line, 284, y);
      y += 20;
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line && y < 312) {
    ctx.font = '12px Georgia, serif';
    ctx.fillText(line, 284, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildLecternBookGroup(
  artwork: Artwork,
  aesthetic: RoomAesthetic,
  maxAnisotropy: number,
  track: <T extends { dispose: () => void }>(item: T) => T
): { root: THREE.Group; animate: (dt: number, elapsed: number) => void } {
  const root = new THREE.Group();
  const coverColor = hexToNumber(artwork.bookCoverColor || aesthetic.accentColor || '#5E212B');

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc9a84e,
      metalness: 0.82,
      roughness: 0.28,
    })
  );
  const darkWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1512,
      roughness: 0.65,
      metalness: 0.12,
    })
  );
  const leatherMat = track(
    new THREE.MeshStandardMaterial({
      color: coverColor,
      roughness: 0.62,
      metalness: 0.08,
    })
  );
  const spreadTex = track(createOpenBookSpreadTexture(artwork, maxAnisotropy));
  const pageSpreadMat = track(
    new THREE.MeshStandardMaterial({
      map: spreadTex,
      roughness: 0.88,
      metalness: 0.0,
    })
  );
  const pageEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6dcc8,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const ribbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b2232,
      roughness: 0.68,
      metalness: 0.05,
      emissive: 0x3b0810,
      emissiveIntensity: 0.25,
    })
  );

  // Brass support cradle & angled mahogany reading lectern
  const foot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16, 0.2, 0.05, 18)),
    brassMat
  );
  foot.position.y = 0.025;
  const stem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.04, 0.24, 14)),
    brassMat
  );
  stem.position.y = 0.15;
  root.add(foot, stem);

  const lecternPivot = new THREE.Group();
  lecternPivot.position.set(0, 0.29, 0.02);
  lecternPivot.rotation.x = 0.42; // tilted facing visitor along +Z
  root.add(lecternPivot);

  const deskPlate = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.72, 0.024, 0.48)),
    darkWoodMat
  );
  const lipStop = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.72, 0.035, 0.024)),
    brassMat
  );
  lipStop.position.set(0, 0.022, 0.228);
  lecternPivot.add(deskPlate, lipStop);

  // Bound open folio book resting on lectern
  const coverBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.62, 0.018, 0.4)),
    leatherMat
  );
  coverBoard.position.y = 0.022;

  const pageBlock = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.58, 0.042, 0.37)),
    [
      pageEdgeMat,
      pageEdgeMat,
      pageSpreadMat,
      pageEdgeMat,
      pageEdgeMat,
      pageEdgeMat,
    ]
  );
  pageBlock.position.y = 0.052;

  // Silk bookmark ribbon draping over lower edge
  const ribbon = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.022, 0.008, 0.26)),
    ribbonMat
  );
  ribbon.position.set(0.07, 0.075, 0.16);
  ribbon.rotation.x = 0.12;

  // Subtle brass corner ornaments on cover
  const claspLeft = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.035, 0.024, 0.035)),
    brassMat
  );
  claspLeft.position.set(-0.295, 0.024, 0.185);
  const claspRight = claspLeft.clone();
  claspRight.position.x = 0.295;

  lecternPivot.add(coverBoard, pageBlock, ribbon, claspLeft, claspRight);

  // Subtle floating bookmark glow orb/halo indicator to signal interactive book
  const glowOrb = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.028, 0)),
    track(
      new THREE.MeshBasicMaterial({
        color: hexToNumber(aesthetic.secondaryAccentColor || '#D4AF37'),
        transparent: true,
        opacity: 0.72,
      })
    )
  );
  glowOrb.position.set(0, 0.62, 0);
  root.add(glowOrb);

  return {
    root,
    animate: (_dt, elapsed) => {
      glowOrb.rotation.y = elapsed * 0.9;
      glowOrb.position.y = 0.62 + Math.sin(elapsed * 1.6) * 0.025;
    },
  };
}

/**
 * Constructs a gallery display pedestal with:
 * - Contact shadow & architectural collar
 * - Physical museum placard mounted on the front face
 * - Either an uploaded `.glb`/`.gltf` model OR a procedural 3D sculpture
 * - Optional glass museum vitrine
 * - Dedicated overhead ceiling SpotLight + volumetric beam cone
 */
export function buildPedestalSculpture3D({
  artwork,
  aesthetic,
  maxAnisotropy,
  contactShadowTex,
  beamConeTex,
  ceilingHeight,
}: BuildPedestalOptions): PedestalSculpture3DHandle {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = `sculpture-${artwork.id}`;

  const lightMode = isLightAesthetic(aesthetic);
  const pedestalH = 1.02;
  const pedestalW = 0.92;
  const accentColor = artwork.accentColor || aesthetic.accentColor;
  const secondaryColor = aesthetic.secondaryAccentColor;

  // 1. Floor Contact Shadow
  const shadowMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(1.15, 22)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: lightMode ? 0.26 : 0.72,
        depthWrite: false,
      })
    )
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.004;
  group.add(shadowMesh);

  // 2. Pedestal Column
  const plinthColor = lightMode
    ? 0xf3f1eb
    : hexToNumber(mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.4));
  const plinthMat = track(
    new THREE.MeshStandardMaterial({
      color: plinthColor,
      roughness: lightMode ? 0.88 : 0.44,
      metalness: lightMode ? 0.02 : 0.35,
      envMapIntensity: lightMode ? 0.08 : 0.75,
    })
  );
  const plinthMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(pedestalW, pedestalH, pedestalW)),
    plinthMat
  );
  plinthMesh.position.y = pedestalH / 2;
  group.add(plinthMesh);

  // Metallic / Matte Top Trim Collar
  const collarMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xcac6bc : hexToNumber(secondaryColor),
      roughness: lightMode ? 0.72 : 0.25,
      metalness: lightMode ? 0.08 : 0.85,
    })
  );
  const collarMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(pedestalW + 0.04, 0.032, pedestalW + 0.04)),
    collarMat
  );
  collarMesh.position.y = pedestalH + 0.016;
  group.add(collarMesh);

  // 3. Front Museum Placard
  const placardTex = track(
    createArtworkPlacardTexture(artwork, maxAnisotropy, aesthetic)
  );
  const placardMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.56, 0.315, 0.016)),
    [
      collarMat,
      collarMat,
      collarMat,
      collarMat,
      track(
        new THREE.MeshStandardMaterial({
          map: placardTex,
          roughness: lightMode ? 0.86 : 0.55,
          metalness: lightMode ? 0.02 : 0.14,
        })
      ),
      collarMat,
    ]
  );
  placardMesh.position.set(0, 0.66, pedestalW / 2 + 0.01);
  group.add(placardMesh);

  // 4. Optional Glass Museum Vitrine (kept off for interactive reading lecterns)
  if (artwork.hasVitrine && artwork.kind !== 'book') {
    const vitrineH = 1.18;
    const vitrineW = pedestalW - 0.06;
    const glassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xdff2ff,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    const vitrine = new THREE.Mesh(
      track(new THREE.BoxGeometry(vitrineW, vitrineH, vitrineW)),
      glassMat
    );
    vitrine.position.y = pedestalH + 0.032 + vitrineH / 2;
    group.add(vitrine);

    const edges = track(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(vitrineW, vitrineH, vitrineW))
    );
    const edgeLines = new THREE.LineSegments(
      edges,
      track(
        new THREE.LineBasicMaterial({
          color: hexToNumber(secondaryColor),
          transparent: true,
          opacity: 0.38,
        })
      )
    );
    edgeLines.position.copy(vitrine.position);
    group.add(edgeLines);
  }

  // 5. Sculpture Subject / Lectern Book
  const stageRoot = new THREE.Group();
  stageRoot.position.y = pedestalH + 0.035;
  group.add(stageRoot);

  let animateFn: (dt: number, elapsed: number) => void = (_dt, elapsed) => {
    stageRoot.rotation.y = elapsed * 0.28;
  };

  if (artwork.kind === 'book') {
    const lectern = buildLecternBookGroup(artwork, aesthetic, maxAnisotropy, track);
    stageRoot.add(lectern.root);
    animateFn = lectern.animate;
  } else if (artwork.modelUrl) {
    const loader = new GLTFLoader();
    let cancelled = false;
    loader.load(
      artwork.modelUrl,
      (gltf) => {
        if (cancelled) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 0.85 / maxDim;
        model.scale.setScalar(scale);

        // Center horizontally and rest bottom cleanly on pedestal surface
        model.position.set(
          -center.x * scale,
          -box.min.y * scale + 0.02,
          -center.z * scale
        );

        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (mesh.geometry) disposables.push(mesh.geometry);
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((m) => disposables.push(m));
            } else if (mesh.material) {
              disposables.push(mesh.material);
            }
          }
        });
        stageRoot.add(model);
      },
      undefined,
      () => {
        const fallback = createProceduralSculptureGroup(
          artwork.sculpturePreset ?? 'vesica-totem',
          accentColor,
          secondaryColor,
          track
        );
        stageRoot.add(fallback.root);
        animateFn = fallback.animate;
      }
    );
    disposables.push({
      dispose: () => {
        cancelled = true;
      },
    });
  } else {
    const procedural = createProceduralSculptureGroup(
      artwork.sculpturePreset ?? (artwork.kind === 'installation' ? 'monolith-prism' : 'vesica-totem'),
      accentColor,
      secondaryColor,
      track
    );
    stageRoot.add(procedural.root);
    animateFn = procedural.animate;
  }

  // 6. Volumetric Beam Cone (dark rooms only)
  const intensityScale = Math.min(Math.max(artwork.spotlightIntensity ?? 1, 0.3), 1.5);
  const baseBeamOpacity = lightMode ? 0 : 0.14 * intensityScale;
  const beamHeight = ceilingHeight - (pedestalH + 0.25);

  const beamMaterial = track(
    new THREE.MeshBasicMaterial({
      map: beamConeTex,
      transparent: true,
      opacity: baseBeamOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      visible: !lightMode,
    })
  );
  const beamMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.1, 0.85, beamHeight, 16, 1, true)),
    beamMaterial
  );
  beamMesh.position.y = pedestalH + 0.25 + beamHeight / 2;
  group.add(beamMesh);

  // 7. Raycast Proxy Cylinder for Hover & Click Inspection
  const hitMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.72, 0.72, 2.35, 12)),
    track(new THREE.MeshBasicMaterial({ visible: false }))
  );
  hitMesh.position.y = 1.18;
  hitMesh.layers.set(1);
  hitMesh.userData.artworkId = artwork.id;
  group.add(hitMesh);

  return {
    group,
    hitMesh,
    beamMaterial,
    baseBeamOpacity,
    update: (dt, elapsed) => {
      animateFn(dt, elapsed);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
