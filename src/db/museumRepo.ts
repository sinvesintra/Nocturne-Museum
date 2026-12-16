import { and, asc, desc, eq } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  DEFAULT_EXHIBITION,
  DEFAULT_GUESTBOOK,
  EXCLUSIVE_SANCTUM_ROOM_ID,
  FOUNDER_EMAIL,
  ROOM_AESTHETIC_PRESETS,
} from '../data/defaultExhibition.ts';
import type {
  ArtistAccount,
  ArtistRoom,
  Artwork,
  BookChapter,
  ExhibitionConfig,
  GuestbookEntry,
  MuseumExportBundle,
  RoomAesthetic,
} from '../types/museum.ts';
import { db } from './index.ts';
import { artworks, exhibition, guestbook, rooms, users } from './schema.ts';

const LEGACY_EMPTY_DEFAULT_ROOM_IDS = new Set([
  'room-laughs-best-gallery',
  'room-elephanti-gallery',
]);

const MAX_SURFACE_IMAGE_CHARS = 1_500_000;
const MAX_MEDIA_URL_CHARS = 10_000_000;
const BLANK_GIF_FALLBACK =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

function sanitizeId(raw: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `id-${Date.now()}`;
}

function clampStr(value: string | undefined, max: number, fallback = ''): string {
  const str = (value ?? '').trim();
  const resolved = str.length > 0 ? str : fallback.trim();
  return resolved.slice(0, max);
}

export function isVerifiedFounder(user: DecodedIdToken): boolean {
  return Boolean(
    user.email_verified &&
      user.email &&
      user.email.toLowerCase() === FOUNDER_EMAIL.toLowerCase()
  );
}

export function isReservedSanctumTitle(title: string): boolean {
  return /(ultramarine|rose)\s+sanctum/i.test(title);
}

function canEditRoomRow(
  room: typeof rooms.$inferSelect,
  user: DecodedIdToken
): boolean {
  if (!user.email_verified) return false;
  if (isVerifiedFounder(user)) return true;
  if (room.id === EXCLUSIVE_SANCTUM_ROOM_ID || room.isExclusiveSanctum) {
    return false;
  }
  return room.ownerUid === user.uid;
}

