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
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  LayoutGrid,
  MousePointerClick,
  Columns2,
  Rows3,
  Contrast,
} from 'lucide-react';

ensurePdfWorker();

export type PdfPaperTheme = 'day' | 'sepia' | 'night';
export type PdfFitMode = 'width' | 'page';
export type PdfViewMode = 'continuous' | 'single';

interface PageDimension {
  width: number;
  height: number;
}

interface CachedPdfEntry {
  doc: any;
  baseDims: PageDimension;
  lastUsed: number;
}

// Shared module-level cache so switching between PDF View modal and #pdf-reader avoids double-initializing pdf.js
const pdfDocCache = new Map<string, CachedPdfEntry>();
const pdfInFlightCache = new Map<string, Promise<{ doc: any; baseDims: PageDimension } | null>>();
const MAX_CACHED_DOCS = 4;

const getPdfCacheKey = (story: Story) => `${story.id}::${story.pdfUrl || 'synthesized'}`;

const setCachedPdfDoc = (key: string, doc: any, baseDims: PageDimension) => {
  if (pdfDocCache.size >= MAX_CACHED_DOCS && !pdfDocCache.has(key)) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    pdfDocCache.forEach((entry, k) => {
      if (entry.lastUsed < oldestTime) {
        oldestTime = entry.lastUsed;
        oldestKey = k;
      }
    });
    if (oldestKey) pdfDocCache.delete(oldestKey);
  }
  pdfDocCache.set(key, { doc, baseDims, lastUsed: Date.now() });
};

/**
 * Computes average corner/sample luminance (0..1) of a rendered PDF canvas
 * to detect natively dark covers and image-heavy pages that should NOT be inverted in Night mode.
 */
