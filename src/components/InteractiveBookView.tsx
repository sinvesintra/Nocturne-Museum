import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  X,
  Type,
  Lock,
} from 'lucide-react';
import { Artwork, BookChapter } from '../types/museum';
import { RoomThemePalette } from '../utils/theme';

interface InteractiveBookViewProps {
  artwork: Artwork;
  palette: RoomThemePalette;
  canEdit: boolean;
  isSignedIn: boolean;
  onUpdateBook?: (updated: Artwork) => void;
  onRequestAuth?: () => void;
}

interface FolioPage {
  pageNumber: number;
  chapterId: string;
  chapterIndex: number;
  chapterTitle: string;
  epigraph?: string;
  isChapterStart: boolean;
  paragraphs: string[];
}

function paginateChapters(artwork: Artwork): FolioPage[] {
  const chapters: BookChapter[] =
    artwork.bookChapters && artwork.bookChapters.length > 0
      ? artwork.bookChapters
      : [
          {
            id: 'ch-default',
            title: artwork.title,
            epigraph: artwork.bookSubtitle || undefined,
            body:
              artwork.artistNote ||
              'This bound volume awaits its opening chapter. Owners of this gallery may compose and append chapters directly.',
          },
        ];

  const pages: FolioPage[] = [];
  let pageNum = 1;

  chapters.forEach((ch, chIdx) => {
    const rawParas = (ch.body || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const blocks = rawParas.length > 0 ? rawParas : [''];
    const maxCharsPerPage = 660;
    let bucket: string[] = [];
    let bucketChars = 0;
    let isFirst = true;

    const flush = () => {
      pages.push({
        pageNumber: pageNum++,
        chapterId: ch.id,
        chapterIndex: chIdx,
        chapterTitle: ch.title || `Chapter ${chIdx + 1}`,
        epigraph: isFirst ? ch.epigraph : undefined,
        isChapterStart: isFirst,
        paragraphs: bucket,
      });
      bucket = [];
      bucketChars = 0;
      isFirst = false;
    };

    blocks.forEach((para) => {
      if (bucket.length > 0 && bucketChars + para.length > maxCharsPerPage) {
        flush();
      }
      if (para.length > maxCharsPerPage * 1.15) {
        // Split very long paragraph cleanly along sentence boundaries
        const sentences = para.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [para];
        let chunk = '';
        sentences.forEach((sent) => {
          if (chunk.length + sent.length > maxCharsPerPage && chunk.length > 0) {
            bucket.push(chunk.trim());
            flush();
            chunk = sent;
          } else {
            chunk += sent;
          }
        });
        if (chunk.trim()) {
          bucket.push(chunk.trim());
          bucketChars += chunk.length;
        }
      } else {
        bucket.push(para);
        bucketChars += para.length;
      }
    });

    if (bucket.length > 0 || isFirst) {
      flush();
    }
  });

  return pages;
}

export const InteractiveBookView: React.FC<InteractiveBookViewProps> = ({
  artwork,
  palette,
  canEdit,
  isSignedIn,
  onUpdateBook,
  onRequestAuth,
}) => {
  const [isOpenCover, setIsOpenCover] = useState(false);
  const [pageIdx, setPageIdx] = useState(0); // current left/mobile page index
  const [tocOpen, setTocOpen] = useState(false);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [editingPanelOpen, setEditingPanelOpen] = useState(false);

  const [draftChapters, setDraftChapters] = useState<BookChapter[]>(
    () => artwork.bookChapters ?? []
  );
  const [editingChapterIdx, setEditingChapterIdx] = useState<number>(0);
  const [draftSubtitle, setDraftSubtitle] = useState(artwork.bookSubtitle ?? '');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const swipeOriginRef = React.useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    setIsOpenCover(false);
    setPageIdx(0);
    setTocOpen(false);
    setEditingPanelOpen(false);
    setDraftChapters(
      artwork.bookChapters && artwork.bookChapters.length > 0
        ? artwork.bookChapters
        : [
            {
              id: `ch-${Date.now()}`,
              title: 'Chapter I',
              epigraph: '',
              body: artwork.artistNote || '',
            },
          ]
    );
    setDraftSubtitle(artwork.bookSubtitle ?? '');
    setEditingChapterIdx(0);
  }, [artwork.id, artwork.bookChapters, artwork.bookSubtitle, artwork.artistNote]);

  const pages = useMemo(() => paginateChapters(artwork), [artwork]);
  const coverColor = artwork.bookCoverColor || palette.accent || '#5E212B';

  const chapterStartPages = useMemo(() => {
    const map = new Map<string, number>();
    pages.forEach((p, idx) => {
      if (p.isChapterStart && !map.has(p.chapterId)) {
        map.set(p.chapterId, idx);
      }
    });
    return map;
  }, [pages]);

  const safePageIdx = Math.min(pageIdx, Math.max(pages.length - 1, 0));
  const leftSpreadIdx = safePageIdx % 2 === 0 ? safePageIdx : Math.max(0, safePageIdx - 1);
  const leftPage = pages[leftSpreadIdx];
  const rightPage = pages[leftSpreadIdx + 1] ?? null;
  const mobilePage = pages[safePageIdx];

  const isDesktopSpread = () =>
    typeof window !== 'undefined' && window.innerWidth >= 768;

  const goPrev = () => {
    const step = isDesktopSpread() ? 2 : 1;
    if (safePageIdx === 0) {
      setIsOpenCover(false);
      return;
    }
    setPageIdx((p) => Math.max(0, p - step));
  };

  const goNext = () => {
    const step = isDesktopSpread() ? 2 : 1;
    setPageIdx((p) => Math.min(Math.max(pages.length - 1, 0), p + step));
  };

  useEffect(() => {
    if (!isOpenCover || editingPanelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const bodyTextClass =
    fontScale === 'sm'
      ? 'text-[13px] leading-[1.72]'
      : fontScale === 'lg'
      ? 'text-[16px] leading-[1.82]'
      : 'text-[14.5px] leading-[1.78]';

  const handleOpenEditor = (addNew: boolean) => {
    if (!canEdit) {
      if (!isSignedIn && onRequestAuth) {
        onRequestAuth();
      }
      return;
    }
    const baseChapters: BookChapter[] =
      artwork.bookChapters && artwork.bookChapters.length > 0
        ? [...artwork.bookChapters]
        : [
            {
              id: `ch-${Date.now()}`,
              title: 'Chapter I',
              epigraph: '',
              body: artwork.artistNote || '',
            },
          ];

    if (addNew) {
      const nextChapter: BookChapter = {
        id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `Chapter ${baseChapters.length + 1}`,
        epigraph: '',
        body: '',
      };
      const updated = [...baseChapters, nextChapter];
      setDraftChapters(updated);
      setEditingChapterIdx(updated.length - 1);
    } else {
      const currentChapterId = (mobilePage ?? leftPage)?.chapterId;
      const foundIdx = baseChapters.findIndex((c) => c.id === currentChapterId);
      setDraftChapters(baseChapters);
      setEditingChapterIdx(foundIdx >= 0 ? foundIdx : 0);
    }
    setDraftSubtitle(artwork.bookSubtitle ?? '');
    setIsOpenCover(true);
    setEditingPanelOpen(true);
  };

  const updateChapterAt = (idx: number, patch: Partial<BookChapter>) => {
    setDraftChapters((prev) =>
      prev.map((ch, i) => (i === idx ? { ...ch, ...patch } : ch))
    );
  };

  const moveDraftChapter = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftChapters.length) return;
    setDraftChapters((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
    setEditingChapterIdx(target);
  };

  const deleteDraftChapter = (idx: number) => {
    if (draftChapters.length <= 1) return;
    setDraftChapters((prev) => prev.filter((_, i) => i !== idx));
    setEditingChapterIdx((curr) => Math.max(0, curr >= idx ? curr - 1 : curr));
  };

  const handleSaveBookChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateBook) return;
    const cleaned = draftChapters
      .map((ch, idx) => ({
        id: ch.id || `ch-${Date.now()}-${idx}`,
        title: ch.title.trim() || `Chapter ${idx + 1}`,
        epigraph: ch.epigraph?.trim() || undefined,
        body: ch.body.trim(),
      }))
      .slice(0, 30);

    onUpdateBook({
      ...artwork,
      bookSubtitle: draftSubtitle.trim() || undefined,
      bookChapters: cleaned,
    });
    setSaveFeedback('Volume updated and archived.');
    window.setTimeout(() => setSaveFeedback(null), 2200);
    setEditingPanelOpen(false);
    // Jump to the edited chapter's opening page
    const editedId = cleaned[editingChapterIdx]?.id;
    if (editedId) {
      window.setTimeout(() => {
        const nextPages = paginateChapters({ ...artwork, bookChapters: cleaned });
        const idx = nextPages.findIndex((p) => p.chapterId === editedId);
        if (idx >= 0) setPageIdx(idx);
      }, 20);
    }
  };

  const renderPageContent = (page: FolioPage | null, side: 'left' | 'right' | 'single') => {
    if (!page) {
      return (
        <div className="h-full flex flex-col items-center justify-center text-center px-6 text-[#7B6E5B]">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em]">
            End of Volume
          </span>
          <p className="mt-2 font-serif italic text-base text-[#4A4033]">
            {artwork.title}
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenEditor(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#B59B6A] text-[#5B4724] text-[11px] uppercase tracking-[0.14em] hover:bg-[#EAE1CF] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Append New Chapter</span>
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col justify-between text-[#1F1A14]">
        <div>
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-3.5 border-b border-[#D8CEBC] text-[10px] font-mono uppercase tracking-[0.18em] text-[#7D6C52]">
            <span className="truncate">
              {side === 'left' ? artwork.title : page.chapterTitle}
            </span>
            <span className="shrink-0">
              {page.isChapterStart ? `Chapter ${page.chapterIndex + 1}` : 'Continuation'}
            </span>
          </div>

          {page.isChapterStart && (
            <div className="mb-4">
              <h3 className="font-serif text-xl sm:text-2xl leading-tight text-[#17130E]">
                {page.chapterTitle}
              </h3>
              {page.epigraph && (
                <p className="mt-1.5 font-serif italic text-xs sm:text-[13px] text-[#6B5B45] border-l-2 border-[#C7B087] pl-2.5">
                  {page.epigraph}
                </p>
              )}
            </div>
          )}

          <div className={`font-serif space-y-3 text-[#2B241C] ${bodyTextClass}`}>
            {page.paragraphs.length > 0 ? (
              page.paragraphs.map((para, pIdx) => {
                const useDropCap = page.isChapterStart && pIdx === 0 && para.length > 18;
                return (
                  <p key={pIdx} className={useDropCap ? 'leading-[1.74]' : undefined}>
                    {useDropCap ? (
                      <>
                        <span className="float-left font-serif text-4xl leading-[0.82] pr-2 pt-1 text-[#705526]">
                          {para.charAt(0)}
                        </span>
                        {para.slice(1)}
                      </>
                    ) : (
                      para
                    )}
                  </p>
                );
              })
            ) : (
              <p className="italic text-[#7A6B56]">
                Blank folio page. Use the chapter editor to write content here.
              </p>
            )}
          </div>
        </div>

        <div className="pt-3 mt-4 border-t border-[#E1D8C8] flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7D6C52]">
          <span>{artwork.accessionNumber}</span>
          <span>p. {page.pageNumber} / {pages.length}</span>
        </div>
      </div>
    );
  };

  const activeDraftChapter = draftChapters[editingChapterIdx] ?? draftChapters[0];

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center px-2 sm:px-6 pt-2 pb-14 sm:pb-16">
      {/* Book Action Toolbar */}
      <div
        className="w-full max-w-[880px] mb-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border text-[11px]"
        style={{
          backgroundColor: palette.surfaceDeep,
          borderColor: palette.border,
          color: palette.text,
        }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setIsOpenCover((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 border uppercase tracking-[0.12em] text-[10px] transition-opacity hover:opacity-85"
            style={{
              borderColor: palette.border,
              backgroundColor: palette.surface,
              color: palette.text,
            }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{isOpenCover ? 'Close Cover' : 'Open Volume'}</span>
          </button>

          {isOpenCover && (
            <>
              <button
                type="button"
                onClick={() => setTocOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border uppercase tracking-[0.12em] text-[10px]"
                style={{
                  borderColor: tocOpen ? palette.accent : palette.border,
                  backgroundColor: tocOpen ? palette.hoverBg : palette.surface,
                  color: palette.text,
                }}
              >
                <List className="w-3.5 h-3.5" />
                <span>Chapters ({artwork.bookChapters?.length ?? 1})</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFontScale((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))
                }
                aria-label="Cycle reading text size"
                className="inline-flex items-center gap-1 px-2 py-1 border text-[10px] uppercase tracking-[0.1em]"
                style={{
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                  color: palette.mutedText,
                }}
              >
                <Type className="w-3 h-3" />
                <span>{fontScale.toUpperCase()}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {saveFeedback && (
            <span
              className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em]"
              style={{ color: palette.secondaryAccent }}
            >
              <Check className="w-3 h-3" />
              <span>{saveFeedback}</span>
            </span>
          )}

          {canEdit ? (
            <>
              <button
                type="button"
                onClick={() => handleOpenEditor(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 border text-[10px] uppercase tracking-[0.12em] transition-opacity hover:opacity-85"
                style={{
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                  color: palette.text,
                }}
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Pages</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditor(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em]"
                style={{
                  backgroundColor: palette.accent,
                  color: palette.accentText,
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Add Chapter</span>
              </button>
            </>
          ) : (
            !isSignedIn &&
            onRequestAuth && (
              <button
                type="button"
                onClick={onRequestAuth}
                className="inline-flex items-center gap-1 px-2.5 py-1 border text-[10px] uppercase tracking-[0.12em]"
                style={{
                  borderColor: palette.border,
                  color: palette.mutedText,
                }}
              >
                <Lock className="w-3 h-3" />
                <span>Sign In to Author Books</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Book Stage */}
      <div className="relative w-full max-w-[880px] flex-1 min-h-0 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {!isOpenCover ? (
            <motion.button
              key="closed-book-cover"
              type="button"
              onClick={() => setIsOpenCover(true)}
              initial={{ opacity: 0, scale: 0.96, rotateY: -6 }}
              animate={{ opacity: 1, scale: 1, rotateY: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.3 }}
              className="relative group w-[260px] sm:w-[320px] aspect-[3/4.2] max-h-full text-left shadow-2xl border flex flex-col justify-between p-6 sm:p-8 transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: coverColor,
                borderColor: '#D4AF37',
                boxShadow:
                  'inset 14px 0 24px rgba(0,0,0,0.42), 0 28px 60px rgba(0,0,0,0.55)',
              }}
            >
              {/* Left spine groove */}
              <div
                aria-hidden="true"
                className="absolute left-3 top-0 bottom-0 w-px bg-white/15"
              />
              <div
                aria-hidden="true"
                className="absolute inset-3 border border-[#D4AF37]/45 pointer-events-none"
              />

              <div className="pl-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#E6CFA0]">
                  {artwork.accessionNumber}
                </p>
                <div className="mt-4 h-px w-10 bg-[#D4AF37]/70" />
              </div>

              <div className="pl-2 my-auto">
                <h2 className="font-serif text-2xl sm:text-3xl leading-[1.15] text-[#FAF5EA]">
                  {artwork.title}
                </h2>
                {artwork.bookSubtitle && (
                  <p className="mt-2 font-serif italic text-xs sm:text-sm text-[#EAE0CC]/85">
                    {artwork.bookSubtitle}
                  </p>
                )}
              </div>

              <div className="pl-2 flex items-end justify-between gap-2">
                <div>
                  <p className="font-serif italic text-sm text-[#E6CFA0]">
                    {artwork.artist}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#FAF5EA]/70">
                    {artwork.bookChapters?.length ?? 1} Chapter
                    {(artwork.bookChapters?.length ?? 1) === 1 ? '' : 's'} · {pages.length} pp.
                  </p>
                </div>
                <span className="px-2.5 py-1 border border-[#D4AF37]/70 text-[10px] font-mono uppercase tracking-[0.16em] text-[#FAF5EA] bg-black/25 group-hover:bg-black/45 transition-colors">
                  Open
                </span>
              </div>
            </motion.button>
          ) : (
            <motion.div
              key={`open-book-${leftSpreadIdx}-${safePageIdx}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onTouchStart={(e) => {
                if (editingPanelOpen || tocOpen || e.touches.length !== 1) return;
                swipeOriginRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  active: true,
                };
              }}
              onTouchEnd={(e) => {
                if (!swipeOriginRef.current.active || editingPanelOpen || tocOpen) return;
                swipeOriginRef.current.active = false;
                const t = e.changedTouches[0];
                if (!t) return;
                const dx = t.clientX - swipeOriginRef.current.x;
                const dy = t.clientY - swipeOriginRef.current.y;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
                  if (dx < 0) goNext();
                  else goPrev();
                }
              }}
              className="relative w-full h-full max-h-[560px] flex border-4 shadow-2xl overflow-hidden"
              style={{
                borderColor: coverColor,
                backgroundColor: '#F5EFE2',
              }}
            >
              {/* Desktop 2-page spread */}
              <div className="hidden md:grid grid-cols-2 w-full h-full">
                <div className="h-full overflow-y-auto museum-scroll p-6 lg:p-8 border-r border-[#D6CBB7] bg-gradient-to-l from-[#ECE4D2] via-[#F6F0E4] to-[#F7F1E6]">
                  {renderPageContent(leftPage, 'left')}
                </div>
                <div className="h-full overflow-y-auto museum-scroll p-6 lg:p-8 bg-gradient-to-r from-[#ECE4D2] via-[#F6F0E4] to-[#F7F1E6]">
                  {renderPageContent(rightPage, 'right')}
                </div>
              </div>

              {/* Mobile single-page spread */}
              <div className="md:hidden w-full h-full overflow-y-auto museum-scroll p-5 bg-[#F6F0E4]">
                {renderPageContent(mobilePage, 'single')}
              </div>

              {/* Center binding crease shadow (desktop) */}
              <div
                aria-hidden="true"
                className="hidden md:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-8"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(40,30,15,0.16) 50%, rgba(0,0,0,0) 100%)',
                }}
              />

              {/* Table of Contents overlay */}
              {tocOpen && (
                <div className="absolute inset-0 z-20 bg-[#F4EDE0]/98 text-[#1E1913] p-5 sm:p-8 flex flex-col">
                  <div className="flex items-center justify-between border-b border-[#D2C6B0] pb-3 mb-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7D6C52]">
                        Table of Contents
                      </p>
                      <h3 className="font-serif text-xl">{artwork.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTocOpen(false)}
                      className="p-1.5 border border-[#CBBFA8] text-[#5B4D3B]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto museum-scroll space-y-2">
                    {(artwork.bookChapters ?? []).map((ch, idx) => {
                      const startIdx = chapterStartPages.get(ch.id) ?? 0;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setPageIdx(startIdx);
                            setTocOpen(false);
                          }}
                          className="w-full px-3.5 py-2.5 border border-[#DFD5C2] hover:border-[#8F7343] bg-[#FAF6EC] text-left flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8A7657]">
                              Chapter {idx + 1}
                            </span>
                            <p className="font-serif text-base truncate">{ch.title}</p>
                          </div>
                          <span className="font-mono text-xs text-[#7D6C52] shrink-0">
                            p. {startIdx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Inline Book Chapter Authoring Overlay (Owners) */}
              {editingPanelOpen && canEdit && (
                <form
                  onSubmit={handleSaveBookChanges}
                  className="absolute inset-0 z-30 bg-[#F6F0E4] text-[#1D1812] p-4 sm:p-6 flex flex-col gap-3 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D2C6B0] shrink-0">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7D6C52]">
                        Inline Book Authoring
                      </p>
                      <h3 className="font-serif text-lg leading-tight">{artwork.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingPanelOpen(false)}
                      className="p-1.5 border border-[#CBBFA8] text-[#5B4D3B]"
                      aria-label="Close chapter editor"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col sm:flex-row gap-3 overflow-hidden">
                    {/* Chapter List */}
                    <div className="sm:w-52 shrink-0 flex flex-col border border-[#D9CEBA] bg-[#EFE8D8] p-2 overflow-y-auto museum-scroll max-h-36 sm:max-h-none">
                      <div className="flex items-center justify-between mb-2 px-1">
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B5B45]">
                          Chapters ({draftChapters.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const added: BookChapter = {
                              id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                              title: `Chapter ${draftChapters.length + 1}`,
                              epigraph: '',
                              body: '',
                            };
                            setDraftChapters((prev) => [...prev, added]);
                            setEditingChapterIdx(draftChapters.length);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#2A2218] text-[#FAF5EA] text-[10px] uppercase tracking-wider"
                        >
                          <Plus className="w-3 h-3" />
                          <span>New</span>
                        </button>
                      </div>
                      <div className="space-y-1">
                        {draftChapters.map((ch, idx) => (
                          <div
                            key={ch.id}
                            className={`flex items-center gap-1 px-2 py-1.5 border text-xs cursor-pointer ${
                              editingChapterIdx === idx
                                ? 'bg-[#FAF6EC] border-[#8A6D3B] font-medium'
                                : 'bg-transparent border-transparent hover:bg-[#FAF6EC]/60'
                            }`}
                            onClick={() => setEditingChapterIdx(idx)}
                          >
                            <span className="truncate flex-1">
                              {idx + 1}. {ch.title || 'Untitled'}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveDraftChapter(idx, -1);
                              }}
                              className="p-0.5 disabled:opacity-25"
                              aria-label="Move chapter up"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draftChapters.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveDraftChapter(idx, 1);
                              }}
                              className="p-0.5 disabled:opacity-25"
                              aria-label="Move chapter down"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            {draftChapters.length > 1 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteDraftChapter(idx);
                                }}
                                className="p-0.5 text-red-700 hover:text-red-900"
                                aria-label="Delete chapter"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Active Chapter Fields */}
                    {activeDraftChapter && (
                      <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto museum-scroll pr-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B5B45] mb-1">
                              Book Subtitle
                            </label>
                            <input
                              type="text"
                              value={draftSubtitle}
                              onChange={(e) => setDraftSubtitle(e.target.value)}
                              placeholder="Optional edition subtitle"
                              className="w-full px-2.5 py-1.5 border border-[#CBBFA8] bg-[#FAF6EC] text-base sm:text-sm focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B5B45] mb-1">
                              Chapter Heading *
                            </label>
                            <input
                              type="text"
                              required
                              value={activeDraftChapter.title}
                              onChange={(e) =>
                                updateChapterAt(editingChapterIdx, { title: e.target.value })
                              }
                              placeholder="Chapter title"
                              className="w-full px-2.5 py-1.5 border border-[#CBBFA8] bg-[#FAF6EC] text-base sm:text-sm focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B5B45] mb-1">
                            Epigraph / Opening Quote (Optional)
                          </label>
                          <input
                            type="text"
                            value={activeDraftChapter.epigraph ?? ''}
                            onChange={(e) =>
                              updateChapterAt(editingChapterIdx, { epigraph: e.target.value })
                            }
                            placeholder="Short italic epigraph"
                            className="w-full px-2.5 py-1.5 border border-[#CBBFA8] bg-[#FAF6EC] text-base sm:text-sm italic focus:outline-none"
                          />
                        </div>

                        <div className="flex-1 min-h-[120px] flex flex-col">
                          <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#6B5B45] mb-1">
                            Chapter Text (Separate paragraphs with a blank line)
                          </label>
                          <textarea
                            value={activeDraftChapter.body}
                            onChange={(e) =>
                              updateChapterAt(editingChapterIdx, { body: e.target.value })
                            }
                            placeholder="Write your essay, poetry, or archival entries..."
                            className="w-full flex-1 min-h-[120px] px-3 py-2 border border-[#CBBFA8] bg-[#FAF6EC] text-base sm:text-sm font-serif leading-relaxed resize-none focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#D2C6B0] flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingPanelOpen(false)}
                      className="px-3.5 py-1.5 border border-[#CBBFA8] text-xs uppercase tracking-wider text-[#5B4D3B]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#2A2218] text-[#FAF5EA] text-xs font-medium uppercase tracking-[0.14em]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Volume</span>
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Page Turn Controls Bar when book is open */}
      {isOpenCover && !editingPanelOpen && !tocOpen && (
        <div
          className="mt-2 shrink-0 flex items-center gap-3 px-3 py-1.5 border shadow-lg z-10"
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.text,
          }}
        >
          <button
            type="button"
            onClick={goPrev}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] uppercase tracking-wider hover:opacity-75"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{safePageIdx === 0 ? 'Cover' : 'Prev Page'}</span>
          </button>
          <span className="font-mono tabular-nums text-[11px]" style={{ color: palette.mutedText }}>
            {safePageIdx + 1} / {pages.length}
          </span>
          <button
            type="button"
            disabled={
              isDesktopSpread()
                ? leftSpreadIdx + 2 >= pages.length
                : safePageIdx >= pages.length - 1
            }
            onClick={goNext}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] uppercase tracking-wider disabled:opacity-30 hover:opacity-75"
          >
            <span>Next Page</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