function buildAestheticPayload(aesthetic: RoomAesthetic): RoomAesthetic {
  const base = ROOM_AESTHETIC_PRESETS[0].aesthetic;
  const payload: RoomAesthetic = {
    presetId: clampStr(aesthetic?.presetId, 64, 'custom'),
    wallColor: clampStr(aesthetic?.wallColor, 20, base.wallColor),
    floorColor: clampStr(aesthetic?.floorColor, 20, base.floorColor),
    accentColor: clampStr(aesthetic?.accentColor, 20, base.accentColor),
    secondaryAccentColor: clampStr(
      aesthetic?.secondaryAccentColor,
      20,
      base.secondaryAccentColor
    ),
    wallPattern: aesthetic?.wallPattern ?? base.wallPattern,
    floorFinish: aesthetic?.floorFinish ?? base.floorFinish,
    seatingStyle: aesthetic?.seatingStyle ?? base.seatingStyle,
    showColumns: Boolean(aesthetic?.showColumns ?? true),
    ceilingRig: aesthetic?.ceilingRig ?? base.ceilingRig,
    floatingMotes: Boolean(aesthetic?.floatingMotes),
    fogDensity: Math.min(Math.max(Number(aesthetic?.fogDensity) || 0.009, 0.002), 0.05),
  };

  if (aesthetic?.ceilingColor) {
    payload.ceilingColor = clampStr(aesthetic.ceilingColor, 20);
  }
  if (aesthetic?.ceilingPattern) {
    payload.ceilingPattern = aesthetic.ceilingPattern;
  }
  if (aesthetic?.partitionLayout) {
    payload.partitionLayout = aesthetic.partitionLayout;
  }
  if (aesthetic?.wallImageUrl && aesthetic.wallImageUrl.trim().length > 0) {
    const trimmed = aesthetic.wallImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.wallImageUrl = trimmed;
      payload.wallImageFit = aesthetic.wallImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  if (aesthetic?.floorImageUrl && aesthetic.floorImageUrl.trim().length > 0) {
    const trimmed = aesthetic.floorImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.floorImageUrl = trimmed;
      payload.floorImageFit = aesthetic.floorImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  if (aesthetic?.ceilingImageUrl && aesthetic.ceilingImageUrl.trim().length > 0) {
    const trimmed = aesthetic.ceilingImageUrl.trim();
    if (trimmed.length <= MAX_SURFACE_IMAGE_CHARS) {
      payload.ceilingImageUrl = trimmed;
      payload.ceilingImageFit = aesthetic.ceilingImageFit === 'tile' ? 'tile' : 'cover';
    }
  }
  return payload;
}

function mapRoomRow(row: typeof rooms.$inferSelect): ArtistRoom {
  const rawAesthetic = (row.aesthetic || {}) as RoomAesthetic;
  const aesthetic: RoomAesthetic =
    rawAesthetic && rawAesthetic.wallColor?.toLowerCase() === '#081242'
      ? {
          ...rawAesthetic,
          presetId: 'ultramarine-sanctum',
          wallColor: '#8C3544',
          floorColor:
            rawAesthetic.floorColor === '#070B1E' ? '#241014' : rawAesthetic.floorColor,
          ceilingColor:
            rawAesthetic.ceilingColor === '#060B28'
              ? '#3D1820'
              : rawAesthetic.ceilingColor,
          accentColor:
            rawAesthetic.accentColor === '#5A77E6' ? '#E297A3' : rawAesthetic.accentColor,
          secondaryAccentColor: '#F5E4E7',
        }
      : rawAesthetic;

  const roomTitle =
    row.id === EXCLUSIVE_SANCTUM_ROOM_ID && /ultramarine\s+sanctum/i.test(row.roomTitle)
      ? 'Gallery I — Rose Sanctum'
      : row.roomTitle;

  return {
    id: row.id,
    ownerUid: row.ownerUid,
    ownerHandle: row.ownerHandle,
    isExclusiveSanctum: row.isExclusiveSanctum,
    isPublic: row.isPublic,
    artistName: row.artistName,
    roomTitle,
    subtitle: row.subtitle,
    curatorialStatement: row.curatorialStatement,
    aesthetic: {
      ...ROOM_AESTHETIC_PRESETS[0].aesthetic,
      ...aesthetic,
    },
    createdAt: row.createdAt.getTime(),
  };
}

function mapArtworkRow(row: typeof artworks.$inferSelect): Artwork {
  return {
    id: row.id,
    roomId: row.roomId,
    ownerUid: row.ownerUid,
    isPublic: row.isPublic,
    sortOrder: row.sortOrder,
    kind: row.kind,
    placement: row.placement,
    accessionNumber: row.accessionNumber,
    title: row.title,
    artist: row.artist,
    year: row.year,
    medium: row.medium,
    dimensions: row.dimensions,
    artistNote: row.artistNote,
    imageUrl: row.imageUrl,
    videoUrl: row.videoUrl ?? undefined,
    videoPreset: row.videoPreset ?? undefined,
    modelUrl: row.modelUrl ?? undefined,
    sculpturePreset: row.sculpturePreset ?? undefined,
    hasVitrine: row.hasVitrine ?? undefined,
    accentColor: row.accentColor ?? undefined,
    bookCoverColor: row.bookCoverColor ?? undefined,
    bookSubtitle: row.bookSubtitle ?? undefined,
    bookChapters: row.bookChapters ?? undefined,
    wing: row.wing,
    frameStyle: row.frameStyle,
    matStyle: row.matStyle,
    spotlightIntensity: row.spotlightIntensity,
    displayScale:
      typeof row.displayScale === 'number'
        ? Math.min(Math.max(row.displayScale, 0.5), 1.8)
        : undefined,
    aspectRatio: row.aspectRatio ?? undefined,
    createdAt: row.createdAt.getTime(),
  };
}

function mapUserRow(row: typeof users.$inferSelect): ArtistAccount {
  return {
    uid: row.uid,
    email: row.email,
    artistName: row.artistName,
    primaryRoomId: row.primaryRoomId,
    isFounder: row.isFounder,
    createdAt: row.createdAt.getTime(),
  };
}

function mapGuestbookRow(row: typeof guestbook.$inferSelect): GuestbookEntry {
  return {
    id: row.id,
    authorUid: row.authorUid,
    isPublic: row.isPublic,
    author: row.author,
    message: row.message,
    favoriteArtworkTitle: row.favoriteArtworkTitle ?? undefined,
    roomTitle: row.roomTitle ?? undefined,
    stamp: row.stamp ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getPublicMuseumSnapshot(): Promise<{
  rooms: ArtistRoom[];
  artworks: Artwork[];
  exhibition: ExhibitionConfig;
  guestbook: GuestbookEntry[];
}> {
  try {
    const [roomRows, artworkRows, guestbookRows, exhibitionRows] = await Promise.all([
      db
        .select()
        .from(rooms)
        .where(eq(rooms.isPublic, true))
        .orderBy(asc(rooms.createdAt)),
      db
        .select()
        .from(artworks)
        .where(eq(artworks.isPublic, true))
        .orderBy(asc(artworks.sortOrder), asc(artworks.createdAt)),
      db
        .select()
        .from(guestbook)
        .where(eq(guestbook.isPublic, true))
        .orderBy(desc(guestbook.createdAt))
        .limit(100),
      db.select().from(exhibition).where(eq(exhibition.id, 'main')).limit(1),
    ]);

    const mappedArtworks = artworkRows.map(mapArtworkRow);
    const mappedRooms = roomRows
      .map(mapRoomRow)
      .filter(
        (rm) =>
          !LEGACY_EMPTY_DEFAULT_ROOM_IDS.has(rm.id) ||
          mappedArtworks.some((art) => art.roomId === rm.id)
      );

    const mappedGuestbook = [...guestbookRows.map(mapGuestbookRow), ...DEFAULT_GUESTBOOK].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );

    const exhRow = exhibitionRows[0];
    const resolvedExhibition: ExhibitionConfig = exhRow
      ? {
          title: exhRow.title,
          subtitle: exhRow.subtitle,
          curatorialStatement: exhRow.curatorialStatement,
          curatorCredit: exhRow.curatorCredit,
          seasonLabel: exhRow.seasonLabel,
        }
      : DEFAULT_EXHIBITION;

    return {
      rooms: mappedRooms,
      artworks: mappedArtworks,
      exhibition: resolvedExhibition,
      guestbook: mappedGuestbook,
    };
  } catch (error) {
    console.error('Database query failed in getPublicMuseumSnapshot:', error);
    throw new Error('Unable to load museum catalogue. Please try again later.', {
      cause: error,
    });
  }
}

export async function getArtistAccountByUid(uid: string): Promise<ArtistAccount | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ? mapUserRow(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed in getArtistAccountByUid:', error);
    throw new Error('Unable to verify artist profile. Please try again later.', {
      cause: error,
    });
  }
}

export async function bootstrapFounderAccount(
  user: DecodedIdToken
): Promise<ArtistAccount> {
  if (!isVerifiedFounder(user)) {
    throw new HttpError(403, 'Only sinvesintra may claim the Rose Sanctum.');
  }

  try {
    // Clean up any orphaned legacy empty default rooms
    for (const legacyId of LEGACY_EMPTY_DEFAULT_ROOM_IDS) {
      const legacyArts = await db
        .select({ id: artworks.id })
        .from(artworks)
        .where(and(eq(artworks.roomId, legacyId), eq(artworks.isPublic, true)))
        .limit(1);
      if (legacyArts.length === 0) {
        await db.delete(rooms).where(eq(rooms.id, legacyId));
      }
    }

    const cleanEmail = clampStr(user.email ?? FOUNDER_EMAIL, 254);
    const [row] = await db
      .insert(users)
      .values({
        uid: user.uid,
        email: cleanEmail,
        artistName: 'sinvesintra',
        primaryRoomId: EXCLUSIVE_SANCTUM_ROOM_ID,
        isFounder: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          isFounder: true,
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapUserRow(row);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database upsert failed in bootstrapFounderAccount:', error);
    throw new Error('Unable to initialize curator profile. Please try again later.', {
      cause: error,
    });
  }
}

export async function registerArtistRoom(
  user: DecodedIdToken,
  input: {
    artistName: string;
    roomTitle: string;
    subtitle: string;
    curatorialStatement: string;
    aesthetic: RoomAesthetic;
  }
): Promise<{ account: ArtistAccount; room: ArtistRoom }> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required to register a gallery.');
  }

  const founder = isVerifiedFounder(user);
  if (!founder && isReservedSanctumTitle(input.roomTitle || '')) {
    throw new HttpError(403, 'Rose Sanctum is reserved exclusively for sinvesintra.');
  }

  const cleanArtist = clampStr(input.artistName, 80, user.name || 'Artist');
  const cleanTitle = clampStr(input.roomTitle, 120, `${cleanArtist} Gallery`);
  const cleanSubtitle = clampStr(input.subtitle, 200, 'Private Spatial Monograph');
  const cleanStatement = clampStr(
    input.curatorialStatement,
    1500,
    `An independent exhibition gallery curated by ${cleanArtist}.`
  );
  const roomId = sanitizeId(`room-${user.uid.slice(0, 8)}-${Date.now()}`);
  const aesthetic = buildAestheticPayload(input.aesthetic);
  const cleanEmail = clampStr(user.email ?? '', 254);

  try {
    const result = await db.transaction(async (tx) => {
      const [insertedRoom] = await tx
        .insert(rooms)
        .values({
          id: roomId,
          ownerUid: user.uid,
          ownerHandle: cleanArtist,
          artistName: cleanArtist,
          roomTitle: cleanTitle,
          subtitle: cleanSubtitle,
          curatorialStatement: cleanStatement,
          isPublic: true,
          isExclusiveSanctum: false,
          aesthetic,
        })
        .returning();

      const [upsertedUser] = await tx
        .insert(users)
        .values({
          uid: user.uid,
          email: cleanEmail,
          artistName: cleanArtist,
          primaryRoomId: roomId,
          isFounder: founder,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: cleanEmail,
            artistName: cleanArtist,
            updatedAt: new Date(),
          },
        })
        .returning();

      return {
        account: mapUserRow(upsertedUser),
        room: mapRoomRow(insertedRoom),
      };
    });

    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database transaction failed in registerArtistRoom:', error);
    throw new Error('Unable to register gallery room. Please try again later.', {
      cause: error,
    });
  }
}

export async function upsertRoom(
  roomInput: ArtistRoom,
  user: DecodedIdToken
): Promise<ArtistRoom> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const roomId = sanitizeId(roomInput.id);
  const founder = isVerifiedFounder(user);

  if (roomId === EXCLUSIVE_SANCTUM_ROOM_ID || roomInput.isExclusiveSanctum) {
    if (!founder) {
      throw new HttpError(403, 'Only sinvesintra may modify Rose Sanctum.');
    }
  } else if (!founder && isReservedSanctumTitle(roomInput.roomTitle || '')) {
    throw new HttpError(403, 'The title "Rose Sanctum" is reserved for sinvesintra.');
  }

  const cleanHandle = clampStr(roomInput.ownerHandle || roomInput.artistName, 80, 'Artist');
  const cleanArtist = clampStr(roomInput.artistName, 80, 'Artist');
  const cleanTitle = clampStr(roomInput.roomTitle, 120, 'Untitled Gallery');
  const cleanSubtitle = clampStr(roomInput.subtitle, 200);
  const cleanStatement = clampStr(roomInput.curatorialStatement, 1500);
  const aesthetic = buildAestheticPayload(roomInput.aesthetic);

  try {
    const existingRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    const existing = existingRows[0];

    if (existing) {
      if (!canEditRoomRow(existing, user)) {
        throw new HttpError(403, 'You do not have permission to edit this gallery.');
      }

      const [updated] = await db
        .update(rooms)
        .set({
          ownerHandle: cleanHandle,
          artistName: cleanArtist,
          roomTitle: cleanTitle,
          subtitle: cleanSubtitle,
          curatorialStatement: cleanStatement,
          isPublic: true,
          aesthetic,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId))
        .returning();

      return mapRoomRow(updated);
    }

    const [inserted] = await db
      .insert(rooms)
      .values({
        id: roomId,
        ownerUid: user.uid,
        ownerHandle: cleanHandle,
        artistName: cleanArtist,
        roomTitle: cleanTitle,
        subtitle: cleanSubtitle,
        curatorialStatement: cleanStatement,
        isPublic: true,
        isExclusiveSanctum: roomId === EXCLUSIVE_SANCTUM_ROOM_ID && founder,
        aesthetic,
      })
      .returning();

    return mapRoomRow(inserted);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database write failed in upsertRoom:', error);
    throw new Error('Unable to save gallery chamber. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteRoomById(
  roomId: string,
  user: DecodedIdToken
): Promise<void> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const cleanId = sanitizeId(roomId);
  if (cleanId === EXCLUSIVE_SANCTUM_ROOM_ID) {
    throw new HttpError(403, 'Gallery I — Rose Sanctum cannot be decommissioned.');
  }

  try {
    const existingRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, cleanId))
      .limit(1);
    const existing = existingRows[0];

    if (!existing) {
      return;
    }

    if (!canEditRoomRow(existing, user)) {
      throw new HttpError(403, 'You do not have permission to delete this gallery.');
    }

    await db.delete(rooms).where(eq(rooms.id, cleanId));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database delete failed in deleteRoomById:', error);
    throw new Error('Unable to delete gallery chamber. Please try again later.', {
      cause: error,
    });
  }
}