function sampleCanvasIsDark(canvas: HTMLCanvasElement): boolean {
  try {
    if (!canvas.width || !canvas.height) return false;
    const sample = document.createElement('canvas');
    sample.width = 16;
    sample.height = 16;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(canvas, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let totalLum = 0;
    const count = 16 * 16;
    for (let i = 0; i < data.length; i += 4) {
      totalLum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    }
    return totalLum / count < 0.44;
  } catch {
    return false;
  }
}

const PDF_THEME_STORAGE_KEY = 'storynest_pdf_paper_theme';
const PDF_TEXT_LAYER_KEY = 'storynest_pdf_text_layer';

const getSavedPdfTheme = (): PdfPaperTheme => {
  try {
    const saved = localStorage.getItem(PDF_THEME_STORAGE_KEY);
    if (saved === 'day' || saved === 'sepia' || saved === 'night') return saved;
  } catch {
    // ignore storage errors
  }
  return 'day';
};

const getSavedTextLayerEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(PDF_TEXT_LAYER_KEY);
    if (saved === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return true;
};

interface PdfPageCanvasProps {
  pdfDoc: any;
  pageNumber: number;
  totalPages: number;
  baseWidth: number;
  baseHeight: number;
  targetWidth: number;
  paperTheme: PdfPaperTheme;
  invertDarkPages: boolean;
  enableTextLayer: boolean;
  scrollRoot: HTMLDivElement | null;
  shouldUnloadOffscreen: boolean;
  forceRender: boolean;
  onRegisterRef: (pageNum: number, el: HTMLDivElement | null) => void;
  onDoubleTap: () => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = React.memo(
  ({
    pdfDoc,
    pageNumber,
    totalPages,
    baseWidth,
    baseHeight,
    targetWidth,
    paperTheme,
    invertDarkPages,
    enableTextLayer,
    scrollRoot,
    shouldUnloadOffscreen,
    forceRender,
    onRegisterRef,
    onDoubleTap,
  }) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const textLayerRef = useRef<HTMLDivElement | null>(null);
    const renderTaskRef = useRef<any>(null);
    const textLayerInstanceRef = useRef<any>(null);
    const lastTapRef = useRef<number>(0);

    const [isNearViewport, setIsNearViewport] = useState<boolean>(forceRender || pageNumber <= 2);
    const [hasRendered, setHasRendered] = useState<boolean>(false);
    const [isDarkPage, setIsDarkPage] = useState<boolean>(pageNumber === 1);
    const [pageDims, setPageDims] = useState<PageDimension>({
      width: baseWidth,
      height: baseHeight,
    });

    const setRefs = useCallback(
      (el: HTMLDivElement | null) => {
        wrapperRef.current = el;
        onRegisterRef(pageNumber, el);
      },
      [onRegisterRef, pageNumber]
    );

    useEffect(() => {
      if (forceRender) {
        setIsNearViewport(true);
        return;
      }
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
          rootMargin: '800px 0px',
          threshold: 0.01,
        }
      );

      observer.observe(el);
      return () => observer.disconnect();
    }, [scrollRoot, shouldUnloadOffscreen, forceRender]);

    // Strict aspect-preserving CSS dimensions
    const aspectRatio = pageDims.height / (pageDims.width || 595);
    const cssWidth = Math.max(200, Math.round(targetWidth));
    const cssHeight = Math.max(260, Math.round(cssWidth * aspectRatio));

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
              // ignore
            }
          }
          if (textLayerInstanceRef.current) {
            try {
              textLayerInstanceRef.current.cancel();
            } catch {
              // ignore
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

          // High-DPI Retina rendering capped sensibly for mobile memory
          const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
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

          if (isCancelled) return;

          // Detect dark cover / image-heavy page so Night mode won't wash it out
          const detectedDark = pageNumber === 1 ? true : sampleCanvasIsDark(canvas);
          setIsDarkPage(detectedDark);
          setHasRendered(true);

          // Render selectable text layer using pdfjs-dist v6 TextLayer
          const textContainer = textLayerRef.current;
          if (textContainer) {
            textContainer.innerHTML = '';
            if (enableTextLayer) {
              try {
                const textContent = await page.getTextContent();
                if (isCancelled || !textLayerRef.current) return;
                textContainer.style.setProperty('--scale-factor', String(exactScale));
                textContainer.style.setProperty('--total-scale-factor', String(exactScale));
                textContainer.style.width = `${Math.round(viewport.width)}px`;
                textContainer.style.height = `${Math.round(viewport.height)}px`;

                const textLayer = new pdfjsLib.TextLayer({
                  textContentSource: textContent,
                  container: textContainer,
                  viewport,
                });
                textLayerInstanceRef.current = textLayer;
                await textLayer.render();
              } catch (tlErr) {
                if ((tlErr as any)?.name !== 'AbortException') {
                  console.debug('PDF text layer notice:', tlErr);
                }
              }
            }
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
        if (textLayerInstanceRef.current) {
          try {
            textLayerInstanceRef.current.cancel();
          } catch {
            // ignore
          }
        }
      };
    }, [pdfDoc, pageNumber, cssWidth, isNearViewport, shouldUnloadOffscreen, enableTextLayer]);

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

    // Only invert in Night mode if the page isn't a dark cover/image page, or if user explicitly overrides
    const shouldApplyNightInvert = paperTheme === 'night' && (invertDarkPages || !isDarkPage);

    const getCanvasFilterStyle = (): React.CSSProperties => {
      if (paperTheme === 'sepia') {
        return {
          filter: isDarkPage
            ? 'sepia(0.1) brightness(0.96)'
            : 'sepia(0.32) brightness(0.96) contrast(0.96)',
        };
      }
      if (shouldApplyNightInvert) {
        return {
          filter: 'invert(0.89) hue-rotate(180deg) brightness(0.92) contrast(0.95)',
        };
      }
      return {};
    };

    const pageSurfaceClass =
      paperTheme === 'night'
        ? 'bg-[#141720] border-slate-800/90 shadow-[0_8px_30px_rgba(0,0,0,0.65)]'
        : paperTheme === 'sepia'
          ? 'bg-[#fbf3e4] border-[#d6c2a0]/70 shadow-[0_8px_28px_rgba(62,43,21,0.18)]'
          : 'bg-white border-slate-300/80 shadow-[0_10px_30px_rgba(15,23,42,0.14)]';

    const skeletonTint =
      paperTheme === 'night'
        ? 'bg-slate-800/70'
        : paperTheme === 'sepia'
          ? 'bg-[#e3d2b4]/80'
          : 'bg-slate-200/80';

    const pageCaptionColor =
      paperTheme === 'night'
        ? 'text-slate-400'
        : paperTheme === 'sepia'
          ? 'text-[#624a30]'
          : 'text-slate-600';

    return (
      <section
        ref={setRefs}
        data-pdf-page={pageNumber}
        aria-label={`Page ${pageNumber} of ${totalPages}`}
        className="mx-auto w-fit shrink-0"
      >
        <div
          onDoubleClick={onDoubleTap}
          onTouchEnd={handleTouchEnd}
          style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
          className={`relative rounded-md sm:rounded-lg overflow-hidden border transition-colors duration-200 ${pageSurfaceClass}`}
        >
          {/* Shimmering page skeleton with aria-hidden so screen readers never see duplicate "Page N" labels */}
          {!hasRendered && (
            <div
              aria-hidden="true"
              className="absolute inset-0 p-[10%] flex flex-col justify-between animate-pulse"
            >
              <div className="space-y-4">
                <div className={`h-4 w-2/3 mx-auto rounded ${skeletonTint}`} />
                <div className="space-y-2.5 pt-4">
                  <div className={`h-2.5 w-full rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-11/12 rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-full rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-4/5 rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-10/12 rounded ${skeletonTint}`} />
                </div>
                <div className="space-y-2.5 pt-4">
                  <div className={`h-2.5 w-full rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-full rounded ${skeletonTint}`} />
                  <div className={`h-2.5 w-3/4 rounded ${skeletonTint}`} />
                </div>
              </div>
              <div className={`h-2.5 w-12 mx-auto rounded ${skeletonTint}`} />
            </div>
          )}

          <canvas
            ref={canvasRef}
            style={getCanvasFilterStyle()}
            className={`block transition-opacity duration-200 ${hasRendered ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Selectable text overlay */}
          <div
            ref={textLayerRef}
            className={`pdf-text-layer ${enableTextLayer ? '' : 'hidden'}`}
          />
        </div>

        {/* Exactly ONE visible page caption per page (single text node prevents double-space rendering) */}
        <div
          aria-hidden="true"
          className={`mt-1.5 mb-0.5 text-center text-[11px] font-mono tabular-nums ${pageCaptionColor}`}
        >
          {`Page ${pageNumber}`}
        </div>
      </section>
    );
  }
);

PdfPageCanvas.displayName = 'PdfPageCanvas';

interface ThumbnailItemProps {
  pdfDoc: any;
  pageNumber: number;
  isActive: boolean;
  paperTheme: PdfPaperTheme;
  onSelect: (pageNum: number) => void;
}

const ThumbnailItem: React.FC<ThumbnailItemProps> = React.memo(
  ({ pdfDoc, pageNumber, isActive, paperTheme, onSelect }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
      let cancelled = false;
      const draw = async () => {
        try {
          const page = await pdfDoc.getPage(pageNumber);
          if (cancelled || !canvasRef.current) return;
          const vp1 = page.getViewport({ scale: 1 });
          const scale = 120 / (vp1.width || 595);
          const vp = page.getViewport({ scale });
          const canvas = canvasRef.current;
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) return;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (!cancelled) setReady(true);
        } catch {
          // ignore thumb cancel
        }
      };
      draw();
      return () => {
        cancelled = true;
      };
    }, [pdfDoc, pageNumber]);

    return (
      <button
        type="button"
        onClick={() => onSelect(pageNumber)}
        aria-label={`Jump to page ${pageNumber}`}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all ${
          isActive
            ? 'border-amber-500 ring-2 ring-amber-500/40 bg-amber-500/10'
            : paperTheme === 'night'
              ? 'border-slate-800 hover:border-slate-600 bg-slate-900/40'
              : paperTheme === 'sepia'
                ? 'border-[#d5bc92] hover:border-amber-600/60 bg-[#f6ebd7]'
                : 'border-slate-200 hover:border-slate-400 bg-slate-50'
        }`}
      >
        <div className="w-full aspect-[3/4] rounded overflow-hidden bg-slate-500/15 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className={`w-full h-full object-contain transition-opacity ${ready ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>
        <span
          className={`text-[11px] font-mono tabular-nums ${
            isActive
              ? 'text-amber-500 font-bold'
              : paperTheme === 'night'
                ? 'text-slate-300'
                : paperTheme === 'sepia'
                  ? 'text-[#4a3723]'
                  : 'text-slate-700'
          }`}
        >
          {pageNumber}
        </span>
      </button>
    );
  }
);

