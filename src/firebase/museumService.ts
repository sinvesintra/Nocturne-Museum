import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_ARTWORKS,
  DEFAULT_EXHIBITION,
  DEFAULT_GUESTBOOK,
  DEFAULT_ROOMS,
  EXCLUSIVE_SANCTUM_ROOM_ID,
  FOUNDER_EMAIL,
} from '../data/defaultExhibition';
import {
  ArtistAccount,
  ArtistRoom,
  Artwork,
  ExhibitionConfig,
  GuestbookEntry,
  RoomAesthetic,
} from '../types/museum';
import { auth, db, handleFirestoreError, OperationType } from './client';
import { cacheLocalMedia, loadLocalMedia } from '../utils/storage';

const MAX_INLINE_DATA_CHARS = 700000;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('resource-exhausted') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('quota')
  );
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned || `id-${Date.now()}`;
}

function clampStr(value: string | undefined, max: number, fallback = ''): string {
  const str = (value ?? '').trim();
  const resolved = str.length > 0 ? str : fallback.trim();
  return resolved.slice(0, max);
}

function timestampToMs(val: unknown, fallback: number): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? fallback : parsed;
  }
  return fallback;
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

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
  if (isExclusiveSanctumRoom(room)) {
    return isFounderUser(user);
  }
  return room.ownerUid === user.uid || isFounderUser(user);
}

export function isUltramarineTitleBlocked(title: string, user: User | null): boolean {
  if (isFounderUser(user)) return false;
  return /ultramarine\s+sanctum/i.test(title);
}

export interface RemoteMuseumSnapshot {
  rooms: ArtistRoom[];
  artworks: Artwork[];
  exhibition: ExhibitionConfig;
  guestbook: GuestbookEntry[];
  remoteRoomIds: Set<string>;
}