export async function transferRoom(
  roomId: string,
  newOwnerUid: string,
  newOwnerHandle: string,
  user: DecodedIdToken
): Promise<void> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const cleanRoomId = sanitizeId(roomId);
  const cleanUid = sanitizeId(newOwnerUid);
  const cleanHandle = clampStr(newOwnerHandle, 80, 'Artist');

  try {
    const existingRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, cleanRoomId))
      .limit(1);
    const existing = existingRows[0];

    if (!existing) {
      throw new HttpError(404, 'Gallery room not found.');
    }
    if (cleanRoomId === EXCLUSIVE_SANCTUM_ROOM_ID || existing.isExclusiveSanctum) {
      throw new HttpError(403, 'Gallery I — Rose Sanctum ownership cannot be transferred.');
    }
    if (existing.ownerUid !== user.uid && !isVerifiedFounder(user)) {
      throw new HttpError(403, 'You do not own this gallery.');
    }

    await db.transaction(async (tx) => {
      await tx
        .update(artworks)
        .set({ ownerUid: cleanUid, updatedAt: new Date() })
        .where(eq(artworks.roomId, cleanRoomId));

      await tx
        .update(rooms)
        .set({
          ownerUid: cleanUid,
          ownerHandle: cleanHandle,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, cleanRoomId));
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database transfer failed in transferRoom:', error);
    throw new Error('Unable to transfer gallery ownership. Please try again later.', {
      cause: error,
    });
  }
}

