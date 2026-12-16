import { User } from 'firebase/auth';
import {
  DEFAULT_EXHIBITION,
  DEFAULT_GUESTBOOK,
  EXCLUSIVE_SANCTUM_ROOM_ID,
  FOUNDER_EMAIL,
  ROOM_AESTHETIC_PRESETS,
} from '../data/defaultExhibition';
import {
  ArtistAccount,
  ArtistRoom,
  Artwork,
  ExhibitionConfig,
  GuestbookEntry,
  MuseumExportBundle,
  RoomAesthetic,
} from '../types/museum';
import firebaseConfig from '../../firebase-applet-config.json';
import { authFetch } from './client';

export function isFounderUser(user: User | null): boolean {
  return Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === FOUNDER_EMAIL.toLowerCase()
  );
}

export function isExclusiveSanctumRoom(room: ArtistRoom): boolean {
  return room.id === EXCLUSIVE_SANCTUM_ROOM_ID || Boolean(room.isExclusiveSanctum);
}

export function canUserEditRoom(room: ArtistRoom, user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  if (isFounderUser(user)) return true;
  if (isExclusiveSanctumRoom(room)) {
    return false;
  }
  return room.ownerUid === user.uid;
}

export function isUltramarineTitleBlocked(title: string, user: User | null): boolean {
  if (isFounderUser(user)) return false;
  return /(ultramarine|rose)\s+sanctum/i.test(title);
}

export interface RemoteMuseumSnapshot {
  rooms: ArtistRoom[];
  artworks: Artwork[];
  exhibition: ExhibitionConfig;
  guestbook: GuestbookEntry[];
  remoteRoomIds: Set<string>;
}

export interface RemoteMuseumFetchResult {
  snapshot: RemoteMuseumSnapshot | null;
  errorReason: 'quota' | 'error' | null;
}

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const errMsg =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : fallbackError;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function fetchPublicMuseumData(): Promise<RemoteMuseumFetchResult> {
  try {
    const res = await fetch('/api/museum', {
      method: 'GET',
      cache: 'no-store',
    });
    const data = await parseJsonResponse<{
      rooms: ArtistRoom[];
      artworks: Artwork[];
      exhibition: ExhibitionConfig;
      guestbook: GuestbookEntry[];
    }>(res, 'Unable to load museum catalogue.');

    const rooms: ArtistRoom[] = (data.rooms ?? []).map((rm) => ({
      ...rm,
      aesthetic: {
        ...ROOM_AESTHETIC_PRESETS[0].aesthetic,
        ...(rm.aesthetic || {}),
      },
    }));

    const remoteRoomIds = new Set(rooms.map((r) => r.id));

    return {
      snapshot: {
        rooms,
        artworks: data.artworks ?? [],
        exhibition: data.exhibition ?? DEFAULT_EXHIBITION,
        guestbook: data.guestbook ?? DEFAULT_GUESTBOOK,
        remoteRoomIds,
      },
      errorReason: null,
    };
  } catch (err) {
    console.warn('Unable to fetch museum catalogue from server.', err);
    return { snapshot: null, errorReason: 'error' };
  }
}

export async function fetchArtistAccount(_uid: string): Promise<ArtistAccount | null> {
  const res = await authFetch('/api/auth/me', {
    method: 'GET',
    cache: 'no-store',
  });
  const data = await parseJsonResponse<{ account: ArtistAccount | null }>(
    res,
    'Unable to load artist account.'
  );
  return data.account ?? null;
}

export async function bootstrapFounderAccountAndSanctum(
  user: User
): Promise<ArtistAccount> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may claim the Rose Sanctum.');
  }

  const res = await authFetch('/api/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const data = await parseJsonResponse<{ account: ArtistAccount }>(
    res,
    'Unable to initialize curator profile.'
  );
  return data.account;
}

export async function registerArtistWithCustomRoom(
  user: User,
  input: {
    artistName: string;
    roomTitle: string;
    subtitle: string;
    curatorialStatement: string;
    aesthetic: RoomAesthetic;
  }
): Promise<{ account: ArtistAccount; room: ArtistRoom }> {
  if (!user.emailVerified) {
    throw new Error('A verified Google account is required to register a gallery.');
  }
  if (isUltramarineTitleBlocked(input.roomTitle, user)) {
    throw new Error('Rose Sanctum is reserved exclusively for sinvesintra.');
  }

  const res = await authFetch('/api/auth/register-room', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ account: ArtistAccount; room: ArtistRoom }>(
    res,
    'Unable to register gallery room.'
  );
}

export async function saveRoomToFirestore(
  room: ArtistRoom,
  user: User,
  _isNew: boolean
): Promise<void> {
  if (isUltramarineTitleBlocked(room.roomTitle, user) && !isFounderUser(user)) {
    throw new Error('The title "Rose Sanctum" is reserved for sinvesintra.');
  }

  const res = await authFetch(`/api/rooms/${encodeURIComponent(room.id)}`, {
    method: 'PUT',
    body: JSON.stringify(room),
  });
  await parseJsonResponse<{ room: ArtistRoom }>(res, 'Unable to save gallery chamber.');
}