ThumbnailItem.displayName = 'ThumbnailItem';

interface ContinuousPdfViewerProps {
  story: Story;
  mode: 'page' | 'modal';
  onBack: () => void;
  onOpenWebReader?: () => void;
  onDownloadSuccess?: () => void;
  onDownloadError?: () => void;
}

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
  const [loadingStatus, setLoadingStatus] = useState<string>('Opening PDF document...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);

  // Reader settings
  const [zoomMultiplier, setZoomMultiplier] = useState<number>(1.0);
  const [fitMode, setFitMode] = useState<PdfFitMode>('width');
  const [viewMode, setViewMode] = useState<PdfViewMode>('continuous');
  const [pinchPreviewScale, setPinchPreviewScale] = useState<number>(1.0);
  const [paperTheme, setPaperTheme] = useState<PdfPaperTheme>(getSavedPdfTheme);
  const [invertDarkPages, setInvertDarkPages] = useState<boolean>(false);
  const [enableTextLayer, setEnableTextLayer] = useState<boolean>(getSavedTextLayerEnabled);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [showPageJump, setShowPageJump] = useState<boolean>(false);
  const [showZoomPopover, setShowZoomPopover] = useState<boolean>(false);
  const [showThumbnails, setShowThumbnails] = useState<boolean>(false);
  const [chromeHidden, setChromeHidden] = useState<boolean>(false);
  const [jumpInputValue, setJumpInputValue] = useState<string>('1');

  // Container measurement via ResizeObserver
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollRootEl, setScrollRootEl] = useState<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 760,
  }));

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

  // Persist theme & text-layer toggle
  useEffect(() => {
    try {
      localStorage.setItem(PDF_THEME_STORAGE_KEY, paperTheme);
      localStorage.setItem(PDF_TEXT_LAYER_KEY, String(enableTextLayer));
    } catch {
      // ignore
    }
  }, [paperTheme, enableTextLayer]);

  // Measure viewport dimensions for Fit Width & Fit Page
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setScrollRootEl(el);

    const updateSize = () => {
      if (el.clientWidth > 0) {
        setViewportSize({
          width: el.clientWidth,
          height: el.clientHeight || window.innerHeight - 120,
        });
      }
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sync fullscreen state (restore bars when leaving fullscreen)
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) setChromeHidden(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load PDF document with shared in-memory cache (avoids double-initializing between modal and #pdf-reader)
  useEffect(() => {
    let isMounted = true;
    const cacheKey = getPdfCacheKey(story);

    const applyLoaded = (doc: any, dims: PageDimension) => {
      if (!isMounted) return;
      setBaseDims(dims);
      setPdfDoc(doc);
      setTotalPages(doc.numPages || 1);
      setActivePage(1);
      setJumpInputValue('1');
      setErrorMessage(null);
      setIsLoading(false);
    };

    // Instant cache hit!
    if (retryToken === 0 && pdfDocCache.has(cacheKey)) {
      const entry = pdfDocCache.get(cacheKey)!;
      entry.lastUsed = Date.now();
      applyLoaded(entry.doc, entry.baseDims);
      return () => {
        isMounted = false;
      };
    }

    setIsLoading(true);
    setErrorMessage(null);
    setPdfDoc(null);
    setActivePage(1);
    setZoomMultiplier(1.0);
    setFitMode('width');
    setLoadingStatus('Checking local cache...');
    ensurePdfWorker();

    const loadPdfInternal = async (): Promise<{ doc: any; baseDims: PageDimension } | null> => {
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
          if (isMounted) setLoadingStatus('Opening cached PDF...');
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

      // 2. Remote non-blob URL (with 8s timeout + background IndexedDB caching)
      if (!loadedDoc && story.pdfUrl && !story.pdfUrl.startsWith('blob:')) {
        if (isMounted) setLoadingStatus('Fetching PDF document...');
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
          if (isMounted) setLoadingStatus('Loading uploaded PDF...');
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

      // 4. Synthesize pristine StoryNest PDF on the fly
      if (!loadedDoc) {
        try {
          if (isMounted) setLoadingStatus('Typesetting StoryNest PDF edition...');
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

      if (!loadedDoc) return null;

      let dims: PageDimension = { width: 595, height: 842 };
      try {
        const firstPage = await loadedDoc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        dims = { width: vp.width || 595, height: vp.height || 842 };
      } catch {
        // default A4
      }

      setCachedPdfDoc(cacheKey, loadedDoc, dims);
      return { doc: loadedDoc, baseDims: dims };
    };

    let promise = retryToken === 0 ? pdfInFlightCache.get(cacheKey) : undefined;
    if (!promise) {
      promise = loadPdfInternal().finally(() => {
        pdfInFlightCache.delete(cacheKey);
      });
      pdfInFlightCache.set(cacheKey, promise);
    }

    promise.then((res) => {
      if (!isMounted) return;
      if (res) {
        applyLoaded(res.doc, res.baseDims);
      } else {
        setErrorMessage(
          'Unable to render PDF document for this story. You can try again or switch to the Web Reader.'
        );
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [story.id, story.pdfUrl, retryToken]);

  // Track active page while scrolling in continuous mode
  useEffect(() => {
    if (viewMode !== 'continuous') return;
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
  }, [totalPages, viewMode]);

  const scrollToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(totalPages || 1, pageNum));
      setActivePage(clamped);
      setJumpInputValue(String(clamped));
      setShowPageJump(false);
      setShowZoomPopover(false);

      if (viewMode === 'single') {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      const el = pageRefs.current.get(clamped);
      if (el && scrollContainerRef.current) {
        const scroller = scrollContainerRef.current;
        const targetTop = el.offsetTop - 16;
        scroller.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }
    },
    [totalPages, viewMode]
  );

  // Zoom controls (75% to 200% via buttons, up to 250% via pinch)
  const handleZoomIn = useCallback(() => {
    setZoomMultiplier((z) => Math.min(2.0, +(z + 0.25).toFixed(2)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomMultiplier((z) => Math.max(0.75, +(z - 0.25).toFixed(2)));
  }, []);

  const handleResetFit = useCallback(() => {
    setZoomMultiplier(1.0);
  }, []);

  const handleToggleFitMode = useCallback(() => {
    setFitMode((m) => (m === 'width' ? 'page' : 'width'));
    setZoomMultiplier(1.0);
  }, []);

  const handleDoubleTap = useCallback(() => {
    setZoomMultiplier((z) => (Math.abs(z - 1.0) < 0.12 ? 1.5 : 1.0));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (isLoading || errorMessage || totalPages <= 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (showPageJump) {
          e.stopPropagation();
          setShowPageJump(false);
        } else if (showZoomPopover) {
          e.stopPropagation();
          setShowZoomPopover(false);
        } else if (showThumbnails) {
          e.stopPropagation();
          setShowThumbnails(false);
        } else if (chromeHidden) {
          e.stopPropagation();
          setChromeHidden(false);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (viewMode === 'single' || e.key === 'PageDown') {
          e.preventDefault();
          scrollToPage(activePage + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (viewMode === 'single' || e.key === 'PageUp') {
          e.preventDefault();
          scrollToPage(activePage - 1);
        }
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetFit();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [
    isLoading,
    errorMessage,
    totalPages,
    activePage,
    viewMode,
    showPageJump,
    showZoomPopover,
    showThumbnails,
    chromeHidden,
    scrollToPage,
    handleZoomIn,
    handleZoomOut,
    handleResetFit,
  ]);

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
      const clampedNext = Math.max(0.75, Math.min(2.5, pinchStateRef.current.startZoom * ratio));
      setPinchPreviewScale(clampedNext / zoomMultiplier);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchStateRef.current.active && e.touches.length < 2) {
      const committed = Math.max(0.75, Math.min(2.5, +(zoomMultiplier * pinchPreviewScale).toFixed(2)));
      pinchStateRef.current.active = false;
      setPinchPreviewScale(1.0);
      if (Math.abs(committed - zoomMultiplier) > 0.04) {
        setZoomMultiplier(committed);
      }
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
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

  // Compute baseline fit dimensions (Fit Width vs Fit Page)
  const isNarrowMobile = viewportSize.width < 640;
  const horizontalGutter = isNarrowMobile ? 24 : 48;
  const fitWidthBase = isNarrowMobile
    ? Math.max(260, viewportSize.width - horizontalGutter)
    : Math.min(820, Math.max(320, viewportSize.width - horizontalGutter));

  const pageAspect = (baseDims.height || 842) / (baseDims.width || 595);
  const fitPageWidth = Math.max(
    240,
    Math.round(((viewportSize.height || 640) - (isNarrowMobile ? 56 : 72)) / pageAspect)
  );
  // Hide FitP toggle when portrait mobile fit-width already fits vertically (prevents no-op button)
  const fitPageDiffers = fitWidthBase - fitPageWidth > 24;
  const effectiveFitMode: PdfFitMode = fitPageDiffers ? fitMode : 'width';
  const baselineWidth = effectiveFitMode === 'page' ? fitPageWidth : fitWidthBase;
  const targetPageWidth = Math.round(baselineWidth * zoomMultiplier);
  const progressPercent = totalPages > 0 ? Math.min(100, Math.round((activePage / totalPages) * 100)) : 0;

  const zoomLabel =
    Math.abs(zoomMultiplier - 1) < 0.03
      ? effectiveFitMode === 'page'
        ? 'Fit Pg'
        : 'Fit'
      : `${Math.round(zoomMultiplier * 100)}%`;

  const handleStageClick = () => {
    if (showPageJump) setShowPageJump(false);
    if (showZoomPopover) setShowZoomPopover(false);
    // Optional distraction-free bar toggle only inside mobile fullscreen mode
    if (isFullscreen && isNarrowMobile && !showThumbnails && !showPageJump && !showZoomPopover) {
      const selection = window.getSelection?.()?.toString() || '';
      if (!selection) {
        setChromeHidden((prev) => !prev);
      }
    }
  };

  // Cohesive surface theme tokens matching Day / Sepia / Night across header, backdrop, drawers, and bottom bar
  const themeTokens =
    paperTheme === 'sepia'
      ? {
          shell: 'bg-[#e2d2b4] text-[#2b1f12]',
          bar: 'bg-[#f4e8d2]/95 border-[#d5bc92] text-[#2b1f12]',
          backdrop: 'bg-[#e2d2b4]',
          surface: 'bg-[#ecddc1] border-[#cfb383] text-[#2b1f12]',
          button: 'bg-[#efe1c8] hover:bg-[#e5d2b0] border-[#cfb383] text-[#3a2a19]',
          buttonGhost: 'text-[#4a3723] hover:text-[#2b1f12] hover:bg-[#e4d2b2]/80',
          muted: 'text-[#5b432a]',
          progressTrack: 'bg-[#d8c19a]',
          popover: 'bg-[#f7ecda] border-[#cfb383] text-[#2b1f12]',
          input: 'bg-[#fff9ef] border-[#cfb383] text-[#2b1f12]',
          drawer: 'bg-[#f1e4cd] border-[#d5bc92] text-[#2b1f12]',
        }
      : paperTheme === 'night'
        ? {
            shell: 'bg-[#0a0c11] text-slate-100',
            bar: 'bg-[#10131a]/95 border-white/10 text-slate-100',
            backdrop: 'bg-[#0a0c11]',
            surface: 'bg-[#171b24] border-slate-700/80 text-slate-200',
            button: 'bg-[#181c26] hover:bg-[#232836] border-slate-700/80 text-slate-200',
            buttonGhost: 'text-slate-300 hover:text-white hover:bg-slate-800/80',
            muted: 'text-slate-400',
            progressTrack: 'bg-slate-900',
            popover: 'bg-[#141821] border-slate-700/90 text-slate-100',
            input: 'bg-[#0b0e14] border-slate-700 text-slate-100',
            drawer: 'bg-[#0e1118] border-white/10 text-slate-100',
          }
        : {
            shell: 'bg-[#e6eaf0] text-slate-900',
            bar: 'bg-white/95 border-slate-200/90 text-slate-900',
            backdrop: 'bg-[#e6eaf0]',
            surface: 'bg-slate-100 border-slate-200 text-slate-800',
            button: 'bg-slate-100 hover:bg-slate-200/90 border-slate-300/90 text-slate-800',
            buttonGhost: 'text-slate-600 hover:text-slate-950 hover:bg-slate-100',
            muted: 'text-slate-600',
            progressTrack: 'bg-slate-200',
            popover: 'bg-white border-slate-300 text-slate-900',
            input: 'bg-slate-50 border-slate-300 text-slate-900',
            drawer: 'bg-[#f8fafc] border-slate-200 text-slate-900',
          };

  const paperThemeMeta = {
    day: { label: 'Day', icon: <Sun className="w-4 h-4" /> },
    sepia: { label: 'Sepia', icon: <BookOpen className="w-4 h-4" /> },
    night: { label: 'Night', icon: <Moon className="w-4 h-4" /> },
  };

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);
  const visiblePageNumbers = viewMode === 'single' ? [activePage] : pageNumbers;

  return (
    <div
      ref={rootRef}
      className={`relative flex flex-col w-full overflow-hidden transition-colors duration-200 ${themeTokens.shell} ${
        mode === 'page'
          ? 'h-dvh'
          : 'h-full rounded-none sm:rounded-2xl border-0 sm:border sm:border-slate-700/60'
      }`}
    >
      {/* Top Safe-Area + Progress Bar + Header */}
      {!chromeHidden && (
        <div
          className={`shrink-0 z-30 border-b pt-[env(safe-area-inset-top)] transition-colors duration-200 ${themeTokens.bar}`}
        >
          {/* Reading Progress Bar */}
          <div className={`h-0.5 w-full ${themeTokens.progressTrack}`}>
            <div
              className="h-full bg-amber-500 transition-[width] duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Slim Single Top Header */}
          <header
            className={`h-[54px] sm:h-14 px-2.5 sm:px-4 backdrop-blur-md flex items-center justify-between gap-2 transition-colors duration-200 ${
              paperTheme === 'night'
                ? 'bg-[#10131a]/95 text-slate-100'
                : paperTheme === 'sepia'
                  ? 'bg-[#f4e8d2]/95 text-[#2b1f12]'
                  : 'bg-white/95 text-slate-900'
            }`}
          >
            {/* Left: Back/Close + Thumbnails + Title */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={onBack}
                className={`min-h-[42px] min-w-[42px] sm:min-h-[40px] sm:min-w-0 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors shrink-0 active:scale-95 ${themeTokens.button}`}
                aria-label={mode === 'modal' ? 'Close PDF reader' : 'Back to Story Reader'}
                title={mode === 'modal' ? 'Close PDF Reader' : 'Back to Story Reader'}
              >
                {mode === 'modal' ? <X className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                <span className="hidden sm:inline whitespace-nowrap">
                  {mode === 'modal' ? 'Close' : 'Back'}
                </span>
              </button>

              {!isLoading && !errorMessage && totalPages > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPageJump(false);
                    setShowZoomPopover(false);
                    setShowThumbnails((v) => !v);
                  }}
                  className={`min-h-[42px] min-w-[42px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border flex items-center justify-center transition-colors shrink-0 active:scale-95 ${
                    showThumbnails
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : themeTokens.button
                  }`}
                  aria-label="Toggle page thumbnails"
                  aria-pressed={showThumbnails}
                  title="Page Thumbnails"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              )}

              <div className="min-w-0 flex-1">
                <h2
                  className={`text-[13px] sm:text-sm font-serif-heading font-semibold truncate leading-tight ${
                    paperTheme === 'night'
                      ? 'text-slate-100'
                      : paperTheme === 'sepia'
                        ? 'text-[#2b1f12]'
                        : 'text-slate-900'
                  }`}
                >
                  {story.title}
                </h2>
                <p className={`text-[11px] truncate leading-tight mt-0.5 ${themeTokens.muted}`}>
                  <span className="hidden sm:inline">
                    {story.author}
                    {totalPages > 0 && !isLoading
                      ? ` · ${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`
                      : ''}
                  </span>
                  <span className="sm:hidden">
                    {totalPages > 0 && !isLoading
                      ? `${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`
                      : story.author}
                  </span>
                </p>
              </div>
            </div>

        {/* Desktop Center: Paper Theme, Night Cover Toggle, Zoom, Fit, View Mode, Prev/Next Page */}
        {!isLoading && !errorMessage && totalPages > 0 && (
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            {/* Paper Mode Segmented Control */}
            <div
              className={`flex items-center p-0.5 rounded-lg border ${themeTokens.surface}`}
              role="group"
              aria-label="PDF paper mode"
            >
              {(['day', 'sepia', 'night'] as PdfPaperTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPaperTheme(t)}
                  className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                    paperTheme === t
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : themeTokens.buttonGhost
                  }`}
                >
                  {paperThemeMeta[t].icon}
                  <span>{paperThemeMeta[t].label}</span>
                </button>
              ))}
            </div>

            {/* Night Cover Inversion Toggle */}
            {paperTheme === 'night' && (
              <button
                type="button"
                onClick={() => setInvertDarkPages((v) => !v)}
                className={`px-2 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                  invertDarkPages
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : themeTokens.button
                }`}
                aria-pressed={invertDarkPages}
                title="By default, dark cover pages stay un-inverted in Night mode. Toggle to invert all pages."
              >
                <Contrast className="w-3.5 h-3.5" />
                <span>{invertDarkPages ? 'Invert all' : 'Invert text'}</span>
              </button>
            )}

            {/* Zoom Controls */}
            <div className={`flex items-center p-0.5 rounded-lg border ${themeTokens.surface}`}>
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomMultiplier <= 0.75}
                className={`p-1.5 rounded-md disabled:opacity-35 transition-colors ${themeTokens.buttonGhost}`}
                aria-label="Zoom out"
                title="Zoom Out (-)"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={fitPageDiffers ? handleToggleFitMode : handleResetFit}
                className="px-2 py-1 text-xs font-mono tabular-nums hover:text-amber-500 transition-colors whitespace-nowrap"
                title={fitPageDiffers ? 'Toggle Fit Width / Fit Page (0 resets zoom)' : 'Reset to Fit Width (0)'}
              >
                {zoomLabel}
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomMultiplier >= 2.0}
                className={`p-1.5 rounded-md disabled:opacity-35 transition-colors ${themeTokens.buttonGhost}`}
                aria-label="Zoom in"
                title="Zoom In (+)"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Prev / Page Counter / Next */}
            <div className={`flex items-center p-0.5 rounded-lg border ${themeTokens.surface}`}>
              <button
                type="button"
                disabled={activePage <= 1}
                onClick={() => scrollToPage(activePage - 1)}
                className={`p-1.5 rounded-md disabled:opacity-35 transition-colors ${themeTokens.buttonGhost}`}
                aria-label="Previous page"
                title="Previous page (Left Arrow / Page Up)"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setJumpInputValue(String(activePage));
                  setShowZoomPopover(false);
                  setShowThumbnails(false);
                  setShowPageJump((v) => !v);
                }}
                className="px-2 py-1 text-xs font-mono tabular-nums hover:text-amber-500 transition-colors whitespace-nowrap"
                title="Jump to page"
                aria-label={`Page ${activePage} of ${totalPages}. Click to jump.`}
              >
                <span className="text-amber-500 font-bold">{activePage}</span> / {totalPages}
              </button>
              <button
                type="button"
                disabled={activePage >= totalPages}
                onClick={() => scrollToPage(activePage + 1)}
                className={`p-1.5 rounded-md disabled:opacity-35 transition-colors ${themeTokens.buttonGhost}`}
                aria-label="Next page"
                title="Next page (Right Arrow / Page Down)"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* View mode (Continuous / Single) & Text Layer toggle */}
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'continuous' ? 'single' : 'continuous'))}
              className={`p-1.5 rounded-lg border transition-colors ${themeTokens.button}`}
              aria-label={viewMode === 'continuous' ? 'Switch to single page view' : 'Switch to continuous scroll'}
              title={viewMode === 'continuous' ? 'Continuous Scroll (click for Single Page)' : 'Single Page (click for Continuous Scroll)'}
            >
              {viewMode === 'continuous' ? (
                <Rows3 className="w-4 h-4" />
              ) : (
                <Columns2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setEnableTextLayer((v) => !v)}
              className={`p-1.5 rounded-lg border transition-colors ${
                enableTextLayer
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-500'
                  : themeTokens.button
              }`}
              aria-pressed={enableTextLayer}
              aria-label={enableTextLayer ? 'Disable text selection' : 'Enable text selection'}
              title={enableTextLayer ? 'Text selection enabled' : 'Enable selectable text'}
            >
              <MousePointerClick className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Right: Download + Fullscreen (both modal and page modes) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="min-h-[42px] min-w-[42px] sm:min-h-[40px] sm:min-w-0 sm:px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm disabled:opacity-60 active:scale-95"
            aria-label="Download PDF"
            title="Download PDF"
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span className="hidden xl:inline whitespace-nowrap">Download PDF</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className={`min-h-[42px] min-w-[42px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl border transition-colors active:scale-95 ${themeTokens.button}`}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>
        </div>
      )}

      {/* Main Content Area (Desktop inline Thumbnail Drawer / Mobile Slide-Over Overlay + Full-Width PDF Stage) */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Thumbnail Drawer: Slide-over overlay below lg (< 1024px) so the PDF stage stays 100% width */}
        {showThumbnails && !isLoading && !errorMessage && pdfDoc && totalPages > 0 && (
          <>
            <div
              onClick={() => setShowThumbnails(false)}
              aria-hidden="true"
              className="lg:hidden absolute inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
            />
            <aside
              aria-label="Page thumbnails"
              className={`absolute lg:static inset-y-0 left-0 z-40 lg:z-20 w-[min(17rem,76vw)] lg:w-44 shrink-0 border-r overflow-y-auto overscroll-contain p-3 lg:p-2.5 space-y-2.5 shadow-2xl lg:shadow-none transition-colors duration-200 ${themeTokens.drawer}`}
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <span className={`text-xs font-semibold uppercase tracking-wider ${themeTokens.muted}`}>
                  Pages
                </span>
                <button
                  type="button"
                  onClick={() => setShowThumbnails(false)}
                  className={`min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 lg:p-1 flex items-center justify-center rounded-xl ${themeTokens.buttonGhost}`}
                  aria-label="Close thumbnails"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
                {pageNumbers.map((n) => (
                  <ThumbnailItem
                    key={`thumb-${n}`}
                    pdfDoc={pdfDoc}
                    pageNumber={n}
                    isActive={n === activePage}
                    paperTheme={paperTheme}
                    onSelect={(p) => {
                      scrollToPage(p);
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setShowThumbnails(false);
                      }
                    }}
                  />
                ))}
              </div>
            </aside>
          </>
        )}

        {/* Scrollable PDF Stage — block w-max min-w-full with mx-auto pages prevents left/right edge clipping at >100% zoom */}
        <div
          ref={scrollContainerRef}
          onClick={handleStageClick}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`flex-1 min-w-0 overflow-x-auto overflow-y-auto overscroll-x-contain overscroll-y-contain transition-colors duration-200 ${themeTokens.backdrop}`}
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
        >
          {/* Page-shaped Skeleton Loading State */}
          {isLoading && (
            <div className="w-full h-full flex flex-col items-center justify-start px-4 py-6 sm:py-8">
              <div
                style={{ width: `${Math.min(540, Math.max(260, fitWidthBase))}px` }}
                className={`aspect-[3/4] max-h-[65vh] rounded-lg border p-8 flex flex-col justify-between shadow-lg animate-pulse ${
                  paperTheme === 'night'
                    ? 'bg-[#141720] border-slate-800'
                    : paperTheme === 'sepia'
                      ? 'bg-[#fbf3e4] border-[#d6c2a0]'
                      : 'bg-white border-slate-300'
                }`}
              >
                <div className="space-y-4">
                  <div className="h-5 w-2/3 mx-auto rounded bg-slate-400/25" />
                  <div className="h-3 w-1/3 mx-auto rounded bg-slate-400/20" />
                  <div className="space-y-2.5 pt-6">
                    <div className="h-3 w-full rounded bg-slate-400/20" />
                    <div className="h-3 w-11/12 rounded bg-slate-400/20" />
                    <div className="h-3 w-full rounded bg-slate-400/20" />
                    <div className="h-3 w-4/5 rounded bg-slate-400/20" />
                  </div>
                </div>
                <div className="flex flex-col items-center gap-2 text-center">
                  <Loader2 className="w-6 h-6 text-amber-500 animate-spin" />
                  <p className={`text-xs font-medium ${themeTokens.muted}`}>{loadingStatus}</p>
                </div>
              </div>
            </div>
          )}

          {/* Error State */}
          {errorMessage && !isLoading && (
            <div className="flex items-center justify-center h-full min-h-[320px] p-5">
              <div
                className={`max-w-md w-full p-6 rounded-2xl border text-center space-y-4 shadow-2xl ${themeTokens.popover}`}
              >
                <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="font-serif-heading text-lg font-bold">PDF Document Unavailable</h3>
                  <p className={`text-sm leading-relaxed ${themeTokens.muted}`}>{errorMessage}</p>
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
                      className={`min-h-[44px] px-4 py-2.5 border font-medium text-sm rounded-xl transition-colors ${themeTokens.button}`}
                    >
                      Read in Web Reader
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Page Stack — block layout guarantees horizontal scrollbar reaches full left & right edges cleanly */}
          {!isLoading && !errorMessage && pdfDoc && totalPages > 0 && (
            <div
              className="block min-w-full w-max px-3 sm:px-6 pt-3 sm:pt-6 pb-8 sm:pb-10 space-y-3 sm:space-y-5 origin-top"
              style={
                pinchPreviewScale !== 1
                  ? {
                      transform: `scale(${pinchPreviewScale})`,
                      transition: 'none',
                    }
                  : undefined
              }
            >
              {visiblePageNumbers.map((pageNum) => (
                <PdfPageCanvas
                  key={`${story.id}-${pageNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  totalPages={totalPages}
                  baseWidth={baseDims.width}
                  baseHeight={baseDims.height}
                  targetWidth={targetPageWidth}
                  paperTheme={paperTheme}
                  invertDarkPages={invertDarkPages}
                  enableTextLayer={enableTextLayer}
                  scrollRoot={scrollRootEl}
                  shouldUnloadOffscreen={viewMode === 'continuous' && totalPages > 14}
                  forceRender={viewMode === 'single'}
                  onRegisterRef={registerPageRef}
                  onDoubleTap={handleDoubleTap}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Click-away backdrop for Jump to Page & Zoom popovers */}
      {(showPageJump || showZoomPopover) && (
        <div
          onClick={() => {
            setShowPageJump(false);
            setShowZoomPopover(false);
          }}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-transparent"
        />
      )}

      {/* Mobile Zoom Popover */}
      {showZoomPopover && totalPages > 0 && (
        <div
          role="dialog"
          aria-label="Zoom controls"
          className={`lg:hidden absolute right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 w-64 p-3.5 rounded-2xl border shadow-2xl space-y-3 ${themeTokens.popover}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Zoom</span>
            <button
              type="button"
              onClick={() => setShowZoomPopover(false)}
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${themeTokens.buttonGhost}`}
              aria-label="Close zoom controls"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomMultiplier <= 0.75}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border disabled:opacity-35 ${themeTokens.button}`}
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="flex-1 text-center text-sm font-mono tabular-nums font-bold text-amber-500">
              {zoomLabel}
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomMultiplier >= 2.0}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border disabled:opacity-35 ${themeTokens.button}`}
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: 'Fit', value: 1.0 },
              { label: '125%', value: 1.25 },
              { label: '150%', value: 1.5 },
              { label: '200%', value: 2.0 },
            ].map((preset) => {
              const active = Math.abs(zoomMultiplier - preset.value) < 0.04;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setFitMode('width');
                    setZoomMultiplier(preset.value);
                  }}
                  className={`min-h-[40px] rounded-xl border text-xs font-mono tabular-nums font-semibold transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : themeTokens.button
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p className={`text-[11px] text-center ${themeTokens.muted}`}>
            Tip: pinch or double-tap any page to zoom
          </p>
        </div>
      )}

      {/* Page Jump Popover */}
      {showPageJump && totalPages > 0 && (
        <div
          role="dialog"
          aria-label="Jump to page"
          className={`absolute left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:right-28 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-auto lg:top-16 z-40 w-[min(17rem,calc(100vw-1.5rem))] p-4 rounded-2xl border shadow-2xl space-y-3 ${themeTokens.popover}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Jump to Page</span>
            <button
              type="button"
              onClick={() => setShowPageJump(false)}
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${themeTokens.buttonGhost}`}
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
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border disabled:opacity-35 ${themeTokens.button}`}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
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
                className={`w-full min-h-[44px] border rounded-xl px-2 text-base sm:text-sm font-mono tabular-nums text-center focus:outline-none focus:border-amber-500 ${themeTokens.input}`}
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
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border disabled:opacity-35 ${themeTokens.button}`}
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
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
          {paperTheme === 'night' && (
            <button
              type="button"
              onClick={() => setInvertDarkPages((v) => !v)}
              className={`w-full min-h-[42px] py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                invertDarkPages
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-500'
                  : themeTokens.button
              }`}
              aria-pressed={invertDarkPages}
            >
              <Contrast className="w-3.5 h-3.5" />
              <span>{invertDarkPages ? 'Inverting all pages' : 'Preserve dark cover pages'}</span>
            </button>
          )}
        </div>
      )}

      {/* Mobile/Tablet Bottom Bar (< lg) — generous >=44px touch targets & safe-area inset */}
      {!chromeHidden && !isLoading && !errorMessage && totalPages > 0 && (
        <div
          className={`lg:hidden min-h-[60px] pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] px-2.5 backdrop-blur-md border-t flex items-center justify-between gap-2 shrink-0 z-30 transition-colors duration-200 ${themeTokens.bar}`}
        >
          {/* Paper Mode Cycle */}
          <button
            type="button"
            onClick={cyclePaperTheme}
            className={`min-h-[44px] min-w-[44px] sm:px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors active:scale-95 shrink-0 ${themeTokens.button}`}
            aria-label={`Paper mode: ${paperThemeMeta[paperTheme].label}. Tap to switch.`}
          >
            {paperThemeMeta[paperTheme].icon}
            <span className="hidden sm:inline">{paperThemeMeta[paperTheme].label}</span>
          </button>

          {/* Prev / Page Jump / Next (>=44px tap areas) */}
          <div className={`flex items-center rounded-xl border p-0.5 shrink-0 ${themeTokens.surface}`}>
            <button
              type="button"
              disabled={activePage <= 1}
              onClick={() => scrollToPage(activePage - 1)}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-35 rounded-lg active:scale-95 ${themeTokens.buttonGhost}`}
              aria-label="Previous page"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setJumpInputValue(String(activePage));
                setShowZoomPopover(false);
                setShowThumbnails(false);
                setShowPageJump((v) => !v);
              }}
              className="min-h-[44px] min-w-[58px] px-2 text-xs font-mono tabular-nums whitespace-nowrap rounded-lg active:scale-95"
              aria-label={`Page ${activePage} of ${totalPages}. Tap to jump.`}
            >
              <span className="text-amber-500 font-bold">{activePage}</span>
              <span className={themeTokens.muted}> / {totalPages}</span>
            </button>
            <button
              type="button"
              disabled={activePage >= totalPages}
              onClick={() => scrollToPage(activePage + 1)}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center disabled:opacity-35 rounded-lg active:scale-95 ${themeTokens.buttonGhost}`}
              aria-label="Next page"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Zoom Trigger Pill (< sm) opening Zoom popover */}
          <button
            type="button"
            onClick={() => {
              setShowPageJump(false);
              setShowThumbnails(false);
              setShowZoomPopover((v) => !v);
            }}
            className={`sm:hidden min-h-[44px] min-w-[68px] px-2.5 rounded-xl border text-xs font-mono tabular-nums font-semibold flex items-center justify-center gap-1 transition-colors active:scale-95 shrink-0 ${
              showZoomPopover
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : themeTokens.button
            }`}
            aria-label={`Zoom: ${zoomLabel}. Tap to adjust zoom.`}
            aria-expanded={showZoomPopover}
          >
            <ZoomIn className="w-3.5 h-3.5 shrink-0" />
            <span>{zoomLabel}</span>
          </button>

          {/* Tablet Inline Zoom Controls (sm to lg) */}
          <div className={`hidden sm:flex items-center rounded-xl border p-0.5 shrink-0 ${themeTokens.surface}`}>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomMultiplier <= 0.75}
              className={`min-h-[44px] min-w-[42px] flex items-center justify-center disabled:opacity-35 rounded-lg ${themeTokens.buttonGhost}`}
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={fitPageDiffers ? handleToggleFitMode : handleResetFit}
              className="min-h-[44px] px-2.5 text-xs font-mono tabular-nums font-semibold text-amber-500 rounded-lg whitespace-nowrap"
              aria-label={fitPageDiffers ? 'Toggle fit width or fit page' : 'Reset zoom to fit width'}
            >
              {zoomLabel}
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomMultiplier >= 2.0}
              className={`min-h-[44px] min-w-[42px] flex items-center justify-center disabled:opacity-35 rounded-lg ${themeTokens.buttonGhost}`}
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
