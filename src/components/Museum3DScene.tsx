import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  X,
  Plus,
  Pencil,
  ArrowLeft,
  ArrowRight,
  Palette,
  Lock,
} from 'lucide-react';
import {
  ArtistRoom,
  Artwork,
  RoomAesthetic,
  WallDirection,
  WingId,
  WingInfo,
} from '../types/museum';
import { GALLERY_WINGS } from '../data/defaultExhibition';
import {
  createPlasterTextures,
  createSlateFloorTextures,
  createCharredWoodTexture,
  createWallSpotlightWashTexture,
  createLightBeamConeTexture,
  createContactShadowTexture,
  createWingSignTexture,
} from '../three/galleryMaterials';
import { buildFramedCollage3D, FramedCollage3DHandle } from '../three/artworkFrame3D';
import { buildPedestalSculpture3D, PedestalSculpture3DHandle } from '../three/sculpture3D';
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

function buildOctagonalBench(
  aesthetic: RoomAesthetic,
  contactTex: THREE.CanvasTexture,
  disposables: { dispose: () => void }[]
): THREE.Group {
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const lightMode = isLightAesthetic(aesthetic);
  const group = new THREE.Group();

  const shadowMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(1.75, 28)),
    track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: lightMode ? 0.22 : 0.56,
        depthWrite: false,
      })
    )
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.004;
  group.add(shadowMesh);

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
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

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
  group.add(collar);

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
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  return group;
}

