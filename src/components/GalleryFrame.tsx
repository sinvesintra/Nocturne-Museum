import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Pencil, Sparkles } from 'lucide-react';
import { Artwork, FrameStyle, MatStyle } from '../types/museum';

interface GalleryFrameProps {
  artwork: Artwork;
  onInspect: (artwork: Artwork) => void;
  curatorMode: boolean;
  onEditArtwork?: (artwork: Artwork) => void;
  onMoveArtwork?: (id: string, direction: 'prev' | 'next') => void;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
}

export function getFrameContainerStyle(frameStyle: FrameStyle): {
  outerClass: string;
  outerStyle: React.CSSProperties;
  innerRabbetClass: string;
} {
  switch (frameStyle) {
    case 'antique-brass':
      return {
        outerClass: 'p-[11px] sm:p-[13px]',
        outerStyle: {
          background:
            'linear-gradient(135deg, #B8C6DB 0%, #4E5B73 30%, #DCE6F5 55%, #3D485E 82%, #8EA0BC 100%)',
          boxShadow:
            'inset 0 1px 1px rgba(228, 236, 250, 0.45), inset 0 -1px 2px rgba(0, 0, 0, 0.7)',
        },
        innerRabbetClass: 'border border-[#161E38]',
      };
    case 'shou-sugi-ban':
      return {
        outerClass: 'p-[13px] sm:p-[16px]',
        outerStyle: {
          background:
            'repeating-linear-gradient(90deg, #161214 0px, #0E0B0C 3px, #1D1719 6px, #0A0809 9px)',
          boxShadow:
            'inset 0 1px 0 rgba(226, 151, 163, 0.12), inset 0 -2px 4px rgba(0, 0, 0, 0.9), 0 0 0 1px #0D0B0C',
        },
        innerRabbetClass: 'border border-[#241B1E]',
      };
    case 'matte-obsidian':
      return {
        outerClass: 'p-[9px] sm:p-[11px]',
        outerStyle: {
          background: 'linear-gradient(160deg, #1A1517 0%, #0D0B0C 60%, #141012 100%)',
          boxShadow:
            'inset 0 1px 0 rgba(242, 232, 234, 0.12), 0 0 0 1px rgba(216, 122, 136, 0.22)',
        },
        innerRabbetClass: 'border border-[#0D0B0C]',
      };
    case 'backlit-floating':
      return {
        outerClass: 'p-[2px]',
        outerStyle: {
          background: 'linear-gradient(135deg, #8C3544 0%, #E297A3 100%)',
          boxShadow:
            '0 0 38px rgba(140, 53, 68, 0.35), 0 0 14px rgba(226, 151, 163, 0.25)',
        },
        innerRabbetClass: 'border border-[#0D0B0C]',
      };
  }
}

export function getMatPaddingClass(matStyle: MatStyle): string {
  switch (matStyle) {
    case 'cream':
      return 'p-5 sm:p-7 bg-[#EFE8EA] shadow-[inset_0_2px_6px_rgba(0,0,0,0.22)]';
    case 'charcoal':
      return 'p-5 sm:p-7 bg-[#141214] shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)]';
    case 'none':
    default:
      return 'p-0 bg-[#0D0B0C]';
  }
}

