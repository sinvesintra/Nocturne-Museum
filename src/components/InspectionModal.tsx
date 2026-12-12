import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Play,
  Pause,
  RotateCw,
} from 'lucide-react';
import { ArtistRoom, Artwork, FrameStyle } from '../types/museum';
import { GALLERY_WINGS } from '../data/defaultExhibition';
import { getFrameContainerStyle, getMatPaddingClass } from './GalleryFrame';
import { SculptureInspectorCanvas } from './SculptureInspectorCanvas';
import { drawProceduralVideoFrame } from '../three/proceduralMedia';
import { deriveRoomThemePalette } from '../utils/theme';

interface InspectionModalProps {
  artwork: Artwork | null;
  artworks: Artwork[];
  rooms: ArtistRoom[];
  onClose: () => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onFilterByArtist: (artist: string) => void;
  canEdit: boolean;
  onEditArtwork: (artwork: Artwork) => void;
}

const FRAME_LABELS: Record<FrameStyle, string> = {
  'antique-brass': 'Moonlit Brushed Pewter',
  'shou-sugi-ban': 'Charred Indigo Wood',
  'matte-obsidian': 'Matte Abyssal Frame',
  'backlit-floating': 'Backlit Halo',
};

export const InspectionModal: React.FC<InspectionModalProps> = ({
  artwork,
  artworks,
  rooms,
  onClose,
  onSelectArtwork,
  onFilterByArtist,
  canEdit,
  onEditArtwork,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [autoRotate3D, setAutoRotate3D] = useState(true);

  const panOrigin = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const procCanvasRef = useRef<HTMLCanvasElement>(null);

  const currentIndex = artwork ? artworks.findIndex((a) => a.id === artwork.id) : -1;
  const prevArtwork = currentIndex > 0 ? artworks[currentIndex - 1] : null;
  const nextArtwork =
    currentIndex >= 0 && currentIndex < artworks.length - 1
      ? artworks[currentIndex + 1]
      : null;

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === artwork?.roomId) ?? rooms[0],
    [rooms, artwork?.roomId]
  );

  const palette = useMemo(
    () => deriveRoomThemePalette(activeRoom.aesthetic),
    [activeRoom.aesthetic]
  );

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setVideoPlaying(true);
    setAutoRotate3D(true);
  }, [artwork?.id]);

  // Animate procedural generative video canvas inside InspectionModal when viewing a generative video preset
  useEffect(() => {
    if (!artwork || artwork.kind !== 'video' || artwork.videoUrl) return;
    const canvas = procCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let start = performance.now();
    let elapsedAccum = 0;

    const renderLoop = (now: number) => {
      const dt = (now - start) / 1000;
      start = now;
      if (videoPlaying) {
        elapsedAccum += dt;
      }
      drawProceduralVideoFrame(
        ctx,
        canvas.width,
        canvas.height,
        artwork.videoPreset ?? 'cobalt-pulse',
        elapsedAccum,
        activeRoom.aesthetic.accentColor,
        activeRoom.aesthetic.secondaryAccentColor
      );
      frameId = requestAnimationFrame(renderLoop);
    };

    frameId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(frameId);
  }, [artwork, videoPlaying, activeRoom.aesthetic]);

  useEffect(() => {
    if (!artwork) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && prevArtwork) {
        e.preventDefault();
        onSelectArtwork(prevArtwork);
      } else if (e.key === 'ArrowRight' && nextArtwork) {
        e.preventDefault();
        onSelectArtwork(nextArtwork);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [artwork, prevArtwork, nextArtwork, onClose, onSelectArtwork]);

  if (!artwork) return null;

  const isCollage = artwork.kind === 'collage';
  const isVideo = artwork.kind === 'video';
  const is3D = artwork.kind === 'sculpture-3d' || artwork.kind === 'installation';

  const adjustZoom = (delta: number) => {
    if (!isCollage) return;
    setZoom((prev) => {
      const next = Math.min(Math.max(Number((prev + delta).toFixed(2)), 1), 4);
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isCollage) return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.25 : -0.25;
    adjustZoom(step);
  };

  const handlePointerDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCollage || zoom <= 1) return;
    setIsPanning(true);
    panOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isCollage || !isPanning || zoom <= 1) return;
    const dx = e.clientX - panOrigin.current.x;
    const dy = e.clientY - panOrigin.current.y;
    const maxOffset = (zoom - 1) * 260;
    setPan({
      x: Math.min(Math.max(panOrigin.current.panX + dx, -maxOffset), maxOffset),
      y: Math.min(Math.max(panOrigin.current.panY + dy, -maxOffset), maxOffset),
    });
  };

  const handlePointerUp = () => {
    setIsPanning(false);
  };

  const handleDoubleClick = () => {
    if (!isCollage) return;
    if (zoom > 1) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(2.2);
    }
  };

  const wingObj = GALLERY_WINGS.find((w) => w.id === artwork.wing);
  const frameSpec = getFrameContainerStyle(artwork.frameStyle);
  const matClass = getMatPaddingClass(artwork.matStyle);
  const shadowClass = palette.isLight ? 'frame-ao-shadow-light' : 'frame-ao-shadow';

  return (
    <AnimatePresence>
      <motion.div
        key="inspection-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.28 }}
        role="dialog"
        aria-modal="true"
        aria-label={`Inspecting ${artwork.title} by ${artwork.artist}`}
        className="fixed inset-0 z-50 flex flex-col lg:flex-row overflow-hidden"
        style={{
          backgroundColor: palette.isLight ? 'rgba(248, 247, 243, 0.98)' : `${palette.bg}f8`,
          color: palette.text,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspection view"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 z-30 inline-flex items-center gap-2 px-3.5 py-2 border text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-80 focus-visible:outline-none"
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.text,
          }}
        >
          <span>Exit View</span>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Left / Center Inspection Stage */}
        <div
          onWheel={handleWheelZoom}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`relative flex-1 h-[55vh] lg:h-full flex items-center justify-center p-6 sm:p-12 overflow-hidden select-none ${
            isCollage
              ? zoom > 1
                ? isPanning
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-zoom-in'
              : ''
          }`}
        >
          {!palette.isLight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 54% 64% at 50% 45%, ${palette.accent}33 0%, ${palette.secondaryAccent}0d 44%, transparent 74%)`,
              }}
            />
          )}

          {is3D ? (
            <div className="relative w-full h-full max-w-[720px] max-h-[68vh]">
              <SculptureInspectorCanvas
                artwork={artwork}
                aesthetic={activeRoom.aesthetic}
                autoRotate={autoRotate3D}
              />
            </div>
          ) : isVideo ? (
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-full max-w-[780px] ${shadowClass} border p-2`}
              style={{
                backgroundColor: palette.isLight ? '#FFFFFF' : '#060810',
                borderColor: palette.border,
              }}
            >
              {artwork.videoUrl ? (
                <video
                  src={artwork.videoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full max-h-[50vh] lg:max-h-[68vh] bg-black block"
                />
              ) : (
                <canvas
                  ref={procCanvasRef}
                  width={960}
                  height={540}
                  className="w-full aspect-video bg-black block"
                />
              )}
            </motion.div>
          ) : (
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative will-change-transform"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: isPanning ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div
                className={`${shadowClass} ${frameSpec.outerClass}`}
                style={
                  palette.isLight && artwork.frameStyle === 'backlit-floating'
                    ? { background: '#E5E2DC', padding: '4px' }
                    : frameSpec.outerStyle
                }
              >
                <div className={`${frameSpec.innerRabbetClass} ${matClass}`}>
                  <img
                    src={artwork.imageUrl}
                    alt={`${artwork.title} by ${artwork.artist}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="max-h-[42vh] lg:max-h-[74vh] max-w-[82vw] lg:max-w-[54vw] w-auto h-auto object-contain block"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* Bottom Stage Controls */}
          <div
            className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 border shadow-2xl"
            style={{
              backgroundColor: palette.surfaceDeep,
              borderColor: palette.border,
            }}
          >
            <button
              type="button"
              disabled={!prevArtwork}
              onClick={() => prevArtwork && onSelectArtwork(prevArtwork)}
              aria-label="Previous artifact"
              className="p-2 disabled:opacity-25 disabled:cursor-not-allowed transition-opacity hover:opacity-80"
              style={{ color: palette.mutedText }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="h-4 w-px" style={{ backgroundColor: palette.border }} />

            {isCollage && (
              <>
                <button
                  type="button"
                  onClick={() => adjustZoom(-0.35)}
                  disabled={zoom <= 1}
                  aria-label="Zoom out"
                  className="p-2 disabled:opacity-25 disabled:cursor-not-allowed transition-opacity hover:opacity-80"
                  style={{ color: palette.mutedText }}
                >
                  <ZoomOut className="w-4 h-4" />
                </button>

                <span
                  className="px-2 font-mono tabular-nums text-xs min-w-[54px] text-center"
                  style={{ color: palette.text }}
                >
                  {Math.round(zoom * 100)}%
                </span>

                <button
                  type="button"
                  onClick={() => adjustZoom(0.35)}
                  disabled={zoom >= 4}
                  aria-label="Zoom in"
                  className="p-2 disabled:opacity-25 disabled:cursor-not-allowed transition-opacity hover:opacity-80"
                  style={{ color: palette.mutedText }}
                >
                  <ZoomIn className="w-4 h-4" />
                </button>

                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    aria-label="Reset zoom"
                    className="p-2 transition-colors"
                    style={{ color: palette.secondaryAccent }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}

            {isVideo && !artwork.videoUrl && (
              <button
                type="button"
                onClick={() => setVideoPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-[0.12em]"
                style={{ color: palette.text }}
              >
                {videoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Loop</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Play Loop</span>
                  </>
                )}
              </button>
            )}

            {is3D && (
              <button
                type="button"
                onClick={() => setAutoRotate3D((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-[0.12em]"
                style={{
                  color: autoRotate3D ? palette.secondaryAccent : palette.mutedText,
                }}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{autoRotate3D ? 'Auto-Orbit On' : 'Auto-Orbit Off'}</span>
              </button>
            )}

            <div className="h-4 w-px" style={{ backgroundColor: palette.border }} />

            <button
              type="button"
              disabled={!nextArtwork}
              onClick={() => nextArtwork && onSelectArtwork(nextArtwork)}
              aria-label="Next artifact"
              className="p-2 disabled:opacity-25 disabled:cursor-not-allowed transition-opacity hover:opacity-80"
              style={{ color: palette.mutedText }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Panel: Museum Wall Placard */}
        <aside
          className="w-full lg:w-[420px] xl:w-[460px] h-[45vh] lg:h-full border-t lg:border-t-0 lg:border-l overflow-y-auto museum-scroll p-6 sm:p-10 lg:pt-20 flex flex-col justify-between"
          style={{
            backgroundColor: palette.surfaceDeep,
            borderColor: palette.border,
          }}
        >
          <div>
            <div
              className="relative p-6 sm:p-7 border"
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border,
              }}
            >
              <div
                className="flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums uppercase tracking-[0.18em]"
                style={{ color: palette.mutedText }}
              >
                <span>{artwork.accessionNumber}</span>
                <span className="truncate">
                  {activeRoom.roomTitle} ·{' '}
                  {artwork.placement === 'pedestal'
                    ? 'Rotunda Pedestal'
                    : wingObj
                    ? wingObj.name
                    : 'Gallery Elevation'}
                </span>
              </div>

              <h2
                className="mt-4 font-serif text-3xl sm:text-[2.1rem] leading-[1.15] font-normal"
                style={{ color: palette.text }}
              >
                {artwork.title}
              </h2>

              <div
                className="mt-3 flex flex-wrap items-center gap-2 text-sm"
                style={{ color: palette.secondaryAccent }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onFilterByArtist(artwork.artist);
                    onClose();
                  }}
                  className="font-serif italic text-lg hover:underline transition-opacity text-left"
                  title={`View all catalogued works by ${artwork.artist}`}
                >
                  {artwork.artist}
                </button>
                <span aria-hidden="true" style={{ color: palette.mutedText }}>
                  ·
                </span>
                <span
                  className="font-mono tabular-nums text-xs"
                  style={{ color: palette.mutedText }}
                >
                  {artwork.year}
                </span>
              </div>

              <dl
                className="mt-6 pt-5 border-t space-y-3.5 text-xs"
                style={{ borderColor: palette.borderSubtle }}
              >
                <div>
                  <dt
                    className="uppercase tracking-[0.16em] mb-1"
                    style={{ color: palette.mutedText }}
                  >
                    Medium &amp; Format
                  </dt>
                  <dd
                    className="leading-relaxed text-[13px]"
                    style={{ color: palette.text, opacity: 0.9 }}
                  >
                    {artwork.medium}
                  </dd>
                </div>

                <div
                  className="grid grid-cols-2 gap-4 pt-2 border-t"
                  style={{ borderColor: palette.borderSubtle }}
                >
                  <div>
                    <dt
                      className="uppercase tracking-[0.16em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Dimensions
                    </dt>
                    <dd
                      className="font-mono tabular-nums"
                      style={{ color: palette.text, opacity: 0.85 }}
                    >
                      {artwork.dimensions}
                    </dd>
                  </div>
                  <div>
                    <dt
                      className="uppercase tracking-[0.16em] mb-1"
                      style={{ color: palette.mutedText }}
                    >
                      Presentation
                    </dt>
                    <dd style={{ color: palette.text, opacity: 0.85 }}>
                      {is3D
                        ? artwork.hasVitrine
                          ? 'Glass Vitrine Pedestal'
                          : 'Open Museum Pedestal'
                        : isVideo
                        ? 'Framed Architectural Monitor'
                        : FRAME_LABELS[artwork.frameStyle]}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="mt-7">
              <h3
                className="text-[11px] uppercase tracking-[0.22em] mb-3"
                style={{ color: palette.mutedText }}
              >
                Curatorial Provenance &amp; Note
              </h3>
              <p
                className="text-sm sm:text-[15px] leading-[1.78]"
                style={{ color: palette.text, opacity: 0.86 }}
              >
                {artwork.artistNote}
              </p>
            </div>

            {canEdit && (
              <div
                className="mt-7 pt-5 border-t"
                style={{ borderColor: palette.borderSubtle }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditArtwork(artwork);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs uppercase tracking-[0.14em] transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: palette.hoverBg,
                    borderColor: palette.accent,
                    color: palette.secondaryAccent,
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Accession Record</span>
                </button>
              </div>
            )}
          </div>

          <div
            className="mt-8 pt-4 border-t flex items-center justify-between text-[11px] uppercase tracking-[0.16em]"
            style={{ borderColor: palette.borderSubtle, color: palette.mutedText }}
          >
            <span>
              {is3D
                ? 'Drag to Orbit 360° · Scroll to Zoom'
                : isVideo
                ? 'Time-Based Exhibition Work'
                : 'Scroll or Double-Click to Zoom'}
            </span>
            <span className="font-mono tabular-nums">
              {currentIndex + 1} / {artworks.length}
            </span>
          </div>
        </aside>
      </motion.div>
    </AnimatePresence>
  );
};