function sanitizeBookChapters(
  chapters: BookChapter[] | undefined
): BookChapter[] | null {
  if (!Array.isArray(chapters)) return null;
  return chapters.slice(0, 30).map((ch, idx) => ({
    id: sanitizeId(ch.id || `ch-${idx + 1}`),
    title: clampStr(ch.title, 160, `Chapter ${idx + 1}`),
    epigraph: clampStr(ch.epigraph, 240),
    body: clampStr(ch.body, 12000),
  }));
}

export async function upsertArtwork(
  artworkInput: Artwork,
  sortOrder: number,
  user: DecodedIdToken,
  parentRoomInput?: ArtistRoom
): Promise<Artwork> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const artworkId = sanitizeId(artworkInput.id);
  const roomId = sanitizeId(artworkInput.roomId);

  try {
    let roomRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .limit(1);
    let targetRoom = roomRows[0];

    if (!targetRoom && parentRoomInput) {
      await upsertRoom({ ...parentRoomInput, id: roomId }, user);
      roomRows = await db
        .select()
        .from(rooms)
        .where(eq(rooms.id, roomId))
        .limit(1);
      targetRoom = roomRows[0];
    }

    if (!targetRoom) {
      throw new HttpError(404, 'Parent gallery room not found.');
    }
    if (!canEditRoomRow(targetRoom, user)) {
      throw new HttpError(403, 'You do not have permission to curate works in this gallery.');
    }

    const safeImageUrl =
      artworkInput.imageUrl && artworkInput.imageUrl.length <= MAX_MEDIA_URL_CHARS
        ? artworkInput.imageUrl
        : BLANK_GIF_FALLBACK;

    const safeVideoUrl =
      artworkInput.videoUrl && artworkInput.videoUrl.length <= MAX_MEDIA_URL_CHARS
        ? artworkInput.videoUrl
        : null;

    const safeModelUrl =
      artworkInput.modelUrl && artworkInput.modelUrl.length <= MAX_MEDIA_URL_CHARS
        ? artworkInput.modelUrl
        : null;

    const cleanFields = {
      roomId,
      kind: artworkInput.kind,
      placement: artworkInput.placement ?? 'wall',
      title: clampStr(artworkInput.title, 140, 'Untitled'),
      artist: clampStr(artworkInput.artist, 100, 'Artist'),
      year: clampStr(artworkInput.year, 20, '2026'),
      medium: clampStr(artworkInput.medium, 300, 'Mixed media'),
      dimensions: clampStr(artworkInput.dimensions, 120, 'Variable'),
      artistNote: clampStr(artworkInput.artistNote, 2000),
      imageUrl: safeImageUrl,
      videoUrl: safeVideoUrl,
      videoPreset: artworkInput.videoPreset
        ? (clampStr(artworkInput.videoPreset, 40) as Artwork['videoPreset'])
        : null,
      modelUrl: safeModelUrl,
      sculpturePreset: artworkInput.sculpturePreset
        ? (clampStr(artworkInput.sculpturePreset, 40) as Artwork['sculpturePreset'])
        : null,
      hasVitrine:
        typeof artworkInput.hasVitrine === 'boolean' ? artworkInput.hasVitrine : null,
      accentColor: artworkInput.accentColor
        ? clampStr(artworkInput.accentColor, 20)
        : null,
      bookCoverColor: artworkInput.bookCoverColor
        ? clampStr(artworkInput.bookCoverColor, 20)
        : null,
      bookSubtitle: artworkInput.bookSubtitle
        ? clampStr(artworkInput.bookSubtitle, 160)
        : null,
      bookChapters: sanitizeBookChapters(artworkInput.bookChapters),
      wing: artworkInput.wing,
      frameStyle: artworkInput.frameStyle,
      matStyle: artworkInput.matStyle,
      spotlightIntensity: Math.min(
        Math.max(Number(artworkInput.spotlightIntensity) || 1.15, 0.3),
        1.5
      ),
      displayScale:
        typeof artworkInput.displayScale === 'number' &&
        Number.isFinite(artworkInput.displayScale)
          ? Math.min(Math.max(Number(artworkInput.displayScale), 0.5), 1.8)
          : null,
      aspectRatio: artworkInput.aspectRatio ?? null,
      isPublic: true,
      sortOrder: Math.max(0, Math.round(sortOrder)),
      updatedAt: new Date(),
    };

    const existingRows = await db
      .select()
      .from(artworks)
      .where(eq(artworks.id, artworkId))
      .limit(1);

    if (existingRows[0]) {
      const [updated] = await db
        .update(artworks)
        .set(cleanFields)
        .where(eq(artworks.id, artworkId))
        .returning();
      return mapArtworkRow(updated);
    }

    const [inserted] = await db
      .insert(artworks)
      .values({
        ...cleanFields,
        id: artworkId,
        ownerUid: user.uid,
        accessionNumber: clampStr(artworkInput.accessionNumber, 40, 'FN.2026'),
      })
      .returning();

    return mapArtworkRow(inserted);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database write failed in upsertArtwork:', error);
    throw new Error('Unable to save artwork. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteArtworkById(
  artworkId: string,
  user: DecodedIdToken
): Promise<void> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const cleanId = sanitizeId(artworkId);

  try {
    const existingRows = await db
      .select()
      .from(artworks)
      .where(eq(artworks.id, cleanId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return;

    const roomRows = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, existing.roomId))
      .limit(1);
    const parentRoom = roomRows[0];

    const allowed =
      isVerifiedFounder(user) ||
      (parentRoom ? canEditRoomRow(parentRoom, user) : existing.ownerUid === user.uid);

    if (!allowed) {
      throw new HttpError(403, 'You do not have permission to remove this artwork.');
    }

    await db.delete(artworks).where(eq(artworks.id, cleanId));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database delete failed in deleteArtworkById:', error);
    throw new Error('Unable to remove artwork. Please try again later.', {
      cause: error,
    });
  }
}

