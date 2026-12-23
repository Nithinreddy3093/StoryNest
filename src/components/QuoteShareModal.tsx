import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, Share2, Copy, Check, MessageCircle, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type QuoteCardRatio = 'square' | 'story';

export interface SavedQuoteSnapshot {
  text: string;
  storyTitle: string;
  authorName: string;
  authorHandle?: string;
  url: string;
}

export interface QuoteShareModalProps {
  isOpen: boolean;
  quote: string;
  storyTitle: string;
  author: string;
  authorHandle?: string;
  storyUrl: string;
  onClose: () => void;
}

export async function copyTextWithFallback(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (clipboardErr) {
      // Fall through to execCommand fallback (e.g., iOS Safari or non-focused document)
      console.warn('navigator.clipboard.writeText failed, trying fallback:', clipboardErr);
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    if (!ok) {
      throw new Error('execCommand("copy") returned false');
    }
  } finally {
    document.body.removeChild(textarea);
  }
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'storynest';
}

function cleanDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/#.*$/, '');
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text.trim();
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) {
    value = value.slice(0, -1).trimEnd();
  }
  return `${value}…`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const rawPara of paragraphs) {
    const words = rawPara.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
        if (lines.length === maxLines) {
          lines[maxLines - 1] = truncateToWidth(ctx, `${lines[maxLines - 1]} ${current}`, maxWidth);
          return lines;
        }
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        const hasMoreText = rawPara !== paragraphs[paragraphs.length - 1];
        if (hasMoreText) {
          lines[maxLines - 1] = truncateToWidth(ctx, `${lines[maxLines - 1]}…`, maxWidth);
        }
        return lines;
      }
    }
  }

  return lines;
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  length: number
) {
  ctx.beginPath();
  ctx.moveTo(x + dx * length, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, y + dy * length);
  ctx.stroke();
}

async function waitForFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 800)),
    ]);
  } catch (err) {
    console.warn('Font readiness wait failed, proceeding with fallback fonts:', err);
  }
}

