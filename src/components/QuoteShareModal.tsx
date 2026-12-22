import React, { useRef, useState } from 'react';
import { X, Download, Share2, Copy, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface QuoteShareModalProps {
  isOpen: boolean;
  quote: string;
  storyTitle: string;
  author: string;
  storyUrl: string;
  onClose: () => void;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const QuoteShareModal: React.FC<QuoteShareModalProps> = ({
  isOpen,
  quote,
  storyTitle,
  author,
  storyUrl,
  onClose,
}) => {
  const { addToast } = useApp();
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  if (!isOpen) return null;

  const trimmedQuote = quote.trim().slice(0, 320);

  const renderCanvas = (): HTMLCanvasElement | null => {
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 1080, 1080);
    bg.addColorStop(0, '#070b14');
    bg.addColorStop(0.55, '#0d1526');
    bg.addColorStop(1, '#090e1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle warm amber corner glow
    const glow = ctx.createRadialGradient(200, 180, 20, 200, 180, 520);
    glow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1080, 1080);

    // Outer editorial border
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, 968, 968);

    // Quote mark
    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.font = 'bold 140px Georgia, serif';
    ctx.fillText('“', 108, 250);

    // Quote text
    ctx.fillStyle = '#f8fafc';
    const fontSize = trimmedQuote.length > 200 ? 40 : trimmedQuote.length > 110 ? 46 : 54;
    ctx.font = `italic ${fontSize}px Georgia, serif`;
    const lines = wrapText(ctx, trimmedQuote, 830);
    const lineHeight = fontSize * 1.48;
    const totalHeight = lines.length * lineHeight;
    let y = Math.max(330, (1080 - totalHeight) / 2 - 20);
    for (const line of lines.slice(0, 9)) {
      ctx.fillText(line, 125, y);
      y += lineHeight;
    }

    // Divider line
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(125, 815);
    ctx.lineTo(245, 815);
    ctx.stroke();

    // Story title & author
    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 32px sans-serif';
    ctx.fillText(storyTitle.slice(0, 44), 125, 875);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 26px sans-serif';
    ctx.fillText(`by ${author}`, 125, 918);

    // Brand footer
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText('StoryNest', 955, 915);
    ctx.fillStyle = '#64748b';
    ctx.font = '400 18px sans-serif';
    ctx.fillText('Stories that stay with you', 955, 945);
    ctx.textAlign = 'left';

    return canvas;
  };

  const handleDownloadPng = () => {
    setGenerating(true);
    try {
      const canvas = renderCanvas();
      if (!canvas) return;
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `storynest-quote-${storyTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}.png`;
      a.click();
      addToast('Quote card downloaded as PNG.', 'success');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyQuote = async () => {
    try {
      await navigator.clipboard.writeText(`"${trimmedQuote}" — ${storyTitle}, by ${author}\n${storyUrl}`);
      setCopied(true);
      addToast('Quote copied to clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast('Could not copy quote.', 'error');
    }
  };

  const handleNativeShare = async () => {
    const shareText = `"${trimmedQuote}"\n— ${storyTitle}, by ${author}\n${storyUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: storyTitle, text: shareText });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-[#04070d]/85 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Share quote card"
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-[#0b111e] border border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-heading text-lg font-semibold text-white">Share Quote Card</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quote share dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Visual Card Preview */}
        <div className="relative aspect-square max-h-[340px] mx-auto rounded-xl bg-gradient-to-br from-[#070b14] via-[#0e1628] to-[#080d18] border border-amber-500/25 p-6 sm:p-8 flex flex-col justify-between overflow-hidden shadow-inner">
          <div className="absolute -top-12 -left-12 w-40 h-40 rounded-full bg-amber-500/15 blur-2xl pointer-events-none" />
          <div className="relative z-10 text-amber-400/40 font-serif-heading text-6xl leading-none select-none">
            “
          </div>
          <p className="relative z-10 font-reading italic text-slate-100 text-sm sm:text-base leading-relaxed line-clamp-7 my-auto">
            {trimmedQuote}
          </p>
          <div className="relative z-10 pt-4 border-t border-amber-500/25 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-300 truncate">{storyTitle}</p>
              <p className="text-xs text-slate-400 truncate">by {author}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-serif-heading text-xs font-semibold text-slate-200">StoryNest</p>
            </div>
          </div>
        </div>

        <canvas ref={canvasRef} className="hidden" />

        {/* Actions */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleCopyQuote}
            className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={generating}
            className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Save PNG
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
        </div>
      </div>
    </div>
  );
};