export async function createGuestbookEntry(
  entryInput: GuestbookEntry,
  user: DecodedIdToken
): Promise<GuestbookEntry> {
  if (!user.email_verified) {
    throw new HttpError(403, 'A verified Google account is required.');
  }

  const entryId = sanitizeId(entryInput.id || `guest-${Date.now()}`);

  try {
    const [inserted] = await db
      .insert(guestbook)
      .values({
        id: entryId,
        authorUid: user.uid,
        author: clampStr(entryInput.author, 80, 'Visitor'),
        message: clampStr(entryInput.message, 1000, 'Visited the exhibition.'),
        favoriteArtworkTitle: entryInput.favoriteArtworkTitle
          ? clampStr(entryInput.favoriteArtworkTitle, 140)
          : null,
        roomTitle: entryInput.roomTitle ? clampStr(entryInput.roomTitle, 120) : null,
        stamp: entryInput.stamp ? clampStr(entryInput.stamp, 80) : null,
        isPublic: true,
      })
      .onConflictDoUpdate({
        target: guestbook.id,
        set: {
          author: clampStr(entryInput.author, 80, 'Visitor'),
          message: clampStr(entryInput.message, 1000, 'Visited the exhibition.'),
        },
      })
      .returning();

    return mapGuestbookRow(inserted);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database write failed in createGuestbookEntry:', error);
    throw new Error('Unable to record visitor ledger entry. Please try again later.', {
      cause: error,
    });
  }
}