export async function deleteRoomFromFirestore(roomId: string): Promise<void> {
  if (roomId === EXCLUSIVE_SANCTUM_ROOM_ID) {
    throw new Error('Gallery I — Rose Sanctum cannot be decommissioned.');
  }
  const res = await authFetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ deleted: boolean }>(res, 'Unable to delete gallery chamber.');
}

export async function saveArtworkToFirestore(
  artwork: Artwork,
  _user: User,
  _isNew: boolean,
  sortOrder: number,
  parentRoom?: ArtistRoom
): Promise<void> {
  const res = await authFetch(`/api/artworks/${encodeURIComponent(artwork.id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      artwork,
      sortOrder,
      parentRoom,
    }),
  });
  await parseJsonResponse<{ artwork: Artwork }>(res, 'Unable to save artwork.');
}

export async function deleteArtworkFromFirestore(artworkId: string): Promise<void> {
  const res = await authFetch(`/api/artworks/${encodeURIComponent(artworkId)}`, {
    method: 'DELETE',
  });
  await parseJsonResponse<{ deleted: boolean }>(res, 'Unable to remove artwork.');
}

export async function saveGuestbookToFirestore(
  entry: GuestbookEntry,
  _user: User
): Promise<void> {
  const res = await authFetch('/api/guestbook', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
  await parseJsonResponse<{ entry: GuestbookEntry }>(
    res,
    'Unable to record visitor ledger entry.'
  );
}

export async function saveExhibitionToFirestore(
  config: ExhibitionConfig,
  user: User
): Promise<void> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may edit global foyer exhibition metadata.');
  }
  const res = await authFetch('/api/exhibition', {
    method: 'PUT',
    body: JSON.stringify(config),
  });
  await parseJsonResponse<{ exhibition: ExhibitionConfig }>(
    res,
    'Unable to update exhibition metadata.'
  );
}

export function subscribeToMuseumRealtime(
  onUpdate: (snapshot: RemoteMuseumSnapshot) => void
): () => void {
  let active = true;
  const intervalId = window.setInterval(() => {
    if (!active || document.visibilityState !== 'visible') return;
    void fetchPublicMuseumData().then((res) => {
      if (active && res.snapshot) {
        onUpdate(res.snapshot);
      }
    });
  }, 30_000);

  return () => {
    active = false;
    window.clearInterval(intervalId);
  };
}

export async function transferRoomOwnership(
  roomId: string,
  newOwnerUid: string,
  newOwnerHandle: string,
  _user: User
): Promise<void> {
  const res = await authFetch(`/api/rooms/${encodeURIComponent(roomId)}/transfer`, {
    method: 'POST',
    body: JSON.stringify({ newOwnerUid, newOwnerHandle }),
  });
  await parseJsonResponse<{ transferred: boolean }>(
    res,
    'Unable to transfer gallery ownership.'
  );
}

export async function importArchiveBundleToCloudSql(
  bundle: MuseumExportBundle,
  user: User
): Promise<{
  importedRooms: number;
  importedArtworks: number;
  importedGuestbook: number;
}> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may import an exhibition archive into the shared database.');
  }
  const res = await authFetch('/api/admin/import-bundle', {
    method: 'POST',
    body: JSON.stringify(bundle),
  });
  return parseJsonResponse<{
    importedRooms: number;
    importedArtworks: number;
    importedGuestbook: number;
  }>(res, 'Unable to import archive into Cloud SQL.');
}

function legacyTsToMs(val: unknown, fallback: number): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? fallback : parsed;
  }
  return fallback;
}

function legacyTsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function migrateFromLegacyFirestore(user: User): Promise<{
  importedRooms: number;
  importedArtworks: number;
  importedGuestbook: number;
}> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may run the legacy database migration.');
  }

  const [{ getApp }, firestoreMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/firestore'),
  ]);
  const {
    collection,
    doc,
    getDocFromServer,
    getDocsFromServer,
    getFirestore,
    limit,
    query,
    where,
  } = firestoreMod;

  const legacyDb = getFirestore(getApp(), firebaseConfig.firestoreDatabaseId);

  try {
    const [roomsSnap, artworksSnap, guestbookSnap, exhibitionSnap] = await Promise.all([
      getDocsFromServer(
        query(collection(legacyDb, 'rooms'), where('isPublic', '==', true), limit(100))
      ),
      getDocsFromServer(
        query(collection(legacyDb, 'artworks'), where('isPublic', '==', true), limit(250))
      ),
      getDocsFromServer(
        query(collection(legacyDb, 'guestbook'), where('isPublic', '==', true), limit(100))
      ),
      getDocFromServer(doc(legacyDb, 'exhibition', 'main')).catch(() => null),
    ]);

    const rooms: ArtistRoom[] = roomsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerUid: String(data.ownerUid ?? user.uid),
        ownerHandle: String(data.ownerHandle ?? data.artistName ?? 'Artist'),
        isExclusiveSanctum: Boolean(data.isExclusiveSanctum),
        isPublic: true,
        artistName: String(data.artistName ?? 'Artist'),
        roomTitle: String(data.roomTitle ?? 'Untitled Gallery'),
        subtitle: String(data.subtitle ?? ''),
        curatorialStatement: String(data.curatorialStatement ?? ''),
        aesthetic: {
          ...ROOM_AESTHETIC_PRESETS[0].aesthetic,
          ...((data.aesthetic || {}) as RoomAesthetic),
        },
        createdAt: legacyTsToMs(data.createdAt, Date.now()),
      };
    });

    const artworks: Artwork[] = artworksSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        roomId: String(data.roomId ?? ''),
        ownerUid: String(data.ownerUid ?? user.uid),
        isPublic: true,
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 1000,
        kind: (data.kind as Artwork['kind']) ?? 'collage',
        placement: (data.placement as 'wall' | 'pedestal') ?? 'wall',
        accessionNumber: String(data.accessionNumber ?? 'FN.2026'),
        title: String(data.title ?? 'Untitled'),
        artist: String(data.artist ?? 'Artist'),
        year: String(data.year ?? '2026'),
        medium: String(data.medium ?? 'Mixed media'),
        dimensions: String(data.dimensions ?? 'Variable'),
        artistNote: String(data.artistNote ?? ''),
        imageUrl: String(data.imageUrl ?? ''),
        videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : undefined,
        videoPreset: data.videoPreset as Artwork['videoPreset'],
        modelUrl: typeof data.modelUrl === 'string' ? data.modelUrl : undefined,
        sculpturePreset: data.sculpturePreset as Artwork['sculpturePreset'],
        hasVitrine: typeof data.hasVitrine === 'boolean' ? data.hasVitrine : undefined,
        accentColor: typeof data.accentColor === 'string' ? data.accentColor : undefined,
        bookCoverColor:
          typeof data.bookCoverColor === 'string' ? data.bookCoverColor : undefined,
        bookSubtitle:
          typeof data.bookSubtitle === 'string' ? data.bookSubtitle : undefined,
        bookChapters: Array.isArray(data.bookChapters)
          ? (data.bookChapters as Artwork['bookChapters'])
          : undefined,
        wing: (data.wing as Artwork['wing']) ?? 'ultramarine-sanctum',
        frameStyle: (data.frameStyle as Artwork['frameStyle']) ?? 'matte-obsidian',
        matStyle: (data.matStyle as Artwork['matStyle']) ?? 'none',
        spotlightIntensity:
          typeof data.spotlightIntensity === 'number' ? data.spotlightIntensity : 1.15,
        displayScale:
          typeof data.displayScale === 'number' ? data.displayScale : undefined,
        aspectRatio: data.aspectRatio as Artwork['aspectRatio'],
        createdAt: legacyTsToMs(data.createdAt, Date.now()),
      };
    });

    const guestbook: GuestbookEntry[] = guestbookSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: String(data.authorUid ?? user.uid),
        isPublic: true,
        author: String(data.author ?? 'Visitor'),
        message: String(data.message ?? ''),
        favoriteArtworkTitle:
          typeof data.favoriteArtworkTitle === 'string' && data.favoriteArtworkTitle
            ? data.favoriteArtworkTitle
            : undefined,
        roomTitle:
          typeof data.roomTitle === 'string' && data.roomTitle ? data.roomTitle : undefined,
        stamp: typeof data.stamp === 'string' && data.stamp ? data.stamp : undefined,
        createdAt: legacyTsToIso(data.createdAt),
      };
    });

    const exhData = exhibitionSnap && exhibitionSnap.exists() ? exhibitionSnap.data() : null;
    const exhibition: ExhibitionConfig = exhData
      ? {
          title: String(exhData.title ?? DEFAULT_EXHIBITION.title),
          subtitle: String(exhData.subtitle ?? DEFAULT_EXHIBITION.subtitle),
          curatorialStatement: String(
            exhData.curatorialStatement ?? DEFAULT_EXHIBITION.curatorialStatement
          ),
          curatorCredit: String(exhData.curatorCredit ?? DEFAULT_EXHIBITION.curatorCredit),
          seasonLabel: String(exhData.seasonLabel ?? DEFAULT_EXHIBITION.seasonLabel),
        }
      : DEFAULT_EXHIBITION;

    const bundle: MuseumExportBundle = {
      version: 2,
      exportedAt: new Date().toISOString(),
      exhibition,
      rooms,
      artworks,
      guestbook,
    };

    return await importArchiveBundleToCloudSql(bundle, user);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('resource-exhausted') ||
      msg.includes('Quota limit exceeded') ||
      msg.includes('quota')
    ) {
      throw new Error(
        'The old Firestore database daily free read quota is currently exhausted and resets at midnight Pacific. Try again after midnight Pacific, or use Export Archive -> Import JSON if a browser still has your cached copy.'
      );
    }
    throw err;
  }
}
