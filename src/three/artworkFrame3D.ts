import * as THREE from 'three';
import { Artwork, RoomAesthetic } from '../types/museum';
import { createArtworkPlacardTexture } from './galleryMaterials';
import { drawProceduralVideoFrame } from './proceduralMedia';
import { hexToNumber, isLightAesthetic } from '../utils/theme';

export interface FramedCollage3DHandle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  wallWashMaterial: THREE.MeshBasicMaterial;
  beamMaterial: THREE.MeshBasicMaterial;
  baseWashOpacity: number;
  baseBeamOpacity: number;
  update?: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface BuildFrameOptions {
  artwork: Artwork;
  aesthetic: RoomAesthetic;
  maxAnisotropy: number;
  charredWoodTex: THREE.CanvasTexture;
  wallWashTex: THREE.CanvasTexture;
  beamConeTex: THREE.CanvasTexture;
  isPartition?: boolean;
  onTextureLoaded: () => void;
}

export function getArtworkDisplayScale(artwork: Artwork): number {
  const raw = artwork.displayScale;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.min(Math.max(raw, 0.5), 1.8);
}

function getArtworkPhysicalSize(artwork: Artwork): { w: number; h: number; scale: number } {
  const scale = getArtworkDisplayScale(artwork);
  let base = { w: 1.4, h: 1.86 };
  if (artwork.id === 'art-woven-vesica') {
    base = { w: 1.32, h: 2.34 };
  } else if (artwork.kind === 'video') {
    base = { w: 2.32, h: 1.32 };
  } else if (artwork.aspectRatio === 'landscape') {
    base = { w: 1.94, h: 1.46 };
  } else if (artwork.aspectRatio === 'square') {
    base = { w: 1.58, h: 1.58 };
  }
  return {
    w: Number((base.w * scale).toFixed(3)),
    h: Number((base.h * scale).toFixed(3)),
    scale,
  };
}

/**
 * Builds a composite multi-part 3D framed collage OR live video gallery monitor:
 * - Outer 4-bar mitered frame molding
 * - Recessed wall cleat + optional backlit floating halo
 * - Museum mat board
 * - High-res print OR live VideoTexture / procedural generative CanvasTexture
 * - Physical wall placard + ceiling/partition fixture + volumetric beam + SpotLight
 */