export async function fetchPublicMuseumData(): Promise<RemoteMuseumSnapshot | null> {
  try {
    const [roomsSnap, artworksSnap, guestbookSnap, exhibitionSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'rooms'), where('isPublic', '==', true), limit(100))
      ).catch((err) => {
        if (isQuotaError(err)) throw err;
        return handleFirestoreError(err, OperationType.LIST, 'rooms');
      }),
      getDocs(
        query(collection(db, 'artworks'), where('isPublic', '==', true), limit(250))
      ).catch((err) => {
        if (isQuotaError(err)) throw err;
        return handleFirestoreError(err, OperationType.LIST, 'artworks');
      }),
      getDocs(
        query(collection(db, 'guestbook'), where('isPublic', '==', true), limit(100))
      ).catch((err) => {
        if (isQuotaError(err)) throw err;
        return handleFirestoreError(err, OperationType.LIST, 'guestbook');
      }),
      getDoc(doc(db, 'exhibition', 'main')).catch(() => null),
    ]);

    const remoteRoomsMap = new Map<string, ArtistRoom>();
    const remoteRoomIds = new Set<string>();

    roomsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const room: ArtistRoom = {
        id: docSnap.id,
        ownerUid: String(data.ownerUid ?? ''),
        ownerHandle: String(data.ownerHandle ?? data.artistName ?? ''),
        isExclusiveSanctum: Boolean(data.isExclusiveSanctum),
        isPublic: data.isPublic !== false,
        artistName: String(data.artistName ?? 'Artist'),
        roomTitle: String(data.roomTitle ?? 'Untitled Gallery'),
        subtitle: String(data.subtitle ?? ''),
        curatorialStatement: String(data.curatorialStatement ?? ''),
        aesthetic: data.aesthetic as RoomAesthetic,
        createdAt: timestampToMs(data.createdAt, Date.now()),
      };
      remoteRoomsMap.set(room.id, room);
      remoteRoomIds.add(room.id);
    });

    // Merge seeded permanent rooms with remote Firestore rooms (remote overrides same ID)
    const mergedRoomsMap = new Map<string, ArtistRoom>();
    DEFAULT_ROOMS.forEach((r) => mergedRoomsMap.set(r.id, r));
    remoteRoomsMap.forEach((r, id) => mergedRoomsMap.set(id, r));
    const rooms = Array.from(mergedRoomsMap.values()).sort(
      (a, b) => a.createdAt - b.createdAt
    );

    const remoteArtworksMap = new Map<string, Artwork>();
    const artworkEntries = await Promise.all(
      artworksSnap.docs.map(async (docSnap) => {
        const data = docSnap.data();
        const kind = data.kind as Artwork['kind'];
        const needsLocalMedia =
          (kind === 'video' && !data.videoUrl) ||
          ((kind === 'sculpture-3d' || kind === 'installation') && !data.modelUrl);
        const localBin = needsLocalMedia ? await loadLocalMedia(docSnap.id) : null;

        const art: Artwork = {
          id: docSnap.id,
          roomId: String(data.roomId ?? DEFAULT_ROOMS[0].id),
          ownerUid: String(data.ownerUid ?? ''),
          isPublic: data.isPublic !== false,
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 1000,
          kind,
          placement: (data.placement as 'wall' | 'pedestal') ?? 'wall',
          accessionNumber: String(data.accessionNumber ?? 'FN.2026'),
          title: String(data.title ?? 'Untitled'),
          artist: String(data.artist ?? 'Artist'),
          year: String(data.year ?? '2026'),
          medium: String(data.medium ?? ''),
          dimensions: String(data.dimensions ?? ''),
          artistNote: String(data.artistNote ?? ''),
          imageUrl: String(data.imageUrl ?? '/assets/aistudio/portrait_collage_1_b8fb073e.png'),
          videoUrl: (data.videoUrl as string | undefined) || localBin?.videoUrl,
          videoPreset: data.videoPreset as Artwork['videoPreset'],
          modelUrl: (data.modelUrl as string | undefined) || localBin?.modelUrl,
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
          wing: data.wing as Artwork['wing'],
          frameStyle: data.frameStyle as Artwork['frameStyle'],
          matStyle: data.matStyle as Artwork['matStyle'],
          spotlightIntensity:
            typeof data.spotlightIntensity === 'number' ? data.spotlightIntensity : 1.15,
          displayScale:
            typeof data.displayScale === 'number'
              ? Math.min(Math.max(data.displayScale, 0.5), 1.8)
              : undefined,
          aspectRatio: data.aspectRatio as Artwork['aspectRatio'],
          createdAt: timestampToMs(data.createdAt, Date.now()),
        };
        return art;
      })
    );

    artworkEntries.forEach((art) => {
      remoteArtworksMap.set(art.id, art);
    });

    // If a seeded room exists in remote, trust remote artworks for that room; otherwise keep seeded defaults for non-seeded rooms
    const mergedArtworks: Artwork[] = [];
    DEFAULT_ARTWORKS.forEach((defArt) => {
      if (remoteArtworksMap.has(defArt.id)) {
        mergedArtworks.push(remoteArtworksMap.get(defArt.id)!);
      } else if (!remoteRoomIds.has(defArt.roomId)) {
        mergedArtworks.push(defArt);
      }
    });
    remoteArtworksMap.forEach((art, id) => {
      if (!DEFAULT_ARTWORKS.some((d) => d.id === id)) {
        mergedArtworks.push(art);
      }
    });
    mergedArtworks.sort(
      (a, b) => (a.sortOrder ?? a.createdAt) - (b.sortOrder ?? b.createdAt)
    );

    const remoteGuestbook: GuestbookEntry[] = [];
    guestbookSnap.forEach((docSnap) => {
      const data = docSnap.data();
      remoteGuestbook.push({
        id: docSnap.id,
        authorUid: String(data.authorUid ?? ''),
        isPublic: true,
        author: String(data.author ?? 'Visitor'),
        message: String(data.message ?? ''),
        favoriteArtworkTitle:
          typeof data.favoriteArtworkTitle === 'string' && data.favoriteArtworkTitle
            ? data.favoriteArtworkTitle
            : undefined,
        roomTitle:
          typeof data.roomTitle === 'string' && data.roomTitle ? data.roomTitle : undefined,
        createdAt: timestampToIso(data.createdAt),
      });
    });

    const guestbook = [...remoteGuestbook, ...DEFAULT_GUESTBOOK].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );

    let exhibition = DEFAULT_EXHIBITION;
    if (exhibitionSnap && exhibitionSnap.exists()) {
      const d = exhibitionSnap.data();
      exhibition = {
        title: String(d.title ?? DEFAULT_EXHIBITION.title),
        subtitle: String(d.subtitle ?? DEFAULT_EXHIBITION.subtitle),
        curatorialStatement: String(
          d.curatorialStatement ?? DEFAULT_EXHIBITION.curatorialStatement
        ),
        curatorCredit: String(d.curatorCredit ?? DEFAULT_EXHIBITION.curatorCredit),
        seasonLabel: String(d.seasonLabel ?? DEFAULT_EXHIBITION.seasonLabel),
      };
    }

    return {
      rooms,
      artworks: mergedArtworks,
      exhibition,
      guestbook,
      remoteRoomIds,
    };
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn('Firestore daily quota exceeded; operating on cached/local state.');
      return null;
    }
    console.warn('Unable to fetch remote museum snapshot; retaining cached state.', err);
    return null;
  }
}

