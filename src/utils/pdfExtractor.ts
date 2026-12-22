import * as pdfjsLib from 'pdfjs-dist';
import { Chapter } from '../types';
import { ensurePdfWorker } from './pdfWorkerInit';

// Configure pdfjs worker
ensurePdfWorker();

export interface ExtractedPdfData {
  fullText: string;
  chapters: Chapter[];
  pageCount: number;
  hasSelectableText: boolean;
  rawPages: { pageNumber: number; text: string }[];
  coverImageUrl?: string;
}

/**
 * Renders a specific page of a PDF (default page 1) to a crisp image data URL
 * suitable for use as the story cover artwork.
 */
export async function extractCoverImageFromPdf(
  input: File | Blob | ArrayBuffer | Uint8Array | string,
  pageNumber: number = 1,
  targetWidth: number = 640
): Promise<{ coverImageUrl: string; width: number; height: number } | null> {
  try {
    let dataUint8: Uint8Array | undefined;
    let url: string | undefined;

    if (typeof input === 'string') {
      url = input;
    } else if (input instanceof ArrayBuffer) {
      if (input.byteLength === 0 || (input as any).detached) return null;
      dataUint8 = new Uint8Array(input.slice(0));
    } else if (input instanceof Uint8Array) {
      if (input.byteLength === 0 || input.buffer.byteLength === 0 || (input.buffer as any).detached) return null;
      dataUint8 = new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
    } else if (input instanceof Blob) {
      const buffer = await input.arrayBuffer();
      dataUint8 = new Uint8Array(buffer);
    }

    const loadingTask = pdfjsLib.getDocument(
      dataUint8 ? { data: dataUint8 } : { url: url! }
    );

    const pdf = await loadingTask.promise;
    if (pdf.numPages < 1) return null;

    const targetPageNum = Math.min(Math.max(1, pageNumber), pdf.numPages);
    const page = await pdf.getPage(targetPageNum);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const scale = Math.max(1, targetWidth / unscaledViewport.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const canvasContext = canvas.getContext('2d', { alpha: false });

    if (!canvasContext) return null;

    // Fill white background before drawing
    canvasContext.fillStyle = '#ffffff';
    canvasContext.fillRect(0, 0, canvas.width, canvas.height);

    await (page.render as any)({
      canvasContext,
      viewport,
      canvas,
    }).promise;

    const coverImageUrl = canvas.toDataURL('image/jpeg', 0.88);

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

/**
 * Parses a PDF file or ArrayBuffer, extracts text from all pages,
 * extracts page 1 as a candidate cover image,
 * and structures it into chapters with paragraph preservation.
 */
export async function extractTextAndChaptersFromPdf(
  input: File | Blob | ArrayBuffer | Uint8Array | string
): Promise<ExtractedPdfData> {
  let dataUint8: Uint8Array | undefined;
  let url: string | undefined;

  if (typeof input === 'string') {
    url = input;
  } else if (input instanceof ArrayBuffer) {
    if (input.byteLength === 0 || (input as any).detached) {
      throw new Error('PDF ArrayBuffer is detached or empty.');
    }
    dataUint8 = new Uint8Array(input.slice(0));
  } else if (input instanceof Uint8Array) {
    if (input.byteLength === 0 || input.buffer.byteLength === 0 || (input.buffer as any).detached) {
      throw new Error('PDF Uint8Array buffer is detached or empty.');
    }
    dataUint8 = new Uint8Array(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength));
  } else if (input instanceof Blob) {
    const buffer = await input.arrayBuffer();
    dataUint8 = new Uint8Array(buffer);
  }

  const loadingTask = pdfjsLib.getDocument(
    dataUint8 ? { data: dataUint8 } : { url: url! }
  );

  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;

  // Extract Page 1 as cover artwork
  let extractedCoverImageUrl: string | undefined = undefined;
  try {
    const page1 = await pdf.getPage(1);
    const unscaledViewport = page1.getViewport({ scale: 1 });
    const scale = Math.max(1, 640 / unscaledViewport.width);
    const viewport = page1.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const canvasContext = canvas.getContext('2d', { alpha: false });
    if (canvasContext) {
      canvasContext.fillStyle = '#ffffff';
      canvasContext.fillRect(0, 0, canvas.width, canvas.height);
      await (page1.render as any)({
        canvasContext,
        viewport,
        canvas,
      }).promise;
      extractedCoverImageUrl = canvas.toDataURL('image/jpeg', 0.88);
    }
  } catch (coverErr) {
    console.warn('Could not render cover preview from PDF page 1:', coverErr);
  }

  const rawPages: { pageNumber: number; text: string }[] = [];
  let combinedText = '';

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    // Compute median line leading on this page so generously-spaced PDFs don't emit \n\n on every line wrap
    const items = (textContent.items as any[]).filter((it) => it && typeof it.str === 'string' && it.str.length > 0);
    const yDeltas: number[] = [];
    for (let i = 1; i < items.length; i++) {
      const dy = Math.abs(items[i].transform[5] - items[i - 1].transform[5]);
      if (dy > 4 && dy < 80) {
        yDeltas.push(dy);
      }
    }
    yDeltas.sort((a, b) => a - b);
    const medianLeading = yDeltas.length > 0 ? yDeltas[Math.floor(yDeltas.length / 2)] : 14;
    const paragraphGapThreshold = Math.max(medianLeading * 1.38, medianLeading + 5);

    let pageText = '';
    let lastY: number | null = null;

    for (const item of items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > Math.max(4, medianLeading * 0.45)) {
        const dy = Math.abs(item.transform[5] - lastY);
        if (dy > paragraphGapThreshold) {
          pageText += '\n\n';
        } else {
          pageText += '\n';
        }
      } else if (pageText.length > 0 && !pageText.endsWith('\n') && !pageText.endsWith(' ')) {
        pageText += ' ';
      }

      pageText += item.str;
      lastY = item.transform[5];
    }

    const cleanPageText = cleanExtractedPageText(pageText);
    rawPages.push({
      pageNumber: pageNum,
      text: cleanPageText,
    });

    if (cleanPageText.trim().length > 0) {
      combinedText += (combinedText ? '\n\n' : '') + cleanPageText;
    }
  }

  const hasSelectableText = combinedText.trim().length > 40;

  if (!hasSelectableText) {
    return {
      fullText: '',
      chapters: [
        {
          id: 'ch-1',
          chapterNumber: 1,
          chapterTitle: 'Uploaded PDF Document',
          content: 'This PDF does not contain selectable text (it may be a scanned or image-based document). Please use the "Open in PDF E-Reader" option on the left to read the full original document.',
          readTime: '1 min read',
        },
      ],
      pageCount: numPages,
      hasSelectableText: false,
      rawPages,
      coverImageUrl: extractedCoverImageUrl,
    };
  }

  // Parse chapters from extracted text
  const detectedChapters = detectChaptersFromText(rawPages, combinedText);

  return {
    fullText: combinedText,
    chapters: detectedChapters,
    pageCount: numPages,
    hasSelectableText: true,
    rawPages,
    coverImageUrl: extractedCoverImageUrl,
  };
}

