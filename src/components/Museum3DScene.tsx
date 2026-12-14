import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  X,
  Plus,
  Minus,
  Pencil,
  ArrowLeft,
  ArrowRight,
  Palette,
  Lock,
  BookOpen,
  List,
  Sparkles,
} from 'lucide-react';
import {
  ArtistRoom,
  Artwork,
  PartitionLayoutStyle,
  WallDirection,
  WingId,
  WingInfo,
} from '../types/museum';
import { GALLERY_WINGS, PARTITION_WINGS } from '../data/defaultExhibition';
import {
  createPlasterTextures,
  createSlateFloorTextures,
  createCeilingTextures,
  createCharredWoodTexture,
  createWallSpotlightWashTexture,
  createLightBeamConeTexture,
  createContactShadowTexture,
  createWingSignTexture,
  loadCachedSurfaceImage,
  createSurfaceImageTexture,
} from '../three/galleryMaterials';
import {
  buildFramedCollage3D,
  FramedCollage3DHandle,
  getArtworkDisplayScale,
} from '../three/artworkFrame3D';
import { buildPedestalSculpture3D, PedestalSculpture3DHandle } from '../three/sculpture3D';
import { buildCeilingRig3D, CeilingRigBuildResult } from '../three/ceilingChandeliers';
import { buildGallerySeating3D } from '../three/gallerySeating';
import {
  deriveRoomThemePalette,
  hexToNumber,
  isLightAesthetic,
  mixHex,
} from '../utils/theme';

interface Museum3DSceneProps {
  activeRoom: ArtistRoom;
  rooms: ArtistRoom[];
  artworks: Artwork[];
  selectedArtist: string | null;
  onClearArtistFilter: () => void;
  onSelectRoom: (roomId: string) => void;
  onInspectArtwork: (artwork: Artwork) => void;
  curatorMode: boolean;
  canEditActiveRoom: boolean;
  onEditArtwork: (artwork: Artwork) => void;
  onMoveArtwork: (id: string, direction: 'prev' | 'next') => void;
  onResizeArtwork?: (id: string, delta: number) => void;
  onOpenAddArtwork: (defaultWing?: WingId) => void;
  onOpenRoomDecor: () => void;
  isModalOpen: boolean;
}

interface PlacedArtifact360 {
  artwork: Artwork;
  wing: WingInfo;
  placement: 'wall' | 'pedestal';
  localX: number;
  worldX: number;
  worldZ: number;
  viewCamX: number;
  viewCamZ: number;
  viewYaw: number;
}

interface WallPlacementGroup {
  wing: WingInfo;
  wallRotY: number;
  wallSpan: number;
  items: PlacedArtifact360[];
}

interface PartitionWallSpec {
  id: string;
  wing: WingInfo;
  cx: number;
  cz: number;
  width: number;
  height: number;
  depth: number;
  rotY: number;
}

interface PartitionPlacementGroup {
  spec: PartitionWallSpec;
  items: PlacedArtifact360[];
}

function buildPartitionSpecs(layout: PartitionLayoutStyle = 'none'): PartitionWallSpec[] {
  const northWing = PARTITION_WINGS[0];
  const southWing = PARTITION_WINGS[1];

  switch (layout) {
    case 'twin-monoliths':
      return [
        {
          id: 'part-twin-north',
          wing: northWing,
          cx: -5.8,
          cz: -5.1,
          width: 6.8,
          height: 4.45,
          depth: 0.42,
          rotY: 0,
        },
        {
          id: 'part-twin-south',
          wing: southWing,
          cx: 5.8,
          cz: 5.1,
          width: 6.8,
          height: 4.45,
          depth: 0.42,
          rotY: Math.PI,
        },
      ];
    case 'staggered-baffles':
      return [
        {
          id: 'part-stag-nw',
          wing: northWing,
          cx: -8.2,
          cz: -5.1,
          width: 6.2,
          height: 4.45,
          depth: 0.42,
          rotY: 0,
        },
        {
          id: 'part-stag-ne',
          wing: northWing,
          cx: 8.2,
          cz: -5.1,
          width: 6.2,
          height: 4.45,
          depth: 0.42,
          rotY: 0,
        },
        {
          id: 'part-stag-south',
          wing: southWing,
          cx: 0,
          cz: 5.1,
          width: 7.4,
          height: 4.45,
          depth: 0.42,
          rotY: Math.PI,
        },
      ];
    case 'central-cross':
      return [
        {
          id: 'part-cross-nw',
          wing: northWing,
          cx: -7.8,
          cz: -5.1,
          width: 5.8,
          height: 4.45,
          depth: 0.42,
          rotY: 0,
        },
        {
          id: 'part-cross-ne',
          wing: northWing,
          cx: 7.8,
          cz: -5.1,
          width: 5.8,
          height: 4.45,
          depth: 0.42,
          rotY: 0,
        },
        {
          id: 'part-cross-sw',
          wing: southWing,
          cx: -7.8,
          cz: 5.1,
          width: 5.8,
          height: 4.45,
          depth: 0.42,
          rotY: Math.PI,
        },
        {
          id: 'part-cross-se',
          wing: southWing,
          cx: 7.8,
          cz: 5.1,
          width: 5.8,
          height: 4.45,
          depth: 0.42,
          rotY: Math.PI,
        },
      ];
    case 'none':
    default:
      return [];
  }
}

function resolvePartitionCollisions(
  x: number,
  z: number,
  partitions: PartitionWallSpec[],
  limitX: number,
  limitZ: number
): { x: number; z: number } {
  let nx = THREE.MathUtils.clamp(x, -limitX, limitX);
  let nz = THREE.MathUtils.clamp(z, -limitZ, limitZ);
  const padX = 0.85;
  const padZ = 0.85;

  for (const p of partitions) {
    const halfW = p.width / 2 + padX;
    const halfD = p.depth / 2 + padZ;
    const dx = nx - p.cx;
    const dz = nz - p.cz;
    if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
      const overlapX = halfW - Math.abs(dx);
      const overlapZ = halfD - Math.abs(dz);
      if (overlapX < overlapZ) {
        nx = p.cx + (dx >= 0 ? halfW : -halfW);
      } else {
        nz = p.cz + (dz >= 0 ? halfD : -halfD);
      }
    }
  }

  return {
    x: THREE.MathUtils.clamp(nx, -limitX, limitX),
    z: THREE.MathUtils.clamp(nz, -limitZ, limitZ),
  };
}

