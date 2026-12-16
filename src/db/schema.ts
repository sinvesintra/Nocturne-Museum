import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ArtifactKind,
  BookChapter,
  FrameStyle,
  MatStyle,
  ProceduralSculpturePreset,
  ProceduralVideoPreset,
  RoomAesthetic,
  WingId,
} from '../types/museum.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  artistName: text('artist_name').notNull(),
  primaryRoomId: text('primary_room_id').notNull().default(''),
  isFounder: boolean('is_founder').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
  ownerUid: text('owner_uid').notNull(),
  ownerHandle: text('owner_handle').notNull(),
  artistName: text('artist_name').notNull(),
  roomTitle: text('room_title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  curatorialStatement: text('curatorial_statement').notNull().default(''),
  isPublic: boolean('is_public').notNull().default(true),
  isExclusiveSanctum: boolean('is_exclusive_sanctum').notNull().default(false),
  aesthetic: jsonb('aesthetic').$type<RoomAesthetic>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const artworks = pgTable('artworks', {
  id: text('id').primaryKey(),
  roomId: text('room_id')
    .notNull()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  ownerUid: text('owner_uid').notNull(),
  kind: text('kind').$type<ArtifactKind>().notNull(),
  placement: text('placement').$type<'wall' | 'pedestal'>().notNull().default('wall'),
  accessionNumber: text('accession_number').notNull(),
  title: text('title').notNull(),
  artist: text('artist').notNull(),
  year: text('year').notNull(),
  medium: text('medium').notNull(),
  dimensions: text('dimensions').notNull(),
  artistNote: text('artist_note').notNull().default(''),
  imageUrl: text('image_url').notNull(),
  videoUrl: text('video_url'),
  videoPreset: text('video_preset').$type<ProceduralVideoPreset>(),
  modelUrl: text('model_url'),
  sculpturePreset: text('sculpture_preset').$type<ProceduralSculpturePreset>(),
  hasVitrine: boolean('has_vitrine'),
  accentColor: text('accent_color'),
  bookCoverColor: text('book_cover_color'),
  bookSubtitle: text('book_subtitle'),
  bookChapters: jsonb('book_chapters').$type<BookChapter[]>(),
  wing: text('wing').$type<WingId>().notNull(),
  frameStyle: text('frame_style').$type<FrameStyle>().notNull(),
  matStyle: text('mat_style').$type<MatStyle>().notNull(),
  spotlightIntensity: doublePrecision('spotlight_intensity').notNull().default(1.15),
  displayScale: doublePrecision('display_scale'),
  aspectRatio: text('aspect_ratio').$type<'portrait' | 'landscape' | 'square'>(),
  isPublic: boolean('is_public').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const guestbook = pgTable('guestbook', {
  id: text('id').primaryKey(),
  authorUid: text('author_uid').notNull(),
  author: text('author').notNull(),
  message: text('message').notNull(),
  favoriteArtworkTitle: text('favorite_artwork_title'),
  roomTitle: text('room_title'),
  stamp: text('stamp'),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const exhibition = pgTable('exhibition', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  curatorialStatement: text('curatorial_statement').notNull(),
  curatorCredit: text('curator_credit').notNull(),
  seasonLabel: text('season_label').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const roomsRelations = relations(rooms, ({ many }) => ({
  artworks: many(artworks),
}));

export const artworksRelations = relations(artworks, ({ one }) => ({
  room: one(rooms, {
    fields: [artworks.roomId],
    references: [rooms.id],
  }),
}));
