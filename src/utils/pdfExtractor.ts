import * as pdfjsLib from 'pdfjs-dist';
import { Chapter } from '../types';
import { ensurePdfWorker } from './pdfWorkerInit';
import {
  PdfTextLine,
  RawPdfPage,
  ParsedManuscriptResult,
  ParseOptions,
  parsePdfPagesToChapters,
  computeBodyFontSize,
  countWords,
  cleanTypographyArtifacts,
  isSceneBreak,
  isProseSubheading,
  isClosingMarker,
  normalizeClosingMarker,
  normalizeExtractedParagraphs,
  isCoverOrMetadataPage,
  formatCleanChapterTitle,
} from './manuscriptParser';

// Configure pdfjs worker
ensurePdfWorker();

// Preserve existing named exports used by StoryReaderPage and other consumers
export {
  isSceneBreak,
  isProseSubheading,
  isClosingMarker,
  normalizeClosingMarker,
  normalizeExtractedParagraphs,
  isCoverOrMetadataPage,
  formatCleanChapterTitle,
};

export interface RawPdfDocument {
  pages: RawPdfPage[];
  pageCount: number;
  hasSelectableText: boolean;
  bodyFontSize: number;
  coverImageUrl?: string;
}

export interface ExtractedPdfData extends ParsedManuscriptResult {
  pageCount: number;
  hasSelectableText: boolean;
  rawPages: RawPdfPage[];
  bodyFontSize: number;
  coverImageUrl?: string;
}

async function preparePdfInput(
  input: File | Blob | ArrayBuffer | Uint8Array | string
): Promise<{ data?: Uint8Array; url?: string }> {
  if (typeof input === 'string') {
    return { url: input };
  }
  if (input instanceof ArrayBuffer) {
    if (input.byteLength === 0 || (input as any).detached) {
      throw new Error('PDF ArrayBuffer is detached or empty.');
    }
    return { data: new Uint8Array(input.slice(0)) };
  }
  if (input instanceof Uint8Array) {
    if (input.byteLength === 0 || input.buffer.byteLength === 0 || (input.buffer as any).detached) {
      throw new Error('PDF Uint8Array buffer is detached or empty.');
    }
    return {
      data: new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)),
    };
  }
  const buffer = await input.arrayBuffer();
  return { data: new Uint8Array(buffer) };
}

/**
 * Renders a specific page of a PDF (default page 1) to a crisp compressed image data URL
 * suitable for use as the story cover artwork.
 */
export async function extractCoverImageFromPdf(
  input: File | Blob | ArrayBuffer | Uint8Array | string,
  pageNumber: number = 1,
  targetWidth: number = 900
): Promise<{ coverImageUrl: string; width: number; height: number } | null> {
  try {
    const source = await preparePdfInput(input);
    const loadingTask = pdfjsLib.getDocument(source.data ? { data: source.data } : { url: source.url! });
    const pdf = await loadingTask.promise;
    if (pdf.numPages < 1) return null;

    const targetPageNum = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(targetPageNum);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const scale = Math.max(1, Math.min(2.4, targetWidth / Math.max(1, unscaledViewport.width)));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const canvasContext = canvas.getContext('2d', { alpha: false });
    if (!canvasContext) return null;

    canvasContext.fillStyle = '#070b14';
    canvasContext.fillRect(0, 0, canvas.width, canvas.height);

    await (page.render as any)({
      canvasContext,
      viewport,
      canvas,
    }).promise;

    const coverImageUrl = canvas.toDataURL('image/jpeg', 0.85);
    return {
      coverImageUrl,
      width: canvas.width,
      height: canvas.height,
    };
  } catch (err) {
    console.warn('Cover extraction from PDF page failed:', err);
    return null;
  }
}

interface PositionedGlyph {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fontName: string;
  hasEOL?: boolean;
}

/**
 * Reconstructs ordered PdfTextLines from a pdf.js TextContent object using Y/X geometry.
 */
