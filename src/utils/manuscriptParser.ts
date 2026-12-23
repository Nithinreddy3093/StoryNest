import { Chapter } from '../types';

export interface PdfTextLine {
  text: string;
  y: number;
  x: number;
  width?: number;
  fontSize: number;
  isBold?: boolean;
  gapBefore?: number;
}

export interface RawPdfPage {
  pageNumber: number;
  lines: PdfTextLine[];
  text: string;
  wordCount: number;
  isEmpty: boolean;
  isImageOnly: boolean;
  medianLeading: number;
  leftMargin: number;
  maxLineWidth?: number;
}

export type ChapterParseMode = 'smart' | 'by-page' | 'single';

export interface ParseOptions {
  mode?: ChapterParseMode;
  stripNoise?: boolean;
  skipFrontMatter?: boolean;
  fallbackTitle?: string;
}

export interface ParsedManuscriptResult {
  chapters: Chapter[];
  fullText: string;
  summary: string;
  detectedHeadings: number;
  usedFallbackSingle: boolean;
  skippedCoverPages: number[];
  skippedFrontMatterPages: number[];
  strippedLinesCount: number;
  suggestedTitle?: string;
  suggestedSubtitle?: string;
  suggestedSynopsis?: string;
  totalWords: number;
  totalReadMinutes: number;
}

const WORDS_PER_MINUTE = 215;

