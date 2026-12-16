import {
  ArtistRoom,
  Artwork,
  ExhibitionConfig,
  GuestbookEntry,
  RoomAesthetic,
  WingInfo,
} from '../types/museum';

export const GALLERY_WINGS: WingInfo[] = [
  {
    id: 'ultramarine-sanctum',
    romanNumeral: 'I',
    wall: 'North',
    name: 'North Elevation',
    subtitle: 'Primary works on paper, archival plates & spatial centerpiece',
  },
  {
    id: 'obsidian-hall',
    romanNumeral: 'II',
    wall: 'East',
    name: 'East Elevation',
    subtitle: 'Architectural studies & monographic installations',
  },
  {
    id: 'nocturne-cuts',
    romanNumeral: 'III',
    wall: 'South',
    name: 'South Elevation',
    subtitle: 'Time-based moving image & nocturnal compositions',
  },
  {
    id: 'midnight-analog',
    romanNumeral: 'IV',
    wall: 'West',
    name: 'West Elevation',
    subtitle: 'Silver gelatin studies & darkroom editions',
  },
];

export const PARTITION_WINGS: WingInfo[] = [
  {
    id: 'center-partition-a',
    romanNumeral: 'V',
    wall: 'Partition North',
    name: 'Floor Partition I',
    subtitle: 'Freestanding open-floor gallery wall (North side)',
  },
  {
    id: 'center-partition-b',
    romanNumeral: 'VI',
    wall: 'Partition South',
    name: 'Floor Partition II',
    subtitle: 'Freestanding open-floor gallery wall (South side)',
  },
];

export interface RoomPresetOption {
  id: string;
  name: string;
  description: string;
  aesthetic: RoomAesthetic;
}