function buildGeometryLines(textContent: any): {
  lines: PdfTextLine[];
  medianLeading: number;
  leftMargin: number;
  maxLineWidth: number;
} {
  const styles = textContent.styles || {};
  const glyphs: PositionedGlyph[] = [];

  for (const raw of textContent.items as any[]) {
    if (!raw || typeof raw.str !== 'string') continue;
    const str = raw.str;
    if (str.length === 0 && !raw.hasEOL) continue;

    const tr = Array.isArray(raw.transform) ? raw.transform : [12, 0, 0, 12, 0, 0];
    const scaleX = Math.hypot(tr[0] || 0, tr[1] || 0);
    const scaleY = Math.hypot(tr[2] || 0, tr[3] || 0);
    const fontSize = Math.max(
      Number(raw.height) || 0,
      scaleY || 0,
      scaleX || 0,
      0
    ) || 12;

    glyphs.push({
      str,
      x: Number(tr[4]) || 0,
      y: Number(tr[5]) || 0,
      width: Number(raw.width) || 0,
      fontSize,
      fontName: String(raw.fontName || ''),
      hasEOL: Boolean(raw.hasEOL),
    });
  }

  if (glyphs.length === 0) {
    return { lines: [], medianLeading: 14, leftMargin: 0, maxLineWidth: 0 };
  }

  // Estimate median glyph font size on this page (weighted by character length)
  const fontSamples: number[] = [];
  let totalNonWsChars = 0;
  for (const g of glyphs) {
    const cleanLen = g.str.trim().length;
    if (cleanLen === 0 || g.fontSize <= 4 || g.fontSize >= 80) continue;
    totalNonWsChars += cleanLen;
    const weight = Math.min(cleanLen, 8);
    for (let i = 0; i < weight; i++) {
      fontSamples.push(Math.round(g.fontSize * 2) / 2);
    }
  }
  fontSamples.sort((a, b) => a - b);
  const pageMedianFont =
    fontSamples.length > 0 ? fontSamples[Math.floor(fontSamples.length / 2)] : 12;

  // Separate likely floated drop-cap single-letter glyphs so they attach cleanly to the start
  // of their paragraph line instead of forming stray single-letter lines or jumping to line ends
  const dropCaps: PositionedGlyph[] = [];
  const normalGlyphs: PositionedGlyph[] = [];
  const canDetectDropCaps = totalNonWsChars >= 20 && pageMedianFont > 0;

  for (const g of glyphs) {
    const trimmed = g.str.trim();
    const isCandidateDropCap =
      canDetectDropCaps &&
      trimmed.length === 1 &&
      /^[A-Za-z]$/.test(trimmed) &&
      g.fontSize >= pageMedianFont * 1.45;

    if (isCandidateDropCap) {
      // Do NOT pull a letter out if another large heading glyph sits on the same baseline
      const hasLargePeer = glyphs.some(
        (other) =>
          other !== g &&
          other.str.trim().length > 0 &&
          other.fontSize >= g.fontSize * 0.78 &&
          Math.abs(other.y - g.y) <= Math.max(4, g.fontSize * 0.35)
      );
      if (!hasLargePeer) {
        dropCaps.push({ ...g, str: trimmed });
        continue;
      }
    }
    normalGlyphs.push(g);
  }

  // Group normal glyphs by baseline Y (tight tolerance to keep adjacent lines distinct)
  const sortedByY = [...normalGlyphs].sort((a, b) => b.y - a.y || a.x - b.x);
  const buckets: { y: number; avgFont: number; items: PositionedGlyph[] }[] = [];

  for (const g of sortedByY) {
    if (!g.str.trim() && g.str.length === 0) continue;
    const tol = Math.max(2, Math.min(5, g.fontSize * 0.3));
    const bucket = buckets.find((b) => Math.abs(b.y - g.y) <= tol);
    if (bucket) {
      bucket.items.push(g);
      // Smooth baseline average
      bucket.y = bucket.items.reduce((s, it) => s + it.y, 0) / bucket.items.length;
    } else {
      buckets.push({ y: g.y, avgFont: g.fontSize, items: [g] });
    }
  }

  // Sort buckets top-to-bottom
  buckets.sort((a, b) => b.y - a.y);

  const lines: PdfTextLine[] = [];
  let prevY: number | null = null;
  const yDeltas: number[] = [];

  for (const bucket of buckets) {
    const items = bucket.items.sort((a, b) => a.x - b.x);
    let text = '';
    let maxFontSize = 0;
    let boldChars = 0;
    let totalChars = 0;
    let prevEndX: number | null = null;

    for (const it of items) {
      if (it.str.length === 0) continue;

      if (prevEndX !== null && text.length > 0) {
        const gap = it.x - prevEndX;
        const spaceThreshold = Math.max(1.2, it.fontSize * 0.14);
        if (gap > spaceThreshold && !text.endsWith(' ') && !it.str.startsWith(' ')) {
          text += ' ';
        }
      }

      text += it.str;
      prevEndX = it.x + (it.width > 0 ? it.width : it.str.length * it.fontSize * 0.45);

      const cleanLen = it.str.trim().length;
      if (cleanLen > 0) {
        if (it.fontSize > maxFontSize) maxFontSize = it.fontSize;
        totalChars += cleanLen;
        const fontFamily = String(styles[it.fontName]?.fontFamily || '');
        if (/bold|black|heavy|semibold|demi/i.test(`${it.fontName} ${fontFamily}`)) {
          boldChars += cleanLen;
        }
      }
    }

    const rawCleaned = cleanTypographyArtifacts(text);
    if (!rawCleaned) continue;
    const cleaned = isClosingMarker(rawCleaned) ? normalizeClosingMarker(rawCleaned) : rawCleaned;

    const gapBefore = prevY !== null ? Math.abs(prevY - bucket.y) : 0;
    if (gapBefore > 4 && gapBefore < 90) {
      yDeltas.push(gapBefore);
    }

    const firstX = items[0]?.x || 0;
    const lastEndX = prevEndX || firstX;

    lines.push({
      text: cleaned,
      y: bucket.y,
      x: firstX,
      width: Math.max(0, lastEndX - firstX),
      fontSize: maxFontSize || bucket.avgFont || 12,
      isBold: totalChars > 0 && boldChars / totalChars >= 0.6,
      gapBefore,
    });

    prevY = bucket.y;
  }

  // Attach each floated drop-cap to the start of its matching right-side top line
  for (const dc of dropCaps) {
    const dcWidth = dc.width > 0 ? dc.width : dc.fontSize * 0.62;
    let bestIdx = -1;
    let bestY = -Infinity;

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const vertOffset = ln.y - dc.y; // > 0 when line baseline is above drop-cap baseline
      const withinVertical = vertOffset >= -dc.fontSize * 0.45 && vertOffset <= dc.fontSize * 1.15;
      const toTheRight = ln.x >= dc.x - 4 && ln.x - (dc.x + dcWidth) <= Math.max(dc.fontSize * 1.8, 36);
      if (withinVertical && toTheRight && ln.y > bestY) {
        bestY = ln.y;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const target = lines[bestIdx];
      const horizGap = target.x - (dc.x + dcWidth);
      const needsSpace = horizGap > Math.max(4, target.fontSize * 0.35);
      const oldX = target.x;
      target.text = needsSpace ? `${dc.str} ${target.text}` : `${dc.str}${target.text}`;
      target.x = Math.min(oldX, dc.x);
      target.width = (target.width || 0) + Math.max(0, oldX - dc.x) + dcWidth;
    }
  }

  yDeltas.sort((a, b) => a - b);
  const medianLeading = yDeltas.length > 0 ? yDeltas[Math.floor(yDeltas.length / 2)] : 14;

  // Estimate left margin using 20th percentile of X coordinates of non-trivial lines
  const xs = lines
    .filter((l) => countWords(l.text) >= 4)
    .map((l) => Math.round(l.x))
    .sort((a, b) => a - b);
  const leftMargin = xs.length > 0 ? xs[Math.floor(xs.length * 0.2)] : lines[0]?.x || 0;
  const maxLineWidth = lines.reduce((m, l) => Math.max(m, l.width || 0), 0);

  return { lines, medianLeading, leftMargin, maxLineWidth };
}