export function countWords(text?: string): number {
  if (!text) return 0;
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function formatReadTimeLabel(words: number): string {
  const mins = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return `${mins} min read`;
}

/**
 * Clean invisible characters, weird spaces, and standardize quotes/dashes gently.
 */
export function cleanTypographyArtifacts(text: string): string {
  return (text || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    // Fix stray spaces before punctuation
    .replace(/\s+([,.;:!?])/g, '$1')
    // Fix doubled spaces after punctuation
    .replace(/([.!?])  +/g, '$1 ')
    .trim();
}

/**
 * Detects ornamental scene dividers such as "***", "* * *", "• • •", or "---".
 */
export function isSceneBreak(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 28) return false;
  return /^([*•●◦▪◆❖◇—–\-~·]\s*){2,}$/.test(trimmed);
}

/**
 * Normalizes any ornamental scene divider to a clean "***" marker.
 */
export function normalizeSceneBreak(text: string): string {
  return isSceneBreak(text) ? '***' : text;
}

/**
 * Detects wide letter-spaced text such as "S O N G S   P L A Y E D" or "C H A P T E R".
 */
export function isWideLetterSpacedText(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  const tokens = trimmed.split(/\s+/).filter((t) => /[A-Za-z]/.test(t));
  if (tokens.length < 4) return false;
  const singleLetters = tokens.filter((t) => /^[A-Za-z]$/.test(t)).length;
  return singleLetters / tokens.length >= 0.75;
}

/**
 * Collapses single-letter runs when text is wide letter-spaced (preserving multi-space word gaps).
 */
export function collapseLetterSpacing(text: string): string {
  if (!isWideLetterSpacedText(text)) return text;
  return (text || '')
    .replace(/\u00A0/g, ' ')
    .trim()
    .split(/ {2,}/)
    .map((group) => {
      const gTokens = group.trim().split(/\s+/);
      const singleCount = gTokens.filter((t) => /^[A-Za-z]$/.test(t)).length;
      if (gTokens.length >= 2 && singleCount / gTokens.length >= 0.75) {
        return gTokens.join('');
      }
      return group.trim();
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects closing markers like "— THE END —", "—THEEND—", "THE END", "Fin", "End of story".
 */
export function isClosingMarker(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 44) return false;
  const compact = trimmed.replace(/\s+/g, ' ');
  return /^[—–\-~*\s]*(the\s*end|end\s+of\s+(?:the\s+)?story|fin|to\s+be\s+continued)[.!—–\-~*\s]*$/i.test(
    compact
  );
}

/**
 * Normalizes any closing marker to clean, evenly spaced typography (e.g., "— THE END —").
 */
export function normalizeClosingMarker(text: string): string {
  const trimmed = (text || '').trim();
  if (!isClosingMarker(trimmed)) return trimmed;
  const core = trimmed
    .replace(/^[—–\-~*\s]+|[.!—–\-~*\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^the\s*end$/i.test(core)) return '— THE END —';
  if (/^end\s+of\s+(?:the\s+)?story$/i.test(core)) return `— ${core.toUpperCase()} —`;
  if (/^to\s+be\s+continued$/i.test(core)) return '— TO BE CONTINUED —';
  if (/^fin$/i.test(core)) return '— FIN —';
  return `— ${core.toUpperCase()} —`;
}

/**
 * Detects standalone page numbers like "1", "Page 1", "~ 1 ~", "- 3 -", "1 / 12", "[4]".
 */
export function isStandalonePageNumber(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 28) return false;
  return (
    /^\d{1,4}$/.test(trimmed) ||
    /^page\s+\d+(\s+(of|\/)\s+\d+)?$/i.test(trimmed) ||
    /^p\.?\s*\d{1,4}$/i.test(trimmed) ||
    /^[~—–\-\[\(•·\s]*\d{1,4}[~—–\-\]\)•·\s]*$/.test(trimmed) ||
    /^\d{1,4}\s*[/|]\s*\d{1,4}$/.test(trimmed) ||
    /^[-—–]\s*[ivxlcdm]{1,6}\s*[-—–]$/i.test(trimmed)
  );
}

const EXPLICIT_CHAPTER_REGEX =
  /^(?:chapter|ch\.?|part|episode|ep\.?|prologue|epilogue|interlude|section|day|act)\b(?:\s+(?:\d+|[IVXLCDM]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|twenty[- ]one|twenty[- ]two|twenty[- ]three|twenty[- ]four|twenty[- ]five|thirty|forty|fifty|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|final))?(?:\s*[:\-—–.\u2013\u2014]\s*.+)?$/i;

const EXPLICIT_CHAPTER_LABEL_ONLY_REGEX =
  /^(?:chapter|ch\.?|part|episode|ep\.?|prologue|epilogue|interlude|section|day|act)(?:\s+(?:\d+|[IVXLCDM]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|final))?$/i;

/**
 * Detects explicit structural headings or short standalone subheadings inside prose.
 */
export function isProseSubheading(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.length > 90 || trimmed.includes('\n')) return false;
  if (trimmed.replace(/[^A-Za-z0-9]/g, '').length <= 1) return false;
  if (isSceneBreak(trimmed) || isClosingMarker(trimmed) || isStandalonePageNumber(trimmed)) return false;

  // Reject dialogue / quote starts
  if (/^["“'‘]/.test(trimmed)) return false;

  // Explicit structural headings
  if (EXPLICIT_CHAPTER_REGEX.test(trimmed)) {
    const words = trimmed.split(/\s+/);
    if (words.length > 14) return false;
    return !/[.,;!?]$/.test(trimmed) || trimmed.length < 52;
  }

  // Roman numeral headings like "I. The Playground Boy", "IV — Rain"
  if (/^[IVXLCDM]{1,5}\s*[.\-—–:]\s*[A-Z"“'‘].{1,68}$/.test(trimmed)) {
    return !/[.!?]$/.test(trimmed);
  }

  // Short numbered section titles like "1. The First Bell"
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

/**
 * Determines if a PDF line is a chapter-level heading using both regex and font-size boost.
 */
export function isChapterHeadingLine(
  line: PdfTextLine,
  bodyFontSize: number,
  isTopOfPage: boolean
): boolean {
  const trimmed = cleanTypographyArtifacts(line.text);
  if (!trimmed || trimmed.length > 92) return false;
  // Never split a chapter on a single-letter/single-character line (e.g. stray drop-caps B, V, T, W)
  const alphaNum = trimmed.replace(/[^A-Za-z0-9]/g, '');
  if (trimmed.length <= 1 || /^[A-Za-z]$/.test(trimmed) || alphaNum.length <= 1) return false;
  if (isSceneBreak(trimmed) || isClosingMarker(trimmed) || isStandalonePageNumber(trimmed)) return false;
  if (/^["“'‘—–]/.test(trimmed)) return false;
  if (/[,;]$/.test(trimmed)) return false;

  // 1. Explicit chapter/part/episode/prologue/epilogue/day/act match
  if (EXPLICIT_CHAPTER_REGEX.test(trimmed)) {
    const words = trimmed.split(/\s+/);
    if (words.length <= 14) {
      // Avoid matching sentences starting with "Day one was hard." or "Chapter 2 was..."
      if (/\b(was|were|is|are|had|has|have|will|would|could|should|began|ended|started)\b/i.test(trimmed) && /[.!?]$/.test(trimmed)) {
        return false;
      }
      return true;
    }
  }

  // 2. Font-size boost (>= 1.18x body font size), strictly requiring real heading text (never single letters)
  const hasFontBoost = bodyFontSize > 0 && line.fontSize >= bodyFontSize * 1.18;
  if (hasFontBoost && trimmed.length >= 3 && !isWideLetterSpacedText(trimmed)) {
    const words = trimmed.split(/\s+/);
    const maxWords = isTopOfPage ? 12 : 9;
    if (words.length >= 1 && words.length <= maxWords && !/[.!?]$/.test(trimmed)) {
      return true;
    }
    // Roman numeral or numbered chapter with large font
    if (/^([IVXLCDM]{1,5}|\d{1,3})\s*[.\-—–:]\s*\S+/.test(trimmed) && words.length <= 12) {
      return true;
    }
  }

  // 3. Top-of-page short ALL-CAPS or Roman heading (when not a running header — those are already stripped)
  if (isTopOfPage && /^[IVXLCDM]{1,5}\s*[.\-—–:]\s*[A-Z].{1,60}$/.test(trimmed) && !/[.!?]$/.test(trimmed)) {
    return true;
  }

  return false;
}

const endsWithTerminalPunctuation = (text: string): boolean => {
  return /[.!?…]["'”’)\]]*$|[:—–]$/.test((text || '').trim());
};

const startsNewParagraphBlock = (text: string): boolean => {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (isProseSubheading(trimmed) || isSceneBreak(trimmed) || isClosingMarker(trimmed)) return true;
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

    let current = normalizeClosingMarker(normalizeSceneBreak(lines[0]));
    for (let i = 1; i < lines.length; i++) {
      const next = normalizeClosingMarker(normalizeSceneBreak(lines[i]));
      const currentIsSpecial = isProseSubheading(current) || isSceneBreak(current) || isClosingMarker(current);
      const nextIsSpecial = isProseSubheading(next) || isSceneBreak(next) || isClosingMarker(next);
      const prevEndsSentence = endsWithTerminalPunctuation(current);
      const nextStartsDialogue = /^["“'‘—–]/.test(next);
      const nextStartsBullet = /^([•●◦▪*]|\d+[.)])\s+/.test(next);
      const currentEndsHyphen = /[A-Za-z]-$/.test(current) && /^[a-z]/.test(next);

      if (currentEndsHyphen) {
        current = current.slice(0, -1) + next;
      } else if (currentIsSpecial || nextIsSpecial || nextStartsBullet) {
        pass1Blocks.push(current.trim());
        current = next;
      } else if (prevEndsSentence && (nextStartsDialogue || current.length < 62)) {
        pass1Blocks.push(current.trim());
        current = next;
      } else {
        current = `${current} ${next}`;
      }
    }
    pass1Blocks.push(current.trim());
  }

  // Pass 2: join split mid-sentence paragraphs across breaks
  const mergedBlocks: string[] = [];
  for (const block of pass1Blocks) {
    const trimmed = normalizeClosingMarker(normalizeSceneBreak(block.replace(/\s{2,}/g, ' ').trim()));
    if (!trimmed) continue;

    if (mergedBlocks.length === 0) {
      mergedBlocks.push(trimmed);
      continue;
    }

    const prev = mergedBlocks[mergedBlocks.length - 1];
    const prevIsSpecial = isProseSubheading(prev) || isSceneBreak(prev) || isClosingMarker(prev);
    const currStartsNew = startsNewParagraphBlock(trimmed);
    const prevEndsHyphen = /[A-Za-z]-$/.test(prev) && /^[a-z]/.test(trimmed);
    const prevEndsSentence = endsWithTerminalPunctuation(prev);
    const currStartsLowercase = /^[a-z,;:.!?)\]]/.test(trimmed);

    if (prevEndsHyphen && !prevIsSpecial && !currStartsNew) {
      mergedBlocks[mergedBlocks.length - 1] = prev.slice(0, -1) + trimmed;
    } else if (!prevIsSpecial && !currStartsNew && (!prevEndsSentence || currStartsLowercase)) {
      mergedBlocks[mergedBlocks.length - 1] = `${prev} ${trimmed}`;
    } else {
      mergedBlocks.push(trimmed);
    }
  }

  return mergedBlocks
    .map((b) => cleanTypographyArtifacts(b))
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

/**
 * Detects whether an early page looks purely like a cover, title, or metadata page.
 */
export function isCoverOrMetadataPage(text: string, pageIndexZeroBased: number): boolean {
  if (pageIndexZeroBased > 3) return false;
  const trimmed = (text || '').trim();
  if (!trimmed) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  const lower = trimmed.toLowerCase();

  // If page has an explicit chapter/prologue/epilogue heading AND substantial body text, it's NOT a cover page
  const hasExplicitHeading = /\b(chapter|part|episode|prologue|epilogue|day)\s+(\d+|[ivxlcdm]+|one|two|three|four|five|1)\b/i.test(trimmed);
  if (hasExplicitHeading && words.length >= 60) {
    return false;
  }

  const metadataHits = [
    /\bwritten by\b/.test(lower),
    /\bby\s+[a-z][a-z\s.]{2,30}$/m.test(lower),
    /\ball rights reserved\b/.test(lower),
    /\bcopyright\b/.test(lower),
    /\ba\s+\d+[- ]minute read\b/.test(lower),
    /\bstorynest\b/.test(lower),
    /\bcover\b/.test(lower) && words.length < 40,
    /\btable of contents\b/.test(lower),
    /\b(dedicated to|for my|in memory of)\b/.test(lower) && words.length < 60,
    /\bfirst edition\b/.test(lower),
    /\bpublished\b/.test(lower) && words.length < 60,
  ].filter(Boolean).length;

  // Page 1 cover/title page without explicit chapter body
  if (pageIndexZeroBased === 0 && !hasExplicitHeading && words.length < 60) return true;
  // Sparse front-matter pages (< 40 words: title, dedication, epigraph)
  if (pageIndexZeroBased <= 3 && !hasExplicitHeading && words.length < 40) return true;
  // Metadata page with explicit cues
  if (words.length < 110 && metadataHits >= 2) return true;
  if (pageIndexZeroBased === 0 && words.length < 95 && metadataHits >= 1) return true;

  return false;
}

/**
 * Converts raw headings like "Section 2 (Page 3)" into clean reader-friendly titles.
 */
export function formatCleanChapterTitle(title: string | undefined, index: number): string {
  const raw = cleanTypographyArtifacts(title || '');
  if (!raw) return `Chapter ${index + 1}`;
  const withoutPageSuffix = raw.replace(/\s*\(pages?\s+\d+(?:\s*[-–]\s*\d+)?\)\s*$/i, '').trim();
  const sectionMatch = withoutPageSuffix.match(/^section\s+(\d+)$/i);
  if (sectionMatch) {
    return `Chapter ${sectionMatch[1] || index + 1}`;
  }
  // Tidy ALL-CAPS headings like "CHAPTER 3: RAIN" -> "Chapter 3: Rain"
  if (withoutPageSuffix.length > 3 && withoutPageSuffix === withoutPageSuffix.toUpperCase() && /[A-Z]{2,}/.test(withoutPageSuffix)) {
    return withoutPageSuffix
      .toLowerCase()
      .replace(/(^|[\s:\-—–])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
  }
  return withoutPageSuffix || `Chapter ${index + 1}`;
}

/**
 * Normalizes a header/footer candidate for cross-page repetition detection.
 */
function normalizeHeaderFooterKey(text: string): string {
  const base = cleanTypographyArtifacts(text)
    .toLowerCase()
    .replace(/\b\d+\b/g, '#')
    .replace(/[~—–\-•·|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (isWideLetterSpacedText(base)) {
    return base.replace(/\s+/g, '');
  }
  return base;
}

function compactHeaderFingerprint(text: string): string {
  return cleanTypographyArtifacts(text)
    .toLowerCase()
    .replace(/\b\d+\b/g, '#')
    .replace(/[^a-z#]/g, '');
}

/**
 * Detects repeating running headers and footers across pages.
 */
export function detectRepeatingHeadersFooters(pages: RawPdfPage[]): Set<string> {
  const nonEmpty = pages.filter((p) => !p.isEmpty && p.lines.length > 0);
  if (nonEmpty.length < 3) return new Set();

  const counts = new Map<string, number>();

  for (const page of nonEmpty) {
    const candidates = new Set<string>();
    const topLines = page.lines.slice(0, 2);
    const bottomLines = page.lines.slice(-2);

    for (const line of [...topLines, ...bottomLines]) {
      const txt = cleanTypographyArtifacts(line.text);
      if (!txt || txt.length > 90) continue;
      if (isStandalonePageNumber(txt) || isSceneBreak(txt) || isClosingMarker(txt)) continue;
      if (EXPLICIT_CHAPTER_REGEX.test(txt)) continue;
      const key = normalizeHeaderFooterKey(txt);
      if (key.length >= 2) candidates.add(key);
    }

    candidates.forEach((key) => {
      counts.set(key, (counts.get(key) || 0) + 1);
    });
  }

  const threshold = Math.max(2, Math.floor(nonEmpty.length * 0.35));
  const repeating = new Set<string>();
  counts.forEach((count, key) => {
    if (count >= threshold) {
      repeating.add(key);
      const compact = key.replace(/[^a-z#]/g, '');
      if (compact.length >= 4) repeating.add(compact);
    }
  });

  return repeating;
}

/**
 * Compute median body font size across all non-empty PDF pages.
 */
export function computeBodyFontSize(pages: RawPdfPage[]): number {
  const sizes: number[] = [];
  for (const page of pages) {
    for (const line of page.lines) {
      const wc = countWords(line.text);
      if (wc >= 4 && line.fontSize > 4 && line.fontSize < 60) {
        // Weight by word count slightly (cap to avoid skew)
        const weight = Math.min(wc, 10);
        for (let i = 0; i < weight; i++) {
          sizes.push(Math.round(line.fontSize * 2) / 2);
        }
      }
    }
  }
  if (sizes.length === 0) {
    for (const page of pages) {
      for (const line of page.lines) {
        if (line.fontSize > 4 && line.fontSize < 60) {
          sizes.push(Math.round(line.fontSize * 2) / 2);
        }
      }
    }
  }
  if (sizes.length === 0) return 12;
  sizes.sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)];
}

/**
 * Extracts suggested title and subtitle/epigraph from skipped front-matter pages.
 */
function extractFrontMatterMetadata(
  frontPages: RawPdfPage[],
  bodyFontSize: number
): { suggestedTitle?: string; suggestedSubtitle?: string } {
  if (frontPages.length === 0) return {};

  let suggestedTitle: string | undefined;
  let suggestedSubtitle: string | undefined;

  for (const page of frontPages) {
    const cleanLines = page.lines
      .map((l) => ({ ...l, text: cleanTypographyArtifacts(l.text) }))
      .filter(
        (l) =>
          l.text.length > 0 &&
          !isStandalonePageNumber(l.text) &&
          !isSceneBreak(l.text) &&
          !/^(all rights reserved|copyright|©)/i.test(l.text)
      );

    if (cleanLines.length === 0) continue;

    // Largest font line that isn't "written by"
    const sortedBySize = [...cleanLines].sort((a, b) => b.fontSize - a.fontSize);
    const titleCandidate = sortedBySize.find(
      (l) =>
        l.text.length >= 2 &&
        l.text.length <= 80 &&
        !/^(by |written by |a \d+-minute)/i.test(l.text)
    );

    if (!suggestedTitle && titleCandidate) {
      suggestedTitle = titleCandidate.text;
    }

    const subtitleCandidate = cleanLines.find(
      (l) =>
        l.text !== suggestedTitle &&
        l.text.length >= 8 &&
        l.text.length <= 160 &&
        l.fontSize <= Math.max(bodyFontSize * 1.15, (titleCandidate?.fontSize || 14) * 0.9) &&
        !/^(by |written by |copyright|all rights reserved)/i.test(l.text)
    );

    if (!suggestedSubtitle && subtitleCandidate) {
      suggestedSubtitle = subtitleCandidate.text;
    }

    if (suggestedTitle && suggestedSubtitle) break;
  }

  return { suggestedTitle, suggestedSubtitle };
}

/**
 * Reconstructs clean paragraph text from an array of PDF text lines using geometry.
 */
function linesToParagraphs(lines: PdfTextLine[], medianLeading: number, leftMargin: number): string[] {
  if (lines.length === 0) return [];
  const paragraphGapThreshold = Math.max(medianLeading * 1.32, medianLeading + 3.5);
  const paragraphs: string[] = [];
  let current = '';

  const flush = () => {
    const trimmed = cleanTypographyArtifacts(current);
    if (trimmed) paragraphs.push(trimmed);
    current = '';
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const txt = normalizeClosingMarker(normalizeSceneBreak(cleanTypographyArtifacts(line.text)));
    if (!txt) continue;

    if (isSceneBreak(txt) || isClosingMarker(txt)) {
      flush();
      paragraphs.push(txt);
      continue;
    }

    if (!current) {
      current = txt;
      continue;
    }

    const prevLine = lines[i - 1];
    const gap = typeof line.gapBefore === 'number' ? line.gapBefore : 0;
    const prevEndedTerminal = endsWithTerminalPunctuation(current);
    const isIndented = line.x - leftMargin > 10;
    const startsDialogue = /^["“'‘—–]/.test(txt);
    const endsHyphen = /[A-Za-z]-$/.test(current) && /^[a-z]/.test(txt);

    const prevWasShort = prevLine && countWords(prevLine.text) <= 6 && prevEndedTerminal;
    const isNewPara =
      !endsHyphen &&
      (gap > paragraphGapThreshold ||
        (prevEndedTerminal && (isIndented || startsDialogue || prevWasShort)));

    if (isNewPara) {
      flush();
      current = txt;
    } else if (endsHyphen) {
      current = current.slice(0, -1) + txt;
    } else {
      current = `${current} ${txt}`;
    }
  }

  flush();
  return paragraphs;
}

/**
 * Joins an incoming paragraph list into an existing chapter paragraph list,
 * seamlessly merging split mid-sentence paragraphs across page boundaries!
 */
function appendParagraphsAcrossPage(existing: string[], incoming: string[]): string[] {
  if (incoming.length === 0) return existing;
  if (existing.length === 0) return [...incoming];

  const result = [...existing];
  const lastIdx = result.length - 1;
  const prev = result[lastIdx];
  const first = incoming[0];

  const prevIsSpecial = isSceneBreak(prev) || isClosingMarker(prev) || isProseSubheading(prev);
  const firstIsSpecial = isSceneBreak(first) || isClosingMarker(first) || isProseSubheading(first);
  const prevEndsHyphen = /[A-Za-z]-$/.test(prev) && /^[a-z]/.test(first);
  const prevEndsTerminal = endsWithTerminalPunctuation(prev);
  const firstStartsLower = /^[a-z,;:.!?)\]]/.test(first);

  if (!prevIsSpecial && !firstIsSpecial && (prevEndsHyphen || !prevEndsTerminal || firstStartsLower)) {
    result[lastIdx] = prevEndsHyphen
      ? prev.slice(0, -1) + first
      : `${prev} ${first}`.replace(/\s+/g, ' ').trim();
    return [...result, ...incoming.slice(1)];
  }

  return [...result, ...incoming];
}

/**
 * Core parser: converts cached RawPdfPages into cleanly structured chapters.
 * Instant & zero re-upload when toggling modes or noise-stripping options!
 */
export function parsePdfPagesToChapters(
  pages: RawPdfPage[],
  options: ParseOptions = {},
  overrideBodyFontSize?: number
): ParsedManuscriptResult {
  const mode = options.mode || 'smart';
  const stripNoise = options.stripNoise !== false;
  const skipFrontMatter = options.skipFrontMatter !== false;

  const bodyFontSize = overrideBodyFontSize || computeBodyFontSize(pages);
  const repeatingHeaders = stripNoise ? detectRepeatingHeadersFooters(pages) : new Set<string>();

  const skippedCoverPages: number[] = [];
  const skippedFrontMatterPages: number[] = [];
  let strippedLinesCount = 0;

  // Step 1: Clean each page's lines (strip noise)
  const cleanedPages: RawPdfPage[] = [];

  for (const page of pages) {
    if (page.isEmpty || page.isImageOnly) {
      skippedCoverPages.push(page.pageNumber);
      continue;
    }

    const keptLines: PdfTextLine[] = [];
    for (let i = 0; i < page.lines.length; i++) {
      const line = page.lines[i];
      const txt = cleanTypographyArtifacts(line.text);
      if (!txt) continue;

      if (stripNoise) {
        if (isStandalonePageNumber(txt)) {
          strippedLinesCount++;
          continue;
        }
        const isEdgeLine = i < 2 || i >= page.lines.length - 2;
        const isLargeTitleLine = page.pageNumber <= 3 && line.fontSize >= bodyFontSize * 1.35;
        const headerKey = normalizeHeaderFooterKey(txt);
        const headerCompact = compactHeaderFingerprint(txt);
        const titleCompact = options.fallbackTitle
          ? options.fallbackTitle.toLowerCase().replace(/[^a-z0-9]/g, '')
          : '';
        const matchesRepeating =
          repeatingHeaders.has(headerKey) ||
          (headerCompact.length >= 4 && repeatingHeaders.has(headerCompact));
        const matchesTitleRunningHeader =
          page.pageNumber >= 2 &&
          i < 2 &&
          titleCompact.length >= 4 &&
          headerCompact.replace(/#/g, '') === titleCompact &&
          line.fontSize <= bodyFontSize * 1.15;

        if (isEdgeLine && !isLargeTitleLine && (matchesRepeating || matchesTitleRunningHeader)) {
          strippedLinesCount++;
          continue;
        }
      }

      keptLines.push({ ...line, text: txt });
    }

    const joinedText = keptLines.map((l) => l.text).join('\n');
    const wc = countWords(joinedText);

    if (wc === 0) {
      skippedCoverPages.push(page.pageNumber);
      continue;
    }

    cleanedPages.push({
      ...page,
      lines: keptLines,
      text: joinedText,
      wordCount: wc,
    });
  }

  // Step 2: Skip sparse front-matter / title / epigraph pages
  const frontMatterPages: RawPdfPage[] = [];
  let bodyPages: RawPdfPage[] = [];

  if (skipFrontMatter && mode !== 'by-page') {
    for (let i = 0; i < cleanedPages.length; i++) {
      const p = cleanedPages[i];
      const isEarly = i <= 3;
      const topLine = p.lines[0];
      const startsWithExplicitChapter =
        topLine && EXPLICIT_CHAPTER_REGEX.test(cleanTypographyArtifacts(topLine.text));

      if (isEarly && !startsWithExplicitChapter && isCoverOrMetadataPage(p.text, i)) {
        skippedFrontMatterPages.push(p.pageNumber);
        frontMatterPages.push(p);
      } else {
        // Once real body starts, keep all remaining pages
        bodyPages = cleanedPages.slice(i);
        break;
      }
    }
    if (bodyPages.length === 0) {
      bodyPages = cleanedPages;
      skippedFrontMatterPages.length = 0;
    }
  } else {
    bodyPages = cleanedPages;
  }

  const { suggestedTitle, suggestedSubtitle } = extractFrontMatterMetadata(frontMatterPages, bodyFontSize);

  const buildChapterObj = (title: string, paragraphs: string[], idx: number): Chapter => {
    const content = paragraphs
      .map((p) => cleanTypographyArtifacts(p))
      .filter(Boolean)
      .join('\n\n')
      .trim();
    const wc = countWords(content);
    return {
      id: `ch-${idx + 1}`,
      chapterNumber: idx + 1,
      chapterTitle: formatCleanChapterTitle(title, idx),
      content,
      wordCount: wc,
      readTime: formatReadTimeLabel(wc),
    };
  };

  // Helper to build transparent summary
  const buildSummary = (chapterCount: number, usedFallback: boolean): string => {
    const parts: string[] = [`Scanned ${pages.length} page${pages.length === 1 ? '' : 's'}`];
    const details: string[] = [];
    if (skippedCoverPages.length > 0) {
      details.push(
        `cover (${skippedCoverPages.length === 1 ? `Page ${skippedCoverPages[0]}` : `Pages ${skippedCoverPages.join(', ')}`})`
      );
    }
    if (skippedFrontMatterPages.length > 0) {
      details.push(
        `title/front matter (${skippedFrontMatterPages.length === 1 ? `Page ${skippedFrontMatterPages[0]}` : `Pages ${skippedFrontMatterPages.join(', ')}`})`
      );
    }
    details.push(
      usedFallback
        ? '1 continuous story (no chapter headings found)'
        : `${chapterCount} chapter${chapterCount === 1 ? '' : 's'}`
    );
    parts.push(`Detected ${details.join(', ')}`);
    if (strippedLinesCount > 0) {
      parts.push(`cleaned ${strippedLinesCount} page number/header line${strippedLinesCount === 1 ? '' : 's'}`);
    }
    return parts.join(' · ') + '.';
  };

  // Mode: By Page
  if (mode === 'by-page') {
    const chapters = bodyPages.map((p, idx) => {
      const paras = linesToParagraphs(p.lines, p.medianLeading, p.leftMargin);
      return buildChapterObj(`Page ${p.pageNumber}`, paras, idx);
    });
    const fullText = chapters.map((c) => c.content).join('\n\n');
    const totalWords = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);
    return {
      chapters,
      fullText,
      summary: `Split into ${chapters.length} page-by-page chapter${chapters.length === 1 ? '' : 's'} from ${pages.length} PDF pages.`,
      detectedHeadings: chapters.length,
      usedFallbackSingle: false,
      skippedCoverPages,
      skippedFrontMatterPages,
      strippedLinesCount,
      suggestedTitle: suggestedTitle || options.fallbackTitle,
      suggestedSubtitle,
      suggestedSynopsis: extractSynopsisFromChapters(chapters),
      totalWords,
      totalReadMinutes: Math.max(1, Math.round(totalWords / WORDS_PER_MINUTE)),
    };
  }

  // Mode: Single Story
  if (mode === 'single') {
    let allParagraphs: string[] = [];
    for (const p of bodyPages) {
      const paras = linesToParagraphs(p.lines, p.medianLeading, p.leftMargin);
      allParagraphs = appendParagraphsAcrossPage(allParagraphs, paras);
    }
    const ch = buildChapterObj(options.fallbackTitle || suggestedTitle || 'Full Story', allParagraphs, 0);
    const totalWords = ch.wordCount || 0;
    return {
      chapters: [ch],
      fullText: ch.content,
      summary: buildSummary(1, false).replace('1 chapter', '1 unified story'),
      detectedHeadings: 1,
      usedFallbackSingle: false,
      skippedCoverPages,
      skippedFrontMatterPages,
      strippedLinesCount,
      suggestedTitle: suggestedTitle || options.fallbackTitle,
      suggestedSubtitle,
      suggestedSynopsis: extractSynopsisFromChapters([ch]),
      totalWords,
      totalReadMinutes: Math.max(1, Math.round(totalWords / WORDS_PER_MINUTE)),
    };
  }

  // Mode: Smart Detect (geometry + heading regex + font-size boost + multi-page merging)
  interface ChapterAccumulator {
    title: string;
    paragraphs: string[];
  }

  const acc: ChapterAccumulator[] = [];
  let currentChapter: ChapterAccumulator | null = null;
  let pendingLines: PdfTextLine[] = [];
  let pendingLeading = 14;
  let pendingLeftMargin = 0;

  const flushPendingIntoCurrent = () => {
    if (pendingLines.length === 0) return;
    const paras = linesToParagraphs(pendingLines, pendingLeading, pendingLeftMargin);
    pendingLines = [];
    if (paras.length === 0) return;

    if (!currentChapter) {
      // Only create a pre-chapter section if substantial text precedes the first heading
      currentChapter = { title: 'Opening', paragraphs: paras };
    } else {
      currentChapter.paragraphs = appendParagraphsAcrossPage(currentChapter.paragraphs, paras);
    }
  };

  let headingHits = 0;

  for (const page of bodyPages) {
    pendingLeading = page.medianLeading || 14;
    pendingLeftMargin = page.leftMargin || 0;

    for (let i = 0; i < page.lines.length; i++) {
      const line = page.lines[i];
      const isTopOfPage = i <= 2;

      if (isChapterHeadingLine(line, bodyFontSize, isTopOfPage)) {
        // Flush anything collected before this heading
        flushPendingIntoCurrent();
        if (currentChapter) {
          // Avoid leaving a tiny empty stub chapter
          if (currentChapter.paragraphs.length > 0) {
            acc.push(currentChapter);
          }
        }

        let headingTitle = cleanTypographyArtifacts(line.text);

        // If heading is just "Chapter 3" and next line is a short subtitle without terminal period, combine them!
        const nextLine = page.lines[i + 1];
        if (
          nextLine &&
          EXPLICIT_CHAPTER_LABEL_ONLY_REGEX.test(headingTitle) &&
          !EXPLICIT_CHAPTER_REGEX.test(cleanTypographyArtifacts(nextLine.text)) &&
          !isSceneBreak(nextLine.text) &&
          !isClosingMarker(nextLine.text)
        ) {
          const nextClean = cleanTypographyArtifacts(nextLine.text);
          const nextWc = countWords(nextClean);
          const nextLooksLikeSubtitle =
            nextClean.length >= 2 &&
            nextClean.length <= 68 &&
            nextWc <= 9 &&
            !/[.!?,;]$/.test(nextClean) &&
            !/^["“'‘—–]/.test(nextClean) &&
            (nextLine.fontSize >= bodyFontSize * 1.05 ||
              /^[A-Z]/.test(nextClean) ||
              nextLine.isBold);

          if (nextLooksLikeSubtitle && (nextLine.gapBefore || 0) <= page.medianLeading * 2.4) {
            headingTitle = `${headingTitle}: ${nextClean}`;
            i++; // consume subtitle line
          }
        }

        currentChapter = { title: headingTitle, paragraphs: [] };
        headingHits++;
        continue;
      }

      pendingLines.push(line);
    }

    // Flush end of page (keeps currentChapter open so next page seamlessly merges!)
    flushPendingIntoCurrent();
  }

  if (currentChapter && currentChapter.paragraphs.length > 0) {
    acc.push(currentChapter);
  }

  // Filter out empty or pure noise accidental "chapters"
  const meaningfulChapters = acc.filter((c) => countWords(c.paragraphs.join(' ')) >= 1);

  // Merge tiny stray opening preamble if followed immediately by real chapters (< 18 words)
  if (
    meaningfulChapters.length >= 2 &&
    meaningfulChapters[0].title === 'Opening' &&
    countWords(meaningfulChapters[0].paragraphs.join(' ')) < 18
  ) {
    const stray = meaningfulChapters.shift()!;
    meaningfulChapters[0].paragraphs = [...stray.paragraphs, ...meaningfulChapters[0].paragraphs];
  }

  let chapters: Chapter[] = [];
  let usedFallbackSingle = false;

  if (headingHits >= 1 && meaningfulChapters.length >= 1) {
    chapters = meaningfulChapters.map((c, idx) => buildChapterObj(c.title, c.paragraphs, idx));
  } else {
    // Clean fallback: 1 single continuous story chapter with helpful message (never silently chop arbitrarily!)
    usedFallbackSingle = true;
    let allParagraphs: string[] = [];
    for (const p of bodyPages) {
      const paras = linesToParagraphs(p.lines, p.medianLeading, p.leftMargin);
      allParagraphs = appendParagraphsAcrossPage(allParagraphs, paras);
    }
    chapters = [
      buildChapterObj(options.fallbackTitle || suggestedTitle || 'Chapter 1', allParagraphs, 0),
    ];
  }

  const fullText = chapters.map((c) => c.content).filter(Boolean).join('\n\n');
  const totalWords = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);

  return {
    chapters,
    fullText,
    summary: buildSummary(chapters.length, usedFallbackSingle),
    detectedHeadings: headingHits,
    usedFallbackSingle,
    skippedCoverPages,
    skippedFrontMatterPages,
    strippedLinesCount,
    suggestedTitle: suggestedTitle || options.fallbackTitle,
    suggestedSubtitle,
    suggestedSynopsis: extractSynopsisFromChapters(chapters),
    totalWords,
    totalReadMinutes: Math.max(1, Math.round(totalWords / WORDS_PER_MINUTE)),
  };
}

/**
 * Generates a crisp suggested synopsis using the first 2 meaningful sentences/lines.
 */
export function extractSynopsisFromChapters(chapters: Chapter[], maxChars = 1200): string {
  for (const ch of chapters) {
    const blocks = (ch.content || '')
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter((b) => b.length >= 25 && !isSceneBreak(b) && !isClosingMarker(b) && !isProseSubheading(b));
    if (blocks.length > 0) {
      const combined = blocks.slice(0, 2).join(' ').replace(/\s+/g, ' ').trim();
      if (combined.length <= maxChars) return combined;
      const candidate = combined.slice(0, maxChars);
      // Prefer ending cleanly at a sentence boundary rather than mid-sentence or mid-word
      const minSentenceEnd = Math.floor(maxChars * 0.4);
      const lastPeriod = Math.max(
        candidate.lastIndexOf('. '),
        candidate.lastIndexOf('! '),
        candidate.lastIndexOf('? ')
      );
      if (lastPeriod >= minSentenceEnd) {
        return candidate.slice(0, lastPeriod + 1).trim();
      }
      const lastSpace = candidate.lastIndexOf(' ');
      return (lastSpace > 40 ? candidate.slice(0, lastSpace) : candidate).trim().replace(/[,;:\-–—]+$/, '') + '…';
    }
  }
  return '';
}

/**
 * Parses pasted plain text or Markdown (`.md` / `.txt`) into clean chapters.
 */
export function parsePlainOrMarkdownText(
  rawText: string,
  fallbackTitle?: string
): ParsedManuscriptResult {
  const normalized = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return {
      chapters: [],
      fullText: '',
      summary: 'No text detected yet.',
      detectedHeadings: 0,
      usedFallbackSingle: true,
      skippedCoverPages: [],
      skippedFrontMatterPages: [],
      strippedLinesCount: 0,
      totalWords: 0,
      totalReadMinutes: 1,
    };
  }

  const lines = normalized.split('\n');
  const sections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } | null = null;
  let headingHits = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const mdHeading = line.match(/^(#{1,2})\s+(.+)$/);
    const explicitMatch = !mdHeading && line.length > 0 && line.length <= 85 && EXPLICIT_CHAPTER_REGEX.test(line);

    if (mdHeading) {
      const title = mdHeading[2].trim();
      if (current && current.lines.join('').trim().length > 0) {
        sections.push(current);
      }
      current = { title, lines: [] };
      headingHits++;
      continue;
    }

    if (explicitMatch && !/[.,;!?]$/.test(line)) {
      if (current && current.lines.join('').trim().length > 0) {
        sections.push(current);
      }
      current = { title: line, lines: [] };
      headingHits++;
      continue;
    }

    if (!current) {
      current = { title: fallbackTitle || 'Chapter 1', lines: [] };
    }
    current.lines.push(rawLine);
  }

  if (current && current.lines.join('').trim().length > 0) {
    sections.push(current);
  }

  const chapters: Chapter[] = (sections.length > 0 ? sections : [{ title: fallbackTitle || 'Chapter 1', lines }]).map(
    (sec, idx) => {
      const body = normalizeExtractedParagraphs(sec.lines.join('\n'));
      const wc = countWords(body);
      return {
        id: `ch-${idx + 1}`,
        chapterNumber: idx + 1,
        chapterTitle: formatCleanChapterTitle(sec.title, idx),
        content: body,
        wordCount: wc,
        readTime: formatReadTimeLabel(wc),
      };
    }
  );

  const totalWords = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);
  const usedFallbackSingle = headingHits === 0;

  return {
    chapters,
    fullText: chapters.map((c) => c.content).join('\n\n'),
    summary: usedFallbackSingle
      ? 'No chapter headings found — placed into 1 continuous story. Use Split Chapter to break it up.'
      : `Detected ${chapters.length} chapter${chapters.length === 1 ? '' : 's'} (${totalWords.toLocaleString()} words).`,
    detectedHeadings: headingHits,
    usedFallbackSingle,
    skippedCoverPages: [],
    skippedFrontMatterPages: [],
    strippedLinesCount: 0,
    suggestedTitle: fallbackTitle || (headingHits >= 1 && sections[0]?.title ? undefined : undefined),
    suggestedSynopsis: extractSynopsisFromChapters(chapters),
    totalWords,
    totalReadMinutes: Math.max(1, Math.round(totalWords / WORDS_PER_MINUTE)),
  };
}

/**
 * Parses a Word `.docx` file cleanly via `mammoth`, splitting on H1/H2 headings or Chapter markers.
 */
export async function parseDocxFile(file: File): Promise<ParsedManuscriptResult> {
  const mammothModule = await import('mammoth');
  const mammoth = mammothModule.default || mammothModule;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const html = result.value || '';

  const fallbackTitle = file.name
    .replace(/\.docx$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  // Safely parse HTML using DOMParser (no raw HTML injection into document)
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks = Array.from(doc.body.children);

  const sections: { title: string; paragraphs: string[] }[] = [];
  let current: { title: string; paragraphs: string[] } | null = null;
  let suggestedTitle = fallbackTitle
    ? fallbackTitle.charAt(0).toUpperCase() + fallbackTitle.slice(1)
    : undefined;
  let headingHits = 0;

  for (const el of blocks) {
    const tag = el.tagName.toLowerCase();
    const rawText = cleanTypographyArtifacts(el.textContent || '');
    if (!rawText) continue;

    if (tag === 'h1' || tag === 'h2') {
      // If very first H1 looks like the book title (not "Chapter X") and no content yet
      if (tag === 'h1' && sections.length === 0 && !current && !EXPLICIT_CHAPTER_REGEX.test(rawText)) {
        suggestedTitle = rawText;
        continue;
      }
      if (current && current.paragraphs.length > 0) {
        sections.push(current);
      }
      current = { title: rawText, paragraphs: [] };
      headingHits++;
      continue;
    }

    if (EXPLICIT_CHAPTER_REGEX.test(rawText) && rawText.length <= 80 && !/[.,;!?]$/.test(rawText)) {
      if (current && current.paragraphs.length > 0) {
        sections.push(current);
      }
      current = { title: rawText, paragraphs: [] };
      headingHits++;
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll('li'))
        .map((li) => `• ${cleanTypographyArtifacts(li.textContent || '')}`)
        .filter((s) => s.length > 2);
      if (!current) current = { title: suggestedTitle || 'Chapter 1', paragraphs: [] };
      current.paragraphs.push(items.join('\n'));
      continue;
    }

    if (tag === 'blockquote') {
      if (!current) current = { title: suggestedTitle || 'Chapter 1', paragraphs: [] };
      current.paragraphs.push(`> ${rawText}`);
      continue;
    }

    if (!current) current = { title: suggestedTitle || 'Chapter 1', paragraphs: [] };
    current.paragraphs.push(normalizeSceneBreak(rawText));
  }

  if (current && current.paragraphs.length > 0) {
    sections.push(current);
  }

  const chapters: Chapter[] =
    sections.length > 0
      ? sections.map((sec, idx) => {
          const content = sec.paragraphs.join('\n\n').trim();
          const wc = countWords(content);
          return {
            id: `ch-${idx + 1}`,
            chapterNumber: idx + 1,
            chapterTitle: formatCleanChapterTitle(sec.title, idx),
            content,
            wordCount: wc,
            readTime: formatReadTimeLabel(wc),
          };
        })
      : parsePlainOrMarkdownText(doc.body.textContent || '', suggestedTitle).chapters;

  const totalWords = chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0);

  return {
    chapters,
    fullText: chapters.map((c) => c.content).join('\n\n'),
    summary:
      headingHits > 0
        ? `Imported Word document · Detected ${chapters.length} chapter${chapters.length === 1 ? '' : 's'} (${totalWords.toLocaleString()} words).`
        : `Imported Word document · ${chapters.length} chapter (${totalWords.toLocaleString()} words). Use Split Chapter to divide if needed.`,
    detectedHeadings: headingHits,
    usedFallbackSingle: headingHits === 0,
    skippedCoverPages: [],
    skippedFrontMatterPages: [],
    strippedLinesCount: 0,
    suggestedTitle,
    suggestedSynopsis: extractSynopsisFromChapters(chapters),
    totalWords,
    totalReadMinutes: Math.max(1, Math.round(totalWords / WORDS_PER_MINUTE)),
  };
}

/**
 * Compresses an uploaded cover image file to a clean JPEG data URL (max width 900px).
 */
export async function compressCoverImageFile(
  file: File,
  maxWidth = 900,
  quality = 0.85
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxWidth / Math.max(1, img.width));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
