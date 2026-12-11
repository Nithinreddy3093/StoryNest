import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Story } from '../types';
import { getLocalPdfData, storePdfLocally, downloadStoryPdfFile } from '../utils/pdfStorage';
import { ensurePdfWorker } from '../utils/pdfWorkerInit';
import {
  ArrowLeft,
  X,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  BookOpen,
  ChevronUp,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';

ensurePdfWorker();

export type PdfPaperTheme = 'day' | 'sepia' | 'night';

interface PageDimension {
  width: number;
  height: number;
}

interface ContinuousPdfViewerProps {
  story: Story;
  mode: 'page' | 'modal';
  onBack: () => void;
  onOpenWebReader?: () => void;
  onDownloadSuccess?: () => void;
  onDownloadError?: () => void;
}

const PDF_THEME_STORAGE_KEY = 'storynest_pdf_paper_theme';

const getSavedPdfTheme = (): PdfPaperTheme => {
  try {
    const saved = localStorage.getItem(PDF_THEME_STORAGE_KEY);
    if (saved === 'day' || saved === 'sepia' || saved === 'night') return saved;
  } catch {
    // ignore storage errors
  }
  return 'day';
};

interface PdfPageCanvasProps {
  pdfDoc: any;
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  targetWidth: number;
  paperTheme: PdfPaperTheme;
  scrollRoot: HTMLDivElement | null;
  shouldUnloadOffscreen: boolean;
  onRegisterRef: (pageNum: number, el: HTMLDivElement | null) => void;
  onDoubleTap: () => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(
  ({
    pdfDoc,
    pageNumber,
    baseWidth,
    baseHeight,
    targetWidth,
    paperTheme,
    scrollRoot,
    shouldUnloadOffscreen,
    onRegisterRef,
    onDoubleTap,
  }) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const renderTaskRef = useRef<any>(null);
    const lastTapRef = useRef<number>(0);

    const [isNearViewport, setIsNearViewport] = useState<boolean>(pageNumber <= 3);
    const [hasRendered, setHasRendered] = useState<boolean>(false);
    const [pageDims, setPageDims] = useState<PageDimension>({
      width: baseWidth,
      height: baseHeight,
    });

    // Register element for page scrolling & live active page tracking
    const setRefs = useCallback(
      (el: HTMLDivElement | null) => {
        wrapperRef.current = el;
        onRegisterRef(pageNumber, el);
      },
      [onRegisterRef, pageNumber]
    );

    // Observe proximity to viewport for lazy rendering
    useEffect(() => {
      const el = wrapperRef.current;
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            if (entry.isIntersecting) {
              setIsNearViewport(true);
            } else if (shouldUnloadOffscreen) {
              setIsNearViewport(false);
            }
          }
        },
        {
          root: scrollRoot,
          rootMargin: '700px 0px',
          threshold: 0.01,
        }
      );

      observer.observe(el);
      return () => observer.disconnect();
    }, [scrollRoot, shouldUnloadOffscreen]);

    // Calculate strict aspect-preserving CSS dimensions
    const aspectRatio = pageDims.height / (pageDims.width || 595);
    const cssWidth = Math.max(200, Math.round(targetWidth));
    const cssHeight = Math.max(260, Math.round(cssWidth * aspectRatio));

    // Render page canvas when near viewport or scale changes
    useEffect(() => {
      if (!pdfDoc || !isNearViewport) {
        if (shouldUnloadOffscreen && canvasRef.current) {
          canvasRef.current.width = 0;
          canvasRef.current.height = 0;
          setHasRendered(false);
        }
        return;
      }

      let isCancelled = false;

      const render = async () => {
        try {
          if (renderTaskRef.current) {
            try {
              renderTaskRef.current.cancel();
            } catch {
              // ignore cancel errors
            }
          }

          const page = await pdfDoc.getPage(pageNumber);
          if (isCancelled || !canvasRef.current) return;

          const unscaledViewport = page.getViewport({ scale: 1 });
          if (
            Math.abs(unscaledViewport.width - pageDims.width) > 2 ||
            Math.abs(unscaledViewport.height - pageDims.height) > 2
          ) {
            setPageDims({
              width: unscaledViewport.width,
              height: unscaledViewport.height,
            });
          }

          const exactScale = cssWidth / unscaledViewport.width;
          const viewport = page.getViewport({ scale: exactScale });
          const canvas = canvasRef.current;
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) return;

          // High-DPI crispness capped sensibly to protect mobile RAM
          const dpr = Math.min(window.devicePixelRatio || 1, 2.25);
          const renderWidth = Math.floor(viewport.width * dpr);
          const renderHeight = Math.floor(viewport.height * dpr);

          canvas.width = renderWidth;
          canvas.height = renderHeight;
          canvas.style.width = `${Math.round(viewport.width)}px`;
          canvas.style.height = `${Math.round(viewport.height)}px`;

          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, renderWidth, renderHeight);

          const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;

          const renderTask = page.render({
            canvasContext: context,
            transform,
            viewport,
          });
          renderTaskRef.current = renderTask;
          await renderTask.promise;

          if (!isCancelled) {
            setHasRendered(true);
          }
        } catch (err: any) {
          if (err?.name !== 'RenderingCancelledException') {
            console.warn(`PDF page ${pageNumber} render notice:`, err);
          }
        }
      };

      render();

      return () => {
        isCancelled = true;
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
        }
      };
    }, [pdfDoc, pageNumber, cssWidth, isNearViewport, shouldUnloadOffscreen]);

    const handleTouchEnd = (e: React.TouchEvent) => {
      if (e.changedTouches.length !== 1) return;
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        onDoubleTap();
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    };

    const getCanvasFilterStyle = (): React.CSSProperties => {
      if (paperTheme === 'sepia') {
        return {
          filter: 'sepia(0.28) brightness(0.95) contrast(0.96)',
        };
      }
      if (paperTheme === 'night') {
        return {
          filter: 'invert(0.89) hue-rotate(180deg) brightness(0.92) contrast(0.95)',
        };
      }
      return {};
    };

    const pageSurfaceClass =
      paperTheme === 'night'
        ? 'bg-[#161922] border-slate-800/90 shadow-[0_8px_30px_rgba(0,0,0,0.6)]'
        : paperTheme === 'sepia'
          ? 'bg-[#f4e8d1] border-[#d6c2a0]/40 shadow-[0_8px_28px_rgba(0,0,0,0.45)]'
          : 'bg-white border-slate-800/70 shadow-[0_10px_32px_rgba(0,0,0,0.5)]';

    return (
      <div
        ref={setRefs}
        data-pdf-page={pageNumber}
        className="flex flex-col items-center shrink-0"
      >
        <div
          onDoubleClick={onDoubleTap}
          onTouchEnd={handleTouchEnd}
          style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
          className={`relative rounded-md sm:rounded-lg overflow-hidden border transition-colors duration-200 select-none ${pageSurfaceClass}`}
        >
          {!hasRendered && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-amber-500/70" />
              <span className="text-xs font-mono tabular-nums">Page {pageNumber}</span>
            </div>
          )}
          <canvas
            ref={canvasRef}
            style={getCanvasFilterStyle()}
            className={`block transition-opacity duration-200 ${hasRendered ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>
        <div className="mt-1.5 mb-1 text-[11px] font-mono tabular-nums text-slate-500">
          Page {pageNumber}
        </div>
      </div>
    );
  }
);

PdfPageCanvas.displayName = 'PdfPageCanvas';

export const ContinuousPdfViewer: React.FC<ContinuousPdfViewerProps> = ({
  story,
  mode,
  onBack,
  onOpenWebReader,
  onDownloadSuccess,
  onDownloadError,
}) => {
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [activePage, setActivePage] = useState<number>(1);
  const [baseDims, setBaseDims] = useState<PageDimension>({ width: 595, height: 842 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);

  // Zoom relative to fit-width baseline (1.0 = Fit Width)
  const [zoomMultiplier, setZoomMultiplier] = useState<number>(1.0);
  const [pinchPreviewScale, setPinchPreviewScale] = useState<number>(1.0);
  const [paperTheme, setPaperTheme] = useState<PdfPaperTheme>(getSavedPdfTheme);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [showPageJump, setShowPageJump] = useState<boolean>(false);
  const [jumpInputValue, setJumpInputValue] = useState<string>('1');

  // Container width measurement via ResizeObserver
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollRootEl, setScrollRootEl] = useState<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390
  );

  // Page DOM refs for smooth scroll-to-page & active page detection
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const pinchStateRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
  }>({ active: false, startDist: 0, startZoom: 1 });

  const registerPageRef = useCallback((pageNum: number, el: HTMLDivElement | null) => {
    if (el) {
      pageRefs.current.set(pageNum, el);
    } else {
      pageRefs.current.delete(pageNum);
    }
  }, []);

  // Persist paper theme choice
  useEffect(() => {
    try {
      localStorage.setItem(PDF_THEME_STORAGE_KEY, paperTheme);
    } catch {
      // ignore
    }
  }, [paperTheme]);

  // Observe scroll viewport width for true responsive fit-to-width
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setScrollRootEl(el);

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setViewportWidth(el.clientWidth);
      }
    };
    updateWidth();

    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync fullscreen status
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load PDF document following existing fallback priority
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);
    setPdfDoc(null);
    setActivePage(1);
    setZoomMultiplier(1.0);
    ensurePdfWorker();

    const loadPdf = async () => {
      let loadedDoc: any = null;

      // 1. Check local IndexedDB / Memory Cache
      try {
        const localData = await getLocalPdfData(story.id);
        if (
          localData &&
          localData.data &&
          localData.data.byteLength > 0 &&
          !(localData.data as any).detached
        ) {
          const loadingTask = pdfjsLib.getDocument({
            data: new Uint8Array(localData.data.slice(0)),
          });
          const docLoaded = await loadingTask.promise;
          if (docLoaded && docLoaded.numPages > 0) {
            loadedDoc = docLoaded;
          }
        }
      } catch (localErr) {
        console.warn('Local PDF cache read notice:', localErr);
      }

      // 2. Remote non-blob URL (with 8s timeout protection + IndexedDB caching for instant re-opens)
      if (!loadedDoc && story.pdfUrl && !story.pdfUrl.startsWith('blob:')) {
        try {
          const controller = new AbortController();
          const fetchTimer = window.setTimeout(() => controller.abort(), 8000);
          try {
            const response = await fetch(story.pdfUrl, { signal: controller.signal });
            window.clearTimeout(fetchTimer);
            if (response.ok) {
              const arrayBuf = await response.arrayBuffer();
              if (arrayBuf.byteLength > 0) {
                const loadingTask = pdfjsLib.getDocument({
                  data: new Uint8Array(arrayBuf.slice(0)),
                });
                const docLoaded = await loadingTask.promise;
                if (docLoaded && docLoaded.numPages > 0) {
                  loadedDoc = docLoaded;
                  // Cache locally in background so reopening this PDF is instant
                  storePdfLocally(
                    story.id,
                    new Blob([arrayBuf], { type: 'application/pdf' }),
                    story.pdfFileName || `${story.title || 'story'}.pdf`
                  ).catch(() => {});
                }
              }
            }
          } catch {
            window.clearTimeout(fetchTimer);
            // Fallback to pdf.js direct URL loader with 8s timeout (handles CORS cases)
            const loadingTask = pdfjsLib.getDocument({
              url: story.pdfUrl,
              withCredentials: false,
            });
            const docLoaded = await Promise.race([
              loadingTask.promise,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
            ]);
            if (docLoaded && docLoaded.numPages > 0) {
              loadedDoc = docLoaded;
            } else {
              try {
                loadingTask.destroy();
              } catch {}
            }
          }
        } catch (urlErr) {
          console.warn('Remote story.pdfUrl load notice:', urlErr);
        }
      }

      // 3. Active session blob URL
      if (!loadedDoc && story.pdfUrl && story.pdfUrl.startsWith('blob:')) {
        try {
          const loadingTask = pdfjsLib.getDocument({
            url: story.pdfUrl,
            withCredentials: false,
          });
          const docLoaded = await loadingTask.promise;
          if (docLoaded && docLoaded.numPages > 0) {
            loadedDoc = docLoaded;
          }
        } catch (blobErr) {
          console.warn('Session blob URL load notice:', blobErr);
        }
      }

      // 4. Synthesize pristine StoryNest PDF on the fly (lazy-loaded jsPDF)
      if (!loadedDoc) {
        try {
          const { generateStoryPdfUint8Array } = await import('../utils/pdfGenerator');
          const generatedBytes = generateStoryPdfUint8Array(story);
          const loadingTask = pdfjsLib.getDocument({
            data: generatedBytes,
          });
          const docLoaded = await loadingTask.promise;
          if (docLoaded && docLoaded.numPages > 0) {
            loadedDoc = docLoaded;
          }
        } catch (genErr) {
          console.error('Dynamic PDF synthesis notice:', genErr);
        }
      }

      if (!isMounted) return;

      if (loadedDoc) {
        try {
          const firstPage = await loadedDoc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (isMounted) {
            setBaseDims({ width: vp.width || 595, height: vp.height || 842 });
          }
        } catch {
          // fallback to standard A4
        }

        if (isMounted) {
          setPdfDoc(loadedDoc);
          setTotalPages(loadedDoc.numPages || 1);
          setActivePage(1);
          setJumpInputValue('1');
          setIsLoading(false);
        }
      } else {
        setErrorMessage('Unable to render PDF document for this story. You can try again or switch to the Web Reader.');
        setIsLoading(false);
      }
    };

    loadPdf();

    return () => {
      isMounted = false;
    };
  }, [story.id, story.pdfUrl, retryToken]);

  // Track active page while smoothly scrolling through continuous pages
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || totalPages <= 0) return;

    let rafId: number | null = null;
    const updateActivePage = () => {
      rafId = null;
      const scrollerRect = scroller.getBoundingClientRect();
      const focusY = scrollerRect.top + scrollerRect.height * 0.35;

      let closestPage = 1;
      let minDist = Infinity;

      pageRefs.current.forEach((el, pageNum) => {
        const rect = el.getBoundingClientRect();
        const centerY = rect.top + rect.height / 2;
        const dist = Math.abs(centerY - focusY);
        if (dist < minDist) {
          minDist = dist;
          closestPage = pageNum;
        }
      });

      setActivePage((prev) => (prev !== closestPage ? closestPage : prev));
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateActivePage);
      }
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [totalPages]);

  const scrollToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(totalPages, pageNum));
      const el = pageRefs.current.get(clamped);
      if (el && scrollContainerRef.current) {
        const scroller = scrollContainerRef.current;
        const targetTop = el.offsetTop - 16;
        scroller.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
        setActivePage(clamped);
        setJumpInputValue(String(clamped));
      }
      setShowPageJump(false);
    },
    [totalPages]
  );

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setZoomMultiplier((z) => Math.min(2.6, +(z + 0.25).toFixed(2)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomMultiplier((z) => Math.max(0.7, +(z - 0.25).toFixed(2)));
  }, []);

  const handleFitWidth = useCallback(() => {
    setZoomMultiplier(1.0);
  }, []);

  const handleDoubleTap = useCallback(() => {
    setZoomMultiplier((z) => (Math.abs(z - 1.0) < 0.12 ? 1.65 : 1.0));
  }, []);

  // Two-finger pinch-to-zoom handler
  const getTouchDistance = (touches: React.TouchList) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStateRef.current = {
        active: true,
        startDist: getTouchDistance(e.touches),
        startZoom: zoomMultiplier,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStateRef.current.active && pinchStateRef.current.startDist > 0) {
      const currentDist = getTouchDistance(e.touches);
      const ratio = currentDist / pinchStateRef.current.startDist;
      const clampedNext = Math.max(0.7, Math.min(2.6, pinchStateRef.current.startZoom * ratio));
      setPinchPreviewScale(clampedNext / zoomMultiplier);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchStateRef.current.active && e.touches.length < 2) {
      const committed = Math.max(0.7, Math.min(2.6, +(zoomMultiplier * pinchPreviewScale).toFixed(2)));
      pinchStateRef.current.active = false;
      setPinchPreviewScale(1.0);
      if (Math.abs(committed - zoomMultiplier) > 0.04) {
        setZoomMultiplier(committed);
      }
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadStoryPdfFile(story);
      onDownloadSuccess?.();
    } catch (e) {
      console.error('Download failed:', e);
      onDownloadError?.();
    } finally {
      setIsDownloading(false);
    }
  };

  const cyclePaperTheme = () => {
    setPaperTheme((curr) => (curr === 'day' ? 'sepia' : curr === 'sepia' ? 'night' : 'day'));
  };

  // Compute exact responsive fit-width target in CSS px
  const isNarrowMobile = viewportWidth < 640;
  const horizontalGutter = isNarrowMobile ? 16 : 48;
  const maxComfortableFitWidth = isNarrowMobile
    ? Math.max(260, viewportWidth - horizontalGutter)
    : Math.min(860, Math.max(320, viewportWidth - horizontalGutter));

  const targetPageWidth = Math.round(maxComfortableFitWidth * zoomMultiplier);
  const progressPercent = totalPages > 0 ? Math.min(100, Math.round((activePage / totalPages) * 100)) : 0;

  const viewportBackdropClass =
    paperTheme === 'sepia'
      ? 'bg-[#1a1510]'
      : paperTheme === 'night'
        ? 'bg-[#04060c]'
        : 'bg-[#090d16]';

  const paperThemeMeta = {
    day: { label: 'Day', icon: <Sun className="w-4 h-4" /> },
    sepia: { label: 'Sepia', icon: <BookOpen className="w-4 h-4" /> },
    night: { label: 'Night', icon: <Moon className="w-4 h-4" /> },
  };

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div
      ref={rootRef}
      className={`relative flex flex-col w-full bg-[#070b14] text-slate-100 overflow-hidden ${
        mode === 'page' ? 'h-dvh' : 'h-full rounded-none sm:rounded-2xl border-0 sm:border sm:border-slate-800/90'
      }`}
    >
      {/* Thin Top Reading Progress Bar */}
      <div className="h-0.5 w-full bg-slate-900 shrink-0">
        <div
          className="h-full bg-amber-500 transition-[width] duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Slim Single Top Header (52px mobile / 56px desktop) */}
      <header className="h-[52px] sm:h-14 px-2.5 sm:px-5 bg-[#0b111e]/95 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Back / Close & Story Title */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] sm:min-w-0 sm:px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors shrink-0 active:scale-95"
            aria-label={mode === 'modal' ? 'Close PDF reader' : 'Back to Story Reader'}
            title={mode === 'modal' ? 'Close PDF Reader' : 'Back to Story Reader'}
          >
            {mode === 'modal' ? <X className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span className="hidden sm:inline whitespace-nowrap">
              {mode === 'modal' ? 'Close' : 'Back to Story'}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-serif-heading font-semibold text-slate-100 truncate">
              {story.title}
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {story.author}
              {totalPages > 0 && !isLoading ? ` · ${totalPages} ${totalPages === 1 ? 'page' : 'pages'}` : ''}
            </p>
          </div>
        </div>

        {/* Desktop Center: Paper Mode + Zoom Controls + Page Jump */}
        {!isLoading && !errorMessage && totalPages > 0 && (
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {/* Paper Mode Segmented Control */}
            <div
              className="flex items-center bg-slate-900/90 p-0.5 rounded-lg border border-slate-800"
              role="group"
              aria-label="PDF reading paper mode"
            >
              {(['day', 'sepia', 'night'] as PdfPaperTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPaperTheme(t)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    paperTheme === t
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  {paperThemeMeta[t].icon}
                  <span>{paperThemeMeta[t].label}</span>
                </button>
              ))}
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center bg-slate-900/90 p-0.5 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomMultiplier <= 0.7}
                className="p-1.5 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 disabled:opacity-35 transition-colors"
                aria-label="Zoom out"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleFitWidth}
                className="px-2 py-1 text-xs font-mono tabular-nums text-slate-200 hover:text-amber-400 transition-colors whitespace-nowrap"
                title="Reset to Fit Width"
              >
                {Math.abs(zoomMultiplier - 1) < 0.03 ? 'Fit' : `${Math.round(zoomMultiplier * 100)}%`}
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomMultiplier >= 2.6}
                className="p-1.5 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 disabled:opacity-35 transition-colors"
                aria-label="Zoom in"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Live Page Counter / Jump Trigger */}
            <button
              type="button"
              onClick={() => {
                setJumpInputValue(String(activePage));
                setShowPageJump((v) => !v);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs font-mono tabular-nums text-slate-200 transition-colors whitespace-nowrap"
              title="Jump to page"
            >
              <span className="text-amber-400 font-bold">{activePage}</span> / {totalPages}
            </button>
          </div>
        )}

        {/* Right: Download + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="min-h-[44px] min-w-[44px] sm:min-w-0 sm:px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-60 active:scale-95"
            aria-label="Download PDF"
            title="Download PDF"
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span className="hidden lg:inline whitespace-nowrap">Download PDF</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center text-slate-300 hover:text-white rounded-xl hover:bg-slate-800/80 transition-colors"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Page Jump Popover */}
      {showPageJump && totalPages > 0 && (
        <div className="absolute right-3 md:right-24 bottom-16 md:bottom-auto md:top-16 z-40 w-64 p-4 rounded-2xl bg-[#0f172a] border border-slate-700/90 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Jump to Page</span>
            <button
              type="button"
              onClick={() => setShowPageJump(false)}
              className="p-1 text-slate-400 hover:text-white rounded-lg"
              aria-label="Close page jump"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activePage <= 1}
              onClick={() => scrollToPage(activePage - 1)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200"
              aria-label="Previous page"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(jumpInputValue, 10);
                if (!Number.isNaN(parsed)) scrollToPage(parsed);
              }}
              className="flex-1 flex items-center gap-1.5"
            >
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpInputValue}
                onChange={(e) => setJumpInputValue(e.target.value)}
                className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 text-base sm:text-sm font-mono tabular-nums text-center text-slate-100 focus:outline-none focus:border-amber-500"
                aria-label="Page number"
              />
              <button
                type="submit"
                className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs shrink-0"
              >
                Go
              </button>
            </form>
            <button
              type="button"
              disabled={activePage >= totalPages}
              onClick={() => scrollToPage(activePage + 1)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200"
              aria-label="Next page"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
          <input
            type="range"
            min={1}
            max={totalPages}
            value={activePage}
            onChange={(e) => scrollToPage(Number(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer"
            aria-label="Scroll to page"
          />
        </div>
      )}

      {/* Main Continuous Vertical Scroll PDF Viewport */}
      <div
        ref={scrollContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`flex-1 overflow-auto overscroll-contain transition-colors duration-200 ${viewportBackdropClass}`}
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* Loading State */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-full min-h-[320px] px-6 text-center space-y-4">
            <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-200">
                Preparing PDF document...
              </p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Fitting pages cleanly for your screen
              </p>
            </div>
          </div>
        )}

        {/* Error State */}
        {errorMessage && !isLoading && (
          <div className="flex items-center justify-center h-full min-h-[320px] p-5">
            <div className="max-w-md w-full p-6 rounded-2xl bg-[#0b111e] border border-rose-500/35 text-center space-y-4 shadow-2xl">
              <AlertCircle className="w-9 h-9 text-rose-400 mx-auto" />
              <div className="space-y-1.5">
                <h3 className="font-serif-heading text-lg font-bold text-slate-100">
                  PDF Document Unavailable
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">{errorMessage}</p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="min-h-[44px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry PDF</span>
                </button>
                {onOpenWebReader && (
                  <button
                    type="button"
                    onClick={onOpenWebReader}
                    className="min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm rounded-xl transition-colors"
                  >
                    Read in Web Reader
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Continuous Vertical Stack of PDF Pages */}
        {!isLoading && !errorMessage && pdfDoc && totalPages > 0 && (
          <div
            className="min-w-full w-max mx-auto px-2 sm:px-6 py-3 sm:py-6 flex flex-col items-center gap-3 sm:gap-5 origin-top"
            style={
              pinchPreviewScale !== 1
                ? {
                    transform: `scale(${pinchPreviewScale})`,
                    transition: 'none',
                  }
                : undefined
            }
          >
            {pageNumbers.map((pageNum) => (
              <PdfPageCanvas
                key={`${story.id}-${pageNum}`}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                baseWidth={baseDims.width}
                baseHeight={baseDims.height}
                targetWidth={targetPageWidth}
                paperTheme={paperTheme}
                scrollRoot={scrollRootEl}
                shouldUnloadOffscreen={totalPages > 14}
                onRegisterRef={registerPageRef}
                onDoubleTap={handleDoubleTap}
              />
            ))}
          </div>
        )}
      </div>

      {/* Mobile Thumb-Zone Bottom Control Bar (< md) — Compact 54px for <=15% sticky budget */}
      {!isLoading && !errorMessage && totalPages > 0 && (
        <div className="md:hidden h-[54px] px-2 bg-[#0b111e]/95 backdrop-blur-md border-t border-slate-800/80 flex items-center justify-between gap-1.5 shrink-0 z-30">
          {/* Paper Theme Switcher */}
          <button
            type="button"
            onClick={cyclePaperTheme}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors active:scale-95 ${
              paperTheme === 'sepia'
                ? 'bg-[#362b1c] border-amber-500/40 text-amber-200'
                : paperTheme === 'night'
                  ? 'bg-slate-900 border-amber-500/40 text-amber-300'
                  : 'bg-slate-900 border-slate-700/80 text-slate-200'
            }`}
            aria-label={`Paper mode: ${paperThemeMeta[paperTheme].label}. Tap to switch.`}
          >
            {paperThemeMeta[paperTheme].icon}
            <span>{paperThemeMeta[paperTheme].label}</span>
          </button>

          {/* Touch Zoom Controls */}
          <div className="flex items-center bg-slate-900/90 rounded-xl border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomMultiplier <= 0.7}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-200 hover:text-white disabled:opacity-35 rounded-lg active:bg-slate-800"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleFitWidth}
              className="min-h-[40px] px-2 text-xs font-mono tabular-nums font-semibold text-amber-400 active:bg-slate-800 rounded-lg whitespace-nowrap"
              aria-label="Fit to screen width"
            >
              {Math.abs(zoomMultiplier - 1) < 0.03 ? 'Fit' : `${Math.round(zoomMultiplier * 100)}%`}
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomMultiplier >= 2.6}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-200 hover:text-white disabled:opacity-35 rounded-lg active:bg-slate-800"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Page Indicator / Jump Button */}
          <button
            type="button"
            onClick={() => {
              setJumpInputValue(String(activePage));
              setShowPageJump((v) => !v);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-700/80 text-xs font-mono tabular-nums text-slate-200 active:scale-95 whitespace-nowrap"
            aria-label={`Page ${activePage} of ${totalPages}. Tap to jump.`}
          >
            <span className="text-amber-400 font-bold">{activePage}</span>/{totalPages}
          </button>
        </div>
      )}
    </div>
  );
};