/**
 * Extracts raw geometry-aware PDF pages + Page 1 cover preview with progress updates.
 * Caching this object lets the Publishing Studio re-parse instantly with different settings!
 */
export async function extractRawPdfDocument(
  input: File | Blob | ArrayBuffer | Uint8Array | string,
  onProgress?: (pageNum: number, totalPages: number) => void
): Promise<RawPdfDocument> {
  const source = await preparePdfInput(input);
  const loadingTask = pdfjsLib.getDocument(source.data ? { data: source.data } : { url: source.url! });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;

  // Auto-generate Page 1 cover suggestion (~900px wide)
  let coverImageUrl: string | undefined;
  try {
    const page1 = await pdf.getPage(1);
    const unscaledViewport = page1.getViewport({ scale: 1 });
    const scale = Math.max(1, Math.min(2.4, 900 / Math.max(1, unscaledViewport.width)));
    const viewport = page1.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await (page1.render as any)({ canvasContext: ctx, viewport, canvas }).promise;
      coverImageUrl = canvas.toDataURL('image/jpeg', 0.85);
    }
  } catch (coverErr) {
    console.warn('Could not render cover preview from PDF page 1:', coverErr);
  }

  const pages: RawPdfPage[] = [];
  let totalChars = 0;

  // ALWAYS scan every single page (1..pdf.numPages) — never stop early!
  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress?.(pageNum, numPages);
    try {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const { lines, medianLeading, leftMargin, maxLineWidth } = buildGeometryLines(textContent);
      const joinedText = lines.map((l) => l.text).join('\n').trim();
      const wordCount = countWords(joinedText);
      totalChars += joinedText.length;

      pages.push({
        pageNumber: pageNum,
        lines,
        text: joinedText,
        wordCount,
        isEmpty: wordCount === 0 && lines.length === 0,
        isImageOnly: wordCount === 0,
        medianLeading,
        leftMargin,
        maxLineWidth,
      });
    } catch (pageErr) {
      console.warn(`Warning reading PDF page ${pageNum}:`, pageErr);
      pages.push({
        pageNumber: pageNum,
        lines: [],
        text: '',
        wordCount: 0,
        isEmpty: true,
        isImageOnly: true,
        medianLeading: 14,
        leftMargin: 0,
      });
    }
  }

  const bodyFontSize = computeBodyFontSize(pages);
  const hasSelectableText = totalChars > 30;

  return {
    pages,
    pageCount: numPages,
    hasSelectableText,
    bodyFontSize,
    coverImageUrl,
  };
}