/**
 * Removes header/footer noise and multiple trailing spaces
 */
function cleanExtractedPageText(text: string): string {
  const cleaned = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    // Filter out common header/footer line patterns like lone page numbers or "Page 1 of 5"
    .filter((line) => {
      if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(line)) return false;
      if (/^\d{1,4}$/.test(line)) return false; // Single isolated page number
      if (/^[—–-]\s*\d{1,4}\s*[—–-]$/.test(line)) return false;
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return normalizeExtractedParagraphs(cleaned);
}

/**
 * Detects ornamental scene dividers such as "***", "* * *", or "---".
 */
export function isSceneBreak(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 24) return false;
  return /^([*•◆❖—–\-~]\s*){2,}$/.test(trimmed);
}

/**
 * Detects short standalone subheadings (e.g., "I. The Playground Boy",
 * "II. Unspoken Words", "Chapter 2", "Part I", "Prologue", "Epilogue").
 */
export function isProseSubheading(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 80 || trimmed.includes('\n')) return false;
  if (isSceneBreak(trimmed)) return false;

  // Explicit structural headings
  if (/^(chapter|part|act|episode|ep\.?|prologue|epilogue|interlude|section|scene)\b(\s+([IVXLCDM]+|\d+|[A-Za-z]+))?([:\-—–.\s].*)?$/i.test(trimmed)) {
    return !/[.!?,;]$/.test(trimmed) || trimmed.length < 52;
  }

  // Roman numeral headings like "I. The Playground Boy", "IV. Rain", "II — Departure"
  if (/^[IVXLCDM]{1,5}\s*[.\-—–:]\s*[A-Z"“'‘].{1,68}$/.test(trimmed)) {
    return !/[.!?]$/.test(trimmed);
  }

  // Short numbered section titles like "1. The First Bell" (avoid matching full list sentences)
  if (/^\d{1,2}\.\s+[A-Z][^.!?]{2,48}$/.test(trimmed)) {
    const words = trimmed.split(/\s+/);
    return words.length <= 8;
  }

  // Short ALL-CAPS titles (at least 2 letters, no trailing period)
  if (
    trimmed.length >= 3 &&
    trimmed.length <= 48 &&
    !/[.,;!?]$/.test(trimmed) &&
    /[A-Z]{2,}/.test(trimmed) &&
    trimmed === trimmed.toUpperCase() &&
    !/^\d+$/.test(trimmed)
  ) {
    return true;
  }

  return false;
}