async function renderQuoteCardBlob(params: {
  quote: string;
  storyTitle: string;
  author: string;
  authorHandle?: string;
  storyUrl: string;
  ratio: QuoteCardRatio;
}): Promise<Blob> {
  await waitForFontsReady();

  const isStory = params.ratio === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }

  // Obsidian-navy base gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#060a13');
  bg.addColorStop(0.5, '#0c1426');
  bg.addColorStop(1, '#070b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Warm amber corner radial glow (top-left)
  const topGlow = ctx.createRadialGradient(width * 0.18, height * 0.16, 20, width * 0.18, height * 0.16, isStory ? 720 : 540);
  topGlow.addColorStop(0, 'rgba(245, 158, 11, 0.20)');
  topGlow.addColorStop(0.55, 'rgba(217, 119, 6, 0.06)');
  topGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle cool-indigo/gold counter-glow (bottom-right)
  const bottomGlow = ctx.createRadialGradient(width * 0.85, height * 0.85, 20, width * 0.85, height * 0.85, isStory ? 620 : 440);
  bottomGlow.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
  bottomGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle double editorial frame
  const outerPad = isStory ? 64 : 52;
  const innerPad = outerPad + 14;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.26)';
  ctx.lineWidth = 2;
  ctx.strokeRect(outerPad, outerPad, width - outerPad * 2, height - outerPad * 2);

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerPad, innerPad, width - innerPad * 2, height - innerPad * 2);

  // Gold corner ornaments
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 3;
  const cornerLen = 30;
  drawCornerOrnament(ctx, outerPad, outerPad, 1, 1, cornerLen);
  drawCornerOrnament(ctx, width - outerPad, outerPad, -1, 1, cornerLen);
  drawCornerOrnament(ctx, outerPad, height - outerPad, 1, -1, cornerLen);
  drawCornerOrnament(ctx, width - outerPad, height - outerPad, -1, -1, cornerLen);

  // Horizontal content bounds
  const sideMargin = isStory ? 116 : 112;
  const contentWidth = width - sideMargin * 2;

  // Top subtle badge label
  ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.font = '600 22px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('STORYNEST  ·  READER QUOTE', sideMargin, isStory ? 156 : 108);

  // Large editorial opening quote mark
  ctx.fillStyle = 'rgba(245, 158, 11, 0.36)';
  ctx.font = `bold ${isStory ? 190 : 152}px Georgia, "Times New Roman", serif`;
  ctx.textBaseline = 'top';
  ctx.fillText('“', sideMargin - 10, isStory ? 245 : 152);

  // Quote body sizing & vertical positioning
  const quoteTopLimit = isStory ? 440 : 285;
  const quoteBottomLimit = isStory ? height - 455 : height - 295;
  const quoteBoxHeight = quoteBottomLimit - quoteTopLimit;
  const rawQuote = params.quote.trim().slice(0, 420);

  let fontSize = isStory
    ? rawQuote.length > 260
      ? 48
      : rawQuote.length > 160
      ? 56
      : 66
    : rawQuote.length > 260
    ? 36
    : rawQuote.length > 170
    ? 42
    : rawQuote.length > 100
    ? 48
    : 56;

  let lines: string[] = [];
  let lineHeight = fontSize * 1.5;

  // Step font size down slightly until text fits comfortably inside quoteBoxHeight
  while (fontSize >= 28) {
    ctx.font = `italic ${fontSize}px Georgia, "Times New Roman", serif`;
    lineHeight = fontSize * 1.5;
    const maxLines = Math.max(4, Math.floor(quoteBoxHeight / lineHeight));
    lines = wrapText(ctx, rawQuote, contentWidth, maxLines);
    const totalHeight = lines.length * lineHeight;
    if (totalHeight <= quoteBoxHeight || fontSize === 28) {
      break;
    }
    fontSize -= 2;
  }

  const totalQuoteHeight = lines.length * lineHeight;
  let cursorY = quoteTopLimit + Math.max(0, (quoteBoxHeight - totalQuoteHeight) / 2);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `italic ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  for (const line of lines) {
    ctx.fillText(line, sideMargin, cursorY);
    cursorY += lineHeight;
  }

  // Closing decorative divider
  const dividerY = isStory ? height - 392 : height - 246;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sideMargin, dividerY);
  ctx.lineTo(sideMargin + 128, dividerY);
  ctx.stroke();

  // Subtle horizontal footer hairline
  const footerLineY = isStory ? height - 214 : height - 134;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sideMargin, footerLineY);
  ctx.lineTo(width - sideMargin, footerLineY);
  ctx.stroke();

  // Story title & author attribution
  const titleY = dividerY + (isStory ? 44 : 30);
  ctx.fillStyle = '#fbbf24';
  ctx.font = `600 ${isStory ? 42 : 33}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateToWidth(ctx, params.storyTitle, contentWidth), sideMargin, titleY);

  const cleanHandle = params.authorHandle
    ? params.authorHandle.startsWith('@')
      ? params.authorHandle
      : `@${params.authorHandle}`
    : '';
  const authorLine = cleanHandle ? `by ${params.author}  ·  ${cleanHandle}` : `by ${params.author}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `400 ${isStory ? 28 : 24}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(truncateToWidth(ctx, authorLine, contentWidth), sideMargin, titleY + (isStory ? 60 : 46));

  // Brand footer + clean URL
  const brandY = footerLineY + (isStory ? 44 : 28);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `600 ${isStory ? 32 : 25}px Georgia, "Times New Roman", serif`;
  ctx.fillText('StoryNest', sideMargin, brandY);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 ${isStory ? 22 : 18}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText('Stories that stay with you', sideMargin, brandY + (isStory ? 42 : 32));

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `500 ${isStory ? 22 : 18}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(
    truncateToWidth(ctx, cleanDisplayUrl(params.storyUrl), contentWidth * 0.62),
    width - sideMargin,
    brandY + (isStory ? 18 : 14)
  );
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas toBlob returned null'));
        }
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export const QuoteShareModal: React.FC<QuoteShareModalProps> = ({
  isOpen,
  quote,
  storyTitle,
  author,
  authorHandle,
  storyUrl,
  onClose,
}) => {
  const { addToast } = useApp();
  const [ratio, setRatio] = useState<QuoteCardRatio>('square');
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<'share' | 'download' | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setBusyAction(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  const trimmedQuote = quote.trim().slice(0, 420);
  const normalizedHandle = authorHandle
    ? authorHandle.startsWith('@')
      ? authorHandle
      : `@${authorHandle}`
    : '';
  const formattedQuote = `"${trimmedQuote}"\n— ${author}, ${storyTitle}`;
  const copyPayload = `${formattedQuote}\n${storyUrl}`;
  const filename = `${slugifyTitle(storyTitle)}-quote.png`;
  const displayUrl = cleanDisplayUrl(storyUrl);

  const handleDownloadPng = async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const blob = await renderQuoteCardBlob({
        quote: trimmedQuote,
        storyTitle,
        author,
        authorHandle: normalizedHandle,
        storyUrl,
        ratio,
      });
      downloadBlob(blob, filename);
      addToast('Quote card downloaded as PNG.', 'success');
    } catch (err) {
      console.error('Failed to download quote card PNG:', err);
      addToast('Could not generate the quote image. Please try again.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareCard = async () => {
    if (busyAction) return;
    setBusyAction('share');
    try {
      const blob = await renderQuoteCardBlob({
        quote: trimmedQuote,
        storyTitle,
        author,
        authorHandle: normalizedHandle,
        storyUrl,
        ratio,
      });
      const file = new File([blob], filename, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        try {
          if (canShareFiles) {
            await navigator.share({
              title: storyTitle,
              text: formattedQuote,
              url: storyUrl,
              files: [file],
            });
          } else {
            await navigator.share({
              title: storyTitle,
              text: formattedQuote,
              url: storyUrl,
            });
          }
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') {
            // User intentionally dismissed the native share sheet
            return;
          }
          console.error('navigator.share failed, falling back to PNG download:', shareErr);
          downloadBlob(blob, filename);
          addToast('Image saved — ready to share on WhatsApp or Instagram!', 'success');
          return;
        }
      }

      // Browser does not support Web Share API — save image so user can share anywhere
      downloadBlob(blob, filename);
      addToast('Image saved — ready to share on WhatsApp or Instagram!', 'success');
    } catch (err) {
      console.error('Failed to prepare quote card for sharing:', err);
      addToast('Could not share the quote card right now. Please try Download PNG.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsAppShare = () => {
    try {
      const waText = `${formattedQuote}\n\nRead more: ${storyUrl}`;
      const waUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    } catch (err) {
      console.error('Failed to open WhatsApp share link:', err);
      addToast('Could not open WhatsApp share link.', 'error');
    }
  };

  const handleCopyQuote = async () => {
    try {
      await copyTextWithFallback(copyPayload);
      setCopied(true);
      addToast('Quote copied', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy quote:', err);
      addToast('Could not copy quote to clipboard.', 'error');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-[#03060c]/88 backdrop-blur-md overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Share quote card"
    >
      <div className="relative w-full max-w-lg my-auto rounded-2xl bg-[#0b111e] border border-slate-800/90 shadow-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-heading text-lg font-semibold text-white">Share Quote Card</h2>
            <p className="text-xs text-slate-400">Preview & export a StoryNest card</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Aspect Ratio Toggle */}
        <div className="flex items-center justify-center">
          <div className="inline-flex p-1 rounded-xl bg-slate-900/90 border border-slate-800">
            <button
              type="button"
              onClick={() => setRatio('square')}
              aria-pressed={ratio === 'square'}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                ratio === 'square'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Square · 1080×1080
            </button>
            <button
              type="button"
              onClick={() => setRatio('story')}
              aria-pressed={ratio === 'story'}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                ratio === 'story'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Story · 1080×1920
            </button>
          </div>
        </div>

        {/* Immediate HTML/CSS Visual Preview */}
        <div className="flex items-center justify-center">
          <div
            className={`relative mx-auto w-full rounded-xl bg-gradient-to-br from-[#060a13] via-[#0c1426] to-[#070b14] border border-amber-500/30 flex flex-col justify-between overflow-hidden shadow-2xl transition-all duration-200 ${
              ratio === 'story'
                ? 'aspect-[9/16] max-h-[340px] max-w-[200px] sm:max-w-[220px] p-4'
                : 'aspect-square max-h-[300px] max-w-[300px] sm:max-w-[320px] p-5 sm:p-6'
            }`}
          >
            {/* Ambient glow */}
            <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-amber-500/18 blur-2xl pointer-events-none" />
            {/* Inner hairline border */}
            <div className="absolute inset-2 border border-amber-500/15 rounded-lg pointer-events-none" />

            <div className="relative z-10 space-y-1">
              <p className="text-[8px] sm:text-[9px] tracking-[0.18em] font-semibold text-amber-400/80 uppercase">
                StoryNest · Quote
              </p>
              <div
                className={`text-amber-400/40 font-serif-heading leading-none select-none ${
                  ratio === 'story' ? 'text-4xl' : 'text-5xl'
                }`}
              >
                “
              </div>
            </div>

            <p
              className={`relative z-10 font-reading italic text-slate-100 leading-relaxed my-auto overflow-hidden ${
                ratio === 'story'
                  ? 'text-[11px] sm:text-xs line-clamp-9'
                  : 'text-xs sm:text-sm line-clamp-7'
              }`}
            >
              {trimmedQuote}
            </p>

            <div className="relative z-10 pt-2.5 border-t border-amber-500/30 space-y-1.5">
              <div className="min-w-0">
                <p
                  className={`font-serif-heading font-semibold text-amber-300 truncate ${
                    ratio === 'story' ? 'text-[11px]' : 'text-xs sm:text-sm'
                  }`}
                >
                  {storyTitle}
                </p>
                <p className="text-[10px] sm:text-[11px] text-slate-300 truncate">
                  by {author}
                  {normalizedHandle ? ` · ${normalizedHandle}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-700/40">
                <span className="font-serif-heading text-[10px] font-semibold text-slate-200">
                  StoryNest
                </span>
                <span className="text-[8px] sm:text-[9px] text-amber-400/90 truncate max-w-[65%]">
                  {displayUrl}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Share Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleShareCard}
            disabled={busyAction !== null}
            className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {busyAction === 'share' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            Share Card
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="min-h-[42px] px-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={busyAction !== null}
              className="min-h-[42px] px-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 disabled:opacity-60 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {busyAction === 'download' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Download className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span className="truncate">Download PNG</span>
            </button>
            <button
              type="button"
              onClick={handleCopyQuote}
              className="min-h-[42px] px-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 text-slate-300 shrink-0" />
              )}
              <span className="truncate">{copied ? 'Copied' : 'Copy Quote'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
