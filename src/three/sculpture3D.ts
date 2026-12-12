import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Artwork, ProceduralSculpturePreset, RoomAesthetic } from '../types/museum';
import { createArtworkPlacardTexture } from './galleryMaterials';
import { hexToNumber, isLightAesthetic, mixHex } from '../utils/theme';

export interface PedestalSculpture3DHandle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  beamMaterial: THREE.MeshBasicMaterial;
  spotLight: THREE.SpotLight;
  baseBeamOpacity: number;
  baseLightIntensity: number;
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
    new THREE.MeshPhysicalMaterial({
      color: 0xc2cde0,
      metalness: 0.92,
      roughness: 0.18,
      clearcoat: 0.4,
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
      emissiveIntensity: 1.55,
      roughness: 0.22,
      metalness: 0.25,
    })
  );

  const secondaryGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: secondaryNum,
      emissive: secondaryNum,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.4,
    })
  );

  if (preset === 'monolith-prism') {
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: accentNum,
        metalness: 0.05,
        roughness: 0.08,
        transmission: 0.65,
        transparent: true,
        opacity: 0.82,
        thickness: 0.5,
      })
    );

    const slabs: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const h = 0.86 - i * 0.14;
      const geo = track(new THREE.BoxGeometry(0.18, h, 0.34));
      const mesh = new THREE.Mesh(geo, i === 1 ? glassMat : darkMetalMat);
      mesh.position.set((i - 1) * 0.19, 0.52 + i * 0.06, (i - 1) * 0.06);
      mesh.rotation.y = (i - 1) * 0.32;
      mesh.castShadow = true;
      root.add(mesh);
      slabs.push(mesh);
    }

    const coreGeo = track(new THREE.OctahedronGeometry(0.13, 0));
    const core = new THREE.Mesh(coreGeo, glowingCoreMat);
    core.position.y = 0.66;
    root.add(core);

    const haloGeo = track(new THREE.TorusGeometry(0.36, 0.012, 12, 48));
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
      new THREE.MeshPhysicalMaterial({
        color: 0xd4af37,
        metalness: 0.92,
        roughness: 0.2,
        clearcoat: 0.3,
      })
    );

    const stem = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.04, 0.55, 16)),
      darkMetalMat
    );
    stem.position.y = 0.28;
    root.add(stem);

    const sun = new THREE.Mesh(track(new THREE.SphereGeometry(0.12, 24, 24)), glowingCoreMat);
    sun.position.y = 0.62;
    root.add(sun);

    const orbitPivot1 = new THREE.Group();
    orbitPivot1.position.y = 0.62;
    orbitPivot1.rotation.z = 0.24;
    const ring1 = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.32, 0.01, 10, 48)),
      brassMat
    );
    ring1.rotation.x = Math.PI / 2;
    const planet1 = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 16, 16)), silverMetalMat);
    planet1.position.x = 0.32;
    orbitPivot1.add(ring1, planet1);
    root.add(orbitPivot1);

    const orbitPivot2 = new THREE.Group();
    orbitPivot2.position.y = 0.62;
    orbitPivot2.rotation.z = -0.36;
    orbitPivot2.rotation.x = 0.25;
    const ring2 = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.46, 0.011, 10, 56)),
      silverMetalMat
    );
    ring2.rotation.x = Math.PI / 2;
    const planet2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 16, 16)), secondaryGlowMat);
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
    const coralGeo = track(new THREE.TorusKnotGeometry(0.24, 0.048, 110, 18, 3, 5));
    const coralMat = track(
      new THREE.MeshStandardMaterial({
        color: secondaryNum,
        emissive: accentNum,
        emissiveIntensity: 0.48,
        roughness: 0.32,
        metalness: 0.35,
      })
    );
    const coralMesh = new THREE.Mesh(coralGeo, coralMat);
    coralMesh.position.y = 0.58;
    coralMesh.castShadow = true;
    root.add(coralMesh);

    const outerCageGeo = track(new THREE.IcosahedronGeometry(0.44, 1));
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

  // Default: 'vesica-totem'
  const basePlate = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.22, 0.28, 0.06, 24)),
    darkMetalMat
  );
  basePlate.position.y = 0.03;
  root.add(basePlate);

  const ringA = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.018, 14, 52)),
    silverMetalMat
  );
  ringA.position.set(-0.1, 0.58, 0);
  ringA.castShadow = true;

  const ringB = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.018, 14, 52)),
    silverMetalMat
  );
  ringB.position.set(0.1, 0.58, 0);
  ringB.castShadow = true;

  const ringC = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.46, 0.012, 12, 60)),
    secondaryGlowMat
  );
  ringC.position.y = 0.58;
  ringC.rotation.x = Math.PI * 0.35;

  const crystal = new THREE.Mesh(
    track(new THREE.OctahedronGeometry(0.14, 0)),
    glowingCoreMat
  );
  crystal.position.y = 0.58;
  crystal.castShadow = true;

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
    track(new THREE.CircleGeometry(1.15, 28)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: lightMode ? 0.24 : 0.72,
        depthWrite: false,
      })
    )
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.004;
  group.add(shadowMesh);

  // 2. Pedestal Column
  const plinthColor = lightMode
    ? 0xffffff
    : hexToNumber(mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.4));
  const plinthMat = track(
    new THREE.MeshStandardMaterial({
      color: plinthColor,
      roughness: lightMode ? 0.88 : 0.44,
      metalness: lightMode ? 0.02 : 0.35,
      envMapIntensity: lightMode ? 0.2 : 0.8,
    })
  );
  const plinthMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(pedestalW, pedestalH, pedestalW)),
    plinthMat
  );
  plinthMesh.position.y = pedestalH / 2;
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  group.add(plinthMesh);

  // Metallic / Matte Top Trim Collar
  const collarMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xe6e4de : hexToNumber(secondaryColor),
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
          roughness: lightMode ? 0.84 : 0.55,
          metalness: lightMode ? 0.02 : 0.14,
        })
      ),
      collarMat,
    ]
  );
  placardMesh.position.set(0, 0.66, pedestalW / 2 + 0.01);
  group.add(placardMesh);

  // 4. Optional Glass Museum Vitrine
  if (artwork.hasVitrine) {
    const vitrineH = 1.18;
    const vitrineW = pedestalW - 0.06;
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xdff2ff,
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.18,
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

  // 5. Sculpture Subject (Uploaded GLB/GLTF OR Procedural 3D Sculpture)
  const stageRoot = new THREE.Group();
  stageRoot.position.y = pedestalH + 0.035;
  group.add(stageRoot);

  let animateFn: (dt: number, elapsed: number) => void = (_dt, elapsed) => {
    stageRoot.rotation.y = elapsed * 0.28;
  };

  if (artwork.modelUrl) {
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
            mesh.castShadow = true;
            mesh.receiveShadow = true;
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

  // 6. Overhead Spotlight + Volumetric Cone (disabled beam cone in daylight white galleries)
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
    track(new THREE.CylinderGeometry(0.1, 0.85, beamHeight, 24, 1, true)),
    beamMaterial
  );
  beamMesh.position.y = pedestalH + 0.25 + beamHeight / 2;
  group.add(beamMesh);

  const baseLightIntensity = (lightMode ? 12 : 22) * intensityScale;
  const spotLight = new THREE.SpotLight(
    lightMode ? 0xfffaf0 : 0xebf2ff,
    baseLightIntensity,
    ceilingHeight + 2,
    Math.PI / 5.5,
    0.6,
    1.3
  );
  spotLight.position.set(0, ceilingHeight - 0.15, 0);
  spotLight.target.position.set(0, pedestalH + 0.55, 0);
  group.add(spotLight);
  group.add(spotLight.target);

  // 7. Raycast Proxy Cylinder for Hover & Click Inspection
  const hitMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.72, 0.72, 2.35, 16)),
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
    spotLight,
    baseBeamOpacity,
    baseLightIntensity,
    update: (dt, elapsed) => {
      animateFn(dt, elapsed);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