function buildLinearBench(
  aesthetic: RoomAesthetic,
  contactTex: THREE.CanvasTexture,
  disposables: { dispose: () => void }[]
): THREE.Group {
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const lightMode = isLightAesthetic(aesthetic);
  const group = new THREE.Group();

  const shadowMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.8, 1.45)),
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
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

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
  group.add(trim);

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
  seat.castShadow = true;
  seat.receiveShadow = true;
  group.add(seat);

  return group;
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

  // Compute unobstructed, wide gallery geometry + wall & central-axis pedestal placements
  const { wallGroups, pedestalItems, allPlaced, halfX, halfZ } = useMemo(() => {
    const wallWorks = roomArtworks.filter(
      (a) => a.kind === 'collage' || a.kind === 'video'
    );
    const pedestalWorks = roomArtworks.filter(
      (a) => a.kind === 'sculpture-3d' || a.kind === 'installation'
    );

    const byWing = new Map<WingId, Artwork[]>();
    GALLERY_WINGS.forEach((w) => byWing.set(w.id, []));

    if (selectedArtist) {
      wallWorks.forEach((art, idx) => {
        const targetWing = GALLERY_WINGS[idx % GALLERY_WINGS.length].id;
        byWing.get(targetWing)!.push(art);
      });
    } else {
      wallWorks.forEach((art) => {
        const targetWing = byWing.has(art.wing) ? art.wing : 'ultramarine-sanctum';
        byWing.get(targetWing)!.push(art);
      });
    }

    const northCount = byWing.get('ultramarine-sanctum')?.length ?? 0;
    const southCount = byWing.get('nocturne-cuts')?.length ?? 0;
    const eastCount = byWing.get('obsidian-hall')?.length ?? 0;
    const westCount = byWing.get('midnight-analog')?.length ?? 0;

    const maxLongWallWorks = Math.max(2, northCount, southCount);
    const maxShortWallWorks = Math.max(1, eastCount, westCount);

    // Wide, long museum hall (min 38m long x 22m wide) so walls & pedestals never crowd sightlines
    const computedHalfX = Math.max(
      19.0,
      maxLongWallWorks * 3.1 + 8.5,
      pedestalWorks.length * 4.2 + 9.0
    );
    const computedHalfZ = Math.max(11.0, maxShortWallWorks * 2.8 + 6.0);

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
        const viewDist = 4.6;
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

    // Place 3D Sculptures & Relics along the center axis (z = 0) so the ~11m corridors in front of all 4 walls remain completely clear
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
      const viewCamZ = 3.2;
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
      pedestalItems: pedPlaced,
      allPlaced: flatPlaced,
      halfX: computedHalfX,
      halfZ: computedHalfZ,
    };
  }, [roomArtworks, selectedArtist]);

  const callbacksRef = useRef({
    onInspectArtwork,
    artworks,
    isModalOpen,
    wallGroups,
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
    pedestalItems,
    allPlaced,
    halfX,
    halfZ,
    activeRoom,
  };

  // Start visitor in the wide unobstructed North promenade facing the centerpiece
  const cameraTargetRef = useRef({
    x: 0,
    y: 2.35,
    z: -4.2,
    yaw: 0,
    pitch: -0.02,
  });

  const sceneEngineRef = useRef<{
    rebuildExhibition: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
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
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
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

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x7c98ff, 0x050814, 0.8);
    scene.add(hemiLight);

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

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
    let dynamicDisposables: { dispose: () => void }[] = [];
    let hitMeshes: THREE.Mesh[] = [];
    let motesPoints: THREE.Points | null = null;

    const rebuildExhibition = () => {
      frameHandles.forEach((h) => h.dispose());
      frameHandles = [];
      pedestalHandles.forEach((h) => h.dispose());
      pedestalHandles = [];
      dynamicDisposables.forEach((d) => d.dispose());
      dynamicDisposables = [];
      hitMeshes = [];
      motesPoints = null;

      while (exhibitionGroup.children.length > 0) {
        exhibitionGroup.remove(exhibitionGroup.children[0]);
      }

      const {
        wallGroups: groups,
        pedestalItems: peds,
        halfX: hX,
        halfZ: hZ,
        activeRoom: room,
      } = callbacksRef.current;

      const aesthetic = room.aesthetic;
      const lightMode = isLightAesthetic(aesthetic);
      const roomLenX = hX * 2;
      const roomLenZ = hZ * 2;
      const wallHeight = 6.8;

      const bgColor = lightMode
        ? hexToNumber(mixHex('#FFFFFF', aesthetic.wallColor, 0.65))
        : hexToNumber(mixHex('#010105', aesthetic.floorColor, 0.72));
      scene.background = new THREE.Color(bgColor);
      scene.fog = new THREE.FogExp2(
        bgColor,
        lightMode ? Math.min(aesthetic.fogDensity ?? 0.002, 0.004) : aesthetic.fogDensity ?? 0.009
      );

      const accentNum = hexToNumber(aesthetic.accentColor);
      const secondaryNum = hexToNumber(aesthetic.secondaryAccentColor);
      if (lightMode) {
        hemiLight.color.setHex(0xffffff);
        hemiLight.groundColor.setHex(hexToNumber(aesthetic.floorColor));
        hemiLight.intensity = 1.65;
      } else {
        hemiLight.color.setHex(accentNum);
        hemiLight.groundColor.setHex(bgColor);
        hemiLight.intensity = 0.85;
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
          envMapIntensity: lightMode ? 0.14 : 0.18,
          side: THREE.FrontSide,
        })
      );

      const trimMat = trackDyn(
        new THREE.MeshStandardMaterial({
          color: lightMode
            ? hexToNumber(mixHex(aesthetic.wallColor, '#D8D5CC', 0.38))
            : hexToNumber(mixHex('#020308', aesthetic.wallColor, 0.4)),
          roughness: lightMode ? 0.82 : 0.45,
          metalness: lightMode ? 0.04 : 0.45,
          envMapIntensity: lightMode ? 0.15 : 0.35,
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
          envMapIntensity: floorPbr.envMapIntensity,
        })
      );
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.receiveShadow = true;
      exhibitionGroup.add(floorMesh);

      // 2. Vaulted Ceiling (FrontSide downward) + Architectural Lighting Rig
      const ceilingMesh = new THREE.Mesh(
        trackDyn(new THREE.PlaneGeometry(roomLenX, roomLenZ)),
        trackDyn(
          new THREE.MeshStandardMaterial({
            color: lightMode
              ? hexToNumber(mixHex('#FFFFFF', aesthetic.wallColor, 0.3))
              : hexToNumber(mixHex('#010104', aesthetic.wallColor, 0.25)),
            roughness: 0.95,
            metalness: 0.0,
            envMapIntensity: lightMode ? 0.12 : 0.15,
            side: THREE.FrontSide,
          })
        )
      );
      ceilingMesh.rotation.x = Math.PI / 2;
      ceilingMesh.position.y = wallHeight;
      exhibitionGroup.add(ceilingMesh);

      const bayOffsets = [-hX * 0.56, 0, hX * 0.56];
      bayOffsets.forEach((bx, idx) => {
        const bayLight = new THREE.PointLight(
          lightMode ? 0xfffaf2 : accentNum,
          lightMode ? 15 : 22,
          lightMode ? 44 : 32,
          lightMode ? 1.05 : 1.35
        );
        bayLight.position.set(bx, wallHeight - 0.85, 0);
        if (!isSoftwareGl && idx === 1) {
          bayLight.castShadow = true;
          bayLight.shadow.mapSize.width = 1024;
          bayLight.shadow.mapSize.height = 1024;
          bayLight.shadow.bias = -0.001;
        }
        exhibitionGroup.add(bayLight);

        if (aesthetic.ceilingRig === 'oculus-ring' || aesthetic.ceilingRig === 'suspended-halos') {
          const ringRadius = aesthetic.ceilingRig === 'suspended-halos' ? 2.4 : 2.1;
          const ringY =
            aesthetic.ceilingRig === 'suspended-halos' ? wallHeight - 1.15 : wallHeight - 0.06;
          const haloRing = new THREE.Mesh(
            trackDyn(new THREE.TorusGeometry(ringRadius, 0.032, 14, 64)),
            trackDyn(
              new THREE.MeshBasicMaterial({
                color: lightMode ? 0xd8d5cd : accentNum,
              })
            )
          );
          haloRing.rotation.x = Math.PI / 2;
          haloRing.position.set(bx, ringY, 0);
          exhibitionGroup.add(haloRing);
        } else {
          const beamBar = new THREE.Mesh(
            trackDyn(new THREE.BoxGeometry(7.6, 0.06, 0.16)),
            trackDyn(
              new THREE.MeshStandardMaterial({
                color: lightMode ? 0x2c2e33 : secondaryNum,
                emissive: lightMode ? 0x000000 : accentNum,
                emissiveIntensity: lightMode ? 0 : 0.85,
                roughness: 0.6,
              })
            )
          );
          beamBar.position.set(bx, wallHeight - 0.12, 0);
          exhibitionGroup.add(beamBar);
        }
      });

      // 3. Low-Profile Seating Along Center Axis (Positioned cleanly away from 3D pedestals)
      if (aesthetic.seatingStyle !== 'minimal-none') {
        const seatCandidates = [-hX * 0.55, hX * 0.55];
        seatCandidates.forEach((sx) => {
          const overlapsPedestal = peds.some((p) => Math.abs(p.worldX - sx) < 3.6);
          if (overlapsPedestal) return;
          const bench =
            aesthetic.seatingStyle === 'linear-benches'
              ? buildLinearBench(aesthetic, contactShadowTex, dynamicDisposables)
              : buildOctagonalBench(aesthetic, contactShadowTex, dynamicDisposables);
          bench.position.set(sx, 0, 0);
          exhibitionGroup.add(bench);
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
        const wallMesh = new THREE.Mesh(
          trackDyn(new THREE.PlaneGeometry(wg.wallSpan, wallHeight)),
          wallMat
        );
        wallMesh.position.set(0, wallHeight / 2, 0);
        wallMesh.receiveShadow = true;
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
        const count = 160;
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

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();

    let currentHoveredId: string | null = null;
    let lastHoverCheck = 0;

    const dragState = {
      down: false,
      lastX: 0,
      lastY: 0,
      dragDistance: 0,
    };

    const keysDown: Record<string, boolean> = {};

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (callbacksRef.current.isModalOpen) return;
      dragState.down = true;
      dragState.lastX = e.clientX;
      dragState.lastY = e.clientY;
      dragState.dragDistance = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (callbacksRef.current.isModalOpen) return;

      if (dragState.down) {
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
      if (now - lastHoverCheck < 45) return;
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
      const wasClick = dragState.down && dragState.dragDistance < 6;
      dragState.down = false;
      canvas.style.cursor = currentHoveredId ? 'pointer' : 'grab';

      if (!wasClick || callbacksRef.current.isModalOpen) return;

      updateNdc(e.clientX, e.clientY);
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
          target.pitch = foundPlaced.placement === 'pedestal' ? -0.14 : 0.02;
          callbacksRef.current.onInspectArtwork(foundPlaced.artwork);
        }
      }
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

      target.x = THREE.MathUtils.clamp(target.x + forwardX * step, -limitX, limitX);
      target.z = THREE.MathUtils.clamp(target.z + forwardZ * step, -limitZ, limitZ);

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
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastWingReport: WingId = 'ultramarine-sanctum';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      const target = cameraTargetRef.current;

      if (!callbacksRef.current.isModalOpen) {
        const moveSpeed = 6.0 * dt;
        const turnSpeed = 1.65 * dt;
        const limitX = callbacksRef.current.halfX - 2.4;
        const limitZ = callbacksRef.current.halfZ - 2.4;

        const forwardX = -Math.sin(target.yaw);
        const forwardZ = -Math.cos(target.yaw);
        const rightX = Math.cos(target.yaw);
        const rightZ = -Math.sin(target.yaw);

        if (keysDown['KeyW'] || keysDown['ArrowUp']) {
          target.x = THREE.MathUtils.clamp(target.x + forwardX * moveSpeed, -limitX, limitX);
          target.z = THREE.MathUtils.clamp(target.z + forwardZ * moveSpeed, -limitZ, limitZ);
        }
        if (keysDown['KeyS'] || keysDown['ArrowDown']) {
          target.x = THREE.MathUtils.clamp(target.x - forwardX * moveSpeed, -limitX, limitX);
          target.z = THREE.MathUtils.clamp(target.z - forwardZ * moveSpeed, -limitZ, limitZ);
        }
        if (keysDown['KeyA']) {
          target.x = THREE.MathUtils.clamp(target.x - rightX * moveSpeed, -limitX, limitX);
          target.z = THREE.MathUtils.clamp(target.z - rightZ * moveSpeed, -limitZ, limitZ);
        }
        if (keysDown['KeyD']) {
          target.x = THREE.MathUtils.clamp(target.x + rightX * moveSpeed, -limitX, limitX);
          target.z = THREE.MathUtils.clamp(target.z + rightZ * moveSpeed, -limitZ, limitZ);
        }
        if (keysDown['ArrowLeft']) {
          target.yaw += turnSpeed;
        }
        if (keysDown['ArrowRight']) {
          target.yaw -= turnSpeed;
        }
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
        handle.spotLight.intensity = THREE.MathUtils.damp(
          handle.spotLight.intensity,
          isHovered ? handle.baseLightIntensity * 1.35 : handle.baseLightIntensity,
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
        handle.spotLight.intensity = THREE.MathUtils.damp(
          handle.spotLight.intensity,
          isHovered ? handle.baseLightIntensity * 1.4 : handle.baseLightIntensity,
          10,
          dt
        );
      });

      if (motesPoints) {
        motesPoints.rotation.y = elapsed * 0.015;
      }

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

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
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
  }, [wallGroups, pedestalItems, halfX, halfZ, activeRoom]);

  // Position visitor inside unobstructed North promenade facing the primary wall when entering a room
  useEffect(() => {
    const target = cameraTargetRef.current;
    target.x = 0;
    target.y = 2.35;
    target.z = -halfZ + 6.4;
    target.yaw = shortestAngleTarget(target.yaw, 0);
    target.pitch = -0.01;
    setCenterViewMode(false);
  }, [activeRoom.id, halfZ]);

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
      target.x = wt.inwardX === 0 ? 0 : wt.posX + wt.inwardX * 5.8;
      target.z = wt.inwardZ === 0 ? 0 : wt.posZ + wt.inwardZ * 5.8;
      target.yaw = shortestAngleTarget(target.yaw, wt.lookYaw);
      target.pitch = -0.01;
      setCenterViewMode(false);
      setActiveWing(wingId);
    },
    [halfX, halfZ]
  );

  const toggleCenterView = () => {
    const next = !centerViewMode;
    setCenterViewMode(next);
    const target = cameraTargetRef.current;
    if (next) {
      target.x = 0;
      target.z = 3.2;
      target.y = 2.65;
      target.pitch = -0.04;
    } else {
      const wing = GALLERY_WINGS.find((w) => w.id === activeWing) ?? GALLERY_WINGS[0];
      const wt = getRectWallTransform(wing.wall, halfX, halfZ);
      target.x = wt.inwardX === 0 ? 0 : wt.posX + wt.inwardX * 5.8;
      target.z = wt.inwardZ === 0 ? 0 : wt.posZ + wt.inwardZ * 5.8;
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
    target.pitch = nextArt.placement === 'pedestal' ? -0.12 : 0.01;
    setCenterViewMode(false);
  };

  const hoveredArtwork = useMemo(
    () => artworks.find((a) => a.id === hoveredArtworkId) ?? null,
    [artworks, hoveredArtworkId]
  );

  if (webglError) {
    return (
      <main
        className="relative h-screen w-full pt-24 pb-16 px-6 flex flex-col items-center justify-center text-center"
        style={{ backgroundColor: palette.bg }}
      >
        <p
          className="text-xs uppercase tracking-[0.2em]"
          style={{ color: palette.secondaryAccent }}
        >
          Spatial Renderer Unavailable
        </p>
        <h2 className="mt-3 font-serif text-3xl" style={{ color: palette.text }}>
          3D Viewing Engine Could Not Initialize
        </h2>
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-3xl">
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
      className="relative h-screen w-full overflow-hidden"
      style={{ backgroundColor: palette.bg }}
    >
      {/* Dedicated 360° WebGL Long Hall Mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label={`360 Degree Museum Gallery — ${activeRoom.roomTitle}`}
      />

      {/* Active Gallery Room Plate Top-Left */}
      <div
        className="fixed top-20 left-6 z-20 px-4 py-2.5 border flex items-center gap-4"
        style={{
          backgroundColor: palette.surfaceDeep,
          borderColor: palette.border,
        }}
      >
        <div>
          <p
            className="text-[10px] font-mono uppercase tracking-[0.2em] flex items-center gap-1.5"
            style={{ color: palette.secondaryAccent }}
          >
            <span>
              {selectedArtist ? `Artist Monograph · ${selectedArtist}` : activeRoom.artistName}
            </span>
            {!selectedArtist && activeRoom.isExclusiveSanctum && (
              <span
                className="inline-flex items-center gap-1 normal-case tracking-normal"
                style={{ color: palette.mutedText }}
              >
                <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Exclusive</span>
              </span>
            )}
          </p>
          <p
            className="font-serif text-base leading-tight mt-0.5"
            style={{ color: palette.text }}
          >
            {selectedArtist ? `${roomArtworks.length} Catalogued Works` : activeRoom.roomTitle}
          </p>
        </div>

        {selectedArtist ? (
          <button
            type="button"
            onClick={onClearArtistFilter}
            className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] hover:opacity-80"
            style={{ color: palette.text }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Return to Gallery</span>
          </button>
        ) : (
          curatorMode &&
          canEditActiveRoom && (
            <button
              type="button"
              onClick={onOpenRoomDecor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] border transition-colors"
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
          className="pointer-events-none fixed bottom-28 left-1/2 -translate-x-1/2 z-20 px-6 py-2.5 border text-center shadow-2xl"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          <p
            className="font-serif text-lg leading-tight whitespace-nowrap"
            style={{ color: palette.text }}
          >
            {hoveredArtwork.title}
          </p>
          <p
            className="mt-1 text-[10px] font-mono uppercase tracking-[0.18em] whitespace-nowrap"
            style={{ color: palette.secondaryAccent }}
          >
            {hoveredArtwork.accessionNumber} · {hoveredArtwork.artist} · Inspect Work
          </p>
        </div>
      )}

      {/* Registrar Quick-Edit Bar when Hovering in Registrar Mode */}
      {curatorMode && canEditActiveRoom && hoveredArtwork && !isModalOpen && (
        <div
          className="fixed top-20 right-6 z-20 border px-3 py-2 flex items-center gap-2"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          <span className="text-xs max-w-[160px] truncate" style={{ color: palette.text }}>
            {hoveredArtwork.title}
          </span>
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
      )}

      {/* Collapsible Unified Institutional Navigation Dock */}
      <div
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-30 max-w-[95vw] transition-transform duration-300 ${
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
          className={`px-4 sm:px-6 py-2.5 border shadow-2xl flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar transition-opacity duration-200 ${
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
                className="px-2.5 py-1.5 border text-xs bg-transparent focus:outline-none shrink-0"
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
              className="flex items-center gap-3 sm:gap-4 shrink-0"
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
                    className="relative py-1.5 text-left transition-colors whitespace-nowrap shrink-0"
                    style={{
                      color: isActive ? palette.text : palette.mutedText,
                    }}
                  >
                    <span
                      className="font-mono tabular-nums text-[10px] tracking-[0.14em] mr-1.5"
                      style={{ color: palette.secondaryAccent }}
                    >
                      {wing.romanNumeral}
                    </span>
                    <span className="text-[11px] uppercase tracking-[0.12em]">
                      {wing.name}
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

          <div className="flex items-center gap-2 shrink-0">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 border text-[11px] uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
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
                  <span>Elevation View</span>
                </>
              ) : (
                <>
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rotunda Center</span>
                </>
              )}
            </button>

            {curatorMode && canEditActiveRoom && (
              <button
                type="button"
                onClick={() => onOpenAddArtwork(activeWing)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.12em] whitespace-nowrap transition-colors"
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
    </main>
  );
};
