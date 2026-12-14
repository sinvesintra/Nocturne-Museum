import {
  ArtistRoom,
  Artwork,
  ExhibitionConfig,
  GuestbookEntry,
} from '../types/museum';
import {
  DEFAULT_ARTWORKS,
  DEFAULT_EXHIBITION,
  DEFAULT_GUESTBOOK,
  DEFAULT_ROOMS,
} from '../data/defaultExhibition';

const DB_NAME = 'after_hours_museum_db';
const DB_VERSION = 2;
const STORE_NAME = 'museum_state';

const KEYS = {
  SCHEMA_VERSION: 'schema_version',
  ROOMS: 'rooms',
  ARTWORKS: 'artworks',
  EXHIBITION: 'exhibition',
  GUESTBOOK: 'guestbook',
  REMOTE_SYNCED_AT: 'remote_synced_at',
} as const;

const CURRENT_SCHEMA_VERSION = 7;
const LS_FALLBACK_PREFIX = 'after_hours_museum_';
const ACTIVE_ROOM_LS_KEY = 'fondation_nocturne_active_room';
const SYNC_CORE_LS_KEY = 'fondation_nocturne_sync_core_v1';
const SYNC_ARTWORKS_LS_KEY = 'fondation_nocturne_sync_artworks_v1';
const SYNC_GUESTBOOK_LS_KEY = 'fondation_nocturne_sync_guestbook_v1';
const MAX_SYNC_ARTWORKS_CHARS = 1_800_000;

const LEGACY_FAKE_ROOM_IDS = new Set(['room-sora', 'room-herbarium']);
const LEGACY_FAKE_ARTWORK_IDS = new Set([
  'art-installation-prism',
  'art-nocturne-transit',
  'art-analog-echoes',
  'art-video-scanlines',
  'art-sculpture-orrery',
  'art-velvet-orbit',
  'art-solstice-fragment',
  'art-ember-archive',
  'art-video-botanical',
  'art-sculpture-coral',
]);
const LEGACY_FAKE_GUESTBOOK_IDS = new Set(['guest-1', 'guest-2', 'guest-3']);

let dbPromise: Promise<IDBDatabase> | null = null;

function openMuseumDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openMuseumDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = window.localStorage.getItem(`${LS_FALLBACK_PREFIX}${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openMuseumDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      window.localStorage.setItem(`${LS_FALLBACK_PREFIX}${key}`, JSON.stringify(value));
    } catch {
      // Ignore storage quota overflow in fallback
    }
  }
}

export interface LoadedMuseumState {
  rooms: ArtistRoom[];
  artworks: Artwork[];
  exhibition: ExhibitionConfig;
  guestbook: GuestbookEntry[];
}

export interface SyncCachedMuseumState {
  rooms: ArtistRoom[];
  exhibition: ExhibitionConfig | null;
  artworks: Artwork[] | null;
  guestbook: GuestbookEntry[] | null;
}

const MAX_SYNC_CORE_CHARS = 1_800_000;

function writeSyncCore(rooms: ArtistRoom[], exhibition?: ExhibitionConfig): void {
  try {
    let resolvedExhibition = exhibition;
    if (!resolvedExhibition) {
      const existingRaw = window.localStorage.getItem(SYNC_CORE_LS_KEY);
      if (existingRaw) {
        const parsed = JSON.parse(existingRaw) as { exhibition?: ExhibitionConfig };
        resolvedExhibition = parsed?.exhibition;
      }
    }
    const payload = JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      rooms,
      exhibition: resolvedExhibition ?? DEFAULT_EXHIBITION,
      savedAt: Date.now(),
    });
    if (payload.length <= MAX_SYNC_CORE_CHARS) {
      window.localStorage.setItem(SYNC_CORE_LS_KEY, payload);
    } else {
      const compactRooms = rooms.map((r) => ({
        ...r,
        aesthetic: {
          ...r.aesthetic,
          wallImageUrl: undefined,
          floorImageUrl: undefined,
          ceilingImageUrl: undefined,
        },
      }));
      window.localStorage.setItem(
        SYNC_CORE_LS_KEY,
        JSON.stringify({
          schemaVersion: CURRENT_SCHEMA_VERSION,
          rooms: compactRooms,
          exhibition: resolvedExhibition ?? DEFAULT_EXHIBITION,
          savedAt: Date.now(),
        })
      );
    }
  } catch {
    // Ignore localStorage quota or private-mode restrictions
  }
}

function writeSyncExhibition(exhibition: ExhibitionConfig): void {
  try {
    const existingRaw = window.localStorage.getItem(SYNC_CORE_LS_KEY);
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as {
        rooms?: ArtistRoom[];
      };
      if (Array.isArray(parsed?.rooms) && parsed.rooms.length > 0) {
        writeSyncCore(parsed.rooms, exhibition);
        return;
      }
    }
    writeSyncCore(DEFAULT_ROOMS, exhibition);
  } catch {
    // Ignore localStorage errors
  }
}

function writeSyncArtworks(artworks: Artwork[]): void {
  try {
    const serialized = JSON.stringify(artworks);
    if (serialized.length <= MAX_SYNC_ARTWORKS_CHARS) {
      window.localStorage.setItem(SYNC_ARTWORKS_LS_KEY, serialized);
    } else {
      window.localStorage.removeItem(SYNC_ARTWORKS_LS_KEY);
    }
  } catch {
    try {
      window.localStorage.removeItem(SYNC_ARTWORKS_LS_KEY);
    } catch {
      // Ignore
    }
  }
}

function writeSyncGuestbook(guestbook: GuestbookEntry[]): void {
  try {
    window.localStorage.setItem(SYNC_GUESTBOOK_LS_KEY, JSON.stringify(guestbook.slice(0, 100)));
  } catch {
    // Ignore localStorage quota overflow
  }
}

export function loadSyncMuseumState(): SyncCachedMuseumState | null {
  try {
    const rawCore = window.localStorage.getItem(SYNC_CORE_LS_KEY);
    if (!rawCore) return null;
    const parsedCore = JSON.parse(rawCore) as {
      schemaVersion?: number;
      rooms?: ArtistRoom[];
      exhibition?: ExhibitionConfig;
    };
    if (
      parsedCore.schemaVersion !== CURRENT_SCHEMA_VERSION ||
      !Array.isArray(parsedCore.rooms) ||
      parsedCore.rooms.length === 0
    ) {
      return null;
    }

    let artworks: Artwork[] | null = null;
    try {
      const rawArtworks = window.localStorage.getItem(SYNC_ARTWORKS_LS_KEY);
      if (rawArtworks) {
        const parsedArtworks = JSON.parse(rawArtworks) as Artwork[];
        if (Array.isArray(parsedArtworks) && parsedArtworks.length > 0) {
          artworks = parsedArtworks.map((a) =>
            normalizeLoadedArtwork(a, parsedCore.rooms![0].id)
          );
        }
      }
    } catch {
      artworks = null;
    }

    let guestbook: GuestbookEntry[] | null = null;
    try {
      const rawGuestbook = window.localStorage.getItem(SYNC_GUESTBOOK_LS_KEY);
      if (rawGuestbook) {
        const parsedGuestbook = JSON.parse(rawGuestbook) as GuestbookEntry[];
        if (Array.isArray(parsedGuestbook)) {
          guestbook = parsedGuestbook;
        }
      }
    } catch {
      guestbook = null;
    }

    return {
      rooms: parsedCore.rooms,
      exhibition: parsedCore.exhibition ?? null,
      artworks,
      guestbook,
    };
  } catch {
    return null;
  }
}

export function getSavedActiveRoomId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_ROOM_LS_KEY);
  } catch {
    return null;
  }
}

export function saveActiveRoomId(roomId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_ROOM_LS_KEY, roomId);
  } catch {
    // Ignore storage restrictions
  }
}

export async function persistRemoteSnapshot(snapshot: LoadedMuseumState): Promise<void> {
  writeSyncCore(snapshot.rooms, snapshot.exhibition);
  writeSyncArtworks(snapshot.artworks);
  writeSyncGuestbook(snapshot.guestbook);
  await Promise.all([
    idbSet(KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION),
    idbSet(KEYS.ROOMS, snapshot.rooms),
    idbSet(KEYS.ARTWORKS, snapshot.artworks),
    idbSet(KEYS.EXHIBITION, snapshot.exhibition),
    idbSet(KEYS.GUESTBOOK, snapshot.guestbook),
    idbSet(KEYS.REMOTE_SYNCED_AT, Date.now()),
  ]);
}

export function normalizeLoadedArtwork(art: Artwork, fallbackRoomId: string): Artwork {
  return {
    ...art,
    roomId: art.roomId || fallbackRoomId,
    kind: art.kind || 'collage',
    placement:
      art.placement ||
      (art.kind === 'sculpture-3d' || art.kind === 'installation' || art.kind === 'book'
        ? 'pedestal'
        : 'wall'),
  };
}

export async function loadMuseumState(): Promise<LoadedMuseumState> {
  const [storedVersion, storedRooms, storedArtworks, storedExhibition, storedGuestbook] =
    await Promise.all([
      idbGet<number>(KEYS.SCHEMA_VERSION),
      idbGet<ArtistRoom[]>(KEYS.ROOMS),
      idbGet<Artwork[]>(KEYS.ARTWORKS),
      idbGet<ExhibitionConfig>(KEYS.EXHIBITION),
      idbGet<GuestbookEntry[]>(KEYS.GUESTBOOK),
    ]);

  let rooms =
    Array.isArray(storedRooms) && storedRooms.length > 0 ? storedRooms : DEFAULT_ROOMS;

  let artworks =
    Array.isArray(storedArtworks) && storedArtworks.length > 0
      ? storedArtworks.map((a) => normalizeLoadedArtwork(a, rooms[0].id))
      : DEFAULT_ARTWORKS;

  // Schema upgrade merging new seeded rooms, exclusive ownership flags, ceiling/chandelier defaults, and interactive book
  if ((storedVersion ?? 1) < CURRENT_SCHEMA_VERSION) {
    const cleanedRooms = rooms.filter((rm) => !LEGACY_FAKE_ROOM_IDS.has(rm.id));
    const roomIds = new Set(cleanedRooms.map((r) => r.id));

    const mergedRooms: ArtistRoom[] = cleanedRooms.map((rm): ArtistRoom => {
      if (rm.id === 'room-collective') {
        const upgradePreset = rm.aesthetic?.presetId === 'ultramarine-sanctum';
        return {
          ...rm,
          ownerUid:
            rm.ownerUid && rm.ownerUid !== 'RESERVED_SINVESINTRA'
              ? rm.ownerUid
              : 'RESERVED_SINVESINTRA',
          ownerHandle: 'sinvesintra',
          artistName: rm.artistName === 'Atelier Nocturne' ? 'sinvesintra' : rm.artistName,
          isExclusiveSanctum: true,
          isPublic: true,
          aesthetic: upgradePreset
            ? DEFAULT_ROOMS[0].aesthetic
            : {
                ...rm.aesthetic,
                ceilingPattern: rm.aesthetic.ceilingPattern ?? 'coffered-caissons',
                ceilingColor: rm.aesthetic.ceilingColor ?? rm.aesthetic.wallColor,
              },
        };
      }
      return {
        ...rm,
        aesthetic: {
          ...rm.aesthetic,
          ceilingPattern: rm.aesthetic.ceilingPattern ?? 'coffered-caissons',
          ceilingColor: rm.aesthetic.ceilingColor ?? rm.aesthetic.wallColor,
        },
      };
    });
    DEFAULT_ROOMS.forEach((defRoom) => {
      if (!roomIds.has(defRoom.id)) {
        mergedRooms.push(defRoom);
      }
    });
    rooms = mergedRooms;

    const cleanedArtworks = artworks.filter(
      (art) => !LEGACY_FAKE_ARTWORK_IDS.has(art.id) && !LEGACY_FAKE_ROOM_IDS.has(art.roomId)
    );
    const existingIds = new Set(cleanedArtworks.map((a) => a.id));
    const mergedArtworks = [...cleanedArtworks];
    DEFAULT_ARTWORKS.forEach((defArt) => {
      if (!existingIds.has(defArt.id)) {
        mergedArtworks.push(defArt);
      } else {
        const idx = mergedArtworks.findIndex((a) => a.id === defArt.id);
        if (idx >= 0) {
          mergedArtworks[idx] = {
            ...mergedArtworks[idx],
            roomId: defArt.roomId,
            artist:
              mergedArtworks[idx].artist === 'Atelier Nocturne'
                ? defArt.artist
                : mergedArtworks[idx].artist,
            kind: mergedArtworks[idx].kind || defArt.kind,
            placement: mergedArtworks[idx].placement || defArt.placement,
          };
        }
      }
    });
    artworks = mergedArtworks;

    const cleanedGuestbook = Array.isArray(storedGuestbook)
      ? storedGuestbook.filter((entry) => !LEGACY_FAKE_GUESTBOOK_IDS.has(entry.id))
      : DEFAULT_GUESTBOOK;

    const upgradedExhibition =
      !storedExhibition ||
      /Fragments & Friends|Permanent & Resident Galleries/i.test(
        `${storedExhibition.title} ${storedExhibition.curatorCredit}`
      )
        ? DEFAULT_EXHIBITION
        : storedExhibition;

    await Promise.all([
      idbSet(KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION),
      idbSet(KEYS.ROOMS, rooms),
      idbSet(KEYS.ARTWORKS, artworks),
      idbSet(KEYS.EXHIBITION, upgradedExhibition),
      idbSet(KEYS.GUESTBOOK, cleanedGuestbook),
    ]);

    writeSyncCore(rooms, upgradedExhibition);
    writeSyncArtworks(artworks);
    writeSyncGuestbook(cleanedGuestbook);

    return {
      rooms,
      artworks,
      exhibition: upgradedExhibition,
      guestbook: cleanedGuestbook,
    };
  }

  const resolvedExhibition = storedExhibition ?? DEFAULT_EXHIBITION;
  const resolvedGuestbook =
    Array.isArray(storedGuestbook) && storedGuestbook.length > 0
      ? storedGuestbook
      : DEFAULT_GUESTBOOK;

  if (Array.isArray(storedRooms) && storedRooms.length > 0) {
    writeSyncCore(rooms, resolvedExhibition);
    writeSyncArtworks(artworks);
    writeSyncGuestbook(resolvedGuestbook);
  }

  return {
    rooms,
    artworks,
    exhibition: resolvedExhibition,
    guestbook: resolvedGuestbook,
  };
}

export async function saveRooms(rooms: ArtistRoom[]): Promise<void> {
  writeSyncCore(rooms);
  await idbSet(KEYS.ROOMS, rooms);
}

export async function saveArtworks(artworks: Artwork[]): Promise<void> {
  writeSyncArtworks(artworks);
  await idbSet(KEYS.ARTWORKS, artworks);
}

export async function saveExhibitionConfig(config: ExhibitionConfig): Promise<void> {
  writeSyncExhibition(config);
  await idbSet(KEYS.EXHIBITION, config);
}

export async function saveGuestbook(entries: GuestbookEntry[]): Promise<void> {
  writeSyncGuestbook(entries);
  await idbSet(KEYS.GUESTBOOK, entries);
}

export async function resetMuseumToDefault(): Promise<LoadedMuseumState> {
  writeSyncCore(DEFAULT_ROOMS, DEFAULT_EXHIBITION);
  writeSyncArtworks(DEFAULT_ARTWORKS);
  writeSyncGuestbook(DEFAULT_GUESTBOOK);
  await Promise.all([
    idbSet(KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION),
    idbSet(KEYS.ROOMS, DEFAULT_ROOMS),
    idbSet(KEYS.ARTWORKS, DEFAULT_ARTWORKS),
    idbSet(KEYS.EXHIBITION, DEFAULT_EXHIBITION),
    idbSet(KEYS.GUESTBOOK, DEFAULT_GUESTBOOK),
  ]);
  return {
    rooms: DEFAULT_ROOMS,
    artworks: DEFAULT_ARTWORKS,
    exhibition: DEFAULT_EXHIBITION,
    guestbook: DEFAULT_GUESTBOOK,
  };
}

export async function cacheLocalMedia(
  artworkId: string,
  payload: { videoUrl?: string; modelUrl?: string }
): Promise<void> {
  await idbSet(`media_${artworkId}`, payload);
}

export async function loadLocalMedia(
  artworkId: string
): Promise<{ videoUrl?: string; modelUrl?: string } | null> {
  return idbGet<{ videoUrl?: string; modelUrl?: string }>(`media_${artworkId}`);
}

export function readImageFileAsDataUrl(file: File): Promise<{
  dataUrl: string;
  aspectRatio: 'portrait' | 'landscape' | 'square';
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const ratio = img.width / img.height;
        const aspectRatio: 'portrait' | 'landscape' | 'square' =
          ratio > 1.12 ? 'landscape' : ratio < 0.88 ? 'portrait' : 'square';

        const maxDim = 1280;
        const scale =
          img.width <= maxDim && img.height <= maxDim
            ? 1
            : Math.min(maxDim / img.width, maxDim / img.height);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        if (scale === 1 && result.length <= 420000) {
          resolve({ dataUrl: result, aspectRatio });
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: result, aspectRatio });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        // Preserve PNG transparency when small enough, otherwise encode high-craft JPEG to fit Firestore doc limits
        if (file.type === 'image/png') {
          const pngUrl = canvas.toDataURL('image/png');
          if (pngUrl.length <= 450000) {
            resolve({ dataUrl: pngUrl, aspectRatio });
            return;
          }
        }

        let quality = 0.86;
        let encoded = canvas.toDataURL('image/jpeg', quality);
        while (encoded.length > 480000 && quality > 0.48) {
          quality -= 0.1;
          encoded = canvas.toDataURL('image/jpeg', quality);
        }
        resolve({ dataUrl: encoded, aspectRatio });
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function readSurfaceImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.onload = () => {
      const result = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const MAX_CHARS = 230000;
        if (
          img.width <= 1024 &&
          img.height <= 1024 &&
          result.length <= MAX_CHARS
        ) {
          resolve(result);
          return;
        }

        const tryEncode = (maxDim: number, fallbackBg: string): string | null => {
          const scale =
            img.width <= maxDim && img.height <= maxDim
              ? 1
              : Math.min(maxDim / img.width, maxDim / img.height);
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;

          if (file.type === 'image/png') {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= MAX_CHARS) return pngUrl;
            ctx.clearRect(0, 0, targetW, targetH);
          }

          ctx.fillStyle = fallbackBg;
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          let quality = 0.86;
          let encoded = canvas.toDataURL('image/jpeg', quality);
          while (encoded.length > MAX_CHARS && quality > 0.44) {
            quality -= 0.08;
            encoded = canvas.toDataURL('image/jpeg', quality);
          }
          return encoded.length <= MAX_CHARS ? encoded : null;
        };

        const encoded =
          tryEncode(1024, '#e6e3dc') ??
          tryEncode(768, '#e6e3dc') ??
          tryEncode(512, '#e6e3dc');

        resolve(encoded ?? result.slice(0, MAX_CHARS));
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function readBinaryMediaAsDataUrl(
  file: File,
  maxBytes = 40 * 1024 * 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(
        new Error(
          `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Please keep uploaded videos or 3D models under ${Math.round(
            maxBytes / (1024 * 1024)
          )} MB.`
        )
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected media file.'));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });
}

