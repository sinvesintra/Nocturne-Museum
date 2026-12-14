/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  ArtistAccount,
  ArtistRoom,
  Artwork,
  ExhibitionConfig,
  GuestbookEntry,
  MuseumExportBundle,
  WingId,
} from './types/museum';
import {
  DEFAULT_ARTWORKS,
  DEFAULT_EXHIBITION,
  DEFAULT_GUESTBOOK,
  DEFAULT_ROOMS,
  WHITE_CUBE_AESTHETIC,
} from './data/defaultExhibition';
import {
  getSavedActiveRoomId,
  loadMuseumState,
  loadSyncMuseumState,
  normalizeLoadedArtwork,
  persistRemoteSnapshot,
  resetMuseumToDefault,
  saveActiveRoomId,
  saveArtworks,
  saveExhibitionConfig,
  saveGuestbook,
  saveRooms,
  SyncCachedMuseumState,
} from './utils/storage';
import {
  isValidSoundscapeId,
  SoundscapeId,
  soundscapeEngine,
} from './utils/soundscape';
import { deriveRoomThemePalette } from './utils/theme';
import { auth } from './firebase/client';
import {
  bootstrapFounderAccountAndSanctum,
  canUserEditRoom,
  deleteArtworkFromFirestore,
  deleteRoomFromFirestore,
  fetchArtistAccount,
  fetchPublicMuseumData,
  isFounderUser,
  saveArtworkToFirestore,
  saveExhibitionToFirestore,
  saveGuestbookToFirestore,
  saveRoomToFirestore,
  subscribeToMuseumRealtime,
  transferRoomOwnership,
} from './firebase/museumService';
import { TopBar } from './components/TopBar';
import { EntranceHero } from './components/EntranceHero';
import { Museum3DScene } from './components/Museum3DScene';
import { InspectionModal } from './components/InspectionModal';
import { CuratorDrawer, CuratorTab } from './components/CuratorDrawer';
import { GuestbookDrawer } from './components/GuestbookDrawer';
import { ArtistAuthModal } from './components/ArtistAuthModal';