const _lookTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function shortestAngleTarget(current: number, target: number): number {
  const twoPi = Math.PI * 2;
  const delta = ((((target - current + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  return current + delta;
}

function getRectWallTransform(
  wall: WallDirection,
  halfX: number,
  halfZ: number
): {
  posX: number;
  posZ: number;
  rotY: number;
  wallSpan: number;
  inwardX: number;
  inwardZ: number;
  rightX: number;
  rightZ: number;
  lookYaw: number;
} {
  switch (wall) {
    case 'North':
    case 'Partition North':
      return {
        posX: 0,
        posZ: -halfZ,
        rotY: 0,
        wallSpan: halfX * 2,
        inwardX: 0,
        inwardZ: 1,
        rightX: 1,
        rightZ: 0,
        lookYaw: 0,
      };
    case 'East':
      return {
        posX: halfX,
        posZ: 0,
        rotY: -Math.PI / 2,
        wallSpan: halfZ * 2,
        inwardX: -1,
        inwardZ: 0,
        rightX: 0,
        rightZ: 1,
        lookYaw: -Math.PI / 2,
      };
    case 'South':
    case 'Partition South':
    default:
      return {
        posX: 0,
        posZ: halfZ,
        rotY: Math.PI,
        wallSpan: halfX * 2,
        inwardX: 0,
        inwardZ: -1,
        rightX: -1,
        rightZ: 0,
        lookYaw: Math.PI,
      };
    case 'West':
      return {
        posX: -halfX,
        posZ: 0,
        rotY: Math.PI / 2,
        wallSpan: halfZ * 2,
        inwardX: 1,
        inwardZ: 0,
        rightX: 0,
        rightZ: -1,
        lookYaw: Math.PI / 2,
      };
  }
}

export const Museum3DScene: React.FC<Museum3DSceneProps> = ({
  activeRoom,
  rooms,
  artworks,
  selectedArtist,
  onClearArtistFilter,
  onSelectRoom,
  onInspectArtwork,
  curatorMode,
  canEditActiveRoom,
  onEditArtwork,
  onMoveArtwork,
  onResizeArtwork,
  onOpenAddArtwork,
  onOpenRoomDecor,
  isModalOpen,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  const [hoveredArtworkId, setHoveredArtworkId] = useState<string | null>(null);
  const [activeWing, setActiveWing] = useState<WingId>('ultramarine-sanctum');
  const [centerViewMode, setCenterViewMode] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [lightingMode, setLightingMode] = useState<'candle' | 'gallery' | 'bright'>('gallery');
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia?.('(pointer: coarse)').matches)
  );

  const lightingFactorRef = useRef(1);
  lightingFactorRef.current =
    lightingMode === 'candle' ? 0.52 : lightingMode === 'bright' ? 1.48 : 1.0;

  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  const roomArtworks = useMemo(() => {
    if (selectedArtist) {
      return artworks.filter((a) => a.artist === selectedArtist);
    }
    return artworks.filter((a) => a.roomId === activeRoom.id);
  }, [artworks, activeRoom.id, selectedArtist]);

  // Compute unobstructed, wide gallery geometry + perimeter walls + optional open-floor partitions + central-axis pedestals
  const {
    wallGroups,
    partitionGroups,
    partitionSpecs,
    pedestalItems,
    allPlaced,
    halfX,
    halfZ,
  } = useMemo(() => {
    const partitionLayout: PartitionLayoutStyle = selectedArtist
      ? 'none'
      : activeRoom.aesthetic.partitionLayout ?? 'none';
    const basePartitions = buildPartitionSpecs(partitionLayout);
    const hasPartitions = basePartitions.length > 0;

    const wallWorks = roomArtworks.filter(
      (a) => a.kind === 'collage' || a.kind === 'video'
    );
    const pedestalWorks = roomArtworks.filter(
      (a) =>
        a.kind === 'sculpture-3d' ||
        a.kind === 'installation' ||
        a.kind === 'book'
    );

    const byWing = new Map<WingId, Artwork[]>();
    GALLERY_WINGS.forEach((w) => byWing.set(w.id, []));
    const byPartitionWing = new Map<WingId, Artwork[]>();
    PARTITION_WINGS.forEach((w) => byPartitionWing.set(w.id, []));

    if (selectedArtist) {
      wallWorks.forEach((art, idx) => {
        const targetWing = GALLERY_WINGS[idx % GALLERY_WINGS.length].id;
        byWing.get(targetWing)!.push(art);
      });
    } else {
      wallWorks.forEach((art) => {
        if (byPartitionWing.has(art.wing)) {
          if (hasPartitions) {
            byPartitionWing.get(art.wing)!.push(art);
          } else {
            const fallbackWing: WingId =
              art.wing === 'center-partition-b' ? 'nocturne-cuts' : 'ultramarine-sanctum';
            byWing.get(fallbackWing)!.push(art);
          }
        } else {
          const targetWing = byWing.has(art.wing) ? art.wing : 'ultramarine-sanctum';
          byWing.get(targetWing)!.push(art);
        }
      });
    }

    const getWingScaleSum = (list: Artwork[]) =>
      list.reduce((sum, item) => sum + Math.max(0.85, getArtworkDisplayScale(item)), 0);

    const northWeight = Math.max(2, getWingScaleSum(byWing.get('ultramarine-sanctum') ?? []));
    const southWeight = Math.max(2, getWingScaleSum(byWing.get('nocturne-cuts') ?? []));
    const eastWeight = Math.max(1, getWingScaleSum(byWing.get('obsidian-hall') ?? []));
    const westWeight = Math.max(1, getWingScaleSum(byWing.get('midnight-analog') ?? []));

    const maxLongWallWeight = Math.max(northWeight, southWeight);
    const maxShortWallWeight = Math.max(eastWeight, westWeight);

    // Wide, long museum hall (min 38m long x 22m wide; >= 24.4m wide when open-floor partitions active)
    const computedHalfX = Math.max(
      19.0,
      maxLongWallWeight * 3.0 + 8.5,
      pedestalWorks.length * 4.2 + 9.0
    );
    const computedHalfZ = Math.max(
      hasPartitions ? 12.2 : 11.0,
      maxShortWallWeight * 2.75 + 6.0
    );

    const groups: WallPlacementGroup[] = [];
    const flatPlaced: PlacedArtifact360[] = [];

    GALLERY_WINGS.forEach((wing) => {
      const works = byWing.get(wing.id) ?? [];
      const wt = getRectWallTransform(wing.wall, computedHalfX, computedHalfZ);
      const items: PlacedArtifact360[] = [];

      const halfSpan = wt.wallSpan / 2;
      // Reserve ample clearance from left signage bay & right corner walls
      const artStart = -halfSpan + 5.6;
      const artEnd = halfSpan - 3.2;

      works.forEach((artwork, i) => {
        const scale = getArtworkDisplayScale(artwork);
        let localX = 0.8;
        if (works.length === 1) {
          localX = 0.8;
        } else if (works.length === 2) {
          localX =
            i === 0
              ? -Math.min(4.8, halfSpan * 0.28)
              : Math.min(5.2, halfSpan * 0.32);
        } else {
          const t = i / Math.max(works.length - 1, 1);
          localX = artStart + t * (artEnd - artStart);
        }

        const worldX = wt.posX + wt.rightX * localX;
        const worldZ = wt.posZ + wt.rightZ * localX;
        const viewDist = Math.min(5.4, 4.45 * Math.max(0.82, Math.min(scale, 1.38)));
        const viewCamX = worldX + wt.inwardX * viewDist;
        const viewCamZ = worldZ + wt.inwardZ * viewDist;

        const placed: PlacedArtifact360 = {
          artwork,
          wing,
          placement: 'wall',
          localX,
          worldX,
          worldZ,
          viewCamX,
          viewCamZ,
          viewYaw: wt.lookYaw,
        };
        items.push(placed);
        flatPlaced.push(placed);
      });

      groups.push({
        wing,
        wallRotY: wt.rotY,
        wallSpan: wt.wallSpan,
        items,
      });
    });

    // Distribute artworks assigned to freestanding interior partitions
    const partBuckets = new Map<string, Artwork[]>();
    basePartitions.forEach((spec) => partBuckets.set(spec.id, []));

    PARTITION_WINGS.forEach((pWing) => {
      const pWorks = byPartitionWing.get(pWing.id) ?? [];
      const matchingSpecs = basePartitions.filter((s) => s.wing.id === pWing.id);
      if (matchingSpecs.length === 0) return;
      pWorks.forEach((art, idx) => {
        const chosen = matchingSpecs[idx % matchingSpecs.length];
        partBuckets.get(chosen.id)!.push(art);
      });
    });

    const pGroups: PartitionPlacementGroup[] = [];
    const finalPartitions: PartitionWallSpec[] = basePartitions.map((spec) => {
      const works = partBuckets.get(spec.id) ?? [];
      const neededWidth =
        works.length <= 1
          ? spec.width
          : Math.min(8.2, Math.max(spec.width, works.length * 2.85 + 1.4));
      const finalSpec: PartitionWallSpec = { ...spec, width: neededWidth };

      const rightX = finalSpec.rotY === 0 ? 1 : -1;
      const inwardZ = finalSpec.rotY === 0 ? 1 : -1;
      const lookYaw = finalSpec.rotY === 0 ? 0 : Math.PI;
      const usableHalf = Math.max(0.8, finalSpec.width / 2 - 1.35);

      const pItems: PlacedArtifact360[] = [];
      works.forEach((artwork, idx) => {
        const scale = getArtworkDisplayScale(artwork);
        let localX = 0;
        if (works.length > 1) {
          const t = idx / Math.max(works.length - 1, 1);
          localX = -usableHalf + t * (usableHalf * 2);
        }

        const worldX = finalSpec.cx + rightX * localX;
        const worldZ = finalSpec.cz + inwardZ * (finalSpec.depth / 2);
        const viewDist = Math.min(3.8, 3.15 * Math.max(0.84, Math.min(scale, 1.35)));
        const viewCamX = worldX;
        const viewCamZ = finalSpec.cz + inwardZ * viewDist;

        const placed: PlacedArtifact360 = {
          artwork,
          wing: finalSpec.wing,
          placement: 'wall',
          localX,
          worldX,
          worldZ,
          viewCamX,
          viewCamZ,
          viewYaw: lookYaw,
        };
        pItems.push(placed);
        flatPlaced.push(placed);
      });

      pGroups.push({ spec: finalSpec, items: pItems });
      return finalSpec;
    });

    // Place 3D Sculptures & Relics along the center axis (z = 0) so walkways & partitions stay unobstructed
    const pedPlaced: PlacedArtifact360[] = [];
    const pedSpan = Math.max(10, computedHalfX - 9.5);
    pedestalWorks.forEach((artwork, i) => {
      let px = 0;
      if (pedestalWorks.length === 1) {
        px = 0;
      } else if (pedestalWorks.length === 2) {
        px = i === 0 ? -5.8 : 5.8;
      } else {
        const t = i / Math.max(pedestalWorks.length - 1, 1);
        px = -pedSpan + t * (pedSpan * 2);
      }

      const pz = 0;
      const viewCamX = px;
      const viewCamZ = artwork.kind === 'book' ? 2.4 : 3.2;
      const viewYaw = 0;

      const placed: PlacedArtifact360 = {
        artwork,
        wing: GALLERY_WINGS[0],
        placement: 'pedestal',
        localX: px,
        worldX: px,
        worldZ: pz,
        viewCamX,
        viewCamZ,
        viewYaw,
      };
      pedPlaced.push(placed);
      flatPlaced.push(placed);
    });

    return {
      wallGroups: groups,
      partitionGroups: pGroups,
      partitionSpecs: finalPartitions,
      pedestalItems: pedPlaced,
      allPlaced: flatPlaced,
      halfX: computedHalfX,
      halfZ: computedHalfZ,
    };
  }, [roomArtworks, selectedArtist, activeRoom.aesthetic.partitionLayout]);

  const callbacksRef = useRef({
    onInspectArtwork,
    artworks,
    isModalOpen,
    wallGroups,
    partitionGroups,
    partitionSpecs,
    pedestalItems,
    allPlaced,
    halfX,
    halfZ,
    activeRoom,
  });
  callbacksRef.current = {
    onInspectArtwork,
    artworks,
    isModalOpen,
    wallGroups,
    partitionGroups,
    partitionSpecs,
    pedestalItems,
    allPlaced,
    halfX,
    halfZ,
    activeRoom,
  };

  // Start visitor in the wide unobstructed promenade facing the primary wall
  const cameraTargetRef = useRef({
    x: 0,
    y: 2.35,
    z: -1.8,
    yaw: 0,
    pitch: -0.02,
  });

  const sceneEngineRef = useRef<{
    rebuildExhibition: () => void;
  } | null>(null);
  const virtualKeysRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobileViewport = window.innerWidth < 768;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileViewport ? 1.5 : 1.75)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x02030d);
    scene.fog = new THREE.FogExp2(0x02030d, 0.009);

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 180);
    const camState = {
      x: cameraTargetRef.current.x,
      y: cameraTargetRef.current.y,
      z: cameraTargetRef.current.z,
      yaw: cameraTargetRef.current.yaw,
      pitch: cameraTargetRef.current.pitch,
    };
    camera.position.set(camState.x, camState.y, camState.z);

    // Lightweight 2-mesh cube environment map (~1ms startup vs RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envWallMat = new THREE.MeshBasicMaterial({
      color: 0xd8d5cd,
      side: THREE.BackSide,
    });
    const envBoxGeo = new THREE.BoxGeometry(8, 8, 8);
    const envBox = new THREE.Mesh(envBoxGeo, envWallMat);
    const envGlowGeo = new THREE.PlaneGeometry(4.5, 4.5);
    const envGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const envGlow = new THREE.Mesh(envGlowGeo, envGlowMat);
    envGlow.position.set(0, 3.8, 0);
    envGlow.rotation.x = Math.PI / 2;
    envScene.add(envBox, envGlow);
    const envTex = pmremGenerator.fromScene(envScene, 0.04).texture;
    scene.environment = envTex;
    envWallMat.dispose();
    envBoxGeo.dispose();
    envGlowMat.dispose();
    envGlowGeo.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x7c98ff, 0x050814, 0.8);
    scene.add(hemiLight);

    const maxAnisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      isMobileViewport ? 2 : 4
    );

    const staticDisposables: { dispose: () => void }[] = [envTex];
    const trackStatic = <T extends { dispose: () => void }>(item: T): T => {
      staticDisposables.push(item);
      return item;
    };

    const charredWoodTex = trackStatic(createCharredWoodTexture(maxAnisotropy));
    const contactShadowTex = trackStatic(createContactShadowTexture());

    const exhibitionGroup = new THREE.Group();
    scene.add(exhibitionGroup);

    let frameHandles: FramedCollage3DHandle[] = [];
    let pedestalHandles: PedestalSculpture3DHandle[] = [];
    let ceilingRigResults: CeilingRigBuildResult[] = [];
    let dynamicDisposables: { dispose: () => void }[] = [];
    let hitMeshes: THREE.Mesh[] = [];
    let motesPoints: THREE.Points | null = null;
    let disposed = false;
    let rebuildSeq = 0;

    const rebuildExhibition = () => {
      const mySeq = ++rebuildSeq;
      frameHandles.forEach((h) => h.dispose());
      frameHandles = [];
      pedestalHandles.forEach((h) => h.dispose());
      pedestalHandles = [];
      ceilingRigResults = [];
      dynamicDisposables.forEach((d) => d.dispose());
      dynamicDisposables = [];
      hitMeshes = [];
      motesPoints = null;

      while (exhibitionGroup.children.length > 0) {
        exhibitionGroup.remove(exhibitionGroup.children[0]);
      }

      const {
        wallGroups: groups,
        partitionGroups: pGroups,
        pedestalItems: peds,
        halfX: hX,
        halfZ: hZ,
        activeRoom: room,
      } = callbacksRef.current;

      const aesthetic = room.aesthetic;
      const customWallUrl = aesthetic.wallImageUrl?.trim() || '';
      const customFloorUrl = aesthetic.floorImageUrl?.trim() || '';
      const customCeilingUrl = aesthetic.ceilingImageUrl?.trim() || '';
      const hasAnyCustomSurface = Boolean(customWallUrl || customFloorUrl || customCeilingUrl);
      const lightMode = isLightAesthetic(aesthetic);
      const roomLenX = hX * 2;
      const roomLenZ = hZ * 2;
      const wallHeight = 6.8;

      renderer.toneMappingExposure = lightMode ? 0.94 : 1.1;

      const bgColor = lightMode
        ? hexToNumber(mixHex('#EAE7E0', aesthetic.wallColor, 0.72))
        : hexToNumber(mixHex('#010105', aesthetic.floorColor, 0.72));
      scene.background = new THREE.Color(bgColor);
      scene.fog = new THREE.FogExp2(
        bgColor,
        lightMode ? Math.min(aesthetic.fogDensity ?? 0.002, 0.004) : aesthetic.fogDensity ?? 0.009
      );

      const accentNum = hexToNumber(aesthetic.accentColor);
      const secondaryNum = hexToNumber(aesthetic.secondaryAccentColor);
      if (lightMode) {
        hemiLight.color.setHex(0xfaf8f3);
        hemiLight.groundColor.setHex(0xada89e);
        hemiLight.intensity = 0.68;
      } else {
        hemiLight.color.setHex(
          hasAnyCustomSurface
            ? hexToNumber(mixHex(aesthetic.accentColor, '#F4F1EA', 0.68))
            : accentNum
        );
        hemiLight.groundColor.setHex(customCeilingUrl ? 0xd8d3c8 : bgColor);
        hemiLight.intensity = hasAnyCustomSurface ? 1.05 : 0.85;
      }

      const trackDyn = <T extends { dispose: () => void }>(item: T): T => {
        dynamicDisposables.push(item);
        return item;
      };

      const plasterTex = createPlasterTextures(aesthetic, maxAnisotropy);
      trackDyn(plasterTex.map);
      trackDyn(plasterTex.roughnessMap);
      plasterTex.map.repeat.set(roomLenX / 5.5, 1.7);
      plasterTex.roughnessMap.repeat.set(roomLenX / 5.5, 1.7);

      const floorTex = createSlateFloorTextures(aesthetic, maxAnisotropy);
      trackDyn(floorTex.map);
      trackDyn(floorTex.roughnessMap);
      floorTex.map.repeat.set(roomLenX / 4.2, roomLenZ / 4.2);
      floorTex.roughnessMap.repeat.set(roomLenX / 4.2, roomLenZ / 4.2);

      const wallWashTex = trackDyn(
        createWallSpotlightWashTexture(
          aesthetic.accentColor,
          aesthetic.secondaryAccentColor
        )
      );
      const beamConeTex = trackDyn(
        createLightBeamConeTexture(
          aesthetic.accentColor,
          aesthetic.secondaryAccentColor
        )
      );

      // Single-sided FrontSide wall material — roughness 1.0 lets roughnessMap determine true matte response
      const wallMat = trackDyn(
        new THREE.MeshStandardMaterial({
          map: plasterTex.map,
          roughnessMap: plasterTex.roughnessMap,
          roughness: 1.0,
          metalness: aesthetic.wallPattern === 'baroque-boiserie' ? 0.08 : 0.0,
          envMapIntensity: lightMode ? 0.04 : 0.14,
          side: THREE.FrontSide,
        })
      );

      const longWallMat = customWallUrl ? trackDyn(wallMat.clone()) : wallMat;
      const shortWallMat = customWallUrl ? trackDyn(wallMat.clone()) : wallMat;

      if (customWallUrl) {
        loadCachedSurfaceImage(customWallUrl, (img) => {
          if (disposed || mySeq !== rebuildSeq) return;
          const fit = aesthetic.wallImageFit ?? 'cover';
          const longTex = trackDyn(
            createSurfaceImageTexture(img, roomLenX, wallHeight, fit, maxAnisotropy, 5.2)
          );
          longWallMat.map = longTex;
          longWallMat.roughnessMap = null;
          longWallMat.color.setHex(0xffffff);
          longWallMat.roughness = 0.92;
          longWallMat.metalness = 0.0;
          longWallMat.needsUpdate = true;

          const shortTex = trackDyn(
            createSurfaceImageTexture(img, roomLenZ, wallHeight, fit, maxAnisotropy, 5.2)
          );
          shortWallMat.map = shortTex;
          shortWallMat.roughnessMap = null;
          shortWallMat.color.setHex(0xffffff);
          shortWallMat.roughness = 0.92;
          shortWallMat.metalness = 0.0;
          shortWallMat.needsUpdate = true;
        });
      }

      const trimMat = trackDyn(
        new THREE.MeshStandardMaterial({
          color: lightMode
            ? hexToNumber(mixHex(aesthetic.wallColor, '#B8B3A7', 0.55))
            : hexToNumber(mixHex('#020308', aesthetic.wallColor, 0.4)),
          roughness: lightMode ? 0.88 : 0.45,
          metalness: lightMode ? 0.02 : 0.45,
          envMapIntensity: lightMode ? 0.06 : 0.25,
        })
      );

      const inlayMat = trackDyn(
        new THREE.MeshStandardMaterial({
          color: lightMode ? 0x52525b : secondaryNum,
          roughness: lightMode ? 0.65 : 0.35,
          metalness: lightMode ? 0.1 : 0.7,
        })
      );

      // Floor PBR calibrated so roughnessMap drives natural matte-to-satin response with zero plastic glare
      const floorPbr = (() => {
        switch (aesthetic.floorFinish) {
          case 'mirror-obsidian':
            return { roughness: 0.92, metalness: 0.06, envMapIntensity: 0.24 };
          case 'nero-marquina':
            return { roughness: 0.96, metalness: 0.02, envMapIntensity: 0.18 };
          case 'renaissance-checkered':
            return { roughness: 0.96, metalness: 0.02, envMapIntensity: 0.18 };
          case 'pale-gallery-oak':
          case 'versailles-parquet':
            return { roughness: 1.0, metalness: 0.0, envMapIntensity: 0.12 };
          case 'terrazzo-fleck':
            return { roughness: 1.0, metalness: 0.0, envMapIntensity: 0.14 };
          case 'matte-gallery-concrete':
          case 'gothic-flagstone':
          case 'brutalist-concrete':
          case 'vampire-crimson-carpet':
            return { roughness: 1.0, metalness: 0.0, envMapIntensity: 0.08 };
          case 'honed-slate':
          default:
            return { roughness: 1.0, metalness: 0.0, envMapIntensity: 0.14 };
        }
      })();

      // 1. Wide Architectural Gallery Floor (Matte / Zero Harsh Glare)
      const floorGeo = trackDyn(new THREE.PlaneGeometry(roomLenX, roomLenZ));
      const floorMat = trackDyn(
        new THREE.MeshStandardMaterial({
          map: floorTex.map,
          roughnessMap: floorTex.roughnessMap,
          roughness: floorPbr.roughness,
          metalness: floorPbr.metalness,
          envMapIntensity: lightMode ? 0.04 : floorPbr.envMapIntensity,
        })
      );
      if (customFloorUrl) {
        loadCachedSurfaceImage(customFloorUrl, (img) => {
          if (disposed || mySeq !== rebuildSeq) return;
          const tex = trackDyn(
            createSurfaceImageTexture(
              img,
              roomLenX,
              roomLenZ,
              aesthetic.floorImageFit ?? 'cover',
              maxAnisotropy,
              4.5
            )
          );
          floorMat.map = tex;
          floorMat.roughnessMap = null;
          floorMat.color.setHex(0xffffff);
          floorMat.roughness = 0.92;
          floorMat.metalness = 0.0;
          floorMat.envMapIntensity = lightMode ? 0.04 : 0.1;
          floorMat.needsUpdate = true;
        });
      }
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      exhibitionGroup.add(floorMesh);

      // 2. Vaulted Ceiling (Custom Color, Pattern, or Uploaded Image) + Suspended 3D Chandeliers / Rigs
      const ceilingTex = createCeilingTextures(aesthetic, maxAnisotropy);
      trackDyn(ceilingTex.map);
      trackDyn(ceilingTex.roughnessMap);
      ceilingTex.map.repeat.set(roomLenX / 6.0, roomLenZ / 6.0);
      ceilingTex.roughnessMap.repeat.set(roomLenX / 6.0, roomLenZ / 6.0);

      const ceilingMat = trackDyn(
        new THREE.MeshStandardMaterial({
          map: ceilingTex.map,
          roughnessMap: ceilingTex.roughnessMap,
          roughness: 1.0,
          metalness: aesthetic.ceilingPattern === 'baroque-stucco' ? 0.08 : 0.0,
          envMapIntensity: lightMode ? 0.04 : 0.14,
          side: THREE.FrontSide,
        })
      );
      if (customCeilingUrl) {
        loadCachedSurfaceImage(customCeilingUrl, (img) => {
          if (disposed || mySeq !== rebuildSeq) return;
          const tex = trackDyn(
            createSurfaceImageTexture(
              img,
              roomLenX,
              roomLenZ,
              aesthetic.ceilingImageFit ?? 'cover',
              maxAnisotropy,
              5.5
            )
          );
          ceilingMat.map = tex;
          ceilingMat.roughnessMap = null;
          ceilingMat.color.setHex(0xffffff);
          ceilingMat.emissiveMap = tex;
          ceilingMat.emissive.setHex(0xffffff);
          ceilingMat.emissiveIntensity = lightMode ? 0.12 : 0.22;
          ceilingMat.roughness = 0.92;
          ceilingMat.metalness = 0.0;
          ceilingMat.needsUpdate = true;
        });
      }
      const ceilingMesh = new THREE.Mesh(
        trackDyn(new THREE.PlaneGeometry(roomLenX, roomLenZ)),
        ceilingMat
      );
      ceilingMesh.rotation.x = Math.PI / 2;
      ceilingMesh.position.y = wallHeight;
      exhibitionGroup.add(ceilingMesh);

      const bayOffsets = [-hX * 0.56, 0, hX * 0.56];
      bayOffsets.forEach((bx) => {
        const rigResult = buildCeilingRig3D({
          style: aesthetic.ceilingRig,
          aesthetic,
          ceilingHeight: wallHeight,
          bayX: bx,
          lightMode,
          track: trackDyn,
        });
        exhibitionGroup.add(rigResult.group);
        ceilingRigResults.push(rigResult);
      });

      // 3. Curated Royal & Gallery Seating Along Center Axis (Positioned cleanly away from 3D pedestals)
      if (aesthetic.seatingStyle !== 'minimal-none') {
        const seatCandidates = [
          -hX * 0.54,
          hX * 0.54,
          -hX * 0.78,
          hX * 0.78,
          -hX * 0.28,
          hX * 0.28,
        ];
        const placedSeatXs: number[] = [];
        seatCandidates.forEach((sx) => {
          if (placedSeatXs.length >= 2) return;
          const overlapsPedestal = peds.some((p) => Math.abs(p.worldX - sx) < 3.4);
          const overlapsSeat = placedSeatXs.some((existingX) => Math.abs(existingX - sx) < 3.8);
          if (overlapsPedestal || overlapsSeat) return;

          const seatGroup = buildGallerySeating3D({
            style: aesthetic.seatingStyle,
            aesthetic,
            contactTex: contactShadowTex,
            bayIndex: placedSeatXs.length,
            track: trackDyn,
          });
          seatGroup.position.set(sx, 0, 0);
          exhibitionGroup.add(seatGroup);
          placedSeatXs.push(sx);
        });
      }

      // 4. Subtle Corner Architectural Reveals Only (Never placed along wall artwork bays)
      if (aesthetic.showColumns) {
        const colGeo = trackDyn(new THREE.BoxGeometry(0.24, wallHeight, 0.24));
        const stripGeo = trackDyn(new THREE.BoxGeometry(0.26, wallHeight - 0.3, 0.02));
        const cornerCoords: [number, number][] = [
          [-hX + 0.08, -hZ + 0.08],
          [hX - 0.08, -hZ + 0.08],
          [hX - 0.08, hZ - 0.08],
          [-hX + 0.08, hZ - 0.08],
        ];
        cornerCoords.forEach(([cx, cz]) => {
          const col = new THREE.Mesh(colGeo, trimMat);
          col.position.set(cx, wallHeight / 2, cz);

          const strip = new THREE.Mesh(stripGeo, inlayMat);
          strip.position.set(cx, wallHeight / 2, cz);
          exhibitionGroup.add(col, strip);
        });
      }

      // 5. Build 4 Single-Sided Inward Gallery Walls
      groups.forEach((wg) => {
        const wt = getRectWallTransform(wg.wing.wall, hX, hZ);
        const wallGroup = new THREE.Group();
        wallGroup.position.set(wt.posX, 0, wt.posZ);
        wallGroup.rotation.y = wt.rotY;

        // Crisp inward-facing gallery wall plane (FrontSide ensures zero occlusion from behind)
        const isLongWall = wg.wing.wall === 'North' || wg.wing.wall === 'South';
        const wallMesh = new THREE.Mesh(
          trackDyn(new THREE.PlaneGeometry(wg.wallSpan, wallHeight)),
          isLongWall ? longWallMat : shortWallMat
        );
        wallMesh.position.set(0, wallHeight / 2, 0);
        wallGroup.add(wallMesh);

        // Sleek recessed shadow-gap baseboard & architectural cornice
        const plinth = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(wg.wallSpan, 0.12, 0.025)),
          trimMat
        );
        plinth.position.set(0, 0.06, 0.012);

        const cornice = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(wg.wallSpan, 0.16, 0.08)),
          trimMat
        );
        cornice.position.set(0, wallHeight - 0.08, 0.04);

        const rail = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(wg.wallSpan - 1.8, 0.035, 0.055)),
          trimMat
        );
        rail.position.set(0, wallHeight - 0.04, 1.65);

        wallGroup.add(plinth, cornice, rail);

        // Institutional Wing & Gallery Title Plaque (strictly in dedicated left bay)
        const signTex = trackDyn(
          createWingSignTexture(wg.wing, wg.items.length, maxAnisotropy, room)
        );
        const signGeo = trackDyn(new THREE.BoxGeometry(1.7, 1.06, 0.02));
        const signFrontMat = trackDyn(
          new THREE.MeshStandardMaterial({
            map: signTex,
            roughness: 0.45,
            metalness: 0.18,
          })
        );
        const signMesh = new THREE.Mesh(signGeo, [
          trimMat,
          trimMat,
          trimMat,
          trimMat,
          signFrontMat,
          trimMat,
        ]);
        signMesh.position.set(-wg.wallSpan / 2 + 2.35, 2.55, 0.015);
        wallGroup.add(signMesh);

        // Hang Framed Collages & Video Displays
        wg.items.forEach((placed) => {
          const handle = buildFramedCollage3D({
            artwork: placed.artwork,
            aesthetic,
            maxAnisotropy,
            charredWoodTex,
            wallWashTex,
            beamConeTex,
            onTextureLoaded: () => {},
          });
          handle.group.position.set(placed.localX, 2.55, 0.02);
          wallGroup.add(handle.group);
          frameHandles.push(handle);
          hitMeshes.push(handle.hitMesh);
        });

        exhibitionGroup.add(wallGroup);
      });

      // 5B. Optional Walkable Open-Floor Partition Walls (Preserves clear central & perimeter corridors)
      pGroups.forEach(({ spec, items }) => {
        const partGroup = new THREE.Group();
        partGroup.position.set(spec.cx, 0, spec.cz);
        partGroup.rotation.y = spec.rotY;

        const floorShadow = new THREE.Mesh(
          trackDyn(new THREE.PlaneGeometry(spec.width + 1.2, spec.depth + 1.35)),
          trackDyn(
            new THREE.MeshBasicMaterial({
              map: contactShadowTex,
              transparent: true,
              opacity: lightMode ? 0.16 : 0.48,
              depthWrite: false,
            })
          )
        );
        floorShadow.rotation.x = -Math.PI / 2;
        floorShadow.position.y = 0.005;
        partGroup.add(floorShadow);

        const partWallMat = customWallUrl ? trackDyn(wallMat.clone()) : wallMat;
        if (customWallUrl) {
          loadCachedSurfaceImage(customWallUrl, (img) => {
            if (disposed || mySeq !== rebuildSeq) return;
            const partTex = trackDyn(
              createSurfaceImageTexture(
                img,
                spec.width,
                spec.height,
                aesthetic.wallImageFit ?? 'cover',
                maxAnisotropy,
                4.5
              )
            );
            partWallMat.map = partTex;
            partWallMat.roughnessMap = null;
            partWallMat.color.setHex(0xffffff);
            partWallMat.roughness = 0.92;
            partWallMat.metalness = 0.0;
            partWallMat.needsUpdate = true;
          });
        }
        const bodyMesh = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(spec.width, spec.height, spec.depth)),
          customWallUrl
            ? [trimMat, trimMat, trimMat, trimMat, partWallMat, partWallMat]
            : wallMat
        );
        bodyMesh.position.y = spec.height / 2;
        partGroup.add(bodyMesh);

        const basePlinth = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(spec.width + 0.04, 0.14, spec.depth + 0.04)),
          trimMat
        );
        basePlinth.position.y = 0.07;

        const topCornice = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(spec.width + 0.12, 0.14, spec.depth + 0.12)),
          trimMat
        );
        topCornice.position.y = spec.height + 0.06;

        const accentBelt = new THREE.Mesh(
          trackDyn(new THREE.BoxGeometry(spec.width + 0.06, 0.025, spec.depth + 0.06)),
          inlayMat
        );
        accentBelt.position.y = spec.height - 0.08;

        partGroup.add(basePlinth, topCornice, accentBelt);

        items.forEach((placed) => {
          const handle = buildFramedCollage3D({
            artwork: placed.artwork,
            aesthetic,
            maxAnisotropy,
            charredWoodTex,
            wallWashTex,
            beamConeTex,
            isPartition: true,
            onTextureLoaded: () => {},
          });
          handle.group.position.set(placed.localX, 2.38, spec.depth / 2 + 0.02);
          partGroup.add(handle.group);
          frameHandles.push(handle);
          hitMeshes.push(handle.hitMesh);
        });

        exhibitionGroup.add(partGroup);
      });

      // 6. Place Pedestal-Mounted 3D Sculptures & Installations Along Center Axis (z = 0)
      peds.forEach((placed) => {
        const handle = buildPedestalSculpture3D({
          artwork: placed.artwork,
          aesthetic,
          maxAnisotropy,
          contactShadowTex,
          beamConeTex,
          ceilingHeight: wallHeight,
        });
        handle.group.position.set(placed.worldX, 0, placed.worldZ);
        exhibitionGroup.add(handle.group);
        pedestalHandles.push(handle);
        hitMeshes.push(handle.hitMesh);
      });

      // 7. Optional Floating Atmospheric Motes
      if (aesthetic.floatingMotes) {
        const count = 64;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          positions[i * 3] = (Math.random() - 0.5) * (roomLenX - 3.0);
          positions[i * 3 + 1] = 0.7 + Math.random() * (wallHeight - 1.5);
          positions[i * 3 + 2] = (Math.random() - 0.5) * (roomLenZ - 3.0);
        }
        const motesGeo = trackDyn(new THREE.BufferGeometry());
        motesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const motesMat = trackDyn(
          new THREE.PointsMaterial({
            color: secondaryNum,
            size: 0.045,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        motesPoints = new THREE.Points(motesGeo, motesMat);
        exhibitionGroup.add(motesPoints);
      }
    };

    sceneEngineRef.current = { rebuildExhibition };
    rebuildExhibition();

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();

    let currentHoveredId: string | null = null;
    let lastHoverCheck = 0;

    const dragState = {
      down: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      dragDistance: 0,
    };

    const touchState = {
      mode: 'none' as 'none' | 'look' | 'walk',
      touchId: -1,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      maxDrift: 0,
      lastPinchDist: 0,
      lastMidY: 0,
    };

    const keysDown: Record<string, boolean> = {};

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const inspectAtClientPoint = (clientX: number, clientY: number) => {
      updateNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);

      if (hits.length > 0) {
        const artId = hits[0].object.userData.artworkId as string;
        const foundPlaced = callbacksRef.current.allPlaced.find(
          (p) => p.artwork.id === artId
        );
        if (foundPlaced) {
          const target = cameraTargetRef.current;
          target.x = foundPlaced.viewCamX;
          target.z = foundPlaced.viewCamZ;
          target.yaw = shortestAngleTarget(target.yaw, foundPlaced.viewYaw);
          target.pitch =
            foundPlaced.artwork.kind === 'book'
              ? -0.22
              : foundPlaced.placement === 'pedestal'
              ? -0.14
              : 0.02;
          callbacksRef.current.onInspectArtwork(foundPlaced.artwork);
        }
      }
    };

    // Mouse / Pen PointerEvents (touch is handled directly via non-passive TouchEvents below)
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setShowTouchPad(true);
        return;
      }
      if (callbacksRef.current.isModalOpen || !e.isPrimary) return;
      dragState.down = true;
      dragState.pointerId = e.pointerId;
      dragState.startX = e.clientX;
      dragState.startY = e.clientY;
      dragState.lastX = e.clientX;
      dragState.lastY = e.clientY;
      dragState.dragDistance = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (callbacksRef.current.isModalOpen) return;

      if (dragState.down && e.pointerId === dragState.pointerId) {
        const dx = e.clientX - dragState.lastX;
        const dy = e.clientY - dragState.lastY;
        dragState.dragDistance += Math.hypot(dx, dy);
        dragState.lastX = e.clientX;
        dragState.lastY = e.clientY;

        const target = cameraTargetRef.current;
        target.yaw += dx * 0.0042;
        target.pitch = THREE.MathUtils.clamp(target.pitch + dy * 0.0032, -0.45, 0.55);
        canvas.style.cursor = 'grabbing';
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);

      const nextId =
        hits.length > 0 ? (hits[0].object.userData.artworkId as string) : null;
      if (nextId !== currentHoveredId) {
        currentHoveredId = nextId;
        setHoveredArtworkId(nextId);
      }
      canvas.style.cursor = nextId ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!dragState.down || e.pointerId !== dragState.pointerId) return;
      const totalShift = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      const wasClick = dragState.dragDistance < 10 && totalShift < 10;
      dragState.down = false;
      dragState.pointerId = -1;
      canvas.style.cursor = currentHoveredId ? 'pointer' : 'grab';

      if (!wasClick || callbacksRef.current.isModalOpen) return;
      inspectAtClientPoint(e.clientX, e.clientY);
    };

    // Dedicated TouchEvents for all touchscreens (phones, tablets, touchscreen laptops)
    const onTouchStart = (e: TouchEvent) => {
      if (callbacksRef.current.isModalOpen) return;
      e.preventDefault();
      setShowTouchPad(true);
      dragState.down = false;

      if (e.touches.length === 1) {
        const t = e.touches[0];
        touchState.mode = 'look';
        touchState.touchId = t.identifier;
        touchState.startX = t.clientX;
        touchState.startY = t.clientY;
        touchState.lastX = t.clientX;
        touchState.lastY = t.clientY;
        touchState.maxDrift = 0;
      } else if (e.touches.length >= 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        touchState.mode = 'walk';
        touchState.lastPinchDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        touchState.lastMidY = (t0.clientY + t1.clientY) / 2;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (callbacksRef.current.isModalOpen) return;
      e.preventDefault();

      if (e.touches.length >= 2) {
        touchState.mode = 'walk';
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const midY = (t0.clientY + t1.clientY) / 2;
        const pinchDelta = dist - touchState.lastPinchDist;
        const swipeDeltaY = touchState.lastMidY - midY;
        touchState.lastPinchDist = dist;
        touchState.lastMidY = midY;

        const target = cameraTargetRef.current;
        const limitX = callbacksRef.current.halfX - 2.4;
        const limitZ = callbacksRef.current.halfZ - 2.4;
        const step = pinchDelta * 0.045 + swipeDeltaY * 0.035;
        const forwardX = -Math.sin(target.yaw);
        const forwardZ = -Math.cos(target.yaw);
        const resolved = resolvePartitionCollisions(
          target.x + forwardX * step,
          target.z + forwardZ * step,
          callbacksRef.current.partitionSpecs,
          limitX,
          limitZ
        );
        target.x = resolved.x;
        target.z = resolved.z;
        return;
      }

      if (e.touches.length === 1 && touchState.mode === 'look') {
        const t =
          Array.from(e.touches).find((item) => item.identifier === touchState.touchId) ??
          e.touches[0];
        const dx = t.clientX - touchState.lastX;
        const dy = t.clientY - touchState.lastY;
        touchState.lastX = t.clientX;
        touchState.lastY = t.clientY;
        const drift = Math.hypot(t.clientX - touchState.startX, t.clientY - touchState.startY);
        touchState.maxDrift = Math.max(touchState.maxDrift, drift);

        const target = cameraTargetRef.current;
        target.yaw += dx * 0.0052;
        target.pitch = THREE.MathUtils.clamp(target.pitch + dy * 0.004, -0.45, 0.55);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (callbacksRef.current.isModalOpen) {
        touchState.mode = 'none';
        return;
      }
      e.preventDefault();

      if (touchState.mode === 'look' && e.touches.length === 0) {
        const t =
          Array.from(e.changedTouches).find((item) => item.identifier === touchState.touchId) ??
          e.changedTouches[0];
        if (t) {
          const totalShift = Math.hypot(t.clientX - touchState.startX, t.clientY - touchState.startY);
          if (touchState.maxDrift < 20 && totalShift < 20) {
            inspectAtClientPoint(t.clientX, t.clientY);
          }
        }
      }

      if (e.touches.length === 0) {
        touchState.mode = 'none';
        touchState.touchId = -1;
      } else if (e.touches.length === 1) {
        const remaining = e.touches[0];
        touchState.mode = 'look';
        touchState.touchId = remaining.identifier;
        touchState.startX = remaining.clientX;
        touchState.startY = remaining.clientY;
        touchState.lastX = remaining.clientX;
        touchState.lastY = remaining.clientY;
        touchState.maxDrift = 25; // avoid accidental tap right after lifting 2nd finger
      }
    };

    const onTouchCancel = () => {
      touchState.mode = 'none';
      touchState.touchId = -1;
      dragState.down = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (callbacksRef.current.isModalOpen) return;
      e.preventDefault();
      const target = cameraTargetRef.current;
      const limitX = callbacksRef.current.halfX - 2.4;
      const limitZ = callbacksRef.current.halfZ - 2.4;

      const step = -e.deltaY * 0.009;
      const forwardX = -Math.sin(target.yaw);
      const forwardZ = -Math.cos(target.yaw);

      const resolved = resolvePartitionCollisions(
        target.x + forwardX * step,
        target.z + forwardZ * step,
        callbacksRef.current.partitionSpecs,
        limitX,
        limitZ
      );
      target.x = resolved.x;
      target.z = resolved.z;

      if (Math.abs(e.deltaX) > 2) {
        target.yaw -= e.deltaX * 0.003;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (callbacksRef.current.isModalOpen) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT')
      ) {
        return;
      }
      keysDown[e.code] = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown[e.code] = false;
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchCancel, { passive: true });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;
    let timeoutId = 0;
    let lastWingReport: WingId = 'ultramarine-sanctum';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    }

    function scheduleNextFrame() {
      if (disposed) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick() {
      if (disposed) return;
      if (callbacksRef.current.isModalOpen || document.hidden) {
        clock.getDelta();
        timeoutId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 180);
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      const target = cameraTargetRef.current;
      const vKeys = virtualKeysRef.current;

      const moveSpeed = 6.0 * dt;
      const turnSpeed = 1.65 * dt;
      const limitX = callbacksRef.current.halfX - 2.4;
      const limitZ = callbacksRef.current.halfZ - 2.4;

      const forwardX = -Math.sin(target.yaw);
      const forwardZ = -Math.cos(target.yaw);
      const rightX = Math.cos(target.yaw);
      const rightZ = -Math.sin(target.yaw);

      let nextX = target.x;
      let nextZ = target.z;
      let moved = false;

      if (keysDown['KeyW'] || keysDown['ArrowUp'] || vKeys['ArrowUp']) {
        nextX += forwardX * moveSpeed;
        nextZ += forwardZ * moveSpeed;
        moved = true;
      }
      if (keysDown['KeyS'] || keysDown['ArrowDown'] || vKeys['ArrowDown']) {
        nextX -= forwardX * moveSpeed;
        nextZ -= forwardZ * moveSpeed;
        moved = true;
      }
      if (keysDown['KeyA']) {
        nextX -= rightX * moveSpeed;
        nextZ -= rightZ * moveSpeed;
        moved = true;
      }
      if (keysDown['KeyD']) {
        nextX += rightX * moveSpeed;
        nextZ += rightZ * moveSpeed;
        moved = true;
      }
      if (moved) {
        const resolved = resolvePartitionCollisions(
          nextX,
          nextZ,
          callbacksRef.current.partitionSpecs,
          limitX,
          limitZ
        );
        target.x = resolved.x;
        target.z = resolved.z;
      }
      if (keysDown['ArrowLeft'] || vKeys['ArrowLeft']) {
        target.yaw += turnSpeed;
      }
      if (keysDown['ArrowRight'] || vKeys['ArrowRight']) {
        target.yaw -= turnSpeed;
      }

      const lambda = 7.5;
      camState.x = THREE.MathUtils.damp(camState.x, target.x, lambda, dt);
      camState.y = THREE.MathUtils.damp(camState.y, target.y, lambda, dt);
      camState.z = THREE.MathUtils.damp(camState.z, target.z, lambda, dt);
      camState.yaw = THREE.MathUtils.damp(camState.yaw, target.yaw, lambda, dt);
      camState.pitch = THREE.MathUtils.damp(camState.pitch, target.pitch, lambda, dt);

      camera.position.set(camState.x, camState.y, camState.z);

      const cosP = Math.cos(camState.pitch);
      _lookTarget.set(
        camState.x - Math.sin(camState.yaw) * cosP * 6.0,
        camState.y + Math.sin(camState.pitch) * 6.0,
        camState.z - Math.cos(camState.yaw) * cosP * 6.0
      );
      camera.lookAt(_lookTarget);

      frameHandles.forEach((handle) => {
        handle.update?.(dt, elapsed);
        const isHovered = handle.hitMesh.userData.artworkId === currentHoveredId;
        handle.wallWashMaterial.opacity = THREE.MathUtils.damp(
          handle.wallWashMaterial.opacity,
          isHovered ? handle.baseWashOpacity * 1.48 : handle.baseWashOpacity,
          10,
          dt
        );
        handle.beamMaterial.opacity = THREE.MathUtils.damp(
          handle.beamMaterial.opacity,
          isHovered ? handle.baseBeamOpacity * 1.55 : handle.baseBeamOpacity,
          10,
          dt
        );
      });

      pedestalHandles.forEach((handle) => {
        handle.update(dt, elapsed);
        const isHovered = handle.hitMesh.userData.artworkId === currentHoveredId;
        handle.beamMaterial.opacity = THREE.MathUtils.damp(
          handle.beamMaterial.opacity,
          isHovered ? handle.baseBeamOpacity * 1.6 : handle.baseBeamOpacity,
          10,
          dt
        );
      });

      if (motesPoints) {
        motesPoints.rotation.y = elapsed * 0.015;
      }

      const dimFactor = lightingFactorRef.current;
      ceilingRigResults.forEach((rig) => {
        rig.animate?.(elapsed);
        rig.pointLight.intensity = THREE.MathUtils.damp(
          rig.pointLight.intensity,
          rig.baseLightIntensity * dimFactor,
          8,
          dt
        );
      });

      const lookDirX = -Math.sin(camState.yaw);
      const lookDirZ = -Math.cos(camState.yaw);
      let facingWing: WingId = 'ultramarine-sanctum';
      if (Math.abs(lookDirZ) >= Math.abs(lookDirX)) {
        facingWing = lookDirZ < 0 ? 'ultramarine-sanctum' : 'nocturne-cuts';
      } else {
        facingWing = lookDirX > 0 ? 'obsidian-hall' : 'midnight-analog';
      }
      if (facingWing !== lastWingReport) {
        lastWingReport = facingWing;
        setActiveWing(facingWing);
      }

      renderer.render(scene, camera);
      scheduleNextFrame();
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchCancel);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      frameHandles.forEach((h) => h.dispose());
      pedestalHandles.forEach((h) => h.dispose());
      dynamicDisposables.forEach((d) => d.dispose());
      staticDisposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  useEffect(() => {
    sceneEngineRef.current?.rebuildExhibition();
  }, [wallGroups, partitionGroups, pedestalItems, halfX, halfZ, activeRoom]);

  // Position visitor inside unobstructed promenade when entering a room or toggling partitions
  useEffect(() => {
    const target = cameraTargetRef.current;
    const desiredZ = partitionSpecs.length > 0 ? -1.4 : -halfZ + 6.4;
    const resolved = resolvePartitionCollisions(
      0,
      desiredZ,
      partitionSpecs,
      halfX - 2.4,
      halfZ - 2.4
    );
    target.x = resolved.x;
    target.y = 2.35;
    target.z = resolved.z;
    target.yaw = shortestAngleTarget(target.yaw, 0);
    target.pitch = -0.01;
    setCenterViewMode(false);
  }, [activeRoom.id, halfX, halfZ, partitionSpecs]);

  useEffect(() => {
    const target = cameraTargetRef.current;
    if (allPlaced.length > 0 && selectedArtist) {
      const first = allPlaced[0];
      target.x = first.viewCamX;
      target.z = first.viewCamZ;
      target.yaw = shortestAngleTarget(target.yaw, first.viewYaw);
    }
  }, [selectedArtist, allPlaced]);

  const jumpToWing = useCallback(
    (wingId: WingId) => {
      const wing = GALLERY_WINGS.find((w) => w.id === wingId);
      if (!wing) return;
      const wt = getRectWallTransform(wing.wall, halfX, halfZ);
      const target = cameraTargetRef.current;
      const wallOffset = partitionSpecs.length > 0 && wt.inwardZ !== 0 ? 4.4 : 5.8;
      const rawX = wt.inwardX === 0 ? 0 : wt.posX + wt.inwardX * wallOffset;
      const rawZ = wt.inwardZ === 0 ? 0 : wt.posZ + wt.inwardZ * wallOffset;
      const resolved = resolvePartitionCollisions(
        rawX,
        rawZ,
        partitionSpecs,
        halfX - 2.4,
        halfZ - 2.4
      );
      target.x = resolved.x;
      target.z = resolved.z;
      target.yaw = shortestAngleTarget(target.yaw, wt.lookYaw);
      target.pitch = -0.01;
      setCenterViewMode(false);
      setActiveWing(wingId);
    },
    [halfX, halfZ, partitionSpecs]
  );

  const toggleCenterView = () => {
    const next = !centerViewMode;
    setCenterViewMode(next);
    const target = cameraTargetRef.current;
    if (next) {
      const resolved = resolvePartitionCollisions(
        0,
        2.8,
        partitionSpecs,
        halfX - 2.4,
        halfZ - 2.4
      );
      target.x = resolved.x;
      target.z = resolved.z;
      target.y = 2.65;
      target.pitch = -0.04;
    } else {
      const wing = GALLERY_WINGS.find((w) => w.id === activeWing) ?? GALLERY_WINGS[0];
      const wt = getRectWallTransform(wing.wall, halfX, halfZ);
      const wallOffset = partitionSpecs.length > 0 && wt.inwardZ !== 0 ? 4.4 : 5.8;
      const resolved = resolvePartitionCollisions(
        wt.inwardX === 0 ? 0 : wt.posX + wt.inwardX * wallOffset,
        wt.inwardZ === 0 ? 0 : wt.posZ + wt.inwardZ * wallOffset,
        partitionSpecs,
        halfX - 2.4,
        halfZ - 2.4
      );
      target.x = resolved.x;
      target.z = resolved.z;
      target.y = 2.35;
      target.pitch = -0.01;
    }
  };

  const stepArtwork360 = (direction: -1 | 1) => {
    if (allPlaced.length === 0) return;
    const target = cameraTargetRef.current;

    let bestIdx = 0;
    let bestScore = Infinity;
    allPlaced.forEach((p, idx) => {
      const dist = Math.hypot(p.viewCamX - target.x, p.viewCamZ - target.z);
      const angleDiff = Math.abs(shortestAngleTarget(target.yaw, p.viewYaw) - target.yaw);
      const score = dist + angleDiff * 2.5;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });

    const nextIdx = (bestIdx + direction + allPlaced.length) % allPlaced.length;
    const nextArt = allPlaced[nextIdx];
    target.x = nextArt.viewCamX;
    target.z = nextArt.viewCamZ;
    target.yaw = shortestAngleTarget(target.yaw, nextArt.viewYaw);
    target.pitch =
      nextArt.artwork.kind === 'book'
        ? -0.22
        : nextArt.placement === 'pedestal'
        ? -0.12
        : 0.01;
    setCenterViewMode(false);
  };

  const focusPlacedArtwork = (placed: PlacedArtifact360, openInspect: boolean) => {
    const target = cameraTargetRef.current;
    target.x = placed.viewCamX;
    target.z = placed.viewCamZ;
    target.yaw = shortestAngleTarget(target.yaw, placed.viewYaw);
    target.pitch =
      placed.artwork.kind === 'book'
        ? -0.22
        : placed.placement === 'pedestal'
        ? -0.12
        : 0.01;
    setCenterViewMode(false);
    setCatalogueOpen(false);
    if (openInspect) {
      onInspectArtwork(placed.artwork);
    }
  };

  const hoveredArtwork = useMemo(
    () => artworks.find((a) => a.id === hoveredArtworkId) ?? null,
    [artworks, hoveredArtworkId]
  );

  const bindVirtualHold = (keyCode: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unsupported
      }
      virtualKeysRef.current[keyCode] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      virtualKeysRef.current[keyCode] = false;
    },
    onPointerCancel: () => {
      virtualKeysRef.current[keyCode] = false;
    },
    onLostPointerCapture: () => {
      virtualKeysRef.current[keyCode] = false;
    },
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      virtualKeysRef.current[keyCode] = true;
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      virtualKeysRef.current[keyCode] = false;
    },
    onTouchCancel: () => {
      virtualKeysRef.current[keyCode] = false;
    },
  });

  if (webglError) {
    return (
      <main
        className="relative min-h-[100dvh] w-full pt-20 sm:pt-24 pb-16 px-4 sm:px-6 flex flex-col items-center justify-center text-center"
        style={{ backgroundColor: palette.bg }}
      >
        <p
          className="text-xs uppercase tracking-[0.2em]"
          style={{ color: palette.secondaryAccent }}
        >
          Spatial Renderer Unavailable
        </p>
        <h2 className="mt-3 font-serif text-2xl sm:text-3xl" style={{ color: palette.text }}>
          3D Viewing Engine Could Not Initialize
        </h2>
        <div className="mt-8 grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-4 max-w-3xl w-full">
          {roomArtworks.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => onInspectArtwork(art)}
              className="p-3 text-left border transition-colors"
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border,
              }}
            >
              <img
                src={art.imageUrl}
                alt={art.title}
                className="w-full h-36 object-cover mb-2"
              />
              <p className="font-serif text-sm truncate" style={{ color: palette.text }}>
                {art.title}
              </p>
              <p className="text-xs truncate" style={{ color: palette.mutedText }}>
                {art.artist}
              </p>
            </button>
          ))}
        </div>
      </main>
    );
  }

  return (
    <main
      className="relative h-[100dvh] w-full overflow-hidden touch-none select-none"
      style={{ backgroundColor: palette.bg }}
    >
      {/* Dedicated 360° WebGL Long Hall Mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full touch-none"
        aria-label={`360 Degree Museum Gallery — ${activeRoom.roomTitle}`}
      />

      {/* Active Gallery Room Plate Top-Left */}
      <div
        className="fixed top-16 sm:top-20 left-3 right-3 sm:right-auto sm:left-6 sm:max-w-sm z-20 px-3 sm:px-4 py-2 sm:py-2.5 border flex items-center justify-between gap-3"
        style={{
          backgroundColor: palette.surfaceDeep,
          borderColor: palette.border,
        }}
      >
        <div className="min-w-0">
          <p
            className="text-[10px] font-mono uppercase tracking-[0.18em] flex items-center gap-1.5 truncate"
            style={{ color: palette.secondaryAccent }}
          >
            <span className="truncate">
              {selectedArtist ? `Artist Monograph · ${selectedArtist}` : activeRoom.artistName}
            </span>
            {!selectedArtist && activeRoom.isExclusiveSanctum && (
              <span
                className="inline-flex items-center gap-1 normal-case tracking-normal shrink-0"
                style={{ color: palette.mutedText }}
              >
                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Exclusive</span>
              </span>
            )}
          </p>
          <p
            className="font-serif text-sm sm:text-base leading-tight mt-0.5 truncate"
            style={{ color: palette.text }}
          >
            {selectedArtist ? `${roomArtworks.length} Catalogued Works` : activeRoom.roomTitle}
          </p>
        </div>

        {selectedArtist ? (
          <button
            type="button"
            onClick={onClearArtistFilter}
            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] hover:opacity-80 shrink-0"
            style={{ color: palette.text }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Return to Gallery</span>
            <span className="sm:hidden">Reset</span>
          </button>
        ) : (
          curatorMode &&
          canEditActiveRoom && (
            <button
              type="button"
              onClick={onOpenRoomDecor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] border transition-colors shrink-0"
              style={{
                borderColor: palette.accent,
                color: palette.secondaryAccent,
                backgroundColor: palette.hoverBg,
              }}
            >
              <Palette className="w-3 h-3" aria-hidden="true" />
              <span>Architecture</span>
            </button>
          )
        )}
      </div>

      {/* Subtle Hover Catalogue Plaque */}
      {hoveredArtwork && !isModalOpen && (
        <div
          className="pointer-events-none fixed bottom-24 sm:bottom-28 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] px-4 sm:px-6 py-2.5 border text-center shadow-2xl"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          <p
            className="font-serif text-base sm:text-lg leading-tight truncate"
            style={{ color: palette.text }}
          >
            {hoveredArtwork.title}
          </p>
          <p
            className="mt-1 text-[10px] font-mono uppercase tracking-[0.16em] truncate"
            style={{ color: palette.secondaryAccent }}
          >
            {hoveredArtwork.accessionNumber} · {hoveredArtwork.artist} · Inspect Work
          </p>
        </div>
      )}

      {/* Registrar Quick-Edit Bar when Hovering in Registrar Mode */}
      {curatorMode && canEditActiveRoom && hoveredArtwork && !isModalOpen && (
        <div
          className="fixed top-[7.75rem] left-3 right-3 sm:top-20 sm:left-auto sm:right-6 sm:w-auto z-20 border px-3 py-2 flex flex-wrap items-center justify-between sm:justify-start gap-2"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          <span className="text-xs max-w-[150px] truncate" style={{ color: palette.text }}>
            {hoveredArtwork.title}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {(hoveredArtwork.kind === 'collage' || hoveredArtwork.kind === 'video') &&
              onResizeArtwork && (
                <div
                  className="flex items-center gap-1 pr-1.5 mr-1 border-r"
                  style={{ borderColor: palette.borderSubtle }}
                >
                  <button
                    type="button"
                    onClick={() => onResizeArtwork(hoveredArtwork.id, -0.1)}
                    disabled={(hoveredArtwork.displayScale ?? 1) <= 0.51}
                    className="p-1 border disabled:opacity-35 hover:opacity-100"
                    style={{ borderColor: palette.border, color: palette.text }}
                    title="Decrease wall display size"
                    aria-label="Decrease artwork size"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span
                    className="font-mono tabular-nums text-[10px] min-w-[34px] text-center"
                    style={{ color: palette.secondaryAccent }}
                    title="Wall display scale"
                  >
                    {Math.round(getArtworkDisplayScale(hoveredArtwork) * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onResizeArtwork(hoveredArtwork.id, 0.1)}
                    disabled={(hoveredArtwork.displayScale ?? 1) >= 1.79}
                    className="p-1 border disabled:opacity-35 hover:opacity-100"
                    style={{ borderColor: palette.border, color: palette.text }}
                    title="Increase wall display size"
                    aria-label="Increase artwork size"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              )}
            <button
              type="button"
              onClick={() => onMoveArtwork(hoveredArtwork.id, 'prev')}
              className="p-1 opacity-75 hover:opacity-100"
              style={{ color: palette.mutedText }}
              title="Move earlier in sequence"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onEditArtwork(hoveredArtwork)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] uppercase tracking-[0.12em]"
              style={{ color: palette.secondaryAccent }}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => onMoveArtwork(hoveredArtwork.id, 'next')}
              className="p-1 opacity-75 hover:opacity-100"
              style={{ color: palette.mutedText }}
              title="Move later in sequence"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Touch Walk & Turn Controls (shown on touch devices / coarse pointers) */}
      {showTouchPad && !hudCollapsed && !isModalOpen && !catalogueOpen && (
        <div
          className="fixed bottom-24 left-3 z-20 grid grid-cols-3 gap-1 p-1.5 border select-none touch-none shadow-2xl"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
          aria-label="Touch gallery movement controls"
        >
          <div />
          <button
            type="button"
            aria-label="Walk forward"
            {...bindVirtualHold('ArrowUp')}
            className="w-10 h-10 sm:w-11 sm:h-11 border flex items-center justify-center active:opacity-70 touch-none"
            style={{ borderColor: palette.border, color: palette.text, backgroundColor: palette.surface }}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Turn left"
            {...bindVirtualHold('ArrowLeft')}
            className="w-10 h-10 sm:w-11 sm:h-11 border flex items-center justify-center active:opacity-70 touch-none"
            style={{ borderColor: palette.border, color: palette.text, backgroundColor: palette.surface }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Walk backward"
            {...bindVirtualHold('ArrowDown')}
            className="w-10 h-10 sm:w-11 sm:h-11 border flex items-center justify-center active:opacity-70 touch-none"
            style={{ borderColor: palette.border, color: palette.text, backgroundColor: palette.surface }}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Turn right"
            {...bindVirtualHold('ArrowRight')}
            className="w-10 h-10 sm:w-11 sm:h-11 border flex items-center justify-center active:opacity-70 touch-none"
            style={{ borderColor: palette.border, color: palette.text, backgroundColor: palette.surface }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Collapsible Unified Institutional Navigation Dock */}
      <div
        className={`fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1rem)] sm:w-auto max-w-[96vw] transition-transform duration-300 ${
          hudCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setHudCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1 border text-[10px] uppercase tracking-[0.2em] transition-colors"
            style={{
              backgroundColor: palette.surfaceDeep,
              borderColor: palette.border,
              color: palette.mutedText,
            }}
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
                <span>Show Navigation</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
                <span>Hide Navigation</span>
              </>
            )}
          </button>
        </div>

        <div
          className={`px-3 sm:px-6 py-2 sm:py-2.5 border shadow-2xl flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar transition-opacity duration-200 ${
            hudCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          {rooms.length > 1 && !selectedArtist && (
            <>
              <select
                aria-label="Select Exhibition Gallery"
                value={activeRoom.id}
                onChange={(e) => onSelectRoom(e.target.value)}
                className="px-2.5 py-1.5 border text-base sm:text-xs bg-transparent focus:outline-none shrink-0 max-w-[155px] sm:max-w-[200px]"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.text,
                }}
              >
                {rooms.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    style={{ backgroundColor: palette.surfaceDeep, color: palette.text }}
                  >
                    {r.roomTitle}
                  </option>
                ))}
              </select>
              <div
                className="h-5 w-px shrink-0"
                style={{ backgroundColor: palette.borderSubtle }}
              />
            </>
          )}

          {!selectedArtist && (
            <div
              role="tablist"
              aria-label="Gallery Elevations"
              className="flex items-center gap-2.5 sm:gap-4 shrink-0"
            >
              {GALLERY_WINGS.map((wing) => {
                const isActive = activeWing === wing.id;
                return (
                  <button
                    key={wing.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => jumpToWing(wing.id)}
                    className="relative py-1.5 px-1 sm:px-0 text-left transition-colors whitespace-nowrap shrink-0"
                    style={{
                      color: isActive ? palette.text : palette.mutedText,
                    }}
                  >
                    <span
                      className="font-mono tabular-nums text-[10px] tracking-[0.14em] mr-1 sm:mr-1.5"
                      style={{ color: palette.secondaryAccent }}
                    >
                      {wing.romanNumeral}
                    </span>
                    <span className="hidden sm:inline text-[11px] uppercase tracking-[0.12em]">
                      {wing.name}
                    </span>
                    <span className="sm:hidden text-[11px] uppercase tracking-[0.1em]">
                      {wing.wall.charAt(0)}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[1.5px]"
                        style={{ backgroundColor: palette.accent }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div
            className="h-5 w-px shrink-0"
            style={{ backgroundColor: palette.borderSubtle }}
          />

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => stepArtwork360(-1)}
              aria-label="Previous catalogued work"
              title="Previous work"
              className="p-2 border transition-colors"
              style={{
                borderColor: palette.border,
                color: palette.mutedText,
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => stepArtwork360(1)}
              aria-label="Next catalogued work"
              title="Next work"
              className="p-2 border transition-colors"
              style={{
                borderColor: palette.border,
                color: palette.mutedText,
              }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleCenterView}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 border text-[11px] uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
              style={{
                borderColor: centerViewMode ? palette.accent : palette.border,
                color: centerViewMode ? palette.text : palette.mutedText,
                backgroundColor: centerViewMode ? palette.hoverBg : 'transparent',
              }}
              title="Toggle panoramic center view or wall viewing distance"
            >
              {centerViewMode ? (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Elevation View</span>
                  <span className="sm:hidden">Wall</span>
                </>
              ) : (
                <>
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Rotunda Center</span>
                  <span className="sm:hidden">Center</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setLightingMode((m) =>
                  m === 'gallery' ? 'bright' : m === 'bright' ? 'candle' : 'gallery'
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-2 border text-[11px] uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
              style={{
                borderColor: lightingMode !== 'gallery' ? palette.accent : palette.border,
                color: lightingMode !== 'gallery' ? palette.secondaryAccent : palette.mutedText,
                backgroundColor: lightingMode !== 'gallery' ? palette.hoverBg : 'transparent',
              }}
              title="Cycle chandelier & gallery illumination"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">
                {lightingMode === 'candle'
                  ? 'Candle Dim'
                  : lightingMode === 'bright'
                  ? 'Bright Chandeliers'
                  : 'Chandeliers'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCatalogueOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 border text-[11px] uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
              style={{
                borderColor: catalogueOpen ? palette.accent : palette.border,
                color: catalogueOpen ? palette.text : palette.mutedText,
                backgroundColor: catalogueOpen ? palette.hoverBg : 'transparent',
              }}
              title="Browse room catalogue & interactive books"
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Index ({allPlaced.length})</span>
            </button>

            {curatorMode && canEditActiveRoom && (
              <button
                type="button"
                onClick={() => onOpenAddArtwork(activeWing)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] font-medium uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentText,
                }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Accession</span>
              </button>
            )}
          </div>

          <span
            className="hidden xl:inline text-[10px] font-mono uppercase tracking-[0.16em] whitespace-nowrap shrink-0"
            style={{ color: palette.mutedText }}
          >
            Drag to Pan 360° · WASD to Walk
          </span>
        </div>
      </div>

      {/* Room Catalogue Quick-Jump Drawer */}
      {catalogueOpen && !isModalOpen && (
        <div
          className="fixed bottom-20 sm:bottom-24 right-3 left-3 sm:left-auto sm:right-6 sm:w-[360px] max-h-[55dvh] z-40 border shadow-2xl flex flex-col"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
            color: palette.text,
          }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2"
            style={{ borderColor: palette.borderSubtle }}
          >
            <div>
              <p
                className="text-[10px] font-mono uppercase tracking-[0.18em]"
                style={{ color: palette.secondaryAccent }}
              >
                Chamber Catalogue · {allPlaced.length} Works
              </p>
              <p className="font-serif text-base truncate">{activeRoom.roomTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setCatalogueOpen(false)}
              className="p-1.5 border"
              style={{ borderColor: palette.border, color: palette.mutedText }}
              aria-label="Close catalogue index"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto museum-scroll p-2.5 space-y-1.5">
            {allPlaced.map((placed) => {
              const isBookItem = placed.artwork.kind === 'book';
              return (
                <div
                  key={placed.artwork.id}
                  className="p-2.5 border flex items-center justify-between gap-2.5"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.borderSubtle,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => focusPlacedArtwork(placed, false)}
                    className="min-w-0 flex-1 text-left hover:opacity-80"
                  >
                    <p
                      className="text-[10px] font-mono uppercase tracking-[0.14em] flex items-center gap-1"
                      style={{ color: palette.secondaryAccent }}
                    >
                      {isBookItem && <BookOpen className="w-3 h-3 shrink-0" />}
                      <span>
                        {placed.artwork.accessionNumber} ·{' '}
                        {isBookItem
                          ? 'Book'
                          : placed.placement === 'pedestal'
                          ? '3D Relic'
                          : placed.wing.wall}
                      </span>
                    </p>
                    <p className="font-serif text-sm truncate" style={{ color: palette.text }}>
                      {placed.artwork.title}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => focusPlacedArtwork(placed, true)}
                    className="px-2.5 py-1 border text-[10px] uppercase tracking-[0.12em] shrink-0"
                    style={{
                      borderColor: palette.accent,
                      color: palette.secondaryAccent,
                      backgroundColor: palette.hoverBg,
                    }}
                  >
                    {isBookItem ? 'Read' : 'Open'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
};
