import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  FileUp,
  RotateCcw,
  Check,
  Pencil,
  Plus,
  Film,
  Box,
  Image as ImageIcon,
  Sparkles,
  Lock,
  BookOpen,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ArtistAccount,
  ArtifactKind,
  ArtistRoom,
  Artwork,
  BookChapter,
  CeilingPatternStyle,
  CeilingRigStyle,
  ExhibitionConfig,
  FloorFinishStyle,
  FrameStyle,
  MatStyle,
  MuseumExportBundle,
  PartitionLayoutStyle,
  ProceduralSculpturePreset,
  ProceduralVideoPreset,
  RoomAesthetic,
  SeatingStyle,
  SurfaceImageFit,
  WallPatternStyle,
  WingId,
} from '../types/museum';
import {
  GALLERY_WINGS,
  PARTITION_WINGS,
  ROOM_AESTHETIC_PRESETS,
} from '../data/defaultExhibition';
import {
  canUserEditRoom,
  isExclusiveSanctumRoom,
  isFounderUser,
  isUltramarineTitleBlocked,
} from '../firebase/museumService';
import {
  readBinaryMediaAsDataUrl,
  readImageFileAsDataUrl,
  readSurfaceImageFileAsDataUrl,
} from '../utils/storage';
import { deriveRoomThemePalette } from '../utils/theme';
import { getFrameContainerStyle, getMatPaddingClass } from './GalleryFrame';

export type CuratorTab = 'compose' | 'arrange' | 'decor' | 'exhibition' | 'analytics';

interface CuratorDrawerProps {
  isOpen: boolean;
  initialTab?: CuratorTab;
  onClose: () => void;
  currentUser: User | null;
  artistAccount: ArtistAccount | null;
  onRequestAuth: (mode: 'auth' | 'register-room') => void;
  rooms: ArtistRoom[];
  activeRoom: ArtistRoom;
  themeAesthetic?: RoomAesthetic;
  artworks: Artwork[];
  exhibition: ExhibitionConfig;
  editingArtwork: Artwork | null;
  defaultWing?: WingId;
  onSelectRoom: (roomId: string) => void;
  onSaveRoom: (room: ArtistRoom, isNew: boolean) => void;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onSaveArtwork: (artwork: Artwork, isNew: boolean) => void;
  onDeleteArtwork: (id: string) => void;
  onReorderArtworks: (nextArtworks: Artwork[]) => void;
  onUpdateExhibition: (config: ExhibitionConfig) => void;
  onExportBundle: () => void;
  onImportBundle: (bundle: MuseumExportBundle) => Promise<void> | void;
  localBackupBundle?: MuseumExportBundle | null;
  onRestoreLocalBackup?: () => Promise<{
    importedRooms: number;
    importedArtworks: number;
    importedGuestbook: number;
  }>;
  onMigrateFromFirestore?: () => Promise<{
    importedRooms: number;
    importedArtworks: number;
    importedGuestbook: number;
  }>;
  onResetDefault: () => void;
  onSetEditingArtwork: (artwork: Artwork | null) => void;
  onTransferRoomOwnership?: (
    roomId: string,
    newOwnerUid: string,
    newOwnerHandle: string
  ) => Promise<void>;
}

const ARTIFACT_KINDS: {
  id: ArtifactKind;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'collage', label: '2D Collage', icon: ImageIcon },
  { id: 'video', label: 'Time-Based Film', icon: Film },
  { id: 'sculpture-3d', label: '3D Sculpture', icon: Box },
  { id: 'installation', label: 'Spatial Relic', icon: Sparkles },
  { id: 'book', label: 'Interactive Book', icon: BookOpen },
];

const VIDEO_PRESETS: { id: ProceduralVideoPreset; label: string }[] = [
  { id: 'cobalt-pulse', label: 'Vesica Pulse Geometry' },
  { id: 'nocturne-scanlines', label: 'Cathode Oscilloscope' },
  { id: 'botanical-waves', label: 'Bioluminescent Spores' },
];

const SCULPTURE_PRESETS: { id: ProceduralSculpturePreset; label: string }[] = [
  { id: 'vesica-totem', label: 'Vesica Meridian Rings' },
  { id: 'monolith-prism', label: 'Refracted Glass Monoliths' },
  { id: 'kinetic-orrery', label: 'Machined Brass Orrery' },
  { id: 'neural-coral', label: 'Botanical Coral Knot' },
  { id: 'classical-bust', label: 'Classical Marble Bust' },
  { id: 'armillary-sphere', label: 'Celestial Armillary Sphere' },
  { id: 'candelabra-relic', label: 'Tri-Branch Candelabra' },
];

const FRAME_OPTIONS: { id: FrameStyle; label: string }[] = [
  { id: 'antique-brass', label: 'Moonlit Brushed Pewter' },
  { id: 'shou-sugi-ban', label: 'Charred Obsidian Wood' },
  { id: 'matte-obsidian', label: 'Matte Abyssal Frame' },
  { id: 'backlit-floating', label: 'Backlit Halo' },
];

const MAT_OPTIONS: { id: MatStyle; label: string }[] = [
  { id: 'none', label: 'No Mat' },
  { id: 'cream', label: 'Moonlight Rag' },
  { id: 'charcoal', label: 'Deep Charcoal Mat' },
];

const WALL_PATTERNS: { id: WallPatternStyle; label: string }[] = [
  { id: 'plain-matte', label: 'Plain Gallery White' },
  { id: 'sacred-geometry', label: 'Sacred Geometry' },
  { id: 'gothic-tracery', label: 'Gothic Stone & Tracery' },
  { id: 'vampire-damask', label: 'Vampire Velvet Damask' },
  { id: 'renaissance-fresco', label: 'Renaissance Fresco Panels' },
  { id: 'baroque-boiserie', label: 'Baroque Gilded Boiserie' },
  { id: 'venetian-plaster', label: 'Venetian Plaster' },
  { id: 'vertical-fluting', label: 'Architectural Fluting' },
  { id: 'raw-brutalist', label: 'Brutalist Board Concrete' },
  { id: 'shou-sugi-ban', label: 'Charred Cedar Timber' },
  { id: 'halftone-grid', label: 'Halftone Darkroom' },
];

const FLOOR_FINISHES: { id: FloorFinishStyle; label: string }[] = [
  { id: 'matte-gallery-concrete', label: 'Matte Gallery Concrete' },
  { id: 'pale-gallery-oak', label: 'Pale Museum Oak' },
  { id: 'honed-slate', label: 'Honed Slate' },
  { id: 'gothic-flagstone', label: 'Gothic Cathedral Flagstone' },
  { id: 'vampire-crimson-carpet', label: 'Vampire Crimson Carpet' },
  { id: 'renaissance-checkered', label: 'Renaissance Checkered Marble' },
  { id: 'versailles-parquet', label: 'Versailles Oak Parquet' },
  { id: 'nero-marquina', label: 'Nero Marquina Marble' },
  { id: 'mirror-obsidian', label: 'Mirror Obsidian' },
  { id: 'terrazzo-fleck', label: 'Terrazzo Stone' },
  { id: 'brutalist-concrete', label: 'Brutalist Troweled Concrete' },
];

const SEATING_STYLES: { id: SeatingStyle; label: string }[] = [
  { id: 'royal-thrones', label: 'Royal Velvet & Gilt Thrones' },
  { id: 'imperial-settees', label: 'Imperial Palace Settees' },
  { id: 'baroque-fauteuils', label: 'Baroque Salon Fauteuils & Table' },
  { id: 'tufted-ottomans', label: 'Tufted Velvet Banquettes' },
  { id: 'marble-divans', label: 'Renaissance Carved Marble Divans' },
  { id: 'octagonal-benches', label: 'Octagonal Museum Benches' },
  { id: 'linear-benches', label: 'Linear Promenade Benches' },
  { id: 'minimal-none', label: 'Open Floor (No Seating)' },
];

const CEILING_PATTERNS: { id: CeilingPatternStyle; label: string }[] = [
  { id: 'plain-plaster', label: 'Plain Gallery Plaster' },
  { id: 'coffered-caissons', label: 'Coffered Caissons' },
  { id: 'gothic-rib-vault', label: 'Gothic Rib Vault' },
  { id: 'starlight-fresco', label: 'Nocturne Starlight Fresco' },
  { id: 'timber-beams', label: 'Timber Ceiling Rafters' },
  { id: 'baroque-stucco', label: 'Baroque Gilded Stucco' },
];

const CEILING_RIGS: { id: CeilingRigStyle; label: string }[] = [
  { id: 'crystal-chandelier', label: 'Crystal Chandelier' },
  { id: 'wrought-iron-chandelier', label: 'Wrought-Iron Candle Wheel' },
  { id: 'brass-candelabra', label: 'Brass Globe Candelabra' },
  { id: 'oculus-ring', label: 'Oculus Rings' },
  { id: 'suspended-halos', label: 'Suspended Halos' },
  { id: 'track-beams', label: 'Track Light Beams' },
];

const PARTITION_LAYOUTS: { id: PartitionLayoutStyle; label: string }[] = [
  { id: 'none', label: 'None — Open Gallery Floor' },
  { id: 'twin-monoliths', label: 'Twin Freestanding Baffles (2 Walls)' },
  { id: 'staggered-baffles', label: 'Three Staggered Baffles (3 Walls)' },
  { id: 'central-cross', label: 'Four-Bay Crossing Pavilion (4 Walls)' },
];