export default function App() {
  const syncSnapshotRef = useRef<SyncCachedMuseumState | null | undefined>(undefined);
  if (syncSnapshotRef.current === undefined) {
    syncSnapshotRef.current = loadSyncMuseumState();
  }
  const initialSync = syncSnapshotRef.current;

  const [rooms, setRooms] = useState<ArtistRoom[]>(
    () => initialSync?.rooms ?? DEFAULT_ROOMS
  );
  const [activeRoomId, setActiveRoomId] = useState<string>(() => {
    const savedId = getSavedActiveRoomId();
    const pool = initialSync?.rooms ?? DEFAULT_ROOMS;
    if (savedId && pool.some((r) => r.id === savedId)) return savedId;
    return pool[0].id;
  });
  const [artworks, setArtworks] = useState<Artwork[]>(
    () => initialSync?.artworks ?? DEFAULT_ARTWORKS
  );
  const [exhibition, setExhibition] = useState<ExhibitionConfig>(
    () => initialSync?.exhibition ?? DEFAULT_EXHIBITION
  );
  const [guestbook, setGuestbook] = useState<GuestbookEntry[]>(
    () => initialSync?.guestbook ?? DEFAULT_GUESTBOOK
  );
  const [bootHydrated, setBootHydrated] = useState<boolean>(() => Boolean(initialSync));

  const remoteAppliedRef = useRef(false);
  const lastSyncMsRef = useRef(0);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [artistAccount, setArtistAccount] = useState<ArtistAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'auth' | 'register-room'>('auth');

  const [viewMode, setViewMode] = useState<'entrance' | 'gallery'>('gallery');
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [inspectedArtwork, setInspectedArtwork] = useState<Artwork | null>(null);

  const [curatorMode, setCuratorMode] = useState(false);
  const [curatorDrawerOpen, setCuratorDrawerOpen] = useState(false);
  const [curatorInitialTab, setCuratorInitialTab] = useState<CuratorTab>('compose');
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [defaultUploadWing, setDefaultUploadWing] = useState<WingId>(
    'ultramarine-sanctum'
  );

  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [soundscapeActive, setSoundscapeActive] = useState(false);
  const [soundscapePreset, setSoundscapePreset] = useState<SoundscapeId>(() => {
    try {
      const saved = window.localStorage.getItem('fondation_nocturne_soundscape');
      return isValidSoundscapeId(saved) ? saved : 'drone';
    } catch {
      return 'drone';
    }
  });
  const [soundscapeVolume, setSoundscapeVolume] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem('fondation_nocturne_soundscape_volume');
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed >= 0.05 && parsed <= 1 ? parsed : 0.75;
    } catch {
      return 0.75;
    }
  });
  const [whiteGalleryMode, setWhiteGalleryMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('fondation_nocturne_light_theme') === 'true';
    } catch {
      return false;
    }
  });

  const refreshPublicMuseum = useCallback(async () => {
    const remote = await fetchPublicMuseumData();
    if (!remote) return;
    remoteAppliedRef.current = true;
    lastSyncMsRef.current = Date.now();
    setRooms(remote.rooms);
    setActiveRoomId((curr) => {
      const nextId = remote.rooms.some((r) => r.id === curr) ? curr : remote.rooms[0].id;
      saveActiveRoomId(nextId);
      return nextId;
    });
    setArtworks(remote.artworks);
    setExhibition(remote.exhibition);
    setGuestbook(remote.guestbook);
    setBootHydrated(true);
    void persistRemoteSnapshot({
      rooms: remote.rooms,
      artworks: remote.artworks,
      exhibition: remote.exhibition,
      guestbook: remote.guestbook,
    });
  }, []);

  const handleTransferOwnership = async (
    roomId: string,
    newOwnerUid: string,
    newOwnerHandle: string
  ) => {
    if (!currentUser) return;
    await transferRoomOwnership(roomId, newOwnerUid, newOwnerHandle, currentUser);
    await refreshPublicMuseum();
  };

  useEffect(() => {
    soundscapeEngine.setVolume(soundscapeVolume);
  }, [soundscapeVolume]);

  // Hydrate cached IndexedDB state and live Firestore catalog concurrently, and subscribe to real-time updates
  useEffect(() => {
    let mounted = true;
    const hasSyncCache = Boolean(syncSnapshotRef.current);
    const hasSyncArtworks = Boolean(syncSnapshotRef.current?.artworks);

    const localLoadPromise =
      !hasSyncCache || !hasSyncArtworks
        ? loadMuseumState().then((localState) => {
            if (!mounted || remoteAppliedRef.current) return;
            if (!hasSyncCache) {
              setRooms(localState.rooms);
              setActiveRoomId((curr) =>
                localState.rooms.some((r) => r.id === curr) ? curr : localState.rooms[0].id
              );
              setExhibition(localState.exhibition);
              setGuestbook(localState.guestbook);
            }
            if (!hasSyncArtworks) {
              setArtworks(localState.artworks);
            }
          })
        : Promise.resolve();

    const remotePromise = refreshPublicMuseum().then(() => {
      if (mounted) setBootHydrated(true);
    });

    if (!hasSyncCache) {
      const timeoutPromise = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 2500);
      });
      void Promise.race([
        Promise.allSettled([remotePromise, localLoadPromise]),
        timeoutPromise,
      ]).then(() => {
        if (mounted) {
          setBootHydrated(true);
        }
      });
    }

    const unsubscribeRealtime = subscribeToMuseumRealtime((remote) => {
      if (!mounted) return;
      remoteAppliedRef.current = true;
      lastSyncMsRef.current = Date.now();
      setRooms(remote.rooms);
      setActiveRoomId((curr) => {
        const nextId = remote.rooms.some((r) => r.id === curr) ? curr : remote.rooms[0].id;
        saveActiveRoomId(nextId);
        return nextId;
      });
      setArtworks(remote.artworks);
      setExhibition(remote.exhibition);
      setGuestbook(remote.guestbook);
      setBootHydrated(true);
      void persistRemoteSnapshot({
        rooms: remote.rooms,
        artworks: remote.artworks,
        exhibition: remote.exhibition,
        guestbook: remote.guestbook,
      });
    });

    return () => {
      mounted = false;
      unsubscribeRealtime();
      soundscapeEngine.stop();
    };
  }, [refreshPublicMuseum]);

  // Auth gate & artist registration flow
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);

      if (!user) {
        setArtistAccount(null);
        setCuratorMode(false);
        setCuratorDrawerOpen(false);
        return;
      }

      try {
        if (isFounderUser(user)) {
          const founderAccount = await bootstrapFounderAccountAndSanctum(user);
          setArtistAccount(founderAccount);
          await refreshPublicMuseum();
          setAuthModalOpen(false);
        } else {
          const existingAccount = await fetchArtistAccount(user.uid);
          if (existingAccount) {
            setArtistAccount(existingAccount);
            await refreshPublicMuseum();
            setAuthModalOpen(false);
          } else {
            // New artist signing in: prompt them to register their artist handle & name their gallery room
            setArtistAccount(null);
            setAuthModalMode('register-room');
            setAuthModalOpen(true);
          }
        }
      } catch (err) {
        console.error('Auth profile sync error:', err);
      }
    });
    return unsubscribe;
  }, [refreshPublicMuseum]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? rooms[0],
    [rooms, activeRoomId]
  );

  const effectiveActiveRoom = useMemo(
    () =>
      whiteGalleryMode
        ? {
            ...activeRoom,
            aesthetic: {
              ...WHITE_CUBE_AESTHETIC,
              seatingStyle: activeRoom.aesthetic.seatingStyle,
              partitionLayout: activeRoom.aesthetic.partitionLayout ?? 'none',
            },
          }
        : activeRoom,
    [activeRoom, whiteGalleryMode]
  );

  const effectiveRooms = useMemo(
    () =>
      whiteGalleryMode
        ? rooms.map((r) => ({
            ...r,
            aesthetic: {
              ...WHITE_CUBE_AESTHETIC,
              seatingStyle: r.aesthetic.seatingStyle,
              partitionLayout: r.aesthetic.partitionLayout ?? 'none',
            },
          }))
        : rooms,
    [rooms, whiteGalleryMode]
  );

  const canEditActiveRoom = useMemo(
    () => canUserEditRoom(activeRoom, currentUser),
    [activeRoom, currentUser]
  );

  const palette = useMemo(
    () => deriveRoomThemePalette(effectiveActiveRoom.aesthetic),
    [effectiveActiveRoom.aesthetic]
  );

  useEffect(() => {
    if (!bootHydrated) return;
    document.documentElement.style.backgroundColor = palette.bg;
    document.body.style.backgroundColor = palette.bg;
    document.body.style.color = palette.text;
  }, [bootHydrated, palette.bg, palette.text]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectedArtwork) return;
      if (authModalOpen) {
        setAuthModalOpen(false);
      } else if (curatorDrawerOpen) {
        setCuratorDrawerOpen(false);
      } else if (guestbookOpen) {
        setGuestbookOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedArtwork, authModalOpen, curatorDrawerOpen, guestbookOpen]);

  const artistSummaries = useMemo(() => {
    const counts = new Map<string, number>();
    artworks.forEach((art) => {
      counts.set(art.artist, (counts.get(art.artist) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [artworks]);

  const handleToggleSoundscape = () => {
    if (soundscapeActive) {
      soundscapeEngine.stop();
      setSoundscapeActive(false);
    } else {
      const started = soundscapeEngine.start(soundscapePreset);
      setSoundscapeActive(started);
    }
  };

  const handleSelectSoundscapePreset = (preset: SoundscapeId) => {
    setSoundscapePreset(preset);
    try {
      window.localStorage.setItem('fondation_nocturne_soundscape', preset);
    } catch {
      // Ignore storage restrictions
    }
    if (soundscapeActive) {
      soundscapeEngine.setPreset(preset);
    } else {
      const started = soundscapeEngine.start(preset);
      setSoundscapeActive(started);
    }
  };

  const handleChangeSoundscapeVolume = (volume: number) => {
    const clamped = Math.max(0.05, Math.min(1, volume));
    setSoundscapeVolume(clamped);
    soundscapeEngine.setVolume(clamped);
    try {
      window.localStorage.setItem('fondation_nocturne_soundscape_volume', String(clamped));
    } catch {
      // Ignore storage restrictions
    }
  };

  const handleToggleWhiteGallery = () => {
    setWhiteGalleryMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('fondation_nocturne_light_theme', String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleOpenAuthModal = (mode: 'auth' | 'register-room') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleSignOut = () => {
    void signOut(auth);
  };

  const handleToggleCuratorMode = () => {
    if (!authReady) return;
    if (!currentUser) {
      handleOpenAuthModal('auth');
      return;
    }
    if (!artistAccount && !isFounderUser(currentUser)) {
      handleOpenAuthModal('register-room');
      return;
    }

    const next = !curatorMode;
    setCuratorMode(next);
    if (next) {
      setCuratorInitialTab(canEditActiveRoom ? 'compose' : 'decor');
      setCuratorDrawerOpen(true);
    } else {
      setCuratorDrawerOpen(false);
      setEditingArtwork(null);
    }
  };

  const handleSelectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    saveActiveRoomId(roomId);
    setSelectedArtist(null);
    setViewMode('gallery');
  };

  const handleRegisteredArtist = (account: ArtistAccount, room: ArtistRoom) => {
    setArtistAccount(account);
    setRooms((prev) => {
      const exists = prev.some((r) => r.id === room.id);
      const next = exists ? prev.map((r) => (r.id === room.id ? room : r)) : [...prev, room];
      void saveRooms(next);
      return next;
    });
    setActiveRoomId(room.id);
    saveActiveRoomId(room.id);
    setSelectedArtist(null);
    setViewMode('gallery');
    setAuthModalOpen(false);
    setCuratorMode(true);
    setCuratorInitialTab('compose');
    setCuratorDrawerOpen(true);
  };

  const handleSaveRoom = (saved: ArtistRoom, isNew: boolean) => {
    if (!currentUser || (!isNew && !canUserEditRoom(saved, currentUser))) return;
    const next = isNew
      ? [...rooms, saved]
      : rooms.map((r) => (r.id === saved.id ? saved : r));
    setRooms(next);
    void saveRooms(next);
    setActiveRoomId(saved.id);
    saveActiveRoomId(saved.id);
    void saveRoomToFirestore(saved, currentUser, isNew);
  };

  const handleDeleteRoom = (roomId: string) => {
    const target = rooms.find((r) => r.id === roomId);
    if (!currentUser || !target || !canUserEditRoom(target, currentUser) || rooms.length <= 1) {
      return;
    }
    const remainingRooms = rooms.filter((r) => r.id !== roomId);
    const fallbackRoomId = remainingRooms[0].id;
    setRooms(remainingRooms);
    void saveRooms(remainingRooms);

    setArtworks((prev) => {
      const next = prev.filter((a) => a.roomId !== roomId);
      void saveArtworks(next);
      return next;
    });

    if (activeRoomId === roomId) {
      setActiveRoomId(fallbackRoomId);
      saveActiveRoomId(fallbackRoomId);
    }

    void deleteRoomFromFirestore(roomId);
  };

  const handleSaveArtwork = (saved: Artwork, isNew: boolean) => {
    const targetRoom = rooms.find((r) => r.id === saved.roomId);
    if (!currentUser || !targetRoom || !canUserEditRoom(targetRoom, currentUser)) return;

    const enriched: Artwork = {
      ...saved,
      ownerUid: isNew ? currentUser.uid : saved.ownerUid ?? currentUser.uid,
      isPublic: true,
    };

    const nextIndex = artworks.length + 1;
    setArtworks((prev) => {
      const next = isNew
        ? [...prev, enriched]
        : prev.map((item) => (item.id === enriched.id ? enriched : item));
      void saveArtworks(next);
      return next;
    });

    void saveArtworkToFirestore(enriched, currentUser, isNew, nextIndex, targetRoom);

    if (!isNew) {
      setEditingArtwork(enriched);
      if (inspectedArtwork?.id === enriched.id) {
        setInspectedArtwork(enriched);
      }
    }
  };

  const handleDeleteArtwork = (id: string) => {
    const art = artworks.find((a) => a.id === id);
    const targetRoom = art ? rooms.find((r) => r.id === art.roomId) : undefined;
    if (!currentUser || !targetRoom || !canUserEditRoom(targetRoom, currentUser)) return;

    setArtworks((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void saveArtworks(next);
      return next;
    });
    if (inspectedArtwork?.id === id) {
      setInspectedArtwork(null);
    }
    void deleteArtworkFromFirestore(id);
  };

  const handleReorderArtworks = (nextArtworks: Artwork[]) => {
    const withSort = nextArtworks.map((art, idx) => ({ ...art, sortOrder: idx + 1 }));
    setArtworks(withSort);
    void saveArtworks(withSort);
    if (!currentUser) return;
    withSort.forEach((art, idx) => {
      const rm = rooms.find((r) => r.id === art.roomId);
      if (rm && canUserEditRoom(rm, currentUser)) {
        void saveArtworkToFirestore(art, currentUser, false, idx + 1, rm);
      }
    });
  };

  const handleMoveArtwork = (id: string, direction: 'prev' | 'next') => {
    const targetArt = artworks.find((a) => a.id === id);
    if (!targetArt) return;
    const targetRoom = rooms.find((r) => r.id === targetArt.roomId);
    if (!currentUser || !targetRoom || !canUserEditRoom(targetRoom, currentUser)) return;

    setArtworks((prev) => {
      const roomIndices: number[] = [];
      prev.forEach((a, idx) => {
        if (a.roomId === targetArt.roomId) roomIndices.push(idx);
      });
      const roomPos = roomIndices.findIndex((idx) => prev[idx].id === id);
      if (roomPos === -1) return prev;
      const targetRoomPos = direction === 'prev' ? roomPos - 1 : roomPos + 1;
      if (targetRoomPos < 0 || targetRoomPos >= roomIndices.length) return prev;

      const idxA = roomIndices[roomPos];
      const idxB = roomIndices[targetRoomPos];
      const copy = [...prev];
      const itemA = { ...copy[idxA], sortOrder: idxB + 1 };
      const itemB = { ...copy[idxB], sortOrder: idxA + 1 };
      copy[idxA] = itemB;
      copy[idxB] = itemA;
      void saveArtworks(copy);
      void saveArtworkToFirestore(itemA, currentUser, false, idxB + 1, targetRoom);
      void saveArtworkToFirestore(itemB, currentUser, false, idxA + 1, targetRoom);
      return copy;
    });
  };

  const handleResizeArtwork = (id: string, delta: number) => {
    const targetArt = artworks.find((a) => a.id === id);
    if (!targetArt) return;
    const targetRoom = rooms.find((r) => r.id === targetArt.roomId);
    if (!currentUser || !targetRoom || !canUserEditRoom(targetRoom, currentUser)) return;
    const currentScale = targetArt.displayScale ?? 1;
    const nextScale = Math.round(Math.min(1.8, Math.max(0.5, currentScale + delta)) * 20) / 20;
    if (nextScale === currentScale) return;
    handleSaveArtwork({ ...targetArt, displayScale: nextScale }, false);
  };

  const handleUpdateExhibition = (config: ExhibitionConfig) => {
    if (!currentUser || !isFounderUser(currentUser)) return;
    setExhibition(config);
    void saveExhibitionConfig(config);
    void saveExhibitionToFirestore(config, currentUser);
  };

  const handleAddGuestbookEntry = (entry: GuestbookEntry) => {
    if (!currentUser) return;
    setGuestbook((prev) => {
      const next = [entry, ...prev];
      void saveGuestbook(next);
      return next;
    });
    void saveGuestbookToFirestore(entry, currentUser);
  };

  const handleExportBundle = () => {
    const bundle: MuseumExportBundle = {
      version: 2,
      exportedAt: new Date().toISOString(),
      exhibition,
      rooms,
      artworks,
      guestbook,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fondation-nocturne-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportBundle = (bundle: MuseumExportBundle) => {
    const importedRooms =
      Array.isArray(bundle.rooms) && bundle.rooms.length > 0
        ? bundle.rooms
        : DEFAULT_ROOMS;
    const normalizedArts = bundle.artworks.map((a) =>
      normalizeLoadedArtwork(a, importedRooms[0].id)
    );

    setRooms(importedRooms);
    setActiveRoomId(importedRooms[0].id);
    saveActiveRoomId(importedRooms[0].id);
    setExhibition(bundle.exhibition);
    setArtworks(normalizedArts);
    void saveRooms(importedRooms);
    void saveExhibitionConfig(bundle.exhibition);
    void saveArtworks(normalizedArts);
    if (Array.isArray(bundle.guestbook) && bundle.guestbook.length > 0) {
      setGuestbook(bundle.guestbook);
      void saveGuestbook(bundle.guestbook);
    }
    setViewMode('gallery');
  };

  const handleResetDefault = () => {
    void resetMuseumToDefault().then((defaults) => {
      setRooms(defaults.rooms);
      setActiveRoomId(defaults.rooms[0].id);
      saveActiveRoomId(defaults.rooms[0].id);
      setArtworks(defaults.artworks);
      setExhibition(defaults.exhibition);
      setGuestbook(defaults.guestbook);
      setEditingArtwork(null);
      setSelectedArtist(null);
      void refreshPublicMuseum();
    });
  };

  const isAnyOverlayOpen =
    Boolean(inspectedArtwork) || curatorDrawerOpen || guestbookOpen || authModalOpen;

  const inspectableList = useMemo(() => {
    if (selectedArtist) {
      return artworks.filter((a) => a.artist === selectedArtist);
    }
    return artworks.filter((a) => a.roomId === activeRoom.id);
  }, [artworks, selectedArtist, activeRoom.id]);

  const canEditInspectedRoom = useMemo(() => {
    if (!inspectedArtwork || !currentUser) return false;
    const artRoom = rooms.find((r) => r.id === inspectedArtwork.roomId);
    return Boolean(artRoom && canUserEditRoom(artRoom, currentUser));
  }, [inspectedArtwork, rooms, currentUser]);

  const canEditInspectedArtwork = useMemo(
    () => Boolean(curatorMode && canEditInspectedRoom),
    [curatorMode, canEditInspectedRoom]
  );

  if (!bootHydrated) {
    const loadingBg = whiteGalleryMode ? '#E6E3DC' : '#111114';
    const loadingText = whiteGalleryMode ? '#18181B' : '#EAEAE6';
    return (
      <div
        className="min-h-[100dvh] w-full flex items-center justify-center"
        style={{ backgroundColor: loadingBg, color: loadingText }}
      >
        <p className="font-serif text-lg sm:text-xl tracking-[0.08em] opacity-75">
          Fondation Nocturne
        </p>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen relative transition-colors duration-300"
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      <TopBar
        exhibitionTitle={exhibition.title}
        activeRoom={effectiveActiveRoom}
        rooms={rooms}
        artworks={artworks}
        viewMode={viewMode}
        onGoToEntrance={() => setViewMode('entrance')}
        onSelectRoom={handleSelectRoom}
        artists={artistSummaries}
        selectedArtist={selectedArtist}
        onSelectArtist={(artist) => {
          setSelectedArtist(artist);
          setViewMode('gallery');
        }}
        onOpenGuestbook={() => setGuestbookOpen(true)}
        guestbookCount={guestbook.length}
        soundscapeActive={soundscapeActive}
        soundscapePreset={soundscapePreset}
        soundscapeVolume={soundscapeVolume}
        onToggleSoundscape={handleToggleSoundscape}
        onSelectSoundscapePreset={handleSelectSoundscapePreset}
        onChangeSoundscapeVolume={handleChangeSoundscapeVolume}
        whiteGalleryMode={whiteGalleryMode}
        onToggleWhiteGallery={handleToggleWhiteGallery}
        curatorMode={curatorMode}
        onToggleCuratorMode={handleToggleCuratorMode}
        currentUser={currentUser}
        artistAccount={artistAccount}
        onOpenAuthModal={handleOpenAuthModal}
        onSignOut={handleSignOut}
      />

      <AnimatePresence mode="wait">
        {viewMode === 'entrance' ? (
          <motion.div
            key="view-entrance"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <EntranceHero
              exhibition={exhibition}
              activeRoom={effectiveActiveRoom}
              rooms={rooms}
              leadArtwork={artworks[0]}
              artistNames={artistSummaries.map((a) => a.name)}
              totalWorks={artworks.length}
              onEnterExhibition={(roomId) => {
                if (roomId) setActiveRoomId(roomId);
                setViewMode('gallery');
              }}
              onInspectLead={(art) => {
                setActiveRoomId(art.roomId);
                setViewMode('gallery');
                setInspectedArtwork(art);
              }}
              onOpenGuestbook={() => setGuestbookOpen(true)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="view-gallery"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            <Museum3DScene
              activeRoom={effectiveActiveRoom}
              rooms={effectiveRooms}
              artworks={artworks}
              selectedArtist={selectedArtist}
              onClearArtistFilter={() => setSelectedArtist(null)}
              onSelectRoom={handleSelectRoom}
              onInspectArtwork={(art) => setInspectedArtwork(art)}
              curatorMode={curatorMode}
              canEditActiveRoom={canEditActiveRoom}
              onEditArtwork={(art) => {
                setEditingArtwork(art);
                setCuratorInitialTab('compose');
                setCuratorDrawerOpen(true);
              }}
              onMoveArtwork={handleMoveArtwork}
              onResizeArtwork={handleResizeArtwork}
              onOpenAddArtwork={(wingId) => {
                setEditingArtwork(null);
                setDefaultUploadWing(wingId ?? 'ultramarine-sanctum');
                setCuratorInitialTab('compose');
                setCuratorDrawerOpen(true);
              }}
              onOpenRoomDecor={() => {
                setEditingArtwork(null);
                setCuratorInitialTab('decor');
                setCuratorDrawerOpen(true);
              }}
              isModalOpen={isAnyOverlayOpen}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Theatre-Lit Multi-Media Inspection & Plaque View */}
      <InspectionModal
        artwork={inspectedArtwork}
        artworks={inspectableList}
        rooms={effectiveRooms}
        onClose={() => setInspectedArtwork(null)}
        onSelectArtwork={(art) => setInspectedArtwork(art)}
        onFilterByArtist={(artistName) => {
          setSelectedArtist(artistName);
          setViewMode('gallery');
        }}
        canEdit={canEditInspectedArtwork}
        canEditRoom={canEditInspectedRoom}
        isSignedIn={Boolean(currentUser)}
        onEditArtwork={(art) => {
          setEditingArtwork(art);
          setCuratorInitialTab('compose');
          setCuratorDrawerOpen(true);
        }}
        onUpdateArtwork={(updated) => handleSaveArtwork(updated, false)}
        onRequestAuth={() => handleOpenAuthModal('auth')}
      />

      {/* Curatorial Registrar Drawer */}
      <CuratorDrawer
        isOpen={curatorDrawerOpen}
        initialTab={curatorInitialTab}
        onClose={() => setCuratorDrawerOpen(false)}
        currentUser={currentUser}
        artistAccount={artistAccount}
        onRequestAuth={handleOpenAuthModal}
        rooms={rooms}
        activeRoom={activeRoom}
        themeAesthetic={effectiveActiveRoom.aesthetic}
        artworks={artworks}
        exhibition={exhibition}
        editingArtwork={editingArtwork}
        defaultWing={defaultUploadWing}
        onSelectRoom={handleSelectRoom}
        onSaveRoom={handleSaveRoom}
        onDeleteRoom={handleDeleteRoom}
        onSaveArtwork={handleSaveArtwork}
        onDeleteArtwork={handleDeleteArtwork}
        onReorderArtworks={handleReorderArtworks}
        onUpdateExhibition={handleUpdateExhibition}
        onExportBundle={handleExportBundle}
        onImportBundle={handleImportBundle}
        onResetDefault={handleResetDefault}
        onSetEditingArtwork={(art) => {
          setEditingArtwork(art);
          if (art) {
            setCuratorInitialTab('compose');
            setCuratorDrawerOpen(true);
          }
        }}
        onTransferRoomOwnership={handleTransferOwnership}
      />

      {/* Archival Visitor Ledger Drawer */}
      <GuestbookDrawer
        isOpen={guestbookOpen}
        onClose={() => setGuestbookOpen(false)}
        entries={guestbook}
        artworks={artworks}
        activeRoom={effectiveActiveRoom}
        currentUser={currentUser}
        artistAccount={artistAccount}
        onRequestAuth={() => handleOpenAuthModal('auth')}
        onAddEntry={handleAddGuestbookEntry}
      />

      {/* Artist Sign-In & Gallery Registration Modal */}
      <ArtistAuthModal
        isOpen={authModalOpen}
        mode={authModalMode}
        currentUser={currentUser}
        artistAccount={artistAccount}
        activeRoom={effectiveActiveRoom}
        onClose={() => setAuthModalOpen(false)}
        onRegistered={handleRegisteredArtist}
      />

      {/* Quick-Open Registrar Tab when Registrar Mode is Active */}
      {curatorMode && !curatorDrawerOpen && !inspectedArtwork && (
        <button
          type="button"
          onClick={() => {
            setEditingArtwork(null);
            setCuratorInitialTab(canEditActiveRoom ? 'compose' : 'decor');
            setCuratorDrawerOpen(true);
          }}
          className="fixed bottom-20 right-3 sm:bottom-24 sm:right-6 z-30 px-3 sm:px-4 py-2 sm:py-2.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.14em] sm:tracking-[0.16em] shadow-2xl border transition-opacity hover:opacity-90"
          style={{
            backgroundColor: palette.accent,
            borderColor: palette.border,
            color: palette.accentText,
          }}
        >
          Open Registrar
        </button>
      )}
    </div>
  );
}