/**
 * Full high-level helper: scans every PDF page, extracts Page 1 cover, and runs smart chapter detection.
 */
export async function extractTextAndChaptersFromPdf(
  input: File | Blob | ArrayBuffer | Uint8Array | string,
  options?: ParseOptions,
  onProgress?: (pageNum: number, totalPages: number) => void
): Promise<ExtractedPdfData> {
  const rawDoc = await extractRawPdfDocument(input, onProgress);

  if (!rawDoc.hasSelectableText) {
    const emptyChapter: Chapter = {
      id: 'ch-1',
      chapterNumber: 1,
      chapterTitle: options?.fallbackTitle || 'PDF Document',
      content: '',
      wordCount: 0,
      readTime: '1 min read',
    };
    return {
      chapters: [emptyChapter],
      fullText: '',
      summary: `Scanned ${rawDoc.pageCount} page${rawDoc.pageCount === 1 ? '' : 's'} · No selectable text detected (likely a scanned or image-only PDF). You can still publish it in PDF E-Reader mode.`,
      detectedHeadings: 0,
      usedFallbackSingle: true,
      skippedCoverPages: rawDoc.pages.map((p) => p.pageNumber),
      skippedFrontMatterPages: [],
      strippedLinesCount: 0,
      totalWords: 0,
      totalReadMinutes: 1,
      pageCount: rawDoc.pageCount,
      hasSelectableText: false,
      rawPages: rawDoc.pages,
      bodyFontSize: rawDoc.bodyFontSize,
      coverImageUrl: rawDoc.coverImageUrl,
    };
  }

  const parsed = parsePdfPagesToChapters(rawDoc.pages, options, rawDoc.bodyFontSize);

  return {
    ...parsed,
    pageCount: rawDoc.pageCount,
    hasSelectableText: true,
    rawPages: rawDoc.pages,
    bodyFontSize: rawDoc.bodyFontSize,
    coverImageUrl: rawDoc.coverImageUrl,
  };
}