export function buildFramedCollage3D({
  artwork,
  aesthetic,
  maxAnisotropy,
  charredWoodTex,
  wallWashTex,
  beamConeTex,
  isPartition = false,
  onTextureLoaded,
}: BuildFrameOptions): FramedCollage3DHandle {
  const disposables: { dispose: () => void }[] = [];
  const cleanupCallbacks: (() => void)[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = `artwork-${artwork.id}`;

  const { w: artW, h: artH, scale } = getArtworkPhysicalSize(artwork);
  const trimScale = 0.72 + scale * 0.28;

  const isVideo = artwork.kind === 'video';
  const matBorder = isVideo || artwork.matStyle === 'none' ? 0 : 0.16 * trimScale;
  const innerW = artW + matBorder * 2;
  const innerH = artH + matBorder * 2;

  const isFloating = artwork.frameStyle === 'backlit-floating';
  const barThickness = (isVideo ? 0.055 : isFloating ? 0.026 : 0.072) * trimScale;
  const barDepth = (isVideo ? 0.095 : isFloating ? 0.055 : 0.085) * Math.min(1.2, trimScale);
  const outerW = innerW + barThickness * 2;
  const outerH = innerH + barThickness * 2;

  const lightMode = isLightAesthetic(aesthetic);
  const accentHexNum = hexToNumber(aesthetic.accentColor);
  const secondaryHexNum = hexToNumber(aesthetic.secondaryAccentColor);

  // 1. Recessed back cleat
  const cleatGeo = track(new THREE.BoxGeometry(outerW * 0.86, outerH * 0.86, 0.045));
  const cleatMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xcbc8bf : 0x04050a,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const cleatMesh = new THREE.Mesh(cleatGeo, cleatMat);
  cleatMesh.position.z = 0.022;
  group.add(cleatMesh);

  // 2. Backlit Halo (subtle in dark nocturnal rooms; disabled in daylight white galleries)
  if (!lightMode && (isFloating || isVideo)) {
    const haloGeo = track(new THREE.PlaneGeometry(outerW + 0.45, outerH + 0.45));
    const haloMat = track(
      new THREE.MeshBasicMaterial({
        map: wallWashTex,
        color: accentHexNum,
        transparent: true,
        opacity: isVideo ? 0.46 : 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = 0.012;
    group.add(haloMesh);
  }

  // 3. Frame Material
  let frameMat: THREE.MeshStandardMaterial;
  if (isVideo) {
    frameMat = track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0x202226 : 0x0b0d14,
        roughness: 0.36,
        metalness: 0.62,
      })
    );
  } else if (artwork.frameStyle === 'antique-brass') {
    frameMat = track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0x9aa4b4 : 0xaab7cb,
        metalness: 0.82,
        roughness: 0.28,
      })
    );
  } else if (artwork.frameStyle === 'shou-sugi-ban') {
    frameMat = track(
      new THREE.MeshStandardMaterial({
        map: charredWoodTex,
        color: lightMode ? 0x3b3833 : 0x262d3f,
        roughness: 0.76,
        metalness: 0.08,
      })
    );
  } else if (artwork.frameStyle === 'matte-obsidian') {
    frameMat = track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0x1b1c20 : 0x090c18,
        roughness: 0.52,
        metalness: 0.32,
      })
    );
  } else {
    frameMat = track(
      new THREE.MeshStandardMaterial({
        color: lightMode ? 0x2c2e34 : 0x10183a,
        roughness: 0.38,
        metalness: 0.55,
      })
    );
  }

  // 4. Composite 4-Bar Outer Frame Assembly
  const topBarGeo = track(new THREE.BoxGeometry(outerW, barThickness, barDepth));
  const sideBarGeo = track(new THREE.BoxGeometry(barThickness, innerH, barDepth));

  const topBar = new THREE.Mesh(topBarGeo, frameMat);
  topBar.position.set(0, innerH / 2 + barThickness / 2, 0.045 + barDepth / 2);

  const bottomBar = new THREE.Mesh(topBarGeo, frameMat);
  bottomBar.position.set(0, -innerH / 2 - barThickness / 2, 0.045 + barDepth / 2);

  const leftBar = new THREE.Mesh(sideBarGeo, frameMat);
  leftBar.position.set(-innerW / 2 - barThickness / 2, 0, 0.045 + barDepth / 2);

  const rightBar = new THREE.Mesh(sideBarGeo, frameMat);
  rightBar.position.set(innerW / 2 + barThickness / 2, 0, 0.045 + barDepth / 2);

  group.add(topBar, bottomBar, leftBar, rightBar);

  // 5. Museum Mat Board
  if (!isVideo && artwork.matStyle !== 'none') {
    const matColor = artwork.matStyle === 'cream' ? 0xe5e3dc : 0x14161f;
    const matGeo = track(new THREE.BoxGeometry(innerW, innerH, 0.025));
    const matMat = track(
      new THREE.MeshStandardMaterial({
        color: matColor,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    const matMesh = new THREE.Mesh(matGeo, matMat);
    matMesh.position.z = 0.062;
    group.add(matMesh);
  }

  // 6. Collage Print OR Live Video Monitor Mesh
  const artGeo = track(new THREE.PlaneGeometry(artW, artH));
  let updateCallback: ((dt: number, elapsed: number) => void) | undefined;

  if (isVideo) {
    let screenMat: THREE.MeshBasicMaterial;

    if (artwork.videoUrl) {
      const videoEl = document.createElement('video');
      videoEl.src = artwork.videoUrl;
      videoEl.loop = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.crossOrigin = 'anonymous';
      void videoEl.play().catch(() => {
        // Browser may defer autoplay until user interaction
      });

      const videoTex = track(new THREE.VideoTexture(videoEl));
      videoTex.colorSpace = THREE.SRGBColorSpace;
      videoTex.minFilter = THREE.LinearFilter;
      videoTex.magFilter = THREE.LinearFilter;

      screenMat = track(
        new THREE.MeshBasicMaterial({
          map: videoTex,
          color: 0xffffff,
        })
      );

      cleanupCallbacks.push(() => {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      });
    } else {
      // Live procedural generative video canvas loop
      const vidCanvas = document.createElement('canvas');
      vidCanvas.width = 512;
      vidCanvas.height = 288;
      const vidCtx = vidCanvas.getContext('2d')!;
      const preset = artwork.videoPreset ?? 'cobalt-pulse';
      drawProceduralVideoFrame(
        vidCtx,
        vidCanvas.width,
        vidCanvas.height,
        preset,
        0,
        aesthetic.accentColor,
        aesthetic.secondaryAccentColor
      );
      const canvasTex = track(new THREE.CanvasTexture(vidCanvas));
      canvasTex.colorSpace = THREE.SRGBColorSpace;
      canvasTex.minFilter = THREE.LinearFilter;
      canvasTex.magFilter = THREE.LinearFilter;

      screenMat = track(
        new THREE.MeshBasicMaterial({
          map: canvasTex,
          color: 0xffffff,
        })
      );

      let frameAccum = 0;
      updateCallback = (dt: number, elapsed: number) => {
        frameAccum += dt;
        if (frameAccum < 0.032) return; // ~30fps crisp texture refresh
        frameAccum = 0;
        drawProceduralVideoFrame(
          vidCtx,
          vidCanvas.width,
          vidCanvas.height,
          preset,
          elapsed,
          aesthetic.accentColor,
          aesthetic.secondaryAccentColor
        );
        canvasTex.needsUpdate = true;
      };
    }

    const screenMesh = new THREE.Mesh(artGeo, screenMat);
    screenMesh.position.z = 0.072;
    group.add(screenMesh);

    // Subtle glowing status strip under gallery monitor bezel
    const ledGeo = track(new THREE.BoxGeometry(0.14, 0.012, 0.012));
    const ledMat = track(new THREE.MeshBasicMaterial({ color: secondaryHexNum }));
    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.position.set(0, -innerH / 2 - barThickness * 0.5, 0.045 + barDepth + 0.004);
    group.add(ledMesh);
  } else {
    const artMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.02,
      })
    );

    const loader = new THREE.TextureLoader();
    loader.load(
      artwork.imageUrl,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAnisotropy;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        track(tex);
        artMat.map = tex;
        artMat.needsUpdate = true;
        onTextureLoaded();
      },
      undefined,
      () => {
        artMat.color.setHex(accentHexNum);
        artMat.needsUpdate = true;
      }
    );

    const artMesh = new THREE.Mesh(artGeo, artMat);
    artMesh.position.z = artwork.matStyle !== 'none' ? 0.078 : 0.065;
    group.add(artMesh);
  }

  // 7. Physical Wall Placard Mounted Lower-Right
  const placardW = 0.56;
  const placardH = 0.315;
  const placardGeo = track(new THREE.BoxGeometry(placardW, placardH, 0.018));
  const placardTex = track(
    createArtworkPlacardTexture(artwork, maxAnisotropy, aesthetic)
  );
  const placardFrontMat = track(
    new THREE.MeshStandardMaterial({
      map: placardTex,
      roughness: lightMode ? 0.88 : 0.55,
      metalness: lightMode ? 0.02 : 0.12,
    })
  );
  const placardEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0xcac6bc : 0x0c101d,
      roughness: lightMode ? 0.8 : 0.38,
      metalness: lightMode ? 0.05 : 0.65,
    })
  );
  const placardMesh = new THREE.Mesh(placardGeo, [
    placardEdgeMat,
    placardEdgeMat,
    placardEdgeMat,
    placardEdgeMat,
    placardFrontMat,
    placardEdgeMat,
  ]);
  placardMesh.position.set(
    outerW / 2 + 0.16 + placardW / 2,
    -outerH / 2 + placardH / 2 + 0.06,
    0.012
  );
  group.add(placardMesh);

  // 8. Wall Spotlight Wash Decal (disabled in daylight white galleries so white walls remain crisp)
  const intensityScale = Math.min(Math.max(artwork.spotlightIntensity ?? 1, 0.3), 1.5);
  const baseWashOpacity = lightMode ? 0 : 0.48 * intensityScale;
  const washW = outerW + (isPartition ? 1.15 : 1.9);
  const washH = outerH + (isPartition ? 1.25 : 2.45);
  const washGeo = track(new THREE.PlaneGeometry(washW, washH));
  const wallWashMaterial = track(
    new THREE.MeshBasicMaterial({
      map: wallWashTex,
      transparent: true,
      opacity: baseWashOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      visible: !lightMode,
    })
  );
  const washMesh = new THREE.Mesh(washGeo, wallWashMaterial);
  washMesh.position.set(0, isPartition ? 0.18 : 0.42, 0.004);
  group.add(washMesh);

  // 9. Ceiling Track Spotlight Fixture (or Partition-Mounted Arm) + Volumetric Beam Cone
  const fixtureGroup = new THREE.Group();
  const fixtureMat = track(
    new THREE.MeshStandardMaterial({
      color: lightMode ? 0x2c2e33 : 0x090b12,
      roughness: lightMode ? 0.55 : 0.34,
      metalness: lightMode ? 0.25 : 0.82,
    })
  );

  if (isPartition) {
    const mountY = Math.max(outerH / 2 + 0.38, 1.72);
    fixtureGroup.position.set(0, mountY, 0.68);
    const armGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.7, 8));
    const armMesh = new THREE.Mesh(armGeo, fixtureMat);
    armMesh.rotation.x = Math.PI / 2;
    armMesh.position.set(0, 0.04, -0.35);
    fixtureGroup.add(armMesh);
  } else {
    fixtureGroup.position.set(0, 4.05, 1.65);
    const fixtureStemGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 10));
    const stemMesh = new THREE.Mesh(fixtureStemGeo, fixtureMat);
    stemMesh.position.y = 0.12;
    fixtureGroup.add(stemMesh);
  }

  const canGeo = track(new THREE.CylinderGeometry(0.055, 0.072, 0.24, 12));
  const canMesh = new THREE.Mesh(canGeo, fixtureMat);
  canMesh.rotation.x = Math.PI * 0.22;
  fixtureGroup.add(canMesh);

  const lensGeo = track(new THREE.CircleGeometry(0.064, 12));
  const lensMat = track(
    new THREE.MeshBasicMaterial({ color: lightMode ? 0xf6efe0 : 0xe6efff })
  );
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.position.set(0, -0.09, -0.08);
  lensMesh.rotation.x = Math.PI / 2 + Math.PI * 0.22;
  fixtureGroup.add(lensMesh);

  group.add(fixtureGroup);

  const baseBeamOpacity = lightMode ? 0 : (isPartition ? 0.075 : 0.09) * intensityScale;
  const beamY = isPartition ? Math.max(outerH / 2 + 0.38, 1.72) : 4.05;
  const beamZ = isPartition ? 0.68 : 1.65;
  const beamLength = Math.hypot(beamY, beamZ);
  const beamGeo = track(
    new THREE.CylinderGeometry(0.08, outerW * 0.62, beamLength, 16, 1, true)
  );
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
  const beamMesh = new THREE.Mesh(beamGeo, beamMaterial);
  beamMesh.position.set(0, beamY / 2, beamZ / 2);
  beamMesh.rotation.x = Math.atan2(beamZ, beamY);
  group.add(beamMesh);

  // 10. Dedicated Raycast Proxy Plane
  const hitGeo = track(new THREE.PlaneGeometry(outerW + 0.2, outerH + 0.2));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.z = 0.12;
  hitMesh.layers.set(1);
  hitMesh.userData.artworkId = artwork.id;
  group.add(hitMesh);

  return {
    group,
    hitMesh,
    wallWashMaterial,
    beamMaterial,
    baseWashOpacity,
    baseBeamOpacity,
    update: updateCallback,
    dispose: () => {
      cleanupCallbacks.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
