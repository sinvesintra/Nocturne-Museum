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
} as const;

const CURRENT_SCHEMA_VERSION = 5;
const LS_FALLBACK_PREFIX = 'after_hours_museum_';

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

function openMuseumDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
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
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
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

export function normalizeLoadedArtwork(art: Artwork, fallbackRoomId: string): Artwork {
  return {
    ...art,
    roomId: art.roomId || fallbackRoomId,
    kind: art.kind || 'collage',
    placement:
      art.placement ||
      (art.kind === 'sculpture-3d' || art.kind === 'installation' ? 'pedestal' : 'wall'),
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

  // Schema upgrade merging new seeded rooms, exclusive ownership flags, and purging deprecated fake artist seeds while keeping real user content
  if ((storedVersion ?? 1) < CURRENT_SCHEMA_VERSION) {
    const cleanedRooms = rooms.filter((rm) => !LEGACY_FAKE_ROOM_IDS.has(rm.id));
    const roomIds = new Set(cleanedRooms.map((r) => r.id));

    const mergedRooms = cleanedRooms.map((rm) => {
      if (rm.id === 'room-collective') {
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
        };
      }
      return rm;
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

    return {
      rooms,
      artworks,
      exhibition: upgradedExhibition,
      guestbook: cleanedGuestbook,
    };
  }

  return {
    rooms,
    artworks,
    exhibition: storedExhibition ?? DEFAULT_EXHIBITION,
    guestbook:
      Array.isArray(storedGuestbook) && storedGuestbook.length > 0
        ? storedGuestbook
        : DEFAULT_GUESTBOOK,
  };
}

export async function saveRooms(rooms: ArtistRoom[]): Promise<void> {
  await idbSet(KEYS.ROOMS, rooms);
}

export async function saveArtworks(artworks: Artwork[]): Promise<void> {
  await idbSet(KEYS.ARTWORKS, artworks);
}

export async function saveExhibitionConfig(config: ExhibitionConfig): Promise<void> {
  await idbSet(KEYS.EXHIBITION, config);
}

export async function saveGuestbook(entries: GuestbookEntry[]): Promise<void> {
  await idbSet(KEYS.GUESTBOOK, entries);
}

export async function resetMuseumToDefault(): Promise<LoadedMuseumState> {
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