export const ROOM_AESTHETIC_PRESETS: RoomPresetOption[] = [
  {
    id: 'ultramarine-sanctum',
    name: 'Rose Damask & Crimson Plaster',
    description: 'Luminous light rose madder plaster, mahogany Versailles parquet, baroque stucco ceiling, and crystal chandelier',
    aesthetic: {
      presetId: 'ultramarine-sanctum',
      wallColor: '#8C3544',
      floorColor: '#241014',
      ceilingColor: '#3D1820',
      accentColor: '#E297A3',
      secondaryAccentColor: '#F5E4E7',
      wallPattern: 'vertical-fluting',
      floorFinish: 'versailles-parquet',
      ceilingPattern: 'baroque-stucco',
      seatingStyle: 'royal-thrones',
      showColumns: true,
      ceilingRig: 'crystal-chandelier',
      floatingMotes: true,
      fogDensity: 0.007,
    },
  },
  {
    id: 'obsidian-brutalist',
    name: 'Nocturne Slate & Brass',
    description: 'Architectural charcoal fluting, dark basalt stone, coffered ceiling, and brass candelabra',
    aesthetic: {
      presetId: 'obsidian-brutalist',
      wallColor: '#181A1F',
      floorColor: '#0E1014',
      ceilingColor: '#13151A',
      accentColor: '#C29B57',
      secondaryAccentColor: '#E2D9C8',
      wallPattern: 'vertical-fluting',
      floorFinish: 'nero-marquina',
      ceilingPattern: 'coffered-caissons',
      seatingStyle: 'linear-benches',
      showColumns: true,
      ceilingRig: 'brass-candelabra',
      floatingMotes: false,
      fogDensity: 0.008,
    },
  },
  {
    id: 'limestone-atelier',
    name: 'Limestone & Walnut',
    description: 'Warm travertine plaster, Versailles walnut parquet, timber ceiling beams, and brass candelabra',
    aesthetic: {
      presetId: 'limestone-atelier',
      wallColor: '#DDD6C8',
      floorColor: '#5E4B3C',
      ceilingColor: '#E7E1D5',
      accentColor: '#7A5738',
      secondaryAccentColor: '#2E2720',
      wallPattern: 'venetian-plaster',
      floorFinish: 'versailles-parquet',
      ceilingPattern: 'timber-beams',
      seatingStyle: 'linear-benches',
      showColumns: true,
      ceilingRig: 'brass-candelabra',
      floatingMotes: false,
      fogDensity: 0.004,
    },
  },
  {
    id: 'moss-limestone',
    name: 'Botanical Sage & Serpentine',
    description: 'Muted heritage sage plaster, terrazzo floor, coffered ceiling, and crystal chandelier',
    aesthetic: {
      presetId: 'moss-limestone',
      wallColor: '#232F2A',
      floorColor: '#141B18',
      ceilingColor: '#1B2521',
      accentColor: '#92B09E',
      secondaryAccentColor: '#E0DCD0',
      wallPattern: 'venetian-plaster',
      floorFinish: 'terrazzo-fleck',
      ceilingPattern: 'coffered-caissons',
      seatingStyle: 'linear-benches',
      showColumns: true,
      ceilingRig: 'crystal-chandelier',
      floatingMotes: false,
      fogDensity: 0.008,
    },
  },
  {
    id: 'gothic-cathedral',
    name: 'Gothic Limestone Nave',
    description: 'Weathered ashlar lancet stone, cathedral flagstones, rib-vault ceiling, and wrought-iron chandelier',
    aesthetic: {
      presetId: 'gothic-cathedral',
      wallColor: '#1E2128',
      floorColor: '#13151A',
      ceilingColor: '#171A21',
      accentColor: '#C49B5A',
      secondaryAccentColor: '#BFC6D1',
      wallPattern: 'gothic-tracery',
      floorFinish: 'gothic-flagstone',
      ceilingPattern: 'gothic-rib-vault',
      seatingStyle: 'octagonal-benches',
      showColumns: true,
      ceilingRig: 'wrought-iron-chandelier',
      floatingMotes: true,
      fogDensity: 0.01,
    },
  },
  {
    id: 'vampire-salon',
    name: 'Smoked Bordeaux Salon',
    description: 'Flocked bordeaux velvet damask, woven carpet, baroque stucco ceiling, and iron chandelier',
    aesthetic: {
      presetId: 'vampire-salon',
      wallColor: '#2B1117',
      floorColor: '#16080C',
      ceilingColor: '#1F0C11',
      accentColor: '#C78E58',
      secondaryAccentColor: '#E0CFC7',
      wallPattern: 'vampire-damask',
      floorFinish: 'vampire-crimson-carpet',
      ceilingPattern: 'baroque-stucco',
      seatingStyle: 'imperial-settees',
      showColumns: true,
      ceilingRig: 'wrought-iron-chandelier',
      floatingMotes: true,
      fogDensity: 0.01,
    },
  },
  {
    id: 'renaissance-palazzo',
    name: 'Florentine Siena Palazzo',
    description: 'Warm umber fresco plaster, checkered Siena marble, coffered ceiling, and crystal chandelier',
    aesthetic: {
      presetId: 'renaissance-palazzo',
      wallColor: '#3A2820',
      floorColor: '#1D1511',
      ceilingColor: '#2B1E17',
      accentColor: '#CCA554',
      secondaryAccentColor: '#EAE0CE',
      wallPattern: 'renaissance-fresco',
      floorFinish: 'renaissance-checkered',
      ceilingPattern: 'coffered-caissons',
      seatingStyle: 'marble-divans',
      showColumns: true,
      ceilingRig: 'crystal-chandelier',
      floatingMotes: false,
      fogDensity: 0.008,
    },
  },
  {
    id: 'baroque-gallery',
    name: 'Heritage Emerald & Oak',
    description: 'Deep heritage emerald boiserie, Versailles herringbone oak, stucco ceiling, and crystal chandelier',
    aesthetic: {
      presetId: 'baroque-gallery',
      wallColor: '#15241E',
      floorColor: '#231912',
      ceilingColor: '#111D18',
      accentColor: '#CFA85E',
      secondaryAccentColor: '#EAE0CC',
      wallPattern: 'baroque-boiserie',
      floorFinish: 'versailles-parquet',
      ceilingPattern: 'baroque-stucco',
      seatingStyle: 'baroque-fauteuils',
      showColumns: true,
      ceilingRig: 'crystal-chandelier',
      floatingMotes: false,
      fogDensity: 0.008,
    },
  },
  {
    id: 'parisian-stone',
    name: 'Parisian Stone & Pewter',
    description: 'Muted dove greige plaster, pale museum oak, coffered ceiling, and crystal chandelier',
    aesthetic: {
      presetId: 'parisian-stone',
      wallColor: '#CCC7BC',
      floorColor: '#B0A493',
      ceilingColor: '#D8D3C9',
      accentColor: '#4F483E',
      secondaryAccentColor: '#272420',
      wallPattern: 'renaissance-fresco',
      floorFinish: 'pale-gallery-oak',
      ceilingPattern: 'coffered-caissons',
      seatingStyle: 'linear-benches',
      showColumns: false,
      ceilingRig: 'crystal-chandelier',
      floatingMotes: false,
      fogDensity: 0.003,
    },
  },
  {
    id: 'white-cube-gallery',
    name: 'White Gallery (Plain Light)',
    description: 'Natural matte white gallery walls, soft stone concrete floor, and architectural chandelier',
    aesthetic: {
      presetId: 'white-cube-gallery',
      wallColor: '#E6E3DC',
      floorColor: '#CFCBC2',
      ceilingColor: '#ECEAE4',
      accentColor: '#27272A',
      secondaryAccentColor: '#52525B',
      wallPattern: 'plain-matte',
      floorFinish: 'matte-gallery-concrete',
      ceilingPattern: 'plain-plaster',
      seatingStyle: 'linear-benches',
      showColumns: false,
      ceilingRig: 'brass-candelabra',
      floatingMotes: false,
      fogDensity: 0.002,
    },
  },
];

export const WHITE_CUBE_AESTHETIC: RoomAesthetic =
  ROOM_AESTHETIC_PRESETS[ROOM_AESTHETIC_PRESETS.length - 1].aesthetic;

export const FOUNDER_EMAIL = 'sinvesintra@gmail.com';
export const EXCLUSIVE_SANCTUM_ROOM_ID = 'room-collective';

export const EMPTY_FALLBACK_ROOM: ArtistRoom = {
  id: 'empty-ui-shell',
  ownerUid: '',
  ownerHandle: 'Fondation Nocturne',
  isExclusiveSanctum: false,
  isPublic: false,
  artistName: 'Fondation Nocturne',
  roomTitle: 'No Galleries',
  subtitle: 'Awaiting Exhibition Chambers',
  curatorialStatement: '',
  aesthetic: ROOM_AESTHETIC_PRESETS[0].aesthetic,
  createdAt: 0,
};

export const DEFAULT_ROOMS: ArtistRoom[] = [];

export const DEFAULT_EXHIBITION: ExhibitionConfig = {
  title: 'Fondation Nocturne',
  subtitle: 'Curated Virtual Exhibition & Artist Chambers',
  curatorialStatement:
    'Fondation Nocturne hosts independently curated 360-degree architectural chambers where exhibiting artists present works on paper, archival volumes, time-based moving image, and sculptural installations.',
  curatorCredit: 'Office of Curatorial Affairs · Fondation Nocturne',
  seasonLabel: 'Institutional Viewing · Season 2026',
};

export const DEFAULT_ARTWORKS: Artwork[] = [];

export const DEFAULT_GUESTBOOK: GuestbookEntry[] = [];
