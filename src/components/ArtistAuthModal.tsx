import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, signInWithPopup } from 'firebase/auth';
import { X, KeyRound, Lock, Plus, CheckCircle2 } from 'lucide-react';
import { ArtistAccount, ArtistRoom, RoomAesthetic } from '../types/museum';
import { ROOM_AESTHETIC_PRESETS } from '../data/defaultExhibition';
import { deriveRoomThemePalette } from '../utils/theme';
import { auth, googleProvider } from '../firebase/client';
import {
  isFounderUser,
  isUltramarineTitleBlocked,
  registerArtistWithCustomRoom,
} from '../firebase/museumService';

interface ArtistAuthModalProps {
  isOpen: boolean;
  mode: 'auth' | 'register-room';
  currentUser: User | null;
  artistAccount: ArtistAccount | null;
  activeRoom: ArtistRoom;
  onClose: () => void;
  onRegistered: (account: ArtistAccount, room: ArtistRoom) => void;
}

export const ArtistAuthModal: React.FC<ArtistAuthModalProps> = ({
  isOpen,
  mode,
  currentUser,
  artistAccount,
  activeRoom,
  onClose,
  onRegistered,
}) => {
  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  const isFounder = isFounderUser(currentUser);
  const selectablePresets = useMemo(
    () =>
      ROOM_AESTHETIC_PRESETS.filter(
        (preset) => isFounder || preset.id !== 'ultramarine-sanctum'
      ),
    [isFounder]
  );

  const [artistName, setArtistName] = useState('');
  const [roomTitle, setRoomTitle] = useState('');
  const [subtitle, setSubtitle] = useState('Private Spatial Monograph');
  const [curatorialStatement, setCuratorialStatement] = useState('');
  const [selectedAesthetic, setSelectedAesthetic] = useState<RoomAesthetic>(
    selectablePresets[0]?.aesthetic ?? ROOM_AESTHETIC_PRESETS[1].aesthetic
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const defaultArtist =
      artistAccount?.artistName ||
      (isFounder ? 'sinvesintra' : currentUser?.displayName || '');
    setArtistName(defaultArtist);
    setRoomTitle('');
    setSubtitle('Private Spatial Monograph');
    setCuratorialStatement('');
    setSelectedAesthetic(
      selectablePresets[0]?.aesthetic ?? ROOM_AESTHETIC_PRESETS[1].aesthetic
    );
  }, [isOpen, currentUser, artistAccount, isFounder, selectablePresets]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to complete Google sign-in. Please allow popups and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!artistName.trim() || !roomTitle.trim()) {
      setErrorMsg('Artist Name and Gallery Name are required.');
      return;
    }
    if (isUltramarineTitleBlocked(roomTitle, currentUser)) {
      setErrorMsg(
        'The title "Ultramarine Sanctum" is reserved exclusively for sinvesintra.'
      );
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const { account, room } = await registerArtistWithCustomRoom(currentUser, {
        artistName: artistName.trim(),
        roomTitle: roomTitle.trim(),
        subtitle: subtitle.trim(),
        curatorialStatement: curatorialStatement.trim(),
        aesthetic: selectedAesthetic,
      });
      onRegistered(account, room);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to register gallery room.'
      );
    } finally {
      setLoading(false);
    }
  };

  const showRegistrationForm = Boolean(currentUser) && mode === 'register-room';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="artist-auth-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-label="Artist Registration & Gallery Portal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          style={{ backgroundColor: palette.backdrop }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[90dvh] flex flex-col border shadow-2xl overflow-hidden my-auto"
            style={{
              backgroundColor: palette.surfaceDeep,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            {/* Header */}
            <div
              className="px-4 sm:px-6 py-4 sm:py-5 border-b flex items-center justify-between gap-4 shrink-0"
              style={{ borderColor: palette.borderSubtle }}
            >
              <div>
                <p
                  className="text-[10px] font-mono uppercase tracking-[0.24em]"
                  style={{ color: palette.secondaryAccent }}
                >
                  Fondation Nocturne · Artist Registry
                </p>
                <h2
                  className="font-serif text-2xl mt-0.5"
                  style={{ color: palette.text }}
                >
                  {showRegistrationForm
                    ? 'Inaugurate Your Gallery'
                    : 'Artist Sign-In & Registration'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close portal"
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

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto museum-scroll">
              {errorMsg && (
                <div
                  className="px-4 py-3 border text-xs"
                  style={{
                    backgroundColor: palette.isLight ? '#FEF2F2' : 'rgba(69,10,10,0.6)',
                    borderColor: palette.isLight ? '#FCA5A5' : 'rgba(239,68,68,0.6)',
                    color: palette.isLight ? '#991B1B' : '#EDF2FC',
                  }}
                >
                  {errorMsg}
                </div>
              )}

              {!currentUser ? (
                <div className="space-y-6">
                  <p
                    className="text-sm leading-relaxed"
                    style={{ color: palette.text, opacity: 0.85 }}
                  >
                    Sign in with Google to register as an exhibiting artist, inaugurate and
                    name your own 360° gallery room, customize its architectural finishes and
                    lighting, and curate collages, time-based films, and 3D sculptures.
                  </p>

                  <div
                    className="p-4 border space-y-2.5 text-xs"
                    style={{
                      backgroundColor: palette.surface,
                      borderColor: palette.borderSubtle,
                    }}
                  >
                    <div
                      className="flex items-start gap-2.5"
                      style={{ color: palette.text, opacity: 0.9 }}
                    >
                      <CheckCircle2
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: palette.secondaryAccent }}
                      />
                      <span>
                        Each registered artist receives private curatorial control over
                        their own named gallery room(s).
                      </span>
                    </div>
                    <div
                      className="flex items-start gap-2.5"
                      style={{ color: palette.mutedText }}
                    >
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong style={{ color: palette.text }}>
                          Gallery I — Ultramarine Sanctum
                        </strong>{' '}
                        remains exclusively reserved for{' '}
                        <span className="font-mono" style={{ color: palette.text }}>
                          sinvesintra
                        </span>
                        .
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full py-3.5 px-5 text-xs font-semibold uppercase tracking-[0.18em] flex items-center justify-center gap-2.5 transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {loading ? 'Authenticating...' : 'Continue with Google'}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleCreateGallery(e)} className="space-y-5">
                  <div
                    className="px-3.5 py-2.5 border flex items-center justify-between text-xs"
                    style={{
                      backgroundColor: palette.surface,
                      borderColor: palette.borderSubtle,
                    }}
                  >
                    <span style={{ color: palette.mutedText }}>Authenticated Account</span>
                    <span
                      className="font-mono truncate max-w-[260px]"
                      style={{ color: palette.text }}
                    >
                      {currentUser.email}
                    </span>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                      style={{ color: palette.mutedText }}
                    >
                      Artist / Studio Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={artistName}
                      onChange={(e) => setArtistName(e.target.value)}
                      placeholder="Your artist or studio name"
                      className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                      style={{ color: palette.mutedText }}
                    >
                      Gallery Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      placeholder="Name your gallery however you like (e.g. Atelier Noir)"
                      className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                    {!isFounder && (
                      <p
                        className="mt-1.5 text-[11px]"
                        style={{ color: palette.mutedText }}
                      >
                        Note:{' '}
                        <span style={{ color: palette.text }}>Ultramarine Sanctum</span>{' '}
                        is exclusive to sinvesintra.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                      style={{ color: palette.mutedText }}
                    >
                      Gallery Designation / Subtitle
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder="e.g. Archival Monotypes, Film & Spatial Studies"
                      className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-1.5"
                      style={{ color: palette.mutedText }}
                    >
                      Curatorial Statement (Optional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={curatorialStatement}
                      onChange={(e) => setCuratorialStatement(e.target.value)}
                      placeholder="Brief architectural or conceptual introduction to your room..."
                      className="w-full px-3.5 py-2.5 border text-base sm:text-sm focus:outline-none resize-none"
                      style={{
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.16em] mb-2"
                      style={{ color: palette.mutedText }}
                    >
                      Initial Chamber Architecture
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectablePresets.map((preset) => {
                        const selected = selectedAesthetic.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setSelectedAesthetic(preset.aesthetic)}
                            className="p-2.5 border text-left transition-colors"
                            style={{
                              backgroundColor: selected
                                ? palette.hoverBg
                                : palette.surface,
                              borderColor: selected
                                ? palette.accent
                                : palette.border,
                            }}
                          >
                            <div className="flex items-center gap-2">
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

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-5 text-xs font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {loading ? 'Inaugurating Gallery...' : 'Inaugurate My Gallery'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
