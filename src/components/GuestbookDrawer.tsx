import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';
import { X, Feather, KeyRound } from 'lucide-react';
import { ArtistAccount, ArtistRoom, Artwork, GuestbookEntry } from '../types/museum';
import { deriveRoomThemePalette } from '../utils/theme';

interface GuestbookDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entries: GuestbookEntry[];
  artworks: Artwork[];
  activeRoom: ArtistRoom;
  currentUser: User | null;
  artistAccount: ArtistAccount | null;
  onRequestAuth: () => void;
  onAddEntry: (entry: GuestbookEntry) => void;
}

export const GuestbookDrawer: React.FC<GuestbookDrawerProps> = ({
  isOpen,
  onClose,
  entries,
  artworks,
  activeRoom,
  currentUser,
  artistAccount,
  onRequestAuth,
  onAddEntry,
}) => {
  const [author, setAuthor] = useState('');
  const [favoriteArtworkTitle, setFavoriteArtworkTitle] = useState('');
  const [stamp, setStamp] = useState('★ Masterpiece');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!author && (artistAccount?.artistName || currentUser?.displayName)) {
      setAuthor(artistAccount?.artistName || currentUser?.displayName || '');
    }
  }, [artistAccount, currentUser, author]);

  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !author.trim() || !message.trim()) return;

    onAddEntry({
      id: `guest-${Date.now()}`,
      authorUid: currentUser.uid,
      isPublic: true,
      author: author.trim(),
      roomTitle: activeRoom.roomTitle,
      favoriteArtworkTitle: favoriteArtworkTitle || undefined,
      stamp: stamp || undefined,
      message: message.trim(),
      createdAt: new Date().toISOString(),
    });

    setFavoriteArtworkTitle('');
    setMessage('');
  };

  const formatNightTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="guestbook-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40"
            style={{ backgroundColor: palette.backdrop }}
          />

          <motion.aside
            key="guestbook-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Visitor Ledger"
            className="fixed top-0 right-0 bottom-0 h-[100dvh] z-50 w-full max-w-[440px] border-l shadow-2xl flex flex-col"
            style={{
              backgroundColor: palette.surfaceDeep,
              borderColor: palette.border,
              color: palette.text,
            }}
          >
            <div
              className="px-4 sm:px-6 py-4 sm:py-5 border-b flex items-center justify-between gap-4 shrink-0"
              style={{ borderColor: palette.border }}
            >
              <div>
                <p
                  className="text-[10px] font-mono uppercase tracking-[0.22em]"
                  style={{ color: palette.secondaryAccent }}
                >
                  Archival Registry
                </p>
                <h2
                  className="font-serif text-2xl mt-0.5"
                  style={{ color: palette.text }}
                >
                  Visitor Ledger
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Visitor Ledger"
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

            <div className="flex-1 overflow-y-auto museum-scroll p-4 sm:p-6 space-y-6 sm:space-y-8">
              {!currentUser ? (
                <div
                  className="p-5 border space-y-4"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  }}
                >
                  <div
                    className="flex items-center gap-2 text-xs uppercase tracking-[0.16em]"
                    style={{ color: palette.secondaryAccent }}
                  >
                    <Feather className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Record an Entry</span>
                  </div>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: palette.mutedText }}
                  >
                    Authenticate with Google to record a permanent signature in the shared
                    Visitor Ledger.
                  </p>
                  <button
                    type="button"
                    onClick={onRequestAuth}
                    className="w-full py-2.5 text-xs font-medium uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign In to Record Entry</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="p-5 border space-y-4"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  }}
                >
                  <div
                    className="flex items-center gap-2 text-xs uppercase tracking-[0.16em]"
                    style={{ color: palette.secondaryAccent }}
                  >
                    <Feather className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Record an Entry</span>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Visitor Name or Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Full name or initials"
                      className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Catalogued Reference (Optional)
                    </label>
                    <select
                      value={favoriteArtworkTitle}
                      onChange={(e) => setFavoriteArtworkTitle(e.target.value)}
                      className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    >
                      <option value="">{activeRoom.roomTitle} · General</option>
                      {artworks.map((art) => (
                        <option key={art.id} value={art.title}>
                          {art.title} — {art.artist}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Visitor Seal / Stamp
                    </label>
                    <select
                      value={stamp}
                      onChange={(e) => setStamp(e.target.value)}
                      className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    >
                      <option value="★ Masterpiece">★ Masterpiece</option>
                      <option value="🌹 Rose Sanctum">🌹 Rose Sanctum</option>
                      <option value="💎 Exquisite">💎 Exquisite</option>
                      <option value="🏛️ Architectural Wonder">🏛️ Architectural Wonder</option>
                    </select>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] uppercase tracking-[0.14em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Curatorial Commentary
                    </label>
                    <textarea
                      rows={3}
                      required
                      maxLength={1000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Observations on the exhibition, lighting, or spatial works..."
                      className="w-full px-3 py-2 border text-base sm:text-sm focus:outline-none resize-none"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 text-xs font-medium uppercase tracking-[0.16em] transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: palette.accent,
                      color: palette.accentText,
                    }}
                  >
                    Record Entry
                  </button>
                </form>
              )}

              <div className="space-y-5">
                <p
                  className="text-[11px] uppercase tracking-[0.18em]"
                  style={{ color: palette.mutedText }}
                >
                  {entries.length} {entries.length === 1 ? 'Signature' : 'Signatures'}
                </p>

                {entries.length === 0 ? (
                  <p
                    className="text-xs py-4 border-t"
                    style={{ borderColor: palette.borderSubtle, color: palette.mutedText }}
                  >
                    No archival entries recorded yet.
                  </p>
                ) : (
                  <div>
                    {entries.map((entry, idx) => (
                      <article
                        key={entry.id}
                        className="py-4 first:pt-0"
                        style={
                          idx > 0
                            ? { borderTop: `1px solid ${palette.borderSubtle}` }
                            : undefined
                        }
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <h3
                              className="font-serif italic text-lg truncate"
                              style={{ color: palette.text }}
                            >
                              {entry.author}
                            </h3>
                            {entry.stamp && (
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider border shrink-0"
                                style={{
                                  backgroundColor: palette.surface,
                                  borderColor: palette.border,
                                  color: palette.secondaryAccent,
                                }}
                              >
                                {entry.stamp}
                              </span>
                            )}
                          </div>
                          <time
                            className="font-mono tabular-nums text-[10px] shrink-0"
                            style={{ color: palette.mutedText }}
                          >
                            {formatNightTimestamp(entry.createdAt)}
                          </time>
                        </div>
                        {(entry.favoriteArtworkTitle || entry.roomTitle) && (
                          <p
                            className="mt-0.5 text-[11px] uppercase tracking-[0.14em]"
                            style={{ color: palette.secondaryAccent }}
                          >
                            {entry.favoriteArtworkTitle
                              ? `On ${entry.favoriteArtworkTitle}`
                              : entry.roomTitle}
                          </p>
                        )}
                        <p
                          className="mt-2 text-sm leading-relaxed"
                          style={{ color: palette.text, opacity: 0.85 }}
                        >
                          {entry.message}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
