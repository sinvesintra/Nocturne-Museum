export type WingId =
  | 'ultramarine-sanctum'
  | 'obsidian-hall'
  | 'nocturne-cuts'
  | 'midnight-analog'
  | 'center-partition-a'
  | 'center-partition-b';

export type WallDirection =
  | 'North'
  | 'East'
  | 'South'
  | 'West'
  | 'Partition North'
  | 'Partition South';

export type FrameStyle =
  | 'antique-brass'
  | 'shou-sugi-ban'
  | 'matte-obsidian'
  | 'backlit-floating';

export type MatStyle = 'none' | 'cream' | 'charcoal';

export type ArtifactKind =
  | 'collage'
  | 'video'
  | 'sculpture-3d'
  | 'installation'
  | 'book';

export type ProceduralSculpturePreset =
  | 'vesica-totem'
  | 'monolith-prism'
  | 'kinetic-orrery'
  | 'neural-coral'
  | 'classical-bust'
  | 'armillary-sphere'
  | 'candelabra-relic';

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

export type CeilingPatternStyle =
  | 'plain-plaster'
  | 'coffered-caissons'
  | 'gothic-rib-vault'
  | 'starlight-fresco'
  | 'timber-beams'
  | 'baroque-stucco';

export type SeatingStyle =
  | 'royal-thrones'
  | 'imperial-settees'
  | 'baroque-fauteuils'
  | 'tufted-ottomans'
  | 'marble-divans'
  | 'octagonal-benches'
  | 'linear-benches'
  | 'minimal-none';

export type PartitionLayoutStyle =
  | 'none'
  | 'twin-monoliths'
  | 'staggered-baffles'
  | 'central-cross';

export type CeilingRigStyle =
  | 'crystal-chandelier'
  | 'wrought-iron-chandelier'
  | 'brass-candelabra'
  | 'oculus-ring'
  | 'suspended-halos'
  | 'track-beams';

export type SurfaceImageFit = 'cover' | 'tile';

export interface RoomAesthetic {
  presetId: string;
  wallColor: string;
  floorColor: string;
  ceilingColor?: string;
  accentColor: string;
  secondaryAccentColor: string;
  wallPattern: WallPatternStyle;
  floorFinish: FloorFinishStyle;
  ceilingPattern?: CeilingPatternStyle;
  wallImageUrl?: string;
  floorImageUrl?: string;
  ceilingImageUrl?: string;
  wallImageFit?: SurfaceImageFit;
  floorImageFit?: SurfaceImageFit;
  ceilingImageFit?: SurfaceImageFit;
  seatingStyle: SeatingStyle;
  partitionLayout?: PartitionLayoutStyle;
  showColumns: boolean;
  ceilingRig: CeilingRigStyle;
  floatingMotes: boolean;
  fogDensity: number; // 0.002 to 0.05
}

export interface BookChapter {
  id: string;
  title: string;
  epigraph?: string;
  body: string;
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
  bookCoverColor?: string;
  bookSubtitle?: string;
  bookChapters?: BookChapter[];
  placement?: 'wall' | 'pedestal';
  wing: WingId;
  frameStyle: FrameStyle;
  matStyle: MatStyle;
  spotlightIntensity: number; // 0.3 to 1.5
  displayScale?: number; // 0.5 to 1.8 wall artwork sizing multiplier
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
  stamp?: string;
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