export const CuratorDrawer: React.FC<CuratorDrawerProps> = ({
  isOpen,
  initialTab = 'compose',
  onClose,
  currentUser,
  artistAccount,
  onRequestAuth,
  rooms,
  activeRoom,
  themeAesthetic,
  artworks,
  exhibition,
  editingArtwork,
  defaultWing = 'ultramarine-sanctum',
  onSelectRoom,
  onSaveRoom,
  onDeleteRoom,
  onSaveArtwork,
  onDeleteArtwork,
  onReorderArtworks,
  onUpdateExhibition,
  onExportBundle,
  onImportBundle,
  localBackupBundle,
  onRestoreLocalBackup,
  onMigrateFromFirestore,
  onResetDefault,
  onSetEditingArtwork,
  onTransferRoomOwnership,
}) => {
  const isFounder = isFounderUser(currentUser);
  const editableRooms = useMemo(
    () => rooms.filter((r) => canUserEditRoom(r, currentUser)),
    [rooms, currentUser]
  );
  const canEditActiveRoom = useMemo(
    () => canUserEditRoom(activeRoom, currentUser),
    [activeRoom, currentUser]
  );

  const [activeTab, setActiveTab] = useState<CuratorTab>(initialTab);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [transferNewUid, setTransferNewUid] = useState('');
  const [transferNewHandle, setTransferNewHandle] = useState('');
  const [transferringOwnership, setTransferringOwnership] = useState(false);
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [migratingLegacyDb, setMigratingLegacyDb] = useState(false);

  // Artifact compose form state
  const [kind, setKind] = useState<ArtifactKind>('collage');
  const [roomId, setRoomId] = useState<string>(
    canEditActiveRoom ? activeRoom.id : editableRooms[0]?.id ?? activeRoom.id
  );
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState(artistAccount?.artistName ?? '');
  const [year, setYear] = useState('2026');
  const [dimensions, setDimensions] = useState('45 × 60 cm');
  const [medium, setMedium] = useState('');
  const [artistNote, setArtistNote] = useState('');
  const [wing, setWing] = useState<WingId>(defaultWing);
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('backlit-floating');
  const [matStyle, setMatStyle] = useState<MatStyle>('none');
  const [spotlightIntensity, setSpotlightIntensity] = useState(1.15);
  const [displayScale, setDisplayScale] = useState(1);
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoPreset, setVideoPreset] = useState<ProceduralVideoPreset>('cobalt-pulse');
  const [modelUrl, setModelUrl] = useState('');
  const [sculpturePreset, setSculpturePreset] =
    useState<ProceduralSculpturePreset>('vesica-totem');
  const [hasVitrine, setHasVitrine] = useState(true);
  const [artifactAccentColor, setArtifactAccentColor] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'portrait' | 'landscape' | 'square'>(
    'portrait'
  );
  const [bookCoverColor, setBookCoverColor] = useState('#5E212B');
  const [bookSubtitle, setBookSubtitle] = useState('');
  const [bookChapters, setBookChapters] = useState<BookChapter[]>([
    {
      id: 'ch-init-1',
      title: 'Chapter I — Opening Folio',
      epigraph: '',
      body: '',
    },
  ]);

  // Room Decor & Create New Room state
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [roomDraft, setRoomDraft] = useState<ArtistRoom>(activeRoom);
  const [exConfig, setExConfig] = useState<ExhibitionConfig>(exhibition);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploadingSurface, setUploadingSurface] = useState<
    'wall' | 'ceiling' | 'floor' | null
  >(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  const palette = useMemo(
    () => deriveRoomThemePalette(themeAesthetic ?? activeRoom.aesthetic),
    [themeAesthetic, activeRoom.aesthetic]
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab(editingArtwork ? 'compose' : initialTab);
    }
  }, [isOpen, initialTab, editingArtwork]);

  useEffect(() => {
    if (rooms.length === 0 && activeTab === 'decor' && !creatingRoom) {
      setCreatingRoom(true);
      setRoomDraft({
        ...activeRoom,
        id: 'new',
        artistName: artistAccount?.artistName ?? '',
        roomTitle: '',
        subtitle: 'Private Spatial Monograph',
        curatorialStatement: '',
        aesthetic: isFounder
          ? ROOM_AESTHETIC_PRESETS[0].aesthetic
          : ROOM_AESTHETIC_PRESETS[1].aesthetic,
      });
    }
  }, [rooms.length, activeTab, creatingRoom, activeRoom, artistAccount?.artistName, isFounder]);

  useEffect(() => {
    setExConfig(exhibition);
  }, [exhibition]);

  useEffect(() => {
    if (!creatingRoom) {
      setRoomDraft(activeRoom);
      setConfirmDeleteRoomId(null);
      setConfirmTransfer(false);
    }
  }, [activeRoom, creatingRoom]);

  useEffect(() => {
    if (editingArtwork) {
      setActiveTab('compose');
      setKind(editingArtwork.kind);
      setRoomId(editingArtwork.roomId);
      setTitle(editingArtwork.title);
      setArtist(editingArtwork.artist);
      setYear(editingArtwork.year);
      setDimensions(editingArtwork.dimensions);
      setMedium(editingArtwork.medium);
      setArtistNote(editingArtwork.artistNote);
      setWing(editingArtwork.wing);
      setFrameStyle(editingArtwork.frameStyle);
      setMatStyle(editingArtwork.matStyle);
      setSpotlightIntensity(editingArtwork.spotlightIntensity);
      setDisplayScale(editingArtwork.displayScale ?? 1);
      setImageUrl(editingArtwork.imageUrl);
      setVideoUrl(editingArtwork.videoUrl ?? '');
      setVideoPreset(editingArtwork.videoPreset ?? 'cobalt-pulse');
      setModelUrl(editingArtwork.modelUrl ?? '');
      setSculpturePreset(editingArtwork.sculpturePreset ?? 'vesica-totem');
      setHasVitrine(Boolean(editingArtwork.hasVitrine));
      setArtifactAccentColor(editingArtwork.accentColor ?? '');
      setAspectRatio(editingArtwork.aspectRatio ?? 'portrait');
      setBookCoverColor(editingArtwork.bookCoverColor || '#5E212B');
      setBookSubtitle(editingArtwork.bookSubtitle ?? '');
      setBookChapters(
        editingArtwork.bookChapters && editingArtwork.bookChapters.length > 0
          ? editingArtwork.bookChapters
          : [
              {
                id: 'ch-init-1',
                title: 'Chapter I',
                epigraph: '',
                body: editingArtwork.artistNote || '',
              },
            ]
      );
      setFormError(null);
      setConfirmDeleteId(null);
    } else {
      setRoomId(
        canEditActiveRoom ? activeRoom.id : editableRooms[0]?.id ?? activeRoom.id
      );
      if (artistAccount?.artistName) {
        setArtist((prev) => prev || artistAccount.artistName);
      }
      setWing(defaultWing);
    }
  }, [
    editingArtwork,
    defaultWing,
    activeRoom.id,
    canEditActiveRoom,
    editableRooms,
    artistAccount?.artistName,
  ]);

  const resetComposeForm = () => {
    onSetEditingArtwork(null);
    setTitle('');
    setArtist(artistAccount?.artistName ?? '');
    setYear('2026');
    setDimensions(
      kind === 'video'
        ? '16:9 Gallery Monitor'
        : kind === 'book'
        ? 'Bound Octavo · 24 × 17 cm'
        : kind === 'sculpture-3d' || kind === 'installation'
        ? '110 × 60 × 60 cm'
        : '45 × 60 cm'
    );
    setMedium('');
    setArtistNote('');
    setRoomId(canEditActiveRoom ? activeRoom.id : editableRooms[0]?.id ?? activeRoom.id);
    setWing(defaultWing);
    setFrameStyle('backlit-floating');
    setMatStyle('none');
    setSpotlightIntensity(1.15);
    setDisplayScale(1);
    setImageUrl('');
    setVideoUrl('');
    setModelUrl('');
    setArtifactAccentColor('');
    setAspectRatio('portrait');
    setBookCoverColor(activeRoom.aesthetic.accentColor || '#5E212B');
    setBookSubtitle('');
    setBookChapters([
      {
        id: `ch-${Date.now()}`,
        title: 'Chapter I — Opening Folio',
        epigraph: '',
        body: '',
      },
    ]);
    setFormError(null);
    setConfirmDeleteId(null);
  };

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(null), 2800);
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setFormError('Please upload a PNG, JPG, or WEBP collage image.');
      return;
    }
    try {
      setFormError(null);
      const { dataUrl, aspectRatio: detectedRatio } = await readImageFileAsDataUrl(file);
      setImageUrl(dataUrl);
      setAspectRatio(detectedRatio);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to read image file.');
    }
  };

  const handleMediaFile = async (file: File | undefined) => {
    if (!file) return;
    setFormError(null);
    if (kind === 'video') {
      if (!file.type.startsWith('video/')) {
        setFormError('Please upload an MP4, WEBM, or MOV video file.');
        return;
      }
      try {
        const dataUrl = await readBinaryMediaAsDataUrl(file);
        setVideoUrl(dataUrl);
        setAspectRatio('landscape');
        showNotice(`Video "${file.name}" loaded.`);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to read video file.');
      }
      return;
    }

    if (kind === 'sculpture-3d' || kind === 'installation') {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        setFormError('Please upload a .GLB or .GLTF 3D model file.');
        return;
      }
      try {
        const dataUrl = await readBinaryMediaAsDataUrl(file);
        setModelUrl(dataUrl);
        showNotice(`3D model "${file.name}" loaded.`);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to read 3D model file.');
      }
    }
  };

  const handleSubmitArtwork = (e: React.FormEvent) => {
    e.preventDefault();
    const targetRoom = rooms.find((r) => r.id === roomId);
    if (!currentUser || !targetRoom || !canUserEditRoom(targetRoom, currentUser)) {
      setFormError('You may only install works inside galleries registered to your account.');
      return;
    }
    if (kind === 'collage' && !imageUrl) {
      setFormError('Please upload a collage image first.');
      return;
    }
    if (!title.trim() || !artist.trim()) {
      setFormError('Title and Artist Name are required.');
      return;
    }

    const fallbackThumb =
      imageUrl ||
      artworks.find((a) => a.roomId === roomId)?.imageUrl ||
      '/assets/aistudio/portrait_collage_1_b8fb073e.png';

    const nextNumber = String(artworks.length + 1).padStart(2, '0');
    const prefix =
      kind === 'video'
        ? 'VID'
        : kind === 'sculpture-3d'
        ? 'SCU'
        : kind === 'installation'
        ? 'INS'
        : kind === 'book'
        ? 'LIB'
        : 'ACC';

    const cleanedChapters =
      kind === 'book'
        ? bookChapters
            .map((ch, idx) => ({
              id: ch.id || `ch-${Date.now()}-${idx}`,
              title: ch.title.trim() || `Chapter ${idx + 1}`,
              epigraph: ch.epigraph?.trim() || undefined,
              body: ch.body.trim(),
            }))
            .slice(0, 30)
        : undefined;

    const artworkPayload: Artwork = {
      id: editingArtwork ? editingArtwork.id : `art-${Date.now()}`,
      roomId,
      kind,
      placement:
        kind === 'sculpture-3d' || kind === 'installation' || kind === 'book'
          ? 'pedestal'
          : 'wall',
      accessionNumber: editingArtwork
        ? editingArtwork.accessionNumber
        : `${prefix}. ${year.trim() || '2026'}.${nextNumber}`,
      title: title.trim(),
      artist: artist.trim(),
      year: year.trim() || '2026',
      dimensions:
        dimensions.trim() ||
        (kind === 'video'
          ? '16:9 Architectural Display'
          : kind === 'book'
          ? 'Bound Octavo · 24 × 17 cm'
          : kind === 'sculpture-3d'
          ? '110 × 60 × 60 cm'
          : 'Variable'),
      medium:
        medium.trim() ||
        (kind === 'video'
          ? 'Looping video installation'
          : kind === 'book'
          ? 'Bound interactive lectern codex'
          : kind === 'sculpture-3d'
          ? '3D sculptural object on gallery pedestal'
          : kind === 'installation'
          ? 'Spatial light relic'
          : 'Mixed-media digital collage'),
      artistNote:
        artistNote.trim() ||
        (kind === 'book'
          ? 'Interactive archival volume mounted on reading lectern. Click to open chapters.'
          : 'Installed in the Fondation Nocturne permanent spatial archive.'),
      imageUrl: fallbackThumb,
      videoUrl: kind === 'video' && videoUrl ? videoUrl : undefined,
      videoPreset: kind === 'video' && !videoUrl ? videoPreset : undefined,
      modelUrl:
        (kind === 'sculpture-3d' || kind === 'installation') && modelUrl
          ? modelUrl
          : undefined,
      sculpturePreset:
        (kind === 'sculpture-3d' || kind === 'installation') && !modelUrl
          ? sculpturePreset
          : undefined,
      hasVitrine:
        kind === 'sculpture-3d' || kind === 'installation' ? hasVitrine : undefined,
      accentColor: artifactAccentColor || undefined,
      bookCoverColor: kind === 'book' ? bookCoverColor || undefined : undefined,
      bookSubtitle: kind === 'book' && bookSubtitle.trim() ? bookSubtitle.trim() : undefined,
      bookChapters: cleanedChapters,
      wing,
      frameStyle,
      matStyle,
      spotlightIntensity,
      displayScale: kind === 'collage' || kind === 'video' ? displayScale : undefined,
      aspectRatio: kind === 'video' ? 'landscape' : aspectRatio,
      createdAt: editingArtwork ? editingArtwork.createdAt : Date.now(),
    };

    onSaveArtwork(artworkPayload, !editingArtwork);
    onSelectRoom(roomId);
    showNotice(
      editingArtwork
        ? 'Artifact & plaque updated.'
        : kind === 'book'
        ? 'Interactive book placed on gallery lectern.'
        : 'Artifact installed in 360° artist room.'
    );
    if (!editingArtwork) {
      resetComposeForm();
    }
  };

  const handleSaveRoomDecor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequestAuth('auth');
      return;
    }
    if (!creatingRoom && !canEditActiveRoom) {
      setFormError('You do not have permission to modify this gallery wing.');
      return;
    }
    if (!roomDraft.roomTitle.trim() || !roomDraft.artistName.trim()) {
      setFormError('Gallery Title and Artist Name are required.');
      return;
    }
    if (isUltramarineTitleBlocked(roomDraft.roomTitle, currentUser)) {
      setFormError('The title "Rose Sanctum" is exclusively reserved for sinvesintra.');
      return;
    }
    const payload: ArtistRoom = {
      ...roomDraft,
      id: creatingRoom
        ? `room-${currentUser.uid.slice(0, 8)}-${Date.now()}`
        : roomDraft.id,
      ownerUid: creatingRoom ? currentUser.uid : roomDraft.ownerUid ?? currentUser.uid,
      ownerHandle: roomDraft.artistName.trim(),
      isExclusiveSanctum: !creatingRoom && isExclusiveSanctumRoom(roomDraft),
      isPublic: true,
      artistName: roomDraft.artistName.trim(),
      roomTitle: roomDraft.roomTitle.trim(),
      subtitle: roomDraft.subtitle.trim() || 'Private Spatial Monograph',
      curatorialStatement: roomDraft.curatorialStatement.trim(),
      createdAt: creatingRoom ? Date.now() : roomDraft.createdAt,
    };
    onSaveRoom(payload, creatingRoom);
    onSelectRoom(payload.id);
    setCreatingRoom(false);
    showNotice(creatingRoom ? 'New gallery wing inaugurated.' : 'Gallery architecture updated.');
  };

  const updateDraftAesthetic = (patch: Partial<RoomAesthetic>) => {
    setRoomDraft((prev) => ({
      ...prev,
      aesthetic: { ...prev.aesthetic, ...patch },
    }));
  };

  const handleSurfaceImageSelected = async (
    surface: 'wall' | 'ceiling' | 'floor',
    file: File | undefined
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    setFormError(null);
    setUploadingSurface(surface);
    try {
      const dataUrl = await readSurfaceImageFileAsDataUrl(file);
      if (surface === 'wall') {
        updateDraftAesthetic({
          presetId: 'custom',
          wallImageUrl: dataUrl,
          wallImageFit: roomDraft.aesthetic.wallImageFit ?? 'cover',
        });
      } else if (surface === 'ceiling') {
        updateDraftAesthetic({
          presetId: 'custom',
          ceilingImageUrl: dataUrl,
          ceilingImageFit: roomDraft.aesthetic.ceilingImageFit ?? 'cover',
        });
      } else {
        updateDraftAesthetic({
          presetId: 'custom',
          floorImageUrl: dataUrl,
          floorImageFit: roomDraft.aesthetic.floorImageFit ?? 'cover',
        });
      }
      showNotice('Image ready — click Apply Architecture below to update the room.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to process selected image.'
      );
    } finally {
      setUploadingSurface(null);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setMigratingLegacyDb(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as MuseumExportBundle;
      if (!parsed || !Array.isArray(parsed.artworks) || !parsed.exhibition) {
        setFormError('Invalid exhibition JSON file.');
        return;
      }
      await onImportBundle(parsed);
      showNotice('Exhibition archive imported and synced.');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not import the selected JSON file.'
      );
    } finally {
      setMigratingLegacyDb(false);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const handleTriggerFirestoreMigration = async () => {
    if (!onMigrateFromFirestore) return;
    setFormError(null);
    setMigratingLegacyDb(true);
    try {
      const stats = await onMigrateFromFirestore();
      showNotice(
        `Migrated ${stats.importedRooms} galleries, ${stats.importedArtworks} artworks, and ${stats.importedGuestbook} ledger entries.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to migrate from old database.'
      );
    } finally {
      setMigratingLegacyDb(false);
    }
  };

  const handleTriggerLocalBackupRestore = async () => {
    if (!onRestoreLocalBackup) return;
    setFormError(null);
    setMigratingLegacyDb(true);
    try {
      const stats = await onRestoreLocalBackup();
      showNotice(
        `Restored ${stats.importedRooms} galleries and ${stats.importedArtworks} artworks from browser backup.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to restore browser backup.'
      );
    } finally {
      setMigratingLegacyDb(false);
    }
  };

  const roomArtworks = artworks.filter((a) => a.roomId === activeRoom.id);

  const moveRoomIndex = (roomIndex: number, delta: number) => {
    const targetRoomIndex = roomIndex + delta;
    if (targetRoomIndex < 0 || targetRoomIndex >= roomArtworks.length) return;
    const roomSlotIndices: number[] = [];
    artworks.forEach((art, globalIdx) => {
      if (art.roomId === activeRoom.id) roomSlotIndices.push(globalIdx);
    });
    const slotA = roomSlotIndices[roomIndex];
    const slotB = roomSlotIndices[targetRoomIndex];
    if (slotA === undefined || slotB === undefined) return;
    const copy = [...artworks];
    const temp = copy[slotA];
    copy[slotA] = copy[slotB];
    copy[slotB] = temp;
    onReorderArtworks(copy);
  };

  const previewFrame = getFrameContainerStyle(frameStyle);
  const previewMat = getMatPaddingClass(matStyle);

  const inputStyle: React.CSSProperties = {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    color: palette.text,
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="curator-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40"
            style={{ backgroundColor: palette.backdrop }}
          />

          <motion.aside
            key="curator-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Curatorial Registrar"
            className="fixed top-0 right-0 bottom-0 h-[100dvh] z-50 w-full max-w-[560px] border-l shadow-2xl flex flex-col"
            style={{
              backgroundColor: palette.surfaceDeep,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <div
              className="px-4 sm:px-6 py-4 sm:py-5 border-b flex items-center justify-between gap-4 shrink-0"
              style={{ borderColor: palette.borderSubtle }}
            >
              <div>
                <p
                  className="text-[10px] uppercase tracking-[0.26em]"
                  style={{ color: palette.secondaryAccent }}
                >
                  Curatorial Registrar · {activeRoom.roomTitle}
                </p>
                <h2
                  className="font-serif text-2xl mt-0.5 tracking-tight"
                  style={{ color: palette.text }}
                >
                  Gallery &amp; Accession Registry
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Curatorial Registrar"
                className="p-2 border transition-opacity hover:opacity-80"
                style={{
                  borderColor: palette.border,
                  color: palette.mutedText,
                  backgroundColor: palette.surface,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className="px-4 sm:px-6 pt-3 border-b flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar shrink-0"
              style={{ borderColor: palette.borderSubtle }}
            >
              {(
                [
                  { id: 'compose', label: editingArtwork ? 'Edit Accession' : 'Accession' },
                  { id: 'arrange', label: 'Sequence' },
                  { id: 'decor', label: 'Architecture' },
                  { id: 'analytics', label: 'Analytics' },
                  { id: 'exhibition', label: 'Archive' },
                ] as { id: CuratorTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="pb-3 text-[11px] uppercase tracking-[0.18em] border-b transition-colors whitespace-nowrap shrink-0"
                  style={{
                    color: activeTab === tab.id ? palette.text : palette.mutedText,
                    borderColor: activeTab === tab.id ? palette.secondaryAccent : 'transparent',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {statusNotice && (
              <div
                className="mx-6 mt-4 px-4 py-2.5 border text-xs flex items-center gap-2"
                style={{
                  backgroundColor: palette.hoverBg,
                  borderColor: palette.accent,
                  color: palette.secondaryAccent,
                }}
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{statusNotice}</span>
              </div>
            )}

            {formError && (
              <div
                className="mx-6 mt-4 px-4 py-2.5 border text-xs"
                style={{
                  backgroundColor: palette.isLight ? '#FEF2F2' : 'rgba(69,10,10,0.6)',
                  borderColor: palette.isLight ? '#FCA5A5' : 'rgba(239,68,68,0.6)',
                  color: palette.isLight ? '#991B1B' : '#EDF2FC',
                }}
              >
                {formError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto museum-scroll p-4 sm:p-6">
              {activeTab === 'compose' && editableRooms.length === 0 && (
                <div
                  className="p-6 border space-y-4"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  }}
                >
                  <div
                    className="flex items-center gap-2 text-xs uppercase tracking-[0.16em]"
                    style={{ color: palette.secondaryAccent }}
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Personal Gallery Required</span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: palette.mutedText }}>
                    {isExclusiveSanctumRoom(activeRoom)
                      ? 'Gallery I — Rose Sanctum is exclusively curated by sinvesintra. Inaugurate your own named gallery chamber to exhibit and manage your works.'
                      : 'Inaugurate your personal 360° gallery room before installing works.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onRequestAuth(currentUser ? 'register-room' : 'auth')}
                    className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.15em]"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                  >
                    {currentUser ? 'Inaugurate My Gallery' : 'Sign In & Register'}
                  </button>
                </div>
              )}

              {activeTab === 'compose' && editableRooms.length > 0 && (
                <form onSubmit={handleSubmitArtwork} className="space-y-6">
                  {editingArtwork && (
                    <div
                      className="flex items-center justify-between gap-3 pb-3 border-b"
                      style={{ borderColor: palette.border }}
                    >
                      <span className="text-xs" style={{ color: palette.mutedText }}>
                        Editing <strong style={{ color: palette.text }}>{editingArtwork.title}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={resetComposeForm}
                        className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.12em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>New Accession</span>
                      </button>
                    </div>
                  )}

                  {/* Artifact Type Selector */}
                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                      style={{ color: palette.mutedText }}
                    >
                      Artifact Medium Type
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ARTIFACT_KINDS.map((item) => {
                        const Icon = item.icon;
                        const selected = kind === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setKind(item.id)}
                            className="px-2.5 py-2.5 border text-left flex flex-col gap-1.5 transition-colors"
                            style={{
                              backgroundColor: selected
                                ? palette.hoverBg
                                : palette.surface,
                              borderColor: selected ? palette.accent : palette.border,
                              color: selected ? palette.text : palette.mutedText,
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span className="text-[11px] font-medium">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Target Room */}
                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                      style={{ color: palette.mutedText }}
                    >
                      Assigned Exhibition Wing (Your Galleries)
                    </label>
                    <select
                      value={roomId}
                      onChange={(e) => setRoomId(e.target.value)}
                      className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                      style={inputStyle}
                    >
                      {editableRooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.roomTitle} — {r.artistName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Media Upload / Generator Input by Kind */}
                  {kind === 'collage' && (
                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                        style={{ color: palette.mutedText }}
                      >
                        Collage Image (PNG, JPG, WEBP)
                      </label>
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={() => setIsDraggingFile(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                          void handleImageFile(e.dataTransfer.files?.[0]);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className="cursor-pointer p-5 border border-dashed transition-colors flex flex-col items-center justify-center text-center"
                        style={{
                          backgroundColor: isDraggingFile
                            ? palette.hoverBg
                            : palette.surface,
                          borderColor: isDraggingFile ? palette.secondaryAccent : palette.border,
                        }}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void handleImageFile(e.target.files?.[0])}
                        />
                        {imageUrl ? (
                          <div className="flex flex-col items-center gap-3 w-full">
                            <div
                              className={`max-w-[180px] ${previewFrame.outerClass}`}
                              style={previewFrame.outerStyle}
                            >
                              <div className={`${previewFrame.innerRabbetClass} ${previewMat}`}>
                                <img
                                  src={imageUrl}
                                  alt="Preview"
                                  className="max-h-36 w-auto mx-auto object-contain"
                                />
                              </div>
                            </div>
                            <span
                              className="text-[11px] uppercase tracking-[0.14em]"
                              style={{ color: palette.mutedText }}
                            >
                              Click or drop to replace image
                            </span>
                          </div>
                        ) : (
                          <>
                            <Upload
                              className="w-5 h-5 mb-2"
                              style={{ color: palette.secondaryAccent }}
                              aria-hidden="true"
                            />
                            <p className="text-xs" style={{ color: palette.text, opacity: 0.9 }}>
                              Drop a digital collage here or click to browse
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {kind === 'video' && (
                    <div className="space-y-4">
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                          style={{ color: palette.mutedText }}
                        >
                          Upload Video Loop (MP4, WEBM, MOV) or Choose Generative Loop
                        </label>
                        <div
                          onClick={() => mediaInputRef.current?.click()}
                          className="cursor-pointer p-4 border border-dashed flex items-center justify-between gap-4"
                          style={{
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          }}
                        >
                          <input
                            ref={mediaInputRef}
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) => void handleMediaFile(e.target.files?.[0])}
                          />
                          <div className="flex items-center gap-3">
                            <Film
                              className="w-5 h-5 shrink-0"
                              style={{ color: palette.secondaryAccent }}
                            />
                            <div>
                              <p className="text-xs" style={{ color: palette.text }}>
                                {videoUrl
                                  ? 'Custom video file uploaded'
                                  : 'Click to upload MP4 / WEBM video'}
                              </p>
                              <p className="text-[11px]" style={{ color: palette.mutedText }}>
                                Or select a built-in real-time generative loop below
                              </p>
                            </div>
                          </div>
                          {videoUrl && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setVideoUrl('');
                              }}
                              className="text-[11px] uppercase tracking-wider hover:opacity-80"
                              style={{ color: palette.mutedText }}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {!videoUrl && (
                        <div>
                          <label
                            className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                            style={{ color: palette.mutedText }}
                          >
                            Generative Video Visuals
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {VIDEO_PRESETS.map((vp) => (
                              <button
                                key={vp.id}
                                type="button"
                                onClick={() => setVideoPreset(vp.id)}
                                className="px-3 py-2 text-left text-xs border transition-colors"
                                style={{
                                  backgroundColor:
                                    videoPreset === vp.id
                                      ? palette.hoverBg
                                      : palette.surface,
                                  borderColor:
                                    videoPreset === vp.id ? palette.accent : palette.border,
                                  color: videoPreset === vp.id ? palette.text : palette.mutedText,
                                }}
                              >
                                {vp.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(kind === 'sculpture-3d' || kind === 'installation') && (
                    <div className="space-y-4">
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                          style={{ color: palette.mutedText }}
                        >
                          Upload 3D Model (.GLB / .GLTF) or Choose 3D Sculpture Form
                        </label>
                        <div
                          onClick={() => mediaInputRef.current?.click()}
                          className="cursor-pointer p-4 border border-dashed flex items-center justify-between gap-4"
                          style={{
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          }}
                        >
                          <input
                            ref={mediaInputRef}
                            type="file"
                            accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                            className="hidden"
                            onChange={(e) => void handleMediaFile(e.target.files?.[0])}
                          />
                          <div className="flex items-center gap-3">
                            <Box
                              className="w-5 h-5 shrink-0"
                              style={{ color: palette.secondaryAccent }}
                            />
                            <div>
                              <p className="text-xs" style={{ color: palette.text }}>
                                {modelUrl
                                  ? 'Custom .GLB / .GLTF 3D model attached'
                                  : 'Click to upload a .GLB or .GLTF 3D sculpture'}
                              </p>
                              <p className="text-[11px]" style={{ color: palette.mutedText }}>
                                Or pick one of the kinetic 3D sculptures below
                              </p>
                            </div>
                          </div>
                          {modelUrl && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setModelUrl('');
                              }}
                              className="text-[11px] uppercase tracking-wider hover:opacity-80"
                              style={{ color: palette.mutedText }}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {!modelUrl && (
                        <div>
                          <label
                            className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                            style={{ color: palette.mutedText }}
                          >
                            Kinetic 3D Sculpture Form
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {SCULPTURE_PRESETS.map((sp) => (
                              <button
                                key={sp.id}
                                type="button"
                                onClick={() => setSculpturePreset(sp.id)}
                                className="px-3 py-2 text-left text-xs border transition-colors"
                                style={{
                                  backgroundColor:
                                    sculpturePreset === sp.id
                                      ? palette.hoverBg
                                      : palette.surface,
                                  borderColor:
                                    sculpturePreset === sp.id
                                      ? palette.accent
                                      : palette.border,
                                  color:
                                    sculpturePreset === sp.id
                                      ? palette.text
                                      : palette.mutedText,
                                }}
                              >
                                {sp.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-4 pt-1">
                        <label
                          className="flex items-center gap-2.5 text-xs cursor-pointer"
                          style={{ color: palette.text }}
                        >
                          <input
                            type="checkbox"
                            checked={hasVitrine}
                            onChange={(e) => setHasVitrine(e.target.checked)}
                            className="accent-current"
                          />
                          <span>Enclose inside glass museum vitrine</span>
                        </label>

                        <label
                          className="flex items-center gap-2 text-xs"
                          style={{ color: palette.mutedText }}
                        >
                          <span>Core Glow</span>
                          <input
                            type="color"
                            value={artifactAccentColor || activeRoom.aesthetic.accentColor}
                            onChange={(e) => setArtifactAccentColor(e.target.value)}
                            className="w-7 h-7 bg-transparent border cursor-pointer"
                            style={{ borderColor: palette.border }}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {kind === 'book' && (
                    <div
                      className="space-y-4 p-4 border"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p
                            className="text-[11px] uppercase tracking-[0.16em]"
                            style={{ color: palette.secondaryAccent }}
                          >
                            Interactive Lectern Codex
                          </p>
                          <p className="text-[11px]" style={{ color: palette.mutedText }}>
                            Visitors click this open volume to flip pages. You can add or edit chapters here or while reading.
                          </p>
                        </div>
                        <label
                          className="flex items-center gap-2 text-xs shrink-0"
                          style={{ color: palette.mutedText }}
                        >
                          <span>Binding</span>
                          <input
                            type="color"
                            value={bookCoverColor}
                            onChange={(e) => setBookCoverColor(e.target.value)}
                            className="w-7 h-7 bg-transparent border cursor-pointer"
                            style={{ borderColor: palette.border }}
                          />
                        </label>
                      </div>

                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                          style={{ color: palette.mutedText }}
                        >
                          Book Subtitle / Edition Note
                        </label>
                        <input
                          type="text"
                          value={bookSubtitle}
                          onChange={(e) => setBookSubtitle(e.target.value)}
                          placeholder="e.g. Collected Notes & Marginalia"
                          className="w-full px-3 py-2 border text-base sm:text-xs focus:outline-none"
                          style={inputStyle}
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[11px] uppercase tracking-[0.14em]"
                            style={{ color: palette.mutedText }}
                          >
                            Chapters &amp; Folios ({bookChapters.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBookChapters((prev) => [
                                ...prev,
                                {
                                  id: `ch-${Date.now()}-${prev.length + 1}`,
                                  title: `Chapter ${prev.length + 1}`,
                                  epigraph: '',
                                  body: '',
                                },
                              ])
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border text-[11px] uppercase tracking-[0.12em]"
                            style={{
                              borderColor: palette.accent,
                              color: palette.secondaryAccent,
                              backgroundColor: palette.hoverBg,
                            }}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Chapter</span>
                          </button>
                        </div>

                        <div className="space-y-3 max-h-[320px] overflow-y-auto museum-scroll pr-1">
                          {bookChapters.map((ch, idx) => (
                            <div
                              key={ch.id}
                              className="p-3 border space-y-2"
                              style={{
                                backgroundColor: palette.bg,
                                borderColor: palette.borderSubtle,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="text-[10px] font-mono uppercase tracking-[0.16em]"
                                  style={{ color: palette.secondaryAccent }}
                                >
                                  Chapter {idx + 1}
                                </span>
                                {bookChapters.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBookChapters((prev) =>
                                        prev.filter((_, i) => i !== idx)
                                      )
                                    }
                                    className="text-[10px] uppercase tracking-wider hover:text-red-400"
                                    style={{ color: palette.mutedText }}
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <input
                                type="text"
                                value={ch.title}
                                onChange={(e) =>
                                  setBookChapters((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, title: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="Chapter heading"
                                className="w-full px-2.5 py-1.5 border text-base sm:text-xs focus:outline-none"
                                style={inputStyle}
                              />
                              <input
                                type="text"
                                value={ch.epigraph ?? ''}
                                onChange={(e) =>
                                  setBookChapters((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, epigraph: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="Optional epigraph or quote"
                                className="w-full px-2.5 py-1.5 border text-base sm:text-xs italic focus:outline-none"
                                style={inputStyle}
                              />
                              <textarea
                                rows={3}
                                value={ch.body}
                                onChange={(e) =>
                                  setBookChapters((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, body: e.target.value } : c
                                    )
                                  )
                                }
                                placeholder="Write chapter text (separate paragraphs with a blank line)..."
                                className="w-full px-2.5 py-1.5 border text-base sm:text-xs focus:outline-none resize-y"
                                style={inputStyle}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Framing & Spotlight for Wall Pieces / Spotlight for Pedestal */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {kind === 'collage' && (
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                          style={{ color: palette.mutedText }}
                        >
                          Frame Finish
                        </label>
                        <div className="grid grid-cols-1 gap-1.5">
                          {FRAME_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setFrameStyle(opt.id)}
                              className="px-3 py-2 text-left text-xs border transition-colors"
                              style={{
                                backgroundColor:
                                  frameStyle === opt.id
                                    ? palette.hoverBg
                                    : palette.surface,
                                borderColor:
                                  frameStyle === opt.id ? palette.accent : palette.border,
                                color:
                                  frameStyle === opt.id ? palette.text : palette.mutedText,
                              }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className={kind === 'collage' ? 'space-y-4' : 'sm:col-span-2 space-y-4'}>
                      {kind === 'collage' && (
                        <div>
                          <label
                            className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                            style={{ color: palette.mutedText }}
                          >
                            Museum Mat Board
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
                            {MAT_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setMatStyle(opt.id)}
                                className="px-3 py-2 text-left text-xs border transition-colors"
                                style={{
                                  backgroundColor:
                                    matStyle === opt.id
                                      ? palette.hoverBg
                                      : palette.surface,
                                  borderColor:
                                    matStyle === opt.id ? palette.accent : palette.border,
                                  color:
                                    matStyle === opt.id ? palette.text : palette.mutedText,
                                }}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <div
                          className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] mb-1.5"
                          style={{ color: palette.mutedText }}
                        >
                          <span>Spotlight Intensity</span>
                          <span
                            className="font-mono tabular-nums"
                            style={{ color: palette.secondaryAccent }}
                          >
                            {Math.round(spotlightIntensity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.4"
                          max="1.5"
                          step="0.05"
                          value={spotlightIntensity}
                          onChange={(e) => setSpotlightIntensity(parseFloat(e.target.value))}
                          className="w-full"
                          style={{ accentColor: palette.accent }}
                        />
                      </div>

                      {(kind === 'collage' || kind === 'video') && (
                        <div>
                          <div
                            className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] mb-1.5"
                            style={{ color: palette.mutedText }}
                          >
                            <span>Wall Display Size</span>
                            <span
                              className="font-mono tabular-nums"
                              style={{ color: palette.secondaryAccent }}
                            >
                              {Math.round(displayScale * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0.5"
                            max="1.8"
                            step="0.05"
                            value={displayScale}
                            onChange={(e) => setDisplayScale(parseFloat(e.target.value))}
                            className="w-full"
                            style={{ accentColor: palette.accent }}
                          />
                          <div className="mt-1.5 grid grid-cols-4 gap-1">
                            {[0.7, 1, 1.35, 1.65].map((presetVal) => {
                              const isSel = Math.abs(displayScale - presetVal) < 0.03;
                              return (
                                <button
                                  key={presetVal}
                                  type="button"
                                  onClick={() => setDisplayScale(presetVal)}
                                  className="py-1 border text-[10px] font-mono tabular-nums transition-colors"
                                  style={{
                                    backgroundColor: isSel
                                      ? palette.hoverBg
                                      : palette.surface,
                                    borderColor: isSel ? palette.accent : palette.border,
                                    color: isSel ? palette.text : palette.mutedText,
                                  }}
                                >
                                  {Math.round(presetVal * 100)}%
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Artifact Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Kinetic Meridian Totem"
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Artist Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={artist}
                        onChange={(e) => setArtist(e.target.value)}
                        placeholder="Artist or studio name"
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    {(kind === 'collage' || kind === 'video') && (
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                          style={{ color: palette.mutedText }}
                        >
                          Wall Placement
                        </label>
                        <select
                          value={wing}
                          onChange={(e) => setWing(e.target.value as WingId)}
                          className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                          style={inputStyle}
                        >
                          {GALLERY_WINGS.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.wall} Wall · {w.name}
                            </option>
                          ))}
                          {PARTITION_WINGS.map((pw) => {
                            const targetRm = rooms.find((r) => r.id === roomId);
                            const partitionsEnabled =
                              (targetRm?.aesthetic.partitionLayout ?? 'none') !== 'none';
                            return (
                              <option key={pw.id} value={pw.id}>
                                {pw.name} ({pw.wall})
                                {partitionsEnabled ? '' : ' — enable in Architecture'}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Year Created
                      </label>
                      <input
                        type="text"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Dimensions / Format
                      </label>
                      <input
                        type="text"
                        value={dimensions}
                        onChange={(e) => setDimensions(e.target.value)}
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Medium &amp; Materials
                      </label>
                      <input
                        type="text"
                        value={medium}
                        onChange={(e) => setMedium(e.target.value)}
                        placeholder="Materials, codecs, or sculptural components"
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Curatorial &amp; Archival Note
                      </label>
                      <textarea
                        rows={3}
                        value={artistNote}
                        onChange={(e) => setArtistNote(e.target.value)}
                        placeholder="Provenance, fabrication process, or curatorial context..."
                        className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none resize-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="submit"
                      className="px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: palette.accent,
                        color: palette.accentText,
                      }}
                    >
                      {editingArtwork ? 'Update Catalogue Record' : 'Install in Exhibition Hall'}
                    </button>

                    {editingArtwork && (
                      <div>
                        {confirmDeleteId === editingArtwork.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteArtwork(editingArtwork.id);
                                resetComposeForm();
                                showNotice('Artifact removed from room.');
                              }}
                              className="px-3 py-2 bg-red-700 text-white text-xs uppercase tracking-[0.12em]"
                            >
                              Confirm Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-2 text-xs hover:opacity-80"
                              style={{ color: palette.mutedText }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(editingArtwork.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs uppercase tracking-[0.12em] hover:text-red-500 transition-colors"
                            style={{ color: palette.mutedText }}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </form>
              )}

              {activeTab === 'arrange' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-relaxed" style={{ color: palette.mutedText }}>
                        Gallery Sequence ·{' '}
                        <strong style={{ color: palette.text }}>{activeRoom.roomTitle}</strong> (
                        {roomArtworks.length})
                      </p>
                      {rooms.length > 1 && (
                        <select
                          aria-label="Switch gallery sequence"
                          value={activeRoom.id}
                          onChange={(e) => onSelectRoom(e.target.value)}
                          className="mt-2 w-full px-3 py-1.5 border text-base sm:text-xs focus:outline-none"
                          style={inputStyle}
                        >
                          {rooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.roomTitle} — {r.artistName}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {canEditActiveRoom && (
                      <button
                        type="button"
                        onClick={() => {
                          resetComposeForm();
                          setActiveTab('compose');
                        }}
                        className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.12em] shrink-0"
                        style={{ color: palette.secondaryAccent }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Accession</span>
                      </button>
                    )}
                  </div>

                  {roomArtworks.length === 0 ? (
                    <div
                      className="p-6 border text-center space-y-2"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.borderSubtle,
                      }}
                    >
                      <p className="font-serif text-base" style={{ color: palette.text }}>
                        No Works in {activeRoom.roomTitle}
                      </p>
                      <p className="text-xs" style={{ color: palette.mutedText }}>
                        {canEditActiveRoom
                          ? 'Use Accession to install collages, films, 3D sculptures, or books in this gallery.'
                          : 'This gallery chamber currently has no catalogued installations.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {roomArtworks.map((art, roomIdx) => {
                        return (
                          <div
                            key={art.id}
                            className="p-3.5 border flex items-center gap-3.5"
                            style={{
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                            }}
                          >
                            <img
                              src={art.imageUrl}
                              alt={art.title}
                              className="w-12 h-14 object-cover bg-black/10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <h3
                                className="font-serif text-base truncate"
                                style={{ color: palette.text }}
                              >
                                {art.title}
                              </h3>
                              <p className="text-[11px] truncate" style={{ color: palette.mutedText }}>
                                {art.artist} · {art.kind.toUpperCase()} · #{roomIdx + 1}
                              </p>
                            </div>
                            {canEditActiveRoom ? (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={roomIdx === 0}
                                  onClick={() => moveRoomIndex(roomIdx, -1)}
                                  aria-label={`Move ${art.title} earlier`}
                                  className="p-1.5 disabled:opacity-25 hover:opacity-80"
                                  style={{ color: palette.mutedText }}
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={roomIdx === roomArtworks.length - 1}
                                  onClick={() => moveRoomIndex(roomIdx, 1)}
                                  aria-label={`Move ${art.title} later`}
                                  className="p-1.5 disabled:opacity-25 hover:opacity-80"
                                  style={{ color: palette.mutedText }}
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSetEditingArtwork(art)}
                                  aria-label={`Edit ${art.title}`}
                                  className="p-1.5 hover:opacity-80"
                                  style={{ color: palette.secondaryAccent }}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span
                                className="p-1.5 opacity-60 shrink-0"
                                style={{ color: palette.mutedText }}
                                title="Curated by room owner"
                              >
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'decor' && (
                <form onSubmit={handleSaveRoomDecor} className="space-y-6">
                  {!creatingRoom && !canEditActiveRoom && (
                    <div
                      className="p-4 border space-y-3"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      }}
                    >
                      <div
                        className="flex items-center gap-2 text-xs uppercase tracking-[0.14em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isExclusiveSanctumRoom(activeRoom)
                            ? 'Exclusive · sinvesintra only'
                            : `Curated by ${activeRoom.artistName}`}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: palette.mutedText }}>
                        {isExclusiveSanctumRoom(activeRoom)
                          ? 'Gallery I — Rose Sanctum can only be edited by sinvesintra. Select one of your galleries or inaugurate a new wing below.'
                          : 'You can inspect this room freely, or switch to your own gallery to customize architecture and naming.'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {editableRooms.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onSelectRoom(r.id)}
                            className="px-3 py-1.5 border text-[11px] uppercase tracking-[0.12em]"
                            style={{ borderColor: palette.accent, color: palette.text }}
                          >
                            Edit {r.roomTitle}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setCreatingRoom(true);
                            setRoomDraft({
                              ...activeRoom,
                              id: 'new',
                              artistName: artistAccount?.artistName ?? '',
                              roomTitle: '',
                              subtitle: 'Private Spatial Monograph',
                              curatorialStatement: '',
                              aesthetic: ROOM_AESTHETIC_PRESETS[1].aesthetic,
                            });
                          }}
                          className="px-3 py-1.5 text-[11px] uppercase tracking-[0.12em]"
                          style={{
                            backgroundColor: palette.accent,
                            color: palette.accentText,
                          }}
                        >
                          + Inaugurate Wing
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Switch or Create Room */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <label
                        className="block text-[10px] uppercase tracking-[0.18em] mb-1"
                        style={{ color: palette.mutedText }}
                      >
                        Gallery Wing Architecture
                      </label>
                      <select
                        value={creatingRoom ? '__new__' : activeRoom.id}
                        onChange={(e) => {
                          if (e.target.value === '__new__') {
                            setCreatingRoom(true);
                            setRoomDraft({
                              ...activeRoom,
                              id: 'new',
                              artistName: artistAccount?.artistName ?? '',
                              roomTitle: '',
                              subtitle: 'Private Spatial Monograph',
                              curatorialStatement: '',
                              aesthetic: isFounder
                                ? ROOM_AESTHETIC_PRESETS[0].aesthetic
                                : ROOM_AESTHETIC_PRESETS[1].aesthetic,
                            });
                          } else {
                            setCreatingRoom(false);
                            onSelectRoom(e.target.value);
                          }
                        }}
                        className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.roomTitle} ({r.artistName})
                            {canUserEditRoom(r, currentUser) ? ' · Yours' : ' · View Only'}
                          </option>
                        ))}
                        <option value="__new__">+ Inaugurate New Gallery Wing...</option>
                      </select>
                    </div>
                  </div>

                  {/* Identity */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                        style={{ color: palette.mutedText }}
                      >
                        Gallery Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={roomDraft.roomTitle}
                        onChange={(e) =>
                          setRoomDraft({ ...roomDraft, roomTitle: e.target.value })
                        }
                        placeholder="e.g. Gallery IV — Obsidian Study"
                        className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                        style={{ color: palette.mutedText }}
                      >
                        Principal Artist / Curator *
                      </label>
                      <input
                        type="text"
                        required
                        value={roomDraft.artistName}
                        onChange={(e) =>
                          setRoomDraft({ ...roomDraft, artistName: e.target.value })
                        }
                        placeholder="Artist or department"
                        className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                        style={{ color: palette.mutedText }}
                      >
                        Gallery Designation / Subtitle
                      </label>
                      <input
                        type="text"
                        value={roomDraft.subtitle}
                        onChange={(e) =>
                          setRoomDraft({ ...roomDraft, subtitle: e.target.value })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  {/* Quick Atmosphere Presets */}
                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                      style={{ color: palette.mutedText }}
                    >
                      Atmosphere Presets
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ROOM_AESTHETIC_PRESETS.filter(
                        (preset) => isFounder || preset.id !== 'ultramarine-sanctum'
                      ).map((preset) => {
                        const active = roomDraft.aesthetic.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              setRoomDraft((prev) => ({
                                ...prev,
                                aesthetic: preset.aesthetic,
                              }))
                            }
                            className="p-2.5 border text-left transition-colors"
                            style={{
                              backgroundColor: active
                                ? palette.hoverBg
                                : palette.surface,
                              borderColor: active
                                ? palette.accent
                                : palette.border,
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-full border shrink-0"
                                  style={{
                                    backgroundColor: preset.aesthetic.wallColor,
                                    borderColor: palette.border,
                                  }}
                                />
                                <span
                                  className="text-xs font-medium truncate"
                                  style={{ color: palette.text }}
                                >
                                  {preset.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border"
                                  style={{
                                    backgroundColor: preset.aesthetic.floorColor,
                                    borderColor: palette.borderSubtle,
                                  }}
                                  title="Floor"
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border"
                                  style={{
                                    backgroundColor:
                                      preset.aesthetic.ceilingColor || preset.aesthetic.wallColor,
                                    borderColor: palette.borderSubtle,
                                  }}
                                  title="Ceiling"
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border"
                                  style={{
                                    backgroundColor: preset.aesthetic.secondaryAccentColor,
                                    borderColor: palette.borderSubtle,
                                  }}
                                  title="Accent"
                                />
                              </div>
                            </div>
                            <p
                              className="mt-1 text-[10px] line-clamp-1"
                              style={{ color: palette.mutedText }}
                            >
                              {preset.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Palette Swatches */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <label
                      className="p-2.5 border text-center cursor-pointer"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <span
                        className="block text-[10px] uppercase tracking-wider mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Wall
                      </span>
                      <input
                        type="color"
                        value={roomDraft.aesthetic.wallColor}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            presetId: 'custom',
                            wallColor: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label
                      className="p-2.5 border text-center cursor-pointer"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <span
                        className="block text-[10px] uppercase tracking-wider mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Floor
                      </span>
                      <input
                        type="color"
                        value={roomDraft.aesthetic.floorColor}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            presetId: 'custom',
                            floorColor: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label
                      className="p-2.5 border text-center cursor-pointer"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <span
                        className="block text-[10px] uppercase tracking-wider mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Ceiling
                      </span>
                      <input
                        type="color"
                        value={
                          roomDraft.aesthetic.ceilingColor || roomDraft.aesthetic.wallColor
                        }
                        onChange={(e) =>
                          updateDraftAesthetic({
                            presetId: 'custom',
                            ceilingColor: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label
                      className="p-2.5 border text-center cursor-pointer"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <span
                        className="block text-[10px] uppercase tracking-wider mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Light
                      </span>
                      <input
                        type="color"
                        value={roomDraft.aesthetic.accentColor}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            presetId: 'custom',
                            accentColor: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label
                      className="p-2.5 border text-center cursor-pointer col-span-2 sm:col-span-1"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <span
                        className="block text-[10px] uppercase tracking-wider mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Trim
                      </span>
                      <input
                        type="color"
                        value={roomDraft.aesthetic.secondaryAccentColor}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            presetId: 'custom',
                            secondaryAccentColor: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Custom Uploaded Surface Background Images */}
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        className="block text-[11px] uppercase tracking-[0.16em]"
                        style={{ color: palette.mutedText }}
                      >
                        Surface Background Images
                      </label>
                      <span
                        className="text-[11px]"
                        style={{ color: palette.mutedText }}
                      >
                        Walls · Ceiling · Floor
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {(
                        [
                          {
                            key: 'wall' as const,
                            label: 'Walls',
                            imageUrl: roomDraft.aesthetic.wallImageUrl,
                            fit: (roomDraft.aesthetic.wallImageFit ?? 'cover') as SurfaceImageFit,
                            onClear: () =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                wallImageUrl: undefined,
                              }),
                            onFitChange: (fit: SurfaceImageFit) =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                wallImageFit: fit,
                              }),
                          },
                          {
                            key: 'ceiling' as const,
                            label: 'Ceiling',
                            imageUrl: roomDraft.aesthetic.ceilingImageUrl,
                            fit: (roomDraft.aesthetic.ceilingImageFit ?? 'cover') as SurfaceImageFit,
                            onClear: () =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                ceilingImageUrl: undefined,
                              }),
                            onFitChange: (fit: SurfaceImageFit) =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                ceilingImageFit: fit,
                              }),
                          },
                          {
                            key: 'floor' as const,
                            label: 'Floor',
                            imageUrl: roomDraft.aesthetic.floorImageUrl,
                            fit: (roomDraft.aesthetic.floorImageFit ?? 'cover') as SurfaceImageFit,
                            onClear: () =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                floorImageUrl: undefined,
                              }),
                            onFitChange: (fit: SurfaceImageFit) =>
                              updateDraftAesthetic({
                                presetId: 'custom',
                                floorImageFit: fit,
                              }),
                          },
                        ]
                      ).map((surf) => {
                        const isBusy = uploadingSurface === surf.key;
                        const canModify = creatingRoom || canEditActiveRoom;
                        return (
                          <div
                            key={surf.key}
                            className="p-3 border space-y-2.5 flex flex-col justify-between"
                            style={{
                              backgroundColor: palette.surface,
                              borderColor: surf.imageUrl
                                ? palette.accent
                                : palette.border,
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[11px] uppercase tracking-[0.14em] font-medium"
                                style={{ color: palette.text }}
                              >
                                {surf.label}
                              </span>
                              {surf.imageUrl && canModify && (
                                <button
                                  type="button"
                                  onClick={surf.onClear}
                                  className="inline-flex items-center gap-1 text-[11px] hover:text-red-500 transition-colors whitespace-nowrap shrink-0"
                                  style={{ color: palette.mutedText }}
                                  aria-label={`Remove ${surf.label} background image`}
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  <span>Clear</span>
                                </button>
                              )}
                            </div>

                            {surf.imageUrl ? (
                              <div className="space-y-2">
                                <img
                                  src={surf.imageUrl}
                                  alt={`${surf.label} background preview`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-24 object-cover border"
                                  style={{ borderColor: palette.borderSubtle }}
                                />
                                <div
                                  className="grid grid-cols-2 border"
                                  style={{ borderColor: palette.border }}
                                >
                                  {(['cover', 'tile'] as SurfaceImageFit[]).map((mode) => {
                                    const activeFit = surf.fit === mode;
                                    return (
                                      <button
                                        key={mode}
                                        type="button"
                                        disabled={!canModify}
                                        onClick={() => surf.onFitChange(mode)}
                                        className="py-1.5 text-[11px] uppercase tracking-[0.08em] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                                        style={{
                                          backgroundColor: activeFit
                                            ? palette.accent
                                            : 'transparent',
                                          color: activeFit
                                            ? palette.accentText
                                            : palette.mutedText,
                                        }}
                                      >
                                        {mode === 'cover' ? 'Full Fit' : 'Tiled'}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <div
                                className="h-24 border border-dashed flex flex-col items-center justify-center px-2 text-center"
                                style={{ borderColor: palette.borderSubtle }}
                              >
                                <ImageIcon
                                  className="w-4 h-4 mb-1 opacity-55"
                                  style={{ color: palette.mutedText }}
                                  aria-hidden="true"
                                />
                                <span
                                  className="text-[11px]"
                                  style={{ color: palette.mutedText }}
                                >
                                  Using color &amp; finish
                                </span>
                              </div>
                            )}

                            <label
                              className={`min-h-[40px] px-3 py-2 border flex items-center justify-center gap-1.5 text-xs uppercase tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 ${
                                canModify
                                  ? 'cursor-pointer hover:opacity-85'
                                  : 'opacity-45 cursor-not-allowed'
                              }`}
                              style={{
                                borderColor: palette.border,
                                color: palette.text,
                                backgroundColor: palette.surfaceDeep,
                              }}
                            >
                              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {isBusy
                                  ? 'Processing...'
                                  : surf.imageUrl
                                  ? 'Replace'
                                  : 'Upload Image'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                disabled={!canModify || isBusy}
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  void handleSurfaceImageSelected(surf.key, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Architecture & Materials */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Wall Finish &amp; Pattern
                      </label>
                      <select
                        value={roomDraft.aesthetic.wallPattern}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            wallPattern: e.target.value as WallPatternStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {WALL_PATTERNS.map((wp) => (
                          <option key={wp.id} value={wp.id}>
                            {wp.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Floor Material
                      </label>
                      <select
                        value={roomDraft.aesthetic.floorFinish}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            floorFinish: e.target.value as FloorFinishStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {FLOOR_FINISHES.map((ff) => (
                          <option key={ff.id} value={ff.id}>
                            {ff.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Ceiling Architecture
                      </label>
                      <select
                        value={roomDraft.aesthetic.ceilingPattern ?? 'plain-plaster'}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            ceilingPattern: e.target.value as CeilingPatternStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {CEILING_PATTERNS.map((cp) => (
                          <option key={cp.id} value={cp.id}>
                            {cp.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Chandeliers &amp; Lighting
                      </label>
                      <select
                        value={roomDraft.aesthetic.ceilingRig}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            ceilingRig: e.target.value as CeilingRigStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {CEILING_RIGS.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Gallery Seating
                      </label>
                      <select
                        value={roomDraft.aesthetic.seatingStyle}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            seatingStyle: e.target.value as SeatingStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {SEATING_STYLES.map((ss) => (
                          <option key={ss.id} value={ss.id}>
                            {ss.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                        style={{ color: palette.mutedText }}
                      >
                        Open-Floor Partition Walls
                      </label>
                      <select
                        value={roomDraft.aesthetic.partitionLayout ?? 'none'}
                        onChange={(e) =>
                          updateDraftAesthetic({
                            partitionLayout: e.target.value as PartitionLayoutStyle,
                          })
                        }
                        className="w-full px-3 py-2 border text-base sm:text-xs"
                        style={inputStyle}
                      >
                        {PARTITION_LAYOUTS.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[10px]" style={{ color: palette.mutedText }}>
                        Preserves wide walkable aisles around all pedestals and perimeter walls.
                      </p>
                    </div>
                  </div>

                  {/* Toggles & Fog */}
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap gap-5">
                      <label
                        className="flex items-center gap-2 text-xs cursor-pointer"
                        style={{ color: palette.text }}
                      >
                        <input
                          type="checkbox"
                          checked={roomDraft.aesthetic.showColumns}
                          onChange={(e) =>
                            updateDraftAesthetic({ showColumns: e.target.checked })
                          }
                        />
                        <span>Architectural Wall Pilasters</span>
                      </label>
                      <label
                        className="flex items-center gap-2 text-xs cursor-pointer"
                        style={{ color: palette.text }}
                      >
                        <input
                          type="checkbox"
                          checked={roomDraft.aesthetic.floatingMotes}
                          onChange={(e) =>
                            updateDraftAesthetic({ floatingMotes: e.target.checked })
                          }
                        />
                        <span>Floating Light Motes</span>
                      </label>
                    </div>

                    <div>
                      <div
                        className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] mb-1"
                        style={{ color: palette.mutedText }}
                      >
                        <span>Atmospheric Haze</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(roomDraft.aesthetic.fogDensity * 1000)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.002"
                        max="0.03"
                        step="0.002"
                        value={roomDraft.aesthetic.fogDensity}
                        onChange={(e) =>
                          updateDraftAesthetic({ fogDensity: parseFloat(e.target.value) })
                        }
                        className="w-full"
                        style={{ accentColor: palette.accent }}
                      />
                    </div>
                  </div>

                  {(creatingRoom || canEditActiveRoom) && (
                    <div className="flex items-center justify-between gap-3 pt-2">
                      <button
                        type="submit"
                        className="px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] transition-opacity hover:opacity-90"
                        style={{
                          backgroundColor: palette.accent,
                          color: palette.accentText,
                        }}
                      >
                        {creatingRoom ? 'Inaugurate Gallery' : 'Apply Architecture'}
                      </button>
                    </div>
                  )}

                  {!creatingRoom &&
                    canEditActiveRoom &&
                    !isExclusiveSanctumRoom(activeRoom) &&
                    onTransferRoomOwnership && (
                    <div
                      className="border-t pt-6 mt-6 space-y-4"
                      style={{ borderColor: palette.border }}
                    >
                      <h3
                        className="text-[11px] uppercase tracking-[0.18em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        Transfer Gallery Ownership
                      </h3>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: palette.mutedText }}
                      >
                        Transfer ownership of this gallery wing (and its associated artworks) to another artist by specifying their Firebase UID and handle.
                      </p>
                      <div className="space-y-3">
                        <div>
                          <label
                            className="block text-[10px] uppercase tracking-[0.14em] mb-1"
                            style={{ color: palette.mutedText }}
                          >
                            New Owner User UID
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. abc123XYZ..."
                            value={transferNewUid}
                            onChange={(e) => setTransferNewUid(e.target.value)}
                            className="w-full px-3 py-2 border text-xs"
                            style={inputStyle}
                          />
                        </div>
                        <div>
                          <label
                            className="block text-[10px] uppercase tracking-[0.14em] mb-1"
                            style={{ color: palette.mutedText }}
                          >
                            New Owner Artist Handle / Name
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Elena Rostova"
                            value={transferNewHandle}
                            onChange={(e) => setTransferNewHandle(e.target.value)}
                            className="w-full px-3 py-2 border text-xs"
                            style={inputStyle}
                          />
                        </div>
                        {!confirmTransfer ? (
                          <button
                            type="button"
                            disabled={
                              transferringOwnership ||
                              !transferNewUid.trim() ||
                              !transferNewHandle.trim()
                            }
                            onClick={() => {
                              setFormError(null);
                              setConfirmTransfer(true);
                            }}
                            className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
                            style={{
                              backgroundColor: palette.accent,
                              color: palette.accentText,
                            }}
                          >
                            Transfer Ownership
                          </button>
                        ) : (
                          <div
                            className="p-3.5 border space-y-3"
                            style={{
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                            }}
                          >
                            <p className="text-xs leading-relaxed" style={{ color: palette.text }}>
                              Transfer ownership of &ldquo;{activeRoom.roomTitle}&rdquo; and its artworks to &ldquo;{transferNewHandle.trim()}&rdquo;?
                            </p>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={transferringOwnership}
                                onClick={async () => {
                                  setFormError(null);
                                  setTransferringOwnership(true);
                                  try {
                                    await onTransferRoomOwnership(
                                      activeRoom.id,
                                      transferNewUid.trim(),
                                      transferNewHandle.trim()
                                    );
                                    showNotice('Gallery ownership successfully transferred.');
                                    setTransferNewUid('');
                                    setTransferNewHandle('');
                                    setConfirmTransfer(false);
                                  } catch (err: unknown) {
                                    setFormError(
                                      err instanceof Error
                                        ? `Transfer failed: ${err.message}`
                                        : 'Transfer failed.'
                                    );
                                    setConfirmTransfer(false);
                                  } finally {
                                    setTransferringOwnership(false);
                                  }
                                }}
                                className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
                                style={{
                                  backgroundColor: palette.accent,
                                  color: palette.accentText,
                                }}
                              >
                                {transferringOwnership ? 'Transferring...' : 'Confirm Transfer'}
                              </button>
                              <button
                                type="button"
                                disabled={transferringOwnership}
                                onClick={() => setConfirmTransfer(false)}
                                className="px-3 py-2 text-xs hover:opacity-80"
                                style={{ color: palette.mutedText }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {!creatingRoom &&
                    canEditActiveRoom &&
                    !isExclusiveSanctumRoom(activeRoom) && (
                      <div
                        className="border-t pt-6 mt-6 space-y-4"
                        style={{ borderColor: palette.border }}
                      >
                        <h3 className="text-[11px] uppercase tracking-[0.18em] text-red-400">
                          Delete Gallery Wing
                        </h3>
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: palette.mutedText }}
                        >
                          Permanently delete this gallery wing and all artworks contained within it from the shared database.
                        </p>
                        {confirmDeleteRoomId !== activeRoom.id ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRoomId(activeRoom.id)}
                            className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] bg-red-600 text-white hover:bg-red-700 transition-colors"
                          >
                            Delete This Gallery
                          </button>
                        ) : (
                          <div
                            className="p-4 border space-y-3"
                            style={{
                              backgroundColor: palette.surface,
                              borderColor: palette.border,
                            }}
                          >
                            <p className="text-xs" style={{ color: palette.text }}>
                              Permanently delete &ldquo;{activeRoom.roomTitle}&rdquo; for all visitors? This cannot be undone.
                            </p>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={deletingRoom}
                                onClick={async () => {
                                  setFormError(null);
                                  setDeletingRoom(true);
                                  try {
                                    await onDeleteRoom(activeRoom.id);
                                    setConfirmDeleteRoomId(null);
                                    showNotice('Gallery wing permanently deleted.');
                                  } catch (err) {
                                    setFormError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to delete gallery from database.'
                                    );
                                  } finally {
                                    setDeletingRoom(false);
                                  }
                                }}
                                className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
                              >
                                {deletingRoom ? 'Deleting...' : 'Confirm Permanent Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingRoom}
                                onClick={() => setConfirmDeleteRoomId(null)}
                                className="px-3 py-2 text-xs hover:opacity-80"
                                style={{ color: palette.mutedText }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                </form>
              )}

              {activeTab === 'analytics' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div
                      className="p-4 border"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <p
                        className="text-[10px] font-mono uppercase tracking-[0.18em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        Total Galleries
                      </p>
                      <p className="font-serif text-3xl mt-1" style={{ color: palette.text }}>
                        {rooms.length}
                      </p>
                      <p className="text-[11px] mt-1" style={{ color: palette.mutedText }}>
                        {rooms.filter((r) => canUserEditRoom(r, currentUser)).length} owned by you
                      </p>
                    </div>

                    <div
                      className="p-4 border"
                      style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                    >
                      <p
                        className="text-[10px] font-mono uppercase tracking-[0.18em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        Total Masterworks
                      </p>
                      <p className="font-serif text-3xl mt-1" style={{ color: palette.text }}>
                        {artworks.length}
                      </p>
                      <p className="text-[11px] mt-1" style={{ color: palette.mutedText }}>
                        Across all exhibition wings
                      </p>
                    </div>
                  </div>

                  <div
                    className="p-5 border space-y-4"
                    style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                  >
                    <h3
                      className="text-[11px] uppercase tracking-[0.18em]"
                      style={{ color: palette.secondaryAccent }}
                    >
                      Artifact Kind Breakdown
                    </h3>
                    <div className="space-y-2.5 text-xs">
                      {ARTIFACT_KINDS.map((kind) => {
                        const count = artworks.filter((a) => a.kind === kind.id).length;
                        const pct = artworks.length > 0 ? Math.round((count / artworks.length) * 100) : 0;
                        return (
                          <div key={kind.id} className="space-y-1">
                            <div className="flex justify-between" style={{ color: palette.text }}>
                              <span>{kind.label}</span>
                              <span className="font-mono">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1 w-full bg-black/10 overflow-hidden">
                              <div
                                className="h-full transition-all duration-500"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: palette.secondaryAccent,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="p-5 border space-y-3"
                    style={{ backgroundColor: palette.surface, borderColor: palette.border }}
                  >
                    <h3
                      className="text-[11px] uppercase tracking-[0.18em]"
                      style={{ color: palette.secondaryAccent }}
                    >
                      Curatorial Engagement
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: palette.mutedText }}>
                      All exhibition wings and archival ledger signatures are synchronized with the shared cloud database and cached locally for faster reopening.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'exhibition' && (
                <div className="space-y-8">
                  {isFounder ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onUpdateExhibition(exConfig);
                        showNotice('Exhibition details saved.');
                      }}
                      className="space-y-4"
                    >
                      <h3
                        className="text-[11px] uppercase tracking-[0.18em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        Exhibition Foyer Copy
                      </h3>
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                          style={{ color: palette.mutedText }}
                        >
                          Exhibition Title
                        </label>
                        <input
                          type="text"
                          value={exConfig.title}
                          onChange={(e) =>
                            setExConfig({ ...exConfig, title: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                          style={{ color: palette.mutedText }}
                        >
                          Subtitle
                        </label>
                        <input
                          type="text"
                          value={exConfig.subtitle}
                          onChange={(e) =>
                            setExConfig({ ...exConfig, subtitle: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label
                          className="block text-[11px] uppercase tracking-[0.14em] mb-1.5"
                          style={{ color: palette.mutedText }}
                        >
                          Curatorial Statement
                        </label>
                        <textarea
                          rows={4}
                          value={exConfig.curatorialStatement}
                          onChange={(e) =>
                            setExConfig({
                              ...exConfig,
                              curatorialStatement: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none resize-none"
                          style={inputStyle}
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em]"
                        style={{
                          backgroundColor: palette.accent,
                          color: palette.accentText,
                        }}
                      >
                        Update Foyer Copy
                      </button>
                    </form>
                  ) : (
                    <div
                      className="p-4 border text-xs"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.mutedText,
                      }}
                    >
                      Global foyer copy is curated by{' '}
                      <span style={{ color: palette.text }}>sinvesintra</span>. You may
                      freely export your gallery archive below.
                    </div>
                  )}

                  <div
                    className="border-t pt-6 space-y-4"
                    style={{ borderColor: palette.border }}
                  >
                    <h3
                      className="text-[11px] uppercase tracking-[0.18em]"
                      style={{ color: palette.secondaryAccent }}
                    >
                      Archival Bundle (.JSON)
                    </h3>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: palette.mutedText }}
                    >
                      Export the complete institutional archive—galleries, architectural
                      specifications, collages, time-based works, and 3D objects—as a
                      portable JSON record.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onExportBundle}
                        className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em]"
                        style={inputStyle}
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Export Archive</span>
                      </button>

                      <button
                        type="button"
                        disabled={migratingLegacyDb}
                        onClick={() => jsonInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em] disabled:opacity-50"
                        style={inputStyle}
                      >
                        <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{migratingLegacyDb ? 'Importing...' : 'Import JSON'}</span>
                      </button>
                      <input
                        ref={jsonInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => void handleImportJson(e)}
                      />
                    </div>
                  </div>

                  {isFounder && (onMigrateFromFirestore || (localBackupBundle && onRestoreLocalBackup)) && (
                    <div
                      className="border-t pt-6 space-y-4"
                      style={{ borderColor: palette.border }}
                    >
                      <h3
                        className="text-[11px] uppercase tracking-[0.18em]"
                        style={{ color: palette.secondaryAccent }}
                      >
                        Migrate Old Database
                      </h3>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: palette.mutedText }}
                      >
                        Pull published galleries, artworks, and visitor ledger entries from the previous Firestore database into PostgreSQL. If Firestore&apos;s daily free read quota is currently exhausted, it resets at midnight Pacific—or export a JSON archive from any browser with cached data and import it above.
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {onMigrateFromFirestore && (
                          <button
                            type="button"
                            disabled={migratingLegacyDb}
                            onClick={() => void handleTriggerFirestoreMigration()}
                            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] disabled:opacity-50"
                            style={{
                              backgroundColor: palette.accent,
                              color: palette.accentText,
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {migratingLegacyDb
                                ? 'Syncing Old Database...'
                                : 'Sync from Old Firestore DB'}
                            </span>
                          </button>
                        )}
                        {localBackupBundle && onRestoreLocalBackup && (
                          <button
                            type="button"
                            disabled={migratingLegacyDb}
                            onClick={() => void handleTriggerLocalBackupRestore()}
                            className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em] disabled:opacity-50"
                            style={inputStyle}
                          >
                            <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Push Cached Browser Backup ({localBackupBundle.rooms?.length ?? 0} rooms, {localBackupBundle.artworks.length} works)
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="border-t pt-6" style={{ borderColor: palette.border }}>
                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] hover:opacity-80"
                        style={{ color: palette.mutedText }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Clear Local Cache &amp; Sync</span>
                      </button>
                    ) : (
                      <div
                        className="p-4 border space-y-3"
                        style={{
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        }}
                      >
                        <p className="text-xs" style={{ color: palette.text }}>
                          Clear this browser&apos;s cached gallery data and reload directly from the live database?
                        </p>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              onResetDefault();
                              setConfirmReset(false);
                              showNotice('Local cache cleared — syncing from database.');
                            }}
                            className="px-3.5 py-1.5 text-xs font-medium uppercase tracking-[0.12em]"
                            style={{
                              backgroundColor: palette.accent,
                              color: palette.accentText,
                            }}
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="px-3 py-1.5 text-xs hover:opacity-80"
                            style={{ color: palette.mutedText }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