export async function fetchArtistAccount(uid: string): Promise<ArtistAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid),
      email: String(d.email ?? ''),
      artistName: String(d.artistName ?? 'Artist'),
      primaryRoomId: String(d.primaryRoomId ?? ''),
      isFounder: Boolean(d.isFounder),
      createdAt: timestampToMs(d.createdAt, Date.now()),
    };
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn('Firestore quota exceeded while fetching artist account; using fallback profile.');
      return {
        uid,
        email: auth.currentUser?.email ?? FOUNDER_EMAIL,
        artistName: auth.currentUser?.displayName ?? 'sinvesintra',
        primaryRoomId: EXCLUSIVE_SANCTUM_ROOM_ID,
        isFounder: isFounderUser(auth.currentUser),
        createdAt: Date.now(),
      };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

const MAX_SURFACE_IMAGE_CHARS = 280000;

function buildAestheticPayload(aesthetic: RoomAesthetic): RoomAesthetic {
  const payload: RoomAesthetic = {
    presetId: clampStr(aesthetic.presetId, 64, 'custom'),
    wallColor: clampStr(aesthetic.wallColor, 20, '#14161B'),
    floorColor: clampStr(aesthetic.floorColor, 20, '#0D0E12'),
    accentColor: clampStr(aesthetic.accentColor, 20, '#C29B57'),
    secondaryAccentColor: clampStr(aesthetic.secondaryAccentColor, 20, '#DFD7C8'),
    wallPattern: aesthetic.wallPattern,
    floorFinish: aesthetic.floorFinish,
    seatingStyle: aesthetic.seatingStyle,
    showColumns: Boolean(aesthetic.showColumns),
    ceilingRig: aesthetic.ceilingRig,
    floatingMotes: Boolean(aesthetic.floatingMotes),
    fogDensity: Math.min(Math.max(Number(aesthetic.fogDensity) || 0.009, 0.002), 0.05),
  };
  if (aesthetic.ceilingColor) {
    payload.ceilingColor = clampStr(aesthetic.ceilingColor, 20);
  }
  if (aesthetic.ceilingPattern) {
    payload.ceilingPattern = aesthetic.ceilingPattern;
  }
  if (aesthetic.partitionLayout) {
    payload.partitionLayout = aesthetic.partitionLayout;
  }
  if (aesthetic.wallImageUrl && aesthetic.wallImageUrl.trim().length > 0) {
    const trimmed = aesthetic.wallImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.wallImageUrl = trimmed;
      payload.wallImageFit = aesthetic.wallImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  if (aesthetic.floorImageUrl && aesthetic.floorImageUrl.trim().length > 0) {
    const trimmed = aesthetic.floorImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.floorImageUrl = trimmed;
      payload.floorImageFit = aesthetic.floorImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  if (aesthetic.ceilingImageUrl && aesthetic.ceilingImageUrl.trim().length > 0) {
    const trimmed = aesthetic.ceilingImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.ceilingImageUrl = trimmed;
      payload.ceilingImageFit = aesthetic.ceilingImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  return payload;
}

/**
 * Ensures sinvesintra claims ownership of Gallery I — Ultramarine Sanctum (and permanent default exhibition seeding)
 * on first sign-in.
 */
export async function bootstrapFounderAccountAndSanctum(
  user: User
): Promise<ArtistAccount> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may claim the Ultramarine Sanctum.');
  }

  try {
    const existingProfile = await fetchArtistAccount(user.uid);
    const sanctumRef = doc(db, 'rooms', EXCLUSIVE_SANCTUM_ROOM_ID);
    let sanctumSnap;
    try {
      sanctumSnap = await getDoc(sanctumRef);
    } catch (err) {
      if (!isQuotaError(err)) {
        handleFirestoreError(err, OperationType.GET, `rooms/${EXCLUSIVE_SANCTUM_ROOM_ID}`);
      }
    }

    if (sanctumSnap && !sanctumSnap.exists()) {
      const defSanctum = DEFAULT_ROOMS[0];
      await saveRoomToFirestore(
        {
          ...defSanctum,
          ownerUid: user.uid,
          ownerHandle: 'sinvesintra',
          artistName: 'sinvesintra',
          isExclusiveSanctum: true,
          isPublic: true,
        },
        user,
        true
      );

      const sanctumArtworks = DEFAULT_ARTWORKS.filter(
        (a) => a.roomId === EXCLUSIVE_SANCTUM_ROOM_ID
      );
      for (let i = 0; i < sanctumArtworks.length; i++) {
        await saveArtworkToFirestore(
          { ...sanctumArtworks[i], ownerUid: user.uid, isPublic: true },
          user,
          true,
          i + 1
        );
      }
    }

    if (existingProfile) {
      return existingProfile;
    }

    const profilePayload = {
      uid: user.uid,
      email: clampStr(user.email ?? FOUNDER_EMAIL, 254),
      artistName: 'sinvesintra',
      primaryRoomId: EXCLUSIVE_SANCTUM_ROOM_ID,
      isFounder: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'users', user.uid), profilePayload);
    } catch (err) {
      if (!isQuotaError(err)) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
      }
    }

    return {
      uid: user.uid,
      email: profilePayload.email,
      artistName: profilePayload.artistName,
      primaryRoomId: profilePayload.primaryRoomId,
      isFounder: true,
      createdAt: Date.now(),
    };
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn('Firestore quota exceeded during founder bootstrap; operating in offline mode.');
      return {
        uid: user.uid,
        email: user.email ?? FOUNDER_EMAIL,
        artistName: 'sinvesintra',
        primaryRoomId: EXCLUSIVE_SANCTUM_ROOM_ID,
        isFounder: true,
        createdAt: Date.now(),
      };
    }
    throw err;
  }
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
    throw new Error('Ultramarine Sanctum is reserved exclusively for sinvesintra.');
  }

  const cleanArtist = clampStr(input.artistName, 80, user.displayName || 'Artist');
  const cleanTitle = clampStr(input.roomTitle, 120, `${cleanArtist} Gallery`);
  const cleanSubtitle = clampStr(input.subtitle, 200, 'Private Spatial Monograph');
  const cleanStatement = clampStr(
    input.curatorialStatement,
    1500,
    `An independent exhibition gallery curated by ${cleanArtist}.`
  );

  const roomId = sanitizeId(`room-${user.uid.slice(0, 8)}-${Date.now()}`);
  const roomObj: ArtistRoom = {
    id: roomId,
    ownerUid: user.uid,
    ownerHandle: cleanArtist,
    isExclusiveSanctum: false,
    isPublic: true,
    artistName: cleanArtist,
    roomTitle: cleanTitle,
    subtitle: cleanSubtitle,
    curatorialStatement: cleanStatement,
    aesthetic: buildAestheticPayload(input.aesthetic),
    createdAt: Date.now(),
  };

  await saveRoomToFirestore(roomObj, user, true);

  const existingProfile = await fetchArtistAccount(user.uid);
  if (!existingProfile) {
    const accountPayload = {
      uid: user.uid,
      email: clampStr(user.email ?? '', 254),
      artistName: cleanArtist,
      primaryRoomId: roomId,
      isFounder: isFounderUser(user),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', user.uid), accountPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }
    return {
      account: {
        uid: user.uid,
        email: accountPayload.email,
        artistName: cleanArtist,
        primaryRoomId: roomId,
        isFounder: accountPayload.isFounder,
        createdAt: Date.now(),
      },
      room: roomObj,
    };
  }

  return { account: existingProfile, room: roomObj };
}