const endsWithTerminalPunctuation = (text: string): boolean => {
  return /[.!?…]["'”’)\]]*$|[:—–]$/.test(text.trim());
};

const startsNewParagraphBlock = (text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (isProseSubheading(trimmed) || isSceneBreak(trimmed)) return true;
  if (/^["“'‘—–]/.test(trimmed)) return true;
  if (/^([•●◦▪*]|\d+[.)])\s+/.test(trimmed)) return true;
  return false;
};

/**
 * Joins broken PDF line wraps into true cohesive paragraphs (both single-newline
 * wraps and double-newline fragments caused by PDF line spacing), while preserving
 * intentional paragraph breaks, dialogue turns, scene breaks, and standalone subheadings.
 */
export function normalizeExtractedParagraphs(text: string): string {
  if (!text) return '';
  const rawBlocks = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .split(/\n{2,}/);

  // Pass 1: merge single-\n wrapped lines inside each block
  const pass1Blocks: string[] = [];

  for (const rawBlock of rawBlocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    let current = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const next = lines[i];
      const currentIsHeading = isProseSubheading(current) || isSceneBreak(current);
      const nextIsHeading = isProseSubheading(next) || isSceneBreak(next);
      const prevEndsSentence = endsWithTerminalPunctuation(current);
      const nextStartsDialogue = /^["“'‘—–]/.test(next);
      const nextStartsBullet = /^([•●◦▪*]|\d+[.)])\s+/.test(next);
      const currentEndsHyphen = /[A-Za-z]-$/.test(current) && /^[a-z]/.test(next);

      if (currentEndsHyphen) {
        current = current.slice(0, -1) + next;
      } else if (currentIsHeading || nextIsHeading || nextStartsBullet) {
        pass1Blocks.push(current.trim());
        current = next;
      } else if (prevEndsSentence && (nextStartsDialogue || current.length < 62)) {
        pass1Blocks.push(current.trim());
        current = next;
      } else if (!prevEndsSentence) {
        // Mid-sentence line wrap — always rejoin
        current = `${current} ${next}`;
      } else {
        current = `${current} ${next}`;
      }
    }
    pass1Blocks.push(current.trim());
  }

  // Pass 2: rescue legacy chapters where PDF line spacing emitted \n\n between mid-sentence fragments
  const mergedBlocks: string[] = [];
  for (const block of pass1Blocks) {
    const trimmed = block.replace(/\s{2,}/g, ' ').trim();
    if (!trimmed) continue;

    if (mergedBlocks.length === 0) {
      mergedBlocks.push(trimmed);
      continue;
    }

    const prev = mergedBlocks[mergedBlocks.length - 1];
    const prevIsHeading = isProseSubheading(prev) || isSceneBreak(prev);
    const currStartsNew = startsNewParagraphBlock(trimmed);
    const prevEndsHyphen = /[A-Za-z]-$/.test(prev) && /^[a-z]/.test(trimmed);
    const prevEndsSentence = endsWithTerminalPunctuation(prev);
    const currStartsLowercase = /^[a-z,;:.!?)\]]/.test(trimmed);

    if (prevEndsHyphen && !prevIsHeading && !currStartsNew) {
      mergedBlocks[mergedBlocks.length - 1] = prev.slice(0, -1) + trimmed;
    } else if (!prevIsHeading && !currStartsNew && (!prevEndsSentence || currStartsLowercase)) {
      mergedBlocks[mergedBlocks.length - 1] = `${prev} ${trimmed}`;
    } else {
      mergedBlocks.push(trimmed);
    }
  }

  return mergedBlocks
    .map((b) => b.replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

/**
 * Detects whether an early page/chapter looks purely like a cover, title, or metadata page
 * (e.g., title + "written by ..." + read time / copyright / short blurb).
 */
export function isCoverOrMetadataPage(text: string, pageIndexZeroBased: number): boolean {
  if (pageIndexZeroBased > 1) return false;
  const trimmed = (text || '').trim();
  if (!trimmed) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  const lower = trimmed.toLowerCase();

  const metadataHits = [
    /\bwritten by\b/.test(lower),
    /\bby\s+[a-z][a-z\s.]{2,30}$/m.test(lower),
    /\ball rights reserved\b/.test(lower),
    /\bcopyright\b/.test(lower),
    /\ba\s+\d+[- ]minute read\b/.test(lower),
    /\bstorynest\b/.test(lower),
    /\bepisode\s+\d+\b/.test(lower) && words.length < 40,
    /\bcover\b/.test(lower) && words.length < 40,
    /\btable of contents\b/.test(lower),
  ].filter(Boolean).length;

  // Very short cover/title page (under 45 words) on page 1
  if (pageIndexZeroBased === 0 && words.length < 45) return true;
  // Short metadata page with explicit cues
  if (words.length < 110 && metadataHits >= 2) return true;
  if (pageIndexZeroBased === 0 && words.length < 95 && metadataHits >= 1) return true;

  return false;
}

/**
 * Converts legacy/raw headings like "Section 2 (Page 3)" into clean reader-friendly titles
 * such as "Chapter 2".
 */
export function formatCleanChapterTitle(title: string | undefined, index: number): string {
  const raw = (title || '').trim();
  if (!raw) return `Chapter ${index + 1}`;
  // Strip noisy "(Page X)" or "(Pages X-Y)" suffixes
  const withoutPageSuffix = raw.replace(/\s*\(pages?\s+\d+(?:\s*[-–]\s*\d+)?\)\s*$/i, '').trim();
  // Upgrade generic "Section N" into "Chapter N"
  const sectionMatch = withoutPageSuffix.match(/^section\s+(\d+)$/i);
  if (sectionMatch) {
    return `Chapter ${index + 1}`;
  }
  return withoutPageSuffix || `Chapter ${index + 1}`;
}

/**
 * Identifies chapter breaks in the document
 */
function detectChaptersFromText(
  pages: { pageNumber: number; text: string }[],
  fullText: string
): Chapter[] {
  // Drop pure cover/metadata pages when real body pages follow
  const contentPages = pages.filter((p, idx) => !isCoverOrMetadataPage(p.text, idx));
  const usablePages = contentPages.length > 0 ? contentPages : pages;
  const usableFullText = usablePages.map((p) => p.text).filter(Boolean).join('\n\n') || fullText;

  // Regex to match chapter headings
  const chapterPattern = /(?:^|\n\n)(Chapter\s+(?:\d+|[IVXLCDM]+|[A-Za-z]+)[^\n]*|Act\s+[IVXLCDM\d]+[^\n]*|Part\s+(?:\d+|[IVXLCDM]+|[A-Za-z]+)[^\n]*|Prologue|Epilogue)/gi;

  const matches: { title: string; index: number }[] = [];
  let match;

  while ((match = chapterPattern.exec(usableFullText)) !== null) {
    matches.push({
      title: match[1].trim(),
      index: match.index,
    });
  }

  // If we found at least 2 distinct chapter headings with good distribution
  if (matches.length >= 2) {
    const chapters: Chapter[] = [];
    for (let i = 0; i < matches.length; i++) {
      const current = matches[i];
      const nextIndex = i < matches.length - 1 ? matches[i + 1].index : usableFullText.length;
      let chapterContent = usableFullText.slice(current.index, nextIndex).trim();

      // Remove the chapter heading from content start if repeated
      chapterContent = chapterContent
        .replace(new RegExp(`^${escapeRegex(current.title)}\\s*`, 'i'), '')
        .trim();

      chapterContent = normalizeExtractedParagraphs(chapterContent);

      if (!chapterContent) {
        chapterContent = 'End of chapter.';
      }

      const wordCount = chapterContent.split(/\s+/).filter(Boolean).length;
      const readMinutes = Math.max(1, Math.ceil(wordCount / 200));

      chapters.push({
        id: `ch-${i + 1}`,
        chapterNumber: i + 1,
        chapterTitle: formatCleanChapterTitle(current.title, i),
        content: chapterContent,
        wordCount,
        readTime: `${readMinutes} min read`,
      });
    }

    if (chapters.length > 0 && chapters.some((c) => c.content.length > 50)) {
      return chapters;
    }
  }

  // If no explicit chapter headings found, split by pages or logical segments
  if (usablePages.length > 1) {
    const chapters: Chapter[] = [];
    const pagesPerChapter = usablePages.length > 10 ? Math.ceil(usablePages.length / 5) : 1;

    for (let i = 0; i < usablePages.length; i += pagesPerChapter) {
      const chunk = usablePages.slice(i, i + pagesPerChapter);
      const chunkText = normalizeExtractedParagraphs(
        chunk.map((p) => p.text).filter(Boolean).join('\n\n')
      );

      if (chunkText.trim().length === 0) continue;

      const wordCount = chunkText.split(/\s+/).filter(Boolean).length;
      const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
      const nextNum = chapters.length + 1;

      chapters.push({
        id: `ch-${nextNum}`,
        chapterNumber: nextNum,
        chapterTitle: `Chapter ${nextNum}`,
        content: chunkText,
        wordCount,
        readTime: `${readMinutes} min read`,
      });
    }

    if (chapters.length > 0) {
      return chapters;
    }
  }

  // Single continuous story
  const cleanFull = normalizeExtractedParagraphs(usableFullText);
  const wordCount = cleanFull.split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));

  return [
    {
      id: 'ch-1',
      chapterNumber: 1,
      chapterTitle: 'Chapter 1',
      content: cleanFull,
      wordCount,
      readTime: `${readMinutes} min read`,
    },
  ];
}

function escapeRegex(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