export const GalleryFrame: React.FC<GalleryFrameProps> = ({
  artwork,
  onInspect,
  curatorMode,
  onEditArtwork,
  onMoveArtwork,
  canMovePrev = false,
  canMoveNext = false,
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  const frameSpec = getFrameContainerStyle(artwork.frameStyle);
  const matClass = getMatPaddingClass(artwork.matStyle);

  // Dimension sizing tailored to aspect ratio for cohesive gallery hanging scale
  const sizeClass =
    artwork.aspectRatio === 'landscape'
      ? 'w-[300px] sm:w-[390px] md:w-[440px] aspect-[4/3]'
      : artwork.aspectRatio === 'square'
      ? 'w-[270px] sm:w-[330px] md:w-[365px] aspect-square'
      : 'w-[250px] sm:w-[300px] md:w-[330px] aspect-[3/4]';

  const baseSpot = Math.min(Math.max(artwork.spotlightIntensity ?? 1, 0.3), 1.5);
  const washAlpha = (0.13 * baseSpot).toFixed(3);
  const outerWashAlpha = (0.045 * baseSpot).toFixed(3);

  return (
    <article
      className="group relative flex flex-col items-center shrink-0 select-none pt-14 pb-6 px-3 sm:px-6"
      aria-label={`${artwork.title} by ${artwork.artist}`}
    >
      {/* Overhead Radial Spotlight Cone & Soft Wall Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[145%] h-[115%] transition-opacity duration-500 opacity-85 group-hover:opacity-100"
        style={{
          background: `radial-gradient(ellipse 46% 52% at 50% 10%, rgba(245, 208, 138, ${washAlpha}) 0%, rgba(212, 175, 55, ${outerWashAlpha}) 48%, transparent 76%)`,
        }}
      />

      {/* Subtle Ceiling Track Fixture Dot */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-12 h-[2px] bg-gradient-to-r from-transparent via-[#F5D08A]/35 to-transparent"
      />

      {/* Framed Artwork Interactive Button */}
      <button
        type="button"
        onClick={() => onInspect(artwork)}
        className="relative text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-8 focus-visible:ring-offset-[#0D0E10]"
        aria-label={`Inspect ${artwork.title} by ${artwork.artist}`}
      >
        <div
          className={`relative frame-ao-shadow transition-transform duration-300 ease-out group-hover:-translate-y-1 ${frameSpec.outerClass}`}
          style={frameSpec.outerStyle}
        >
          <div className={`${frameSpec.innerRabbetClass} ${matClass}`}>
            <div
              className={`relative overflow-hidden bg-[#0D0E10] ${sizeClass} ${
                artwork.matStyle !== 'none'
                  ? 'shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                  : ''
              }`}
            >
              {!imageFailed ? (
                <img
                  src={artwork.imageUrl}
                  alt={`${artwork.title} — ${artwork.medium}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#15171A] to-[#090A0C] border border-[#F2EFE9]/10">
                  <Sparkles className="w-6 h-6 text-[#D4AF37]/60 mb-3" aria-hidden="true" />
                  <p className="font-serif text-lg text-[#F2EFE9]">{artwork.title}</p>
                  <p className="text-xs text-[#8E8D8A] mt-1">{artwork.artist}</p>
                </div>
              )}

              {/* Subtle warm gallery glass sheen on hover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/0 to-[#F5D08A]/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />
            </div>
          </div>
        </div>
      </button>

      {/* Curator Mode Wall Controls */}
      {curatorMode && (
        <div className="relative z-20 mt-4 flex items-center gap-1.5 bg-[#15171A]/95 border border-[#D4AF37]/35 px-2.5 py-1.5 shadow-lg">
          <button
            type="button"
            disabled={!canMovePrev}
            onClick={() => onMoveArtwork?.(artwork.id, 'prev')}
            className="p-1.5 text-[#F2EFE9]/80 hover:text-[#F5D08A] disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
            title="Move left on wall"
            aria-label={`Move ${artwork.title} left`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEditArtwork?.(artwork)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] text-[#F5D08A] hover:bg-[#D4AF37]/15 transition-colors whitespace-nowrap"
          >
            <Pencil className="w-3 h-3" aria-hidden="true" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            disabled={!canMoveNext}
            onClick={() => onMoveArtwork?.(artwork.id, 'next')}
            className="p-1.5 text-[#F2EFE9]/80 hover:text-[#F5D08A] disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
            title="Move right on wall"
            aria-label={`Move ${artwork.title} right`}
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Illuminated Museum Wall Placard */}
      <button
        type="button"
        onClick={() => onInspect(artwork)}
        className="relative z-10 mt-6 w-full max-w-[300px] text-left px-4 py-3 bg-[#15171A]/75 border border-[#F2EFE9]/8 hover:border-[#D4AF37]/35 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono tabular-nums text-[10px] tracking-[0.16em] text-[#8E8D8A]">
            {artwork.accessionNumber}
          </span>
          <span className="font-mono tabular-nums text-[10px] tracking-[0.14em] text-[#8E8D8A]">
            {artwork.year}
          </span>
        </div>
        <h3 className="mt-1 font-serif text-lg leading-snug text-[#F2EFE9] group-hover:text-[#F5D08A] transition-colors truncate">
          {artwork.title}
        </h3>
        <p className="mt-0.5 text-xs text-[#8E8D8A] truncate">
          {artwork.artist} · <span className="text-[#8E8D8A]/75">{artwork.dimensions}</span>
        </p>
      </button>
    </article>
  );
};
