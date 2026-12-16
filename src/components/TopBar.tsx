import React, { useState, useRef, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  Volume2,
  VolumeX,
  SlidersHorizontal,
  ChevronDown,
  BookOpen,
  DoorOpen,
  UserCheck,
  KeyRound,
  Lock,
  Plus,
  LogOut,
  Check,
  Sun,
  Moon,
  Menu,
  X,
  Compass,
} from 'lucide-react';
import { ArtistAccount, ArtistRoom, Artwork } from '../types/museum';
import { deriveRoomThemePalette } from '../utils/theme';
import { SoundscapeId, SOUNDSCAPE_PRESETS } from '../utils/soundscape';
import {
  canUserEditRoom,
  isExclusiveSanctumRoom,
} from '../firebase/museumService';

interface TopBarProps {
  exhibitionTitle: string;
  activeRoom: ArtistRoom;
  rooms: ArtistRoom[];
  artworks: Artwork[];
  viewMode: 'entrance' | 'gallery';
  onGoToEntrance: () => void;
  onSelectRoom: (roomId: string) => void;
  artists: { name: string; count: number }[];
  selectedArtist: string | null;
  onSelectArtist: (artist: string | null) => void;
  onOpenGuestbook: () => void;
  guestbookCount: number;
  soundscapeActive: boolean;
  soundscapePreset: SoundscapeId;
  soundscapeVolume: number;
  onToggleSoundscape: () => void;
  onSelectSoundscapePreset: (preset: SoundscapeId) => void;
  onChangeSoundscapeVolume: (volume: number) => void;
  whiteGalleryMode: boolean;
  onToggleWhiteGallery: () => void;
  curatorMode: boolean;
  onToggleCuratorMode: () => void;
  currentUser: User | null;
  artistAccount: ArtistAccount | null;
  tourActive: boolean;
  onToggleGuidedTour: () => void;
  onOpenAuthModal: (mode: 'auth' | 'register-room') => void;
  onSignOut: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  exhibitionTitle,
  activeRoom,
  rooms,
  artworks,
  viewMode,
  onGoToEntrance,
  onSelectRoom,
  artists,
  selectedArtist,
  onSelectArtist,
  onOpenGuestbook,
  guestbookCount,
  soundscapeActive,
  soundscapePreset,
  soundscapeVolume,
  onToggleSoundscape,
  onSelectSoundscapePreset,
  onChangeSoundscapeVolume,
  whiteGalleryMode,
  onToggleWhiteGallery,
  curatorMode,
  onToggleCuratorMode,
  currentUser,
  artistAccount,
  tourActive,
  onToggleGuidedTour,
  onOpenAuthModal,
  onSignOut,
}) => {
  const [artistMenuOpen, setArtistMenuOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [acousticsMenuOpen, setAcousticsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const artistMenuRef = useRef<HTMLDivElement>(null);
  const roomMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const acousticsMenuRef = useRef<HTMLDivElement>(null);
  const mobileAcousticsMenuRef = useRef<HTMLDivElement>(null);

  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  const hoverBgClass = palette.isLight ? 'hover:bg-black/[0.045]' : 'hover:bg-white/5';

  const ownedRooms = useMemo(
    () => rooms.filter((r) => canUserEditRoom(r, currentUser)),
    [rooms, currentUser]
  );

  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (artistMenuRef.current && !artistMenuRef.current.contains(target)) {
        setArtistMenuOpen(false);
      }
      if (roomMenuRef.current && !roomMenuRef.current.contains(target)) {
        setRoomMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      const insideDesktopAcoustics =
        acousticsMenuRef.current && acousticsMenuRef.current.contains(target);
      const insideMobileAcoustics =
        mobileAcousticsMenuRef.current && mobileAcousticsMenuRef.current.contains(target);
      if (!insideDesktopAcoustics && !insideMobileAcoustics) {
        setAcousticsMenuOpen(false);
      }
    };
    if (artistMenuOpen || roomMenuOpen || accountMenuOpen || acousticsMenuOpen) {
      document.addEventListener('pointerdown', handleOutsideClick);
    }
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [artistMenuOpen, roomMenuOpen, accountMenuOpen, acousticsMenuOpen]);

  const artistLabel =
    artistAccount?.artistName || currentUser?.displayName || currentUser?.email || '';

  const activeSoundscape =
    SOUNDSCAPE_PRESETS.find((preset) => preset.id === soundscapePreset) ??
    SOUNDSCAPE_PRESETS[0];

  const renderAcousticsDropdown = (alignRight = false) => (
    <div
      role="menu"
      className={`absolute ${alignRight ? 'right-0' : 'left-0'} mt-2 w-[min(20rem,calc(100vw-1.5rem))] border shadow-2xl py-2 z-50`}
      style={{
        backgroundColor: palette.surfaceDeep,
        borderColor: palette.border,
      }}
    >
      <div
        className="px-4 py-2 border-b flex items-center justify-between gap-3"
        style={{ borderColor: palette.borderSubtle }}
      >
        <div>
          <p
            className="text-[10px] font-mono uppercase tracking-[0.2em]"
            style={{ color: palette.secondaryAccent }}
          >
            Gallery Acoustics
          </p>
          <p
            className="text-[11px] normal-case tracking-normal mt-0.5"
            style={{ color: palette.mutedText }}
          >
            {soundscapeActive ? activeSoundscape.name : 'Ambient acoustics muted'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSoundscape}
          aria-pressed={soundscapeActive}
          className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.14em] border transition-colors shrink-0"
          style={{
            backgroundColor: soundscapeActive ? palette.accent : 'transparent',
            borderColor: soundscapeActive ? palette.accent : palette.border,
            color: soundscapeActive ? palette.accentText : palette.text,
          }}
        >
          {soundscapeActive ? 'Mute' : 'Play'}
        </button>
      </div>

      <div className="py-1">
        {SOUNDSCAPE_PRESETS.map((preset) => {
          const isSelected = preset.id === soundscapePreset;
          return (
            <button
              key={preset.id}
              type="button"
              role="menuitemradio"
              aria-checked={isSelected}
              onClick={() => onSelectSoundscapePreset(preset.id)}
              className={`w-full px-4 py-2.5 text-left flex items-start justify-between gap-3 transition-colors ${hoverBgClass}`}
              style={{
                backgroundColor: isSelected ? palette.hoverBg : 'transparent',
              }}
            >
              <div className="min-w-0">
                <p
                  className="text-xs normal-case tracking-normal truncate font-medium"
                  style={{
                    color: isSelected ? palette.text : palette.text,
                  }}
                >
                  {preset.name}
                </p>
                <p
                  className="text-[11px] normal-case tracking-normal mt-0.5 leading-snug"
                  style={{ color: palette.mutedText }}
                >
                  {preset.subtitle}
                </p>
              </div>

              <span className="pt-0.5 shrink-0">
                {isSelected && (
                  <Check
                    className="w-3.5 h-3.5"
                    style={{ color: palette.secondaryAccent }}
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="px-4 pt-2.5 pb-1.5 border-t"
        style={{ borderColor: palette.borderSubtle }}
      >
        <div
          className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] mb-1.5"
          style={{ color: palette.mutedText }}
        >
          <span>Ambient Level</span>
          <span className="tabular-nums">{Math.round(soundscapeVolume * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={soundscapeVolume}
          onChange={(e) => onChangeSoundscapeVolume(Number(e.target.value))}
          aria-label="Gallery acoustics volume"
          className="w-full cursor-pointer h-1"
          style={{ accentColor: palette.accent }}
        />
      </div>
    </div>
  );

  return (
    <>
      <header
        className="fixed top-0 left-0 right-0 z-40 h-14 sm:h-16 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-5 border-b transition-colors duration-300 backdrop-blur-md"
        style={{
          backgroundColor: palette.isLight
            ? 'rgba(250, 249, 245, 0.92)'
            : `${palette.surfaceDeep}f2`,
          borderColor: palette.border,
        }}
      >
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onGoToEntrance();
          }}
          className="font-serif text-base sm:text-xl tracking-wide hover:opacity-75 transition-opacity whitespace-nowrap shrink-0 truncate max-w-[140px] sm:max-w-[260px] text-left focus-visible:outline-none"
          style={{ color: palette.text }}
          title={exhibitionTitle}
        >
          {exhibitionTitle}
        </button>

      {/* Zone 2: Navigation Links */}
      <nav
        aria-label="Exhibition navigation"
        className="hidden md:flex items-center gap-5 lg:gap-6 text-xs tracking-[0.14em] uppercase"
        style={{ color: palette.mutedText }}
      >
        {/* Artist Rooms Dropdown */}
        <div className="relative" ref={roomMenuRef}>
          <button
            type="button"
            onClick={() => {
              setRoomMenuOpen((prev) => !prev);
              setArtistMenuOpen(false);
              setAccountMenuOpen(false);
              setAcousticsMenuOpen(false);
            }}
            className="py-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none hover:opacity-90"
            style={{
              color:
                viewMode === 'gallery' && !selectedArtist
                  ? palette.text
                  : palette.mutedText,
              borderBottom:
                viewMode === 'gallery' && !selectedArtist
                  ? `1px solid ${palette.accent}`
                  : '1px solid transparent',
            }}
            aria-expanded={roomMenuOpen}
            aria-haspopup="menu"
          >
            <DoorOpen className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
            <span className="max-w-[160px] truncate">{activeRoom.roomTitle}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
          </button>

          {roomMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] border shadow-2xl py-2 z-50 max-h-[70vh] overflow-y-auto museum-scroll"
              style={{
                backgroundColor: palette.surfaceDeep,
                borderColor: palette.border,
              }}
            >
              <p
                className="px-4 py-1.5 text-[10px] font-mono uppercase tracking-[0.2em]"
                style={{ color: palette.secondaryAccent }}
              >
                Exhibition Galleries ({rooms.length})
              </p>
              {rooms.map((room) => {
                const count = artworks.filter((a) => a.roomId === room.id).length;
                const isSelected = room.id === activeRoom.id && !selectedArtist;
                const isOwned = canUserEditRoom(room, currentUser);
                const isExclusive = isExclusiveSanctumRoom(room);
                return (
                  <button
                    key={room.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectArtist(null);
                      onSelectRoom(room.id);
                      setRoomMenuOpen(false);
                    }}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between transition-colors ${hoverBgClass}`}
                    style={{
                      backgroundColor: isSelected ? palette.hoverBg : 'transparent',
                    }}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border"
                          style={{
                            backgroundColor: room.aesthetic.wallColor,
                            borderColor: palette.border,
                          }}
                        />
                        <span
                          className="text-xs normal-case tracking-normal truncate font-medium"
                          style={{ color: palette.text }}
                        >
                          {room.roomTitle}
                        </span>
                      </div>
                      <p
                        className="text-[11px] normal-case tracking-normal pl-4 truncate flex items-center gap-1.5 mt-0.5"
                        style={{ color: palette.mutedText }}
                      >
                        <span className="truncate">{room.artistName}</span>
                        {isOwned ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] font-mono uppercase tracking-wider shrink-0"
                            style={{ color: palette.secondaryAccent }}
                          >
                            · Yours
                          </span>
                        ) : isExclusive ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[9px] font-mono uppercase tracking-wider shrink-0"
                            style={{ color: palette.mutedText }}
                          >
                            <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>sinvesintra</span>
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <span
                      className="font-mono tabular-nums text-[11px] shrink-0"
                      style={{ color: palette.mutedText }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              <div
                className="mt-1 pt-1 border-t px-2"
                style={{ borderColor: palette.borderSubtle }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRoomMenuOpen(false);
                    onOpenAuthModal(currentUser ? 'register-room' : 'auth');
                  }}
                  className={`w-full px-3 py-2 text-left text-[11px] uppercase tracking-[0.14em] flex items-center gap-2 transition-colors ${hoverBgClass}`}
                  style={{ color: palette.secondaryAccent }}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {currentUser ? 'Inaugurate New Gallery' : 'Register Your Gallery'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Artist Filter Dropdown */}
        <div className="relative" ref={artistMenuRef}>
          <button
            type="button"
            onClick={() => {
              setArtistMenuOpen((prev) => !prev);
              setRoomMenuOpen(false);
              setAccountMenuOpen(false);
              setAcousticsMenuOpen(false);
            }}
            className="py-2 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none hover:opacity-90"
            style={{
              color: selectedArtist ? palette.text : palette.mutedText,
              borderBottom: selectedArtist
                ? `1px solid ${palette.accent}`
                : '1px solid transparent',
            }}
            aria-expanded={artistMenuOpen}
            aria-haspopup="menu"
          >
            <span>{selectedArtist ? selectedArtist : 'Artists'}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
          </button>

          {artistMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 mt-2 w-[min(15rem,calc(100vw-1.5rem))] border shadow-2xl py-2 z-50"
              style={{
                backgroundColor: palette.surfaceDeep,
                borderColor: palette.border,
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectArtist(null);
                  onSelectRoom(activeRoom.id);
                  setArtistMenuOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-xs tracking-wider uppercase flex items-center justify-between transition-colors ${hoverBgClass}`}
                style={{ color: palette.text }}
              >
                <span>Active Gallery</span>
                <span
                  className="font-mono tabular-nums"
                  style={{ color: palette.mutedText }}
                >
                  {artworks.filter((a) => a.roomId === activeRoom.id).length}
                </span>
              </button>
              <div
                className="my-1 border-t"
                style={{ borderColor: palette.borderSubtle }}
              />
              {artists.map((artist) => (
                <button
                  key={artist.name}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectArtist(artist.name);
                    setArtistMenuOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-xs normal-case tracking-normal flex items-center justify-between transition-colors ${hoverBgClass}`}
                  style={{
                    color:
                      selectedArtist === artist.name
                        ? palette.text
                        : palette.text,
                    fontWeight: selectedArtist === artist.name ? 600 : 400,
                    backgroundColor:
                      selectedArtist === artist.name ? palette.hoverBg : 'transparent',
                  }}
                >
                  <span className="truncate pr-3">{artist.name}</span>
                  <span
                    className="font-mono tabular-nums text-[11px]"
                    style={{ color: palette.mutedText }}
                  >
                    {artist.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenGuestbook}
          className="py-2 transition-opacity whitespace-nowrap shrink-0 hover:opacity-85"
          style={{ color: palette.mutedText }}
        >
          Visitor Ledger ({guestbookCount})
        </button>

        <div className="relative" ref={acousticsMenuRef}>
          <button
            type="button"
            onClick={() => {
              setAcousticsMenuOpen((prev) => !prev);
              setRoomMenuOpen(false);
              setArtistMenuOpen(false);
              setAccountMenuOpen(false);
            }}
            aria-expanded={acousticsMenuOpen}
            aria-haspopup="menu"
            className="py-2 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 hover:opacity-90"
            style={{
              color: soundscapeActive ? palette.text : palette.mutedText,
              borderBottom: soundscapeActive
                ? `1px solid ${palette.accent}`
                : '1px solid transparent',
            }}
            title={`Gallery Acoustics: ${activeSoundscape.name}`}
          >
            {soundscapeActive ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{soundscapeActive ? activeSoundscape.name : 'Acoustics'}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
          </button>

          {acousticsMenuOpen && renderAcousticsDropdown(false)}
        </div>
      </nav>

      {/* Zone 3: Theme Toggle, Artist Portal & Curatorial Registrar */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleWhiteGallery}
          aria-pressed={whiteGalleryMode}
          title={
            whiteGalleryMode
              ? 'Switch to dark Nocturne room aesthetic'
              : 'Switch to plain White Gallery light theme'
          }
          className={`inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-[11px] font-medium tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 border ${hoverBgClass}`}
          style={{
            backgroundColor: whiteGalleryMode ? palette.accent : palette.surface,
            borderColor: whiteGalleryMode ? palette.accent : palette.border,
            color: whiteGalleryMode ? palette.accentText : palette.text,
          }}
        >
          {whiteGalleryMode ? (
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span className="hidden lg:inline">
            {whiteGalleryMode ? 'Dark Room' : 'White Gallery'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleGuidedTour}
          aria-pressed={tourActive}
          title="Automated Cinematic Guided Tour"
          className={`inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-[11px] font-medium tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 border ${hoverBgClass}`}
          style={{
            backgroundColor: tourActive ? palette.accent : palette.surface,
            borderColor: tourActive ? palette.accent : palette.border,
            color: tourActive ? palette.accentText : palette.text,
          }}
        >
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">{tourActive ? 'Tour Active' : 'Guided Tour'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenGuestbook}
          aria-label="Open Visitor Ledger"
          className="md:hidden p-2 border transition-colors"
          style={{
            borderColor: palette.border,
            color: palette.mutedText,
            backgroundColor: palette.surface,
          }}
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="relative md:hidden" ref={mobileAcousticsMenuRef}>
          <button
            type="button"
            onClick={() => {
              setAcousticsMenuOpen((prev) => !prev);
              setRoomMenuOpen(false);
              setArtistMenuOpen(false);
              setAccountMenuOpen(false);
              setMobileMenuOpen(false);
            }}
            aria-expanded={acousticsMenuOpen}
            aria-haspopup="menu"
            aria-label="Gallery Acoustics Menu"
            className="p-2 border transition-colors"
            style={{
              borderColor: soundscapeActive ? palette.accent : palette.border,
              color: soundscapeActive ? palette.text : palette.mutedText,
              backgroundColor: palette.surface,
            }}
          >
            {soundscapeActive ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {acousticsMenuOpen && renderAcousticsDropdown(true)}
        </div>

        {/* Artist Account / Register Button */}
        {!currentUser ? (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAuthModal('auth');
            }}
            aria-label="Artist Register or Sign In"
            className={`inline-flex items-center gap-2 p-2 sm:px-3.5 sm:py-2 text-[11px] font-medium tracking-[0.14em] uppercase transition-colors whitespace-nowrap shrink-0 border ${hoverBgClass}`}
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Artist Register</span>
          </button>
        ) : (
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen((prev) => !prev);
                setRoomMenuOpen(false);
                setArtistMenuOpen(false);
                setAcousticsMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-[11px] font-medium tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 border ${hoverBgClass}`}
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[70px] sm:max-w-[110px] truncate">{artistLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-75" aria-hidden="true" />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-1.5rem))] border shadow-2xl py-2 z-50"
                style={{
                  backgroundColor: palette.surfaceDeep,
                  borderColor: palette.border,
                }}
              >
                <div
                  className="px-4 py-2 border-b"
                  style={{ borderColor: palette.borderSubtle }}
                >
                  <p
                    className="text-[10px] font-mono uppercase tracking-[0.18em]"
                    style={{ color: palette.mutedText }}
                  >
                    {artistAccount?.isFounder
                      ? 'Exclusive Curator · Rose Sanctum'
                      : 'Registered Artist Account'}
                  </p>
                  <p
                    className="text-xs truncate mt-0.5"
                    style={{ color: palette.text }}
                  >
                    {currentUser.email}
                  </p>
                </div>

                {ownedRooms.length > 0 && (
                  <div
                    className="py-1 border-b"
                    style={{ borderColor: palette.borderSubtle }}
                  >
                    <p
                      className="px-4 py-1 text-[10px] font-mono uppercase tracking-[0.18em]"
                      style={{ color: palette.mutedText }}
                    >
                      Your Galleries
                    </p>
                    {ownedRooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onSelectRoom(room.id);
                          setAccountMenuOpen(false);
                        }}
                        className={`w-full px-4 py-2 text-left text-xs flex items-center justify-between ${hoverBgClass}`}
                        style={{ color: palette.text }}
                      >
                        <span className="truncate">{room.roomTitle}</span>
                        <span
                          className="text-[10px] font-mono uppercase"
                          style={{ color: palette.secondaryAccent }}
                        >
                          Enter
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenAuthModal('register-room');
                  }}
                  className={`w-full px-4 py-2.5 text-left text-xs uppercase tracking-[0.12em] flex items-center gap-2 ${hoverBgClass}`}
                  style={{ color: palette.secondaryAccent }}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Inaugurate New Gallery</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignOut();
                  }}
                  className={`w-full px-4 py-2.5 text-left text-xs uppercase tracking-[0.12em] flex items-center gap-2 ${hoverBgClass}`}
                  style={{ color: palette.mutedText }}
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onToggleCuratorMode();
          }}
          aria-pressed={curatorMode}
          aria-label={curatorMode ? 'Registrar Active' : 'Registrar'}
          className="inline-flex items-center gap-2 p-2 sm:px-4 sm:py-2 text-[11px] font-medium tracking-[0.14em] uppercase transition-all whitespace-nowrap shrink-0 border"
          style={{
            backgroundColor: curatorMode ? palette.accent : palette.surface,
            borderColor: curatorMode ? palette.accent : palette.border,
            color: curatorMode ? palette.accentText : palette.text,
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {curatorMode ? 'Registrar Active' : 'Registrar'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen((prev) => !prev);
            setAcousticsMenuOpen(false);
            setAccountMenuOpen(false);
          }}
          aria-expanded={mobileMenuOpen}
          aria-label="Open gallery navigation menu"
          className="md:hidden p-2 border transition-colors"
          style={{
            backgroundColor: mobileMenuOpen ? palette.hoverBg : palette.surface,
            borderColor: mobileMenuOpen ? palette.accent : palette.border,
            color: palette.text,
          }}
        >
          {mobileMenuOpen ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Menu className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>

    {/* Mobile Full-Width Navigation Drawer */}
    {mobileMenuOpen && (
      <div
        className="md:hidden fixed inset-x-0 top-14 z-40 border-b shadow-2xl max-h-[calc(100dvh-3.5rem)] overflow-y-auto museum-scroll p-4 space-y-5"
        style={{
          backgroundColor: palette.surfaceDeep,
          borderColor: palette.border,
          color: palette.text,
        }}
      >
        {/* Galleries */}
        <div>
          <p
            className="text-[10px] font-mono uppercase tracking-[0.2em] mb-2"
            style={{ color: palette.secondaryAccent }}
          >
            Exhibition Galleries ({rooms.length})
          </p>
          <div className="space-y-1.5">
            {rooms.map((room) => {
              const count = artworks.filter((a) => a.roomId === room.id).length;
              const isSelected = room.id === activeRoom.id && !selectedArtist;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    onSelectArtist(null);
                    onSelectRoom(room.id);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full px-3 py-2.5 border text-left flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: isSelected ? palette.hoverBg : palette.surface,
                    borderColor: isSelected ? palette.accent : palette.borderSubtle,
                  }}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate" style={{ color: palette.text }}>
                      {room.roomTitle}
                    </p>
                    <p className="text-[11px] truncate" style={{ color: palette.mutedText }}>
                      {room.artistName}
                    </p>
                  </div>
                  <span
                    className="font-mono tabular-nums text-[11px] shrink-0"
                    style={{ color: palette.mutedText }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAuthModal(currentUser ? 'register-room' : 'auth');
              }}
              className="w-full px-3 py-2.5 border text-left text-[11px] uppercase tracking-[0.14em] flex items-center gap-2"
              style={{
                borderColor: palette.border,
                color: palette.secondaryAccent,
                backgroundColor: palette.surface,
              }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{currentUser ? 'Inaugurate New Gallery' : 'Register Your Gallery'}</span>
            </button>
          </div>
        </div>

        {/* Artists */}
        {artists.length > 0 && (
          <div>
            <p
              className="text-[10px] font-mono uppercase tracking-[0.2em] mb-2"
              style={{ color: palette.secondaryAccent }}
            >
              Exhibiting Artists
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelectArtist(null);
                  onSelectRoom(activeRoom.id);
                  setMobileMenuOpen(false);
                }}
                className="px-3 py-1.5 border text-xs"
                style={{
                  backgroundColor: !selectedArtist ? palette.hoverBg : palette.surface,
                  borderColor: !selectedArtist ? palette.accent : palette.border,
                  color: palette.text,
                }}
              >
                Active Gallery
              </button>
              {artists.map((artist) => (
                <button
                  key={artist.name}
                  type="button"
                  onClick={() => {
                    onSelectArtist(artist.name);
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-1.5 border text-xs"
                  style={{
                    backgroundColor:
                      selectedArtist === artist.name ? palette.hoverBg : palette.surface,
                    borderColor:
                      selectedArtist === artist.name ? palette.accent : palette.border,
                    color: palette.text,
                  }}
                >
                  {artist.name} ({artist.count})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quick Actions */}
        <div
          className="pt-3 border-t grid grid-cols-2 gap-2"
          style={{ borderColor: palette.borderSubtle }}
        >
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenGuestbook();
            }}
            className="px-3 py-2.5 border text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Ledger ({guestbookCount})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onToggleCuratorMode();
            }}
            className="px-3 py-2.5 border text-xs uppercase tracking-[0.12em] flex items-center justify-center gap-2"
            style={{
              backgroundColor: curatorMode ? palette.accent : palette.surface,
              borderColor: curatorMode ? palette.accent : palette.border,
              color: curatorMode ? palette.accentText : palette.text,
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{curatorMode ? 'Registrar On' : 'Registrar'}</span>
          </button>
        </div>
      </div>
    )}
    </>
  );
};
