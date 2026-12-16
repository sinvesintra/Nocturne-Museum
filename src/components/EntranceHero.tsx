import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { ArtistRoom, Artwork, ExhibitionConfig } from '../types/museum';
import { deriveRoomThemePalette } from '../utils/theme';

interface EntranceHeroProps {
  exhibition: ExhibitionConfig;
  activeRoom: ArtistRoom;
  rooms: ArtistRoom[];
  leadArtwork: Artwork | undefined;
  artistNames: string[];
  totalWorks: number;
  onEnterExhibition: (roomId?: string) => void;
  onInspectLead: (artwork: Artwork) => void;
  onOpenGuestbook: () => void;
}

export const EntranceHero: React.FC<EntranceHeroProps> = ({
  exhibition,
  activeRoom,
  rooms,
  leadArtwork,
  artistNames,
  totalWorks,
  onEnterExhibition,
  onInspectLead,
  onOpenGuestbook,
}) => {
  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  return (
    <section
      aria-label="Exhibition Foyer"
      className="relative min-h-[100dvh] w-full pt-20 sm:pt-24 pb-12 sm:pb-16 px-4 sm:px-12 lg:px-20 flex flex-col justify-center overflow-hidden transition-colors duration-300"
      style={{
        backgroundColor: palette.bg,
        backgroundImage: palette.isLight
          ? `linear-gradient(180deg, #F6F4EF 0%, ${palette.bg} 100%)`
          : `radial-gradient(ellipse 65% 58% at 50% 18%, ${palette.accent}33 0%, ${activeRoom.aesthetic.wallColor}66 48%, transparent 82%), linear-gradient(180deg, ${activeRoom.aesthetic.wallColor}55 0%, ${palette.bg} 78%)`,
      }}
    >
      {/* Subtle Sacred Radial Line Geometry (dark rooms only; plain white gallery stays uncluttered) */}
      {!palette.isLight && (
        <>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
          >
            <g fill="none" stroke={palette.accent} strokeWidth="1">
              {Array.from({ length: 14 }).map((_, idx) => (
                <ellipse
                  key={idx}
                  cx="960"
                  cy="450"
                  rx={160 + idx * 75}
                  ry={260 + idx * 85}
                  opacity={0.45 - idx * 0.025}
                />
              ))}
            </g>
          </svg>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[78vh]"
            style={{
              background: `radial-gradient(ellipse 46% 58% at 50% -6%, ${palette.accent}44 0%, ${palette.secondaryAccent}14 45%, transparent 78%)`,
            }}
          />
        </>
      )}

      <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        {/* Left Column: Curatorial Foyer Typography */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 flex flex-col items-start"
        >
          <p
            className="text-xs uppercase tracking-[0.24em] mb-5"
            style={{ color: palette.secondaryAccent }}
          >
            {exhibition.seasonLabel} · {totalWorks} Artifacts Across {rooms.length}{' '}
            {rooms.length === 1 ? 'Room' : 'Rooms'}
          </p>

          <h1
            className="font-serif text-4xl sm:text-5xl lg:text-[3.75rem] leading-[1.08] font-normal tracking-[-0.01em]"
            style={{ textWrap: 'balance', color: palette.text }}
          >
            {exhibition.title}
          </h1>

          <p
            className="mt-4 text-xs sm:text-sm uppercase tracking-[0.18em]"
            style={{ color: palette.mutedText }}
          >
            {exhibition.subtitle}
          </p>

          <div
            className="w-full max-w-xl border-t my-7"
            style={{ borderColor: palette.border }}
          />

          <p
            className="max-w-xl text-[15px] sm:text-base leading-[1.75] font-normal"
            style={{ color: palette.text, opacity: palette.isLight ? 0.88 : 0.85 }}
          >
            {exhibition.curatorialStatement}
          </p>

          {artistNames.length > 0 && (
            <div className="mt-6 max-w-xl">
              <span
                className="block text-[11px] uppercase tracking-[0.2em] mb-1.5"
                style={{ color: palette.mutedText }}
              >
                Exhibiting Artists
              </span>
              <p
                className="font-serif italic text-lg leading-snug"
                style={{ color: palette.secondaryAccent }}
              >
                {artistNames.join('  ·  ')}
              </p>
            </div>
          )}

          {/* Direct Gallery Entry */}
          {rooms.length > 0 && (
            <div className="mt-8 w-full max-w-xl">
              <span
                className="block text-[10px] font-mono uppercase tracking-[0.22em] mb-3"
                style={{ color: palette.mutedText }}
              >
                Exhibition Galleries
              </span>
              <div className="flex flex-wrap gap-2.5">
                {rooms.map((room) => {
                  const isSelected = room.id === activeRoom.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onEnterExhibition(room.id)}
                      className="px-4 py-2.5 border text-left transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? palette.isLight
                            ? palette.hoverBg
                            : `${palette.accent}28`
                          : palette.surface,
                        borderColor: isSelected ? palette.accent : palette.border,
                      }}
                    >
                      <span
                        className="block text-xs font-medium"
                        style={{ color: palette.text }}
                      >
                        {room.roomTitle}
                      </span>
                      <span
                        className="block text-[10px] uppercase tracking-[0.14em] mt-0.5"
                        style={{ color: palette.mutedText }}
                      >
                        {room.artistName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => onEnterExhibition(rooms.length > 0 ? activeRoom.id : undefined)}
              className="group inline-flex items-center gap-3 px-7 py-3.5 text-xs font-medium uppercase tracking-[0.18em] transition-opacity hover:opacity-90"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentText,
              }}
            >
              <span>
                {rooms.length > 0 ? `Enter ${activeRoom.roomTitle}` : 'View Galleries'}
              </span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onOpenGuestbook}
              className="inline-flex items-center gap-2 py-2 text-xs uppercase tracking-[0.16em] border-b border-transparent transition-opacity hover:opacity-80"
              style={{ color: palette.mutedText }}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Visitor Ledger</span>
            </button>
          </div>
        </motion.div>

        {/* Right Column: Spotlighted Centerpiece Collage */}
        {leadArtwork && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.95, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col items-center"
          >
            <div className="relative pt-8 pb-4 px-4 sm:px-6 flex flex-col items-center">
              {!palette.isLight && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(ellipse 64% 70% at 50% 45%, ${palette.accent}55 0%, ${palette.secondaryAccent}14 46%, transparent 76%)`,
                  }}
                />
              )}

              <button
                type="button"
                onClick={() => onInspectLead(leadArtwork)}
                className="group relative text-left focus-visible:outline-none"
                aria-label={`Inspect featured work: ${leadArtwork.title} by ${leadArtwork.artist}`}
              >
                <div
                  className={`relative p-[4px] ${
                    palette.isLight ? 'frame-ao-shadow-light' : 'frame-ao-shadow'
                  } transition-transform duration-300 group-hover:scale-[1.015]`}
                  style={{
                    background: palette.isLight
                      ? '#D6D2C9'
                      : `linear-gradient(155deg, ${palette.accent} 0%, ${activeRoom.aesthetic.wallColor} 48%, ${palette.secondaryAccent} 100%)`,
                    boxShadow: palette.isLight
                      ? '0 18px 44px rgba(20, 20, 24, 0.14)'
                      : `0 0 42px ${palette.accent}44, 0 24px 64px rgba(0, 1, 12, 0.9)`,
                  }}
                >
                  <div className="p-1" style={{ backgroundColor: palette.bg }}>
                    <div
                      className="relative overflow-hidden w-[220px] sm:w-[255px] aspect-[9/16]"
                      style={{ backgroundColor: palette.bg }}
                    >
                      <img
                        src={leadArtwork.imageUrl}
                        alt={`${leadArtwork.title} by ${leadArtwork.artist}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                      />
                    </div>
                  </div>
                </div>
              </button>

              <div className="mt-5 text-center">
                <p
                  className="font-serif italic text-base"
                  style={{ color: palette.text }}
                >
                  {leadArtwork.title}
                </p>
                <p
                  className="mt-1 text-[11px] uppercase tracking-[0.18em]"
                  style={{ color: palette.mutedText }}
                >
                  {leadArtwork.artist} · {leadArtwork.year}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <div
        className="relative z-10 max-w-6xl mx-auto w-full mt-12 pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-[11px] uppercase tracking-[0.18em]"
        style={{ borderColor: palette.border, color: palette.mutedText }}
      >
        <span>{exhibition.curatorCredit}</span>
        <span>Collages · Video Art · 3D Sculptures · Customizable Artist Rooms</span>
      </div>
    </section>
  );
};
