export type WingId =
  | 'ultramarine-sanctum'
  | 'obsidian-hall'
  | 'nocturne-cuts'
  | 'midnight-analog';

export type WallDirection = 'North' | 'East' | 'South' | 'West';

export type FrameStyle =
  | 'antique-brass'
  | 'shou-sugi-ban'
  | 'matte-obsidian'
  | 'backlit-floating';

export type MatStyle = 'none' | 'cream' | 'charcoal';

export type ArtifactKind = 'collage' | 'video' | 'sculpture-3d' | 'installation';

export type ProceduralSculpturePreset =
  | 'vesica-totem'
  | 'monolith-prism'
  | 'kinetic-orrery'
  | 'neural-coral';

export type ProceduralVideoPreset =
  | 'cobalt-pulse'
  | 'nocturne-scanlines'
  | 'botanical-waves';

export type WallPatternStyle =
  | 'plain-matte'
  | 'sacred-geometry'
  | 'halftone-grid'
  | 'venetian-plaster'
  | 'vertical-fluting'
  | 'gothic-tracery'
  | 'vampire-damask'
  | 'renaissance-fresco'
  | 'baroque-boiserie'
  | 'raw-brutalist'
  | 'shou-sugi-ban';

export type FloorFinishStyle =
  | 'matte-gallery-concrete'
  | 'pale-gallery-oak'
  | 'honed-slate'
  | 'mirror-obsidian'
  | 'terrazzo-fleck'
  | 'gothic-flagstone'
  | 'vampire-crimson-carpet'
  | 'renaissance-checkered'
  | 'versailles-parquet'
  | 'nero-marquina'
  | 'brutalist-concrete';

export type SeatingStyle = 'octagonal-benches' | 'linear-benches' | 'minimal-none';

export type CeilingRigStyle = 'oculus-ring' | 'track-beams' | 'suspended-halos';

export interface RoomAesthetic {
  presetId: string;
  wallColor: string;
  floorColor: string;
  accentColor: string;
  secondaryAccentColor: string;
  wallPattern: WallPatternStyle;
  floorFinish: FloorFinishStyle;
  seatingStyle: SeatingStyle;
  showColumns: boolean;
  ceilingRig: CeilingRigStyle;
  floatingMotes: boolean;
  fogDensity: number; // 0.004 to 0.032
}

export interface ArtistAccount {
  uid: string;
  email: string;
  artistName: string;
  primaryRoomId: string;
  isFounder: boolean;
  createdAt?: number;
}

export interface ArtistRoom {
  id: string;
  ownerUid?: string;
  ownerHandle?: string;
  isExclusiveSanctum?: boolean;
  isPublic?: boolean;
  artistName: string;
  roomTitle: string;
  subtitle: string;
  curatorialStatement: string;
  aesthetic: RoomAesthetic;
  createdAt: number;
}

export interface WingInfo {
  id: WingId;
  romanNumeral: string;
  wall: WallDirection;
  name: string;
  subtitle: string;
}

export interface Artwork {
  id: string;
  roomId: string;
  ownerUid?: string;
  isPublic?: boolean;
  sortOrder?: number;
  kind: ArtifactKind;
  accessionNumber: string;
  title: string;
  artist: string;
  year: string;
  medium: string;
  dimensions: string;
  artistNote: string;
  imageUrl: string;
  videoUrl?: string;
  videoPreset?: ProceduralVideoPreset;
  modelUrl?: string;
  sculpturePreset?: ProceduralSculpturePreset;
  hasVitrine?: boolean;
  accentColor?: string;
  placement?: 'wall' | 'pedestal';
  wing: WingId;
  frameStyle: FrameStyle;
  matStyle: MatStyle;
  spotlightIntensity: number; // 0.3 to 1.5
  aspectRatio?: 'portrait' | 'landscape' | 'square';
  createdAt: number;
}

export interface ExhibitionConfig {
  title: string;
  subtitle: string;
  curatorialStatement: string;
  curatorCredit: string;
  seasonLabel: string;
}

export interface GuestbookEntry {
  id: string;
  authorUid?: string;
  isPublic?: boolean;
  author: string;
  message: string;
  favoriteArtworkTitle?: string;
  roomTitle?: string;
  createdAt: string;
}

export interface MuseumExportBundle {
  version: 1 | 2;
  exportedAt: string;
  exhibition: ExhibitionConfig;
  rooms?: ArtistRoom[];
  artworks: Artwork[];
  guestbook?: GuestbookEntry[];
}