export async function saveRoomToFirestore(
  room: ArtistRoom,
  user: User,
  isNew: boolean
): Promise<void> {
  const roomId = sanitizeId(room.id);
  const path = `rooms/${roomId}`;

  if (roomId === EXCLUSIVE_SANCTUM_ROOM_ID || room.isExclusiveSanctum) {
    if (!isFounderUser(user)) {
      throw new Error('Only sinvesintra may modify Ultramarine Sanctum.');
    }
  } else if (isUltramarineTitleBlocked(room.roomTitle, user)) {
    throw new Error('The title "Ultramarine Sanctum" is reserved for sinvesintra.');
  }

  const aesthetic = buildAestheticPayload(room.aesthetic);

  try {
    const ref = doc(db, 'rooms', roomId);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: roomId,
        ownerUid: user.uid,
        ownerHandle: clampStr(room.ownerHandle || room.artistName, 80, 'Artist'),
        artistName: clampStr(room.artistName, 80, 'Artist'),
        roomTitle: clampStr(room.roomTitle, 120, 'Untitled Gallery'),
        subtitle: clampStr(room.subtitle, 200),
        curatorialStatement: clampStr(room.curatorialStatement, 1500),
        isPublic: true,
        isExclusiveSanctum: roomId === EXCLUSIVE_SANCTUM_ROOM_ID,
        aesthetic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ownerHandle: clampStr(room.ownerHandle || room.artistName, 80, 'Artist'),
        artistName: clampStr(room.artistName, 80, 'Artist'),
        roomTitle: clampStr(room.roomTitle, 120, 'Untitled Gallery'),
        subtitle: clampStr(room.subtitle, 200),
        curatorialStatement: clampStr(room.curatorialStatement, 1500),
        isPublic: true,
        aesthetic,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteRoomFromFirestore(roomId: string): Promise<void> {
  const cleanId = sanitizeId(roomId);
  if (cleanId === EXCLUSIVE_SANCTUM_ROOM_ID) {
    throw new Error('Ultramarine Sanctum cannot be decommissioned.');
  }
  const path = `rooms/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'rooms', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveArtworkToFirestore(
  artwork: Artwork,
  user: User,
  isNew: boolean,
  sortOrder: number,
  parentRoom?: ArtistRoom
): Promise<void> {
  const artworkId = sanitizeId(artwork.id);
  const roomId = sanitizeId(artwork.roomId);
  const path = `artworks/${artworkId}`;

  // Ensure parent seeded room exists in Firestore if sinvesintra adds works to a permanent gallery
  if (parentRoom) {
    try {
      const parentSnap = await getDoc(doc(db, 'rooms', roomId));
      if (!parentSnap.exists()) {
        await saveRoomToFirestore(parentRoom, user, true);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `rooms/${roomId}`);
    }
  }

  // Keep oversized binary media (>700KB) in IndexedDB so Firestore never rejects the 1MB doc limit
  let safeVideoUrl = artwork.videoUrl;
  let safeModelUrl = artwork.modelUrl;
  if (
    (safeVideoUrl && safeVideoUrl.length > MAX_INLINE_DATA_CHARS) ||
    (safeModelUrl && safeModelUrl.length > MAX_INLINE_DATA_CHARS)
  ) {
    await cacheLocalMedia(artworkId, {
      videoUrl: safeVideoUrl,
      modelUrl: safeModelUrl,
    });
    if (safeVideoUrl && safeVideoUrl.length > MAX_INLINE_DATA_CHARS) {
      safeVideoUrl = undefined;
    }
    if (safeModelUrl && safeModelUrl.length > MAX_INLINE_DATA_CHARS) {
      safeModelUrl = undefined;
    }
  }

  const safeImageUrl =
    artwork.imageUrl && artwork.imageUrl.length <= MAX_INLINE_DATA_CHARS
      ? artwork.imageUrl
      : '/assets/aistudio/portrait_collage_1_b8fb073e.png';

  const mutableFields: Record<string, unknown> = {
    roomId,
    kind: artwork.kind,
    placement: artwork.placement ?? 'wall',
    title: clampStr(artwork.title, 140, 'Untitled'),
    artist: clampStr(artwork.artist, 100, 'Artist'),
    year: clampStr(artwork.year, 20, '2026'),
    medium: clampStr(artwork.medium, 300, 'Mixed media'),
    dimensions: clampStr(artwork.dimensions, 120, 'Variable'),
    artistNote: clampStr(artwork.artistNote, 2000),
    imageUrl: safeImageUrl,
    wing: artwork.wing,
    frameStyle: artwork.frameStyle,
    matStyle: artwork.matStyle,
    spotlightIntensity: Math.min(
      Math.max(Number(artwork.spotlightIntensity) || 1.15, 0.3),
      1.5
    ),
    isPublic: true,
    sortOrder: Math.max(0, Math.round(sortOrder)),
    updatedAt: serverTimestamp(),
  };

  if (safeVideoUrl) mutableFields.videoUrl = safeVideoUrl;
  if (artwork.videoPreset) mutableFields.videoPreset = clampStr(artwork.videoPreset, 40);
  if (safeModelUrl) mutableFields.modelUrl = safeModelUrl;
  if (artwork.sculpturePreset) {
    mutableFields.sculpturePreset = clampStr(artwork.sculpturePreset, 40);
  }
  if (typeof artwork.hasVitrine === 'boolean') {
    mutableFields.hasVitrine = artwork.hasVitrine;
  }
  if (artwork.accentColor) mutableFields.accentColor = clampStr(artwork.accentColor, 20);
  if (artwork.bookCoverColor) {
    mutableFields.bookCoverColor = clampStr(artwork.bookCoverColor, 20);
  }
  if (artwork.bookSubtitle) {
    mutableFields.bookSubtitle = clampStr(artwork.bookSubtitle, 160);
  }
  if (Array.isArray(artwork.bookChapters)) {
    mutableFields.bookChapters = artwork.bookChapters.slice(0, 30).map((ch, idx) => ({
      id: sanitizeId(ch.id || `ch-${idx + 1}`),
      title: clampStr(ch.title, 160, `Chapter ${idx + 1}`),
      epigraph: clampStr(ch.epigraph, 240),
      body: clampStr(ch.body, 12000),
    }));
  }
  if (typeof artwork.displayScale === 'number' && Number.isFinite(artwork.displayScale)) {
    mutableFields.displayScale = Math.min(Math.max(Number(artwork.displayScale), 0.5), 1.8);
  }
  if (artwork.aspectRatio) mutableFields.aspectRatio = artwork.aspectRatio;

  try {
    const ref = doc(db, 'artworks', artworkId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...mutableFields,
        id: artworkId,
        ownerUid: user.uid,
        accessionNumber: clampStr(artwork.accessionNumber, 40, 'FN.2026'),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteArtworkFromFirestore(artworkId: string): Promise<void> {
  const cleanId = sanitizeId(artworkId);
  const path = `artworks/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'artworks', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveGuestbookToFirestore(
  entry: GuestbookEntry,
  user: User
): Promise<void> {
  const entryId = sanitizeId(entry.id);
  const path = `guestbook/${entryId}`;
  const payload: Record<string, unknown> = {
    id: entryId,
    authorUid: user.uid,
    author: clampStr(entry.author, 80, 'Visitor'),
    message: clampStr(entry.message, 1000, 'Visited the exhibition.'),
    isPublic: true,
    createdAt: serverTimestamp(),
  };
  if (entry.favoriteArtworkTitle) {
    payload.favoriteArtworkTitle = clampStr(entry.favoriteArtworkTitle, 140);
  }
  if (entry.roomTitle) {
    payload.roomTitle = clampStr(entry.roomTitle, 120);
  }

  try {
    await setDoc(doc(db, 'guestbook', entryId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveExhibitionToFirestore(
  config: ExhibitionConfig,
  user: User
): Promise<void> {
  if (!isFounderUser(user)) {
    throw new Error('Only sinvesintra may edit global foyer exhibition metadata.');
  }
  const path = 'exhibition/main';
  try {
    await setDoc(doc(db, 'exhibition', 'main'), {
      title: clampStr(config.title, 120, DEFAULT_EXHIBITION.title),
      subtitle: clampStr(config.subtitle, 240, DEFAULT_EXHIBITION.subtitle),
      curatorialStatement: clampStr(
        config.curatorialStatement,
        2000,
        DEFAULT_EXHIBITION.curatorialStatement
      ),
      curatorCredit: clampStr(config.curatorCredit, 160, DEFAULT_EXHIBITION.curatorCredit),
      seasonLabel: clampStr(config.seasonLabel, 120, DEFAULT_EXHIBITION.seasonLabel),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeToMuseumRealtime(
  onUpdate: (snapshot: RemoteMuseumSnapshot) => void
): () => void {
  let active = true;
  let quotaExhausted = false;

  const trigger = async () => {
    if (!active || quotaExhausted) return;
    try {
      const snap = await fetchPublicMuseumData();
      if (snap && active) {
        onUpdate(snap);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        quotaExhausted = true;
      }
    }
  };

  const onError = (err: unknown) => {
    if (isQuotaError(err)) {
      quotaExhausted = true;
      console.warn('Firestore quota exceeded. Real-time snapshot listener disabled.');
    }
  };

  let unsubRooms = () => {};
  let unsubArtworks = () => {};
  let unsubGuestbook = () => {};
  let unsubExhibition = () => {};

  try {
    unsubRooms = onSnapshot(collection(db, 'rooms'), () => { void trigger(); }, onError);
    unsubArtworks = onSnapshot(collection(db, 'artworks'), () => { void trigger(); }, onError);
    unsubGuestbook = onSnapshot(collection(db, 'guestbook'), () => { void trigger(); }, onError);
    unsubExhibition = onSnapshot(doc(db, 'exhibition', 'main'), () => { void trigger(); }, onError);
  } catch (err) {
    if (isQuotaError(err)) {
      quotaExhausted = true;
    }
  }

  return () => {
    active = false;
    try { unsubRooms(); } catch {}
    try { unsubArtworks(); } catch {}
    try { unsubGuestbook(); } catch {}
    try { unsubExhibition(); } catch {}
  };
}

export async function transferRoomOwnership(
  roomId: string,
  newOwnerUid: string,
  newOwnerHandle: string,
  user: User
): Promise<void> {
  const cleanRoomId = sanitizeId(roomId);
  if (cleanRoomId === EXCLUSIVE_SANCTUM_ROOM_ID && !isFounderUser(user)) {
    throw new Error('Only sinvesintra may transfer Ultramarine Sanctum ownership.');
  }
  const roomRef = doc(db, 'rooms', cleanRoomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    throw new Error('Gallery room not found.');
  }
  const roomData = roomSnap.data();
  if (roomData.ownerUid !== user.uid && !isFounderUser(user)) {
    throw new Error('You do not own this gallery.');
  }

  const cleanUid = sanitizeId(newOwnerUid);
  const cleanHandle = clampStr(newOwnerHandle, 80, 'Artist');

  try {
    await updateDoc(roomRef, {
      ownerUid: cleanUid,
      ownerHandle: cleanHandle,
      updatedAt: serverTimestamp(),
    });

    const artQuery = query(collection(db, 'artworks'), where('roomId', '==', cleanRoomId));
    const artSnap = await getDocs(artQuery);
    const batchPromises = artSnap.docs.map((artDocSnap) =>
      updateDoc(artDocSnap.ref, { ownerUid: cleanUid, updatedAt: serverTimestamp() })
    );
    await Promise.all(batchPromises);
  } catch (err) {
    if (isQuotaError(err)) {
      console.warn('Firestore quota exceeded. Transfer processed locally.');
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${cleanRoomId}`);
  }
}