export async function upsertExhibitionConfig(
  config: ExhibitionConfig,
  user: DecodedIdToken
): Promise<ExhibitionConfig> {
  if (!isVerifiedFounder(user)) {
    throw new HttpError(
      403,
      'Only sinvesintra may edit global foyer exhibition metadata.'
    );
  }

  const payload = {
    title: clampStr(config.title, 120, DEFAULT_EXHIBITION.title),
    subtitle: clampStr(config.subtitle, 240, DEFAULT_EXHIBITION.subtitle),
    curatorialStatement: clampStr(
      config.curatorialStatement,
      2000,
      DEFAULT_EXHIBITION.curatorialStatement
    ),
    curatorCredit: clampStr(
      config.curatorCredit,
      160,
      DEFAULT_EXHIBITION.curatorCredit
    ),
    seasonLabel: clampStr(config.seasonLabel, 120, DEFAULT_EXHIBITION.seasonLabel),
    updatedAt: new Date(),
  };

  try {
    const [saved] = await db
      .insert(exhibition)
      .values({
        id: 'main',
        ...payload,
      })
      .onConflictDoUpdate({
        target: exhibition.id,
        set: payload,
      })
      .returning();

    return {
      title: saved.title,
      subtitle: saved.subtitle,
      curatorialStatement: saved.curatorialStatement,
      curatorCredit: saved.curatorCredit,
      seasonLabel: saved.seasonLabel,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database write failed in upsertExhibitionConfig:', error);
    throw new Error('Unable to update exhibition metadata. Please try again later.', {
      cause: error,
    });
  }
}

export async function importArchiveBundle(
  bundle: MuseumExportBundle,
  user: DecodedIdToken
): Promise<{
  importedRooms: number;
  importedArtworks: number;
  importedGuestbook: number;
}> {
  if (!isVerifiedFounder(user)) {
    throw new HttpError(
      403,
      'Only sinvesintra may import or migrate a full institutional archive.'
    );
  }

  const rawRooms = Array.isArray(bundle.rooms) ? bundle.rooms : [];
  const rawArtworks = Array.isArray(bundle.artworks) ? bundle.artworks : [];
  const rawGuestbook = Array.isArray(bundle.guestbook) ? bundle.guestbook : [];

  const validRooms = rawRooms.filter(
    (rm) =>
      rm &&
      rm.id &&
      rm.id !== 'empty-ui-shell' &&
      (!LEGACY_EMPTY_DEFAULT_ROOM_IDS.has(rm.id) ||
        rawArtworks.some((art) => art.roomId === rm.id))
  );

  try {
    return await db.transaction(async (tx) => {
      if (bundle.exhibition && bundle.exhibition.title) {
        const exhPayload = {
          title: clampStr(bundle.exhibition.title, 120, DEFAULT_EXHIBITION.title),
          subtitle: clampStr(
            bundle.exhibition.subtitle,
            240,
            DEFAULT_EXHIBITION.subtitle
          ),
          curatorialStatement: clampStr(
            bundle.exhibition.curatorialStatement,
            2000,
            DEFAULT_EXHIBITION.curatorialStatement
          ),
          curatorCredit: clampStr(
            bundle.exhibition.curatorCredit,
            160,
            DEFAULT_EXHIBITION.curatorCredit
          ),
          seasonLabel: clampStr(
            bundle.exhibition.seasonLabel,
            120,
            DEFAULT_EXHIBITION.seasonLabel
          ),
          updatedAt: new Date(),
        };
        await tx
          .insert(exhibition)
          .values({ id: 'main', ...exhPayload })
          .onConflictDoUpdate({ target: exhibition.id, set: exhPayload });
      }

      const importedRoomIds = new Set<string>();
      for (const rm of validRooms) {
        const roomId = sanitizeId(rm.id);
        const createdAtDate =
          typeof rm.createdAt === 'number' && Number.isFinite(rm.createdAt)
            ? new Date(rm.createdAt)
            : new Date();
        const ownerUid = clampStr(rm.ownerUid, 128, user.uid);
        const roomFields = {
          ownerUid,
          ownerHandle: clampStr(rm.ownerHandle || rm.artistName, 80, 'Artist'),
          artistName: clampStr(rm.artistName, 80, 'Artist'),
          roomTitle: clampStr(rm.roomTitle, 120, 'Untitled Gallery'),
          subtitle: clampStr(rm.subtitle, 200),
          curatorialStatement: clampStr(rm.curatorialStatement, 1500),
          isPublic: true,
          isExclusiveSanctum:
            roomId === EXCLUSIVE_SANCTUM_ROOM_ID || Boolean(rm.isExclusiveSanctum),
          aesthetic: buildAestheticPayload(rm.aesthetic),
          updatedAt: new Date(),
        };

        await tx
          .insert(rooms)
          .values({
            id: roomId,
            ...roomFields,
            createdAt: createdAtDate,
          })
          .onConflictDoUpdate({
            target: rooms.id,
            set: roomFields,
          });
        importedRoomIds.add(roomId);
      }

      // Include already-existing DB rooms as valid targets
      const existingDbRooms = await tx.select({ id: rooms.id }).from(rooms);
      for (const existingRm of existingDbRooms) {
        importedRoomIds.add(existingRm.id);
      }

      let importedArtworks = 0;
      for (let i = 0; i < rawArtworks.length; i += 1) {
        const art = rawArtworks[i];
        if (!art || !art.id || !art.roomId) continue;
        const artworkId = sanitizeId(art.id);
        const roomId = sanitizeId(art.roomId);
        if (!importedRoomIds.has(roomId)) continue;

        const safeImageUrl =
          art.imageUrl && art.imageUrl.length <= MAX_MEDIA_URL_CHARS
            ? art.imageUrl
            : BLANK_GIF_FALLBACK;
        const safeVideoUrl =
          art.videoUrl && art.videoUrl.length <= MAX_MEDIA_URL_CHARS
            ? art.videoUrl
            : null;
        const safeModelUrl =
          art.modelUrl && art.modelUrl.length <= MAX_MEDIA_URL_CHARS
            ? art.modelUrl
            : null;

        const createdAtDate =
          typeof art.createdAt === 'number' && Number.isFinite(art.createdAt)
            ? new Date(art.createdAt)
            : new Date();

        const artFields = {
          roomId,
          kind: art.kind || 'collage',
          placement: art.placement ?? 'wall',
          title: clampStr(art.title, 140, 'Untitled'),
          artist: clampStr(art.artist, 100, 'Artist'),
          year: clampStr(art.year, 20, '2026'),
          medium: clampStr(art.medium, 300, 'Mixed media'),
          dimensions: clampStr(art.dimensions, 120, 'Variable'),
          artistNote: clampStr(art.artistNote, 2000),
          imageUrl: safeImageUrl,
          videoUrl: safeVideoUrl,
          videoPreset: art.videoPreset
            ? (clampStr(art.videoPreset, 40) as Artwork['videoPreset'])
            : null,
          modelUrl: safeModelUrl,
          sculpturePreset: art.sculpturePreset
            ? (clampStr(art.sculpturePreset, 40) as Artwork['sculpturePreset'])
            : null,
          hasVitrine: typeof art.hasVitrine === 'boolean' ? art.hasVitrine : null,
          accentColor: art.accentColor ? clampStr(art.accentColor, 20) : null,
          bookCoverColor: art.bookCoverColor
            ? clampStr(art.bookCoverColor, 20)
            : null,
          bookSubtitle: art.bookSubtitle ? clampStr(art.bookSubtitle, 160) : null,
          bookChapters: sanitizeBookChapters(art.bookChapters),
          wing: art.wing || 'ultramarine-sanctum',
          frameStyle: art.frameStyle || 'matte-obsidian',
          matStyle: art.matStyle || 'none',
          spotlightIntensity: Math.min(
            Math.max(Number(art.spotlightIntensity) || 1.15, 0.3),
            1.5
          ),
          displayScale:
            typeof art.displayScale === 'number' && Number.isFinite(art.displayScale)
              ? Math.min(Math.max(Number(art.displayScale), 0.5), 1.8)
              : null,
          aspectRatio: art.aspectRatio ?? null,
          isPublic: true,
          sortOrder:
            typeof art.sortOrder === 'number' && Number.isFinite(art.sortOrder)
              ? Math.max(0, Math.round(art.sortOrder))
              : i + 1,
          updatedAt: new Date(),
        };

        await tx
          .insert(artworks)
          .values({
            ...artFields,
            id: artworkId,
            ownerUid: clampStr(art.ownerUid, 128, user.uid),
            accessionNumber: clampStr(art.accessionNumber, 40, 'FN.2026'),
            createdAt: createdAtDate,
          })
          .onConflictDoUpdate({
            target: artworks.id,
            set: artFields,
          });
        importedArtworks += 1;
      }

      let importedGuestbook = 0;
      for (const entry of rawGuestbook) {
        if (!entry || !entry.id || !entry.author || !entry.message) continue;
        const entryId = sanitizeId(entry.id);
        const parsedDate = Date.parse(entry.createdAt);
        const createdAtDate = Number.isNaN(parsedDate)
          ? new Date()
          : new Date(parsedDate);

        await tx
          .insert(guestbook)
          .values({
            id: entryId,
            authorUid: clampStr(entry.authorUid, 128, user.uid),
            author: clampStr(entry.author, 80, 'Visitor'),
            message: clampStr(entry.message, 1000, 'Visited the exhibition.'),
            favoriteArtworkTitle: entry.favoriteArtworkTitle
              ? clampStr(entry.favoriteArtworkTitle, 140)
              : null,
            roomTitle: entry.roomTitle ? clampStr(entry.roomTitle, 120) : null,
            stamp: entry.stamp ? clampStr(entry.stamp, 80) : null,
            isPublic: true,
            createdAt: createdAtDate,
          })
          .onConflictDoUpdate({
            target: guestbook.id,
            set: {
              author: clampStr(entry.author, 80, 'Visitor'),
              message: clampStr(entry.message, 1000, 'Visited the exhibition.'),
            },
          });
        importedGuestbook += 1;
      }

      return {
        importedRooms: validRooms.length,
        importedArtworks,
        importedGuestbook,
      };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database archive import failed:', error);
    throw new Error('Unable to import museum archive. Please try again later.', {
      cause: error,
    });
  }
}
