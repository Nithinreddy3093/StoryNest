import React, { useState } from 'react';
import { isSceneBreak, isClosingMarker, isProseSubheading } from '../../utils/manuscriptParser';

interface ChapterPreviewPaneProps {
  chapterNumber: number;
  chapterTitle: string;
  content: string;
  readTime?: string;
}

type PreviewTheme = 'dark' | 'sepia' | 'light';

const THEME_STYLES: Record<PreviewTheme, { container: string; heading: string; meta: string; prose: string; quote: string; divider: string }> = {
  dark: {
    container: 'bg-[#070b14] text-slate-200 border-slate-800',
    heading: 'text-slate-100',
    meta: 'text-amber-400/80',
    prose: 'text-slate-200/95',
    quote: 'border-amber-500/60 bg-amber-500/5 text-amber-100/90',
    divider: 'text-amber-400/60',
  },
  sepia: {
    container: 'bg-[#f4ecd8] text-[#3a2f22] border-[#d9cbb0]',
    heading: 'text-[#2b2116]',
    meta: 'text-[#9a5b13]',
    prose: 'text-[#3a2f22]',
    quote: 'border-[#b8732a]/60 bg-[#eadec2]/70 text-[#4a3925]',
    divider: 'text-[#9a5b13]/60',
  },
  light: {
    container: 'bg-[#fbfbfa] text-[#1f2430] border-slate-200',
    heading: 'text-[#111827]',
    meta: 'text-amber-700',
    prose: 'text-[#252a36]',
    quote: 'border-amber-500/70 bg-amber-50 text-slate-700',
    divider: 'text-amber-600/60',
  },
};

function renderFormattedInline(text: string): React.ReactNode {
  // Lightweight safe renderer for **bold** and *italic* without raw HTML injection
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return (
        <em key={i} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export const ChapterPreviewPane: React.FC<ChapterPreviewPaneProps> = ({
  chapterNumber,
  chapterTitle,
  content,
  readTime,
}) => {
  const [theme, setTheme] = useState<PreviewTheme>('dark');
  const styles = THEME_STYLES[theme];

  const blocks = (content || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className={`rounded-xl border transition-colors overflow-hidden ${styles.container}`}>
      {/* Preview Theme Switcher */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-current/10">
        <span className={`text-[11px] font-semibold uppercase tracking-wider ${styles.meta}`}>
          Reader Preview
        </span>
        <div className="flex items-center gap-1 rounded-lg bg-black/10 p-0.5 border border-current/10">
          {(['dark', 'sepia', 'light'] as PreviewTheme[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-all ${
                theme === t
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Rendered Chapter Body */}
      <div className="px-5 sm:px-8 py-7 max-w-prose mx-auto min-h-[340px]">
        <div className="text-center mb-7">
          <p className={`text-[11px] uppercase tracking-[0.2em] font-semibold mb-2 ${styles.meta}`}>
            Chapter {chapterNumber} {readTime ? `· ${readTime}` : ''}
          </p>
          <h3 className={`font-serif-heading text-2xl sm:text-3xl font-bold leading-tight ${styles.heading}`}>
            {chapterTitle || `Chapter ${chapterNumber}`}
          </h3>
          <div className={`mt-3 text-xs tracking-[0.4em] ${styles.divider}`}>• • •</div>
        </div>

        {blocks.length === 0 ? (
          <p className="text-center text-sm opacity-60 italic py-10">
            Start writing or import a manuscript to preview how readers will see this chapter.
          </p>
        ) : (
          <div className={`font-reading text-[17px] sm:text-[18px] leading-[1.85] space-y-5 ${styles.prose}`}>
            {blocks.map((block, idx) => {
              if (isSceneBreak(block)) {
                return (
                  <div
                    key={idx}
                    className={`text-center py-3 text-sm tracking-[0.55em] select-none ${styles.divider}`}
                  >
                    • • •
                  </div>
                );
              }
              if (isClosingMarker(block)) {
                return (
                  <div
                    key={idx}
                    className={`text-center py-5 text-xs uppercase tracking-[0.3em] font-semibold opacity-80 ${styles.meta}`}
                  >
                    — {block.replace(/^[—–\-~*\s]+|[—–\-~*\s]+$/g, '')} —
                  </div>
                );
              }
              if (block.startsWith('> ')) {
                return (
                  <blockquote
                    key={idx}
                    className={`border-l-2 pl-4 pr-3 py-2 rounded-r-lg italic ${styles.quote}`}
                  >
                    {renderFormattedInline(block.replace(/^>\s?/, ''))}
                  </blockquote>
                );
              }
              if (block.startsWith('## ') || block.startsWith('# ')) {
                return (
                  <h4
                    key={idx}
                    className={`font-serif-heading text-xl font-bold pt-2 ${styles.heading}`}
                  >
                    {block.replace(/^#{1,2}\s+/, '')}
                  </h4>
                );
              }
              if (isProseSubheading(block)) {
                return (
                  <h4
                    key={idx}
                    className={`font-serif-heading text-lg font-semibold text-center pt-3 ${styles.heading}`}
                  >
                    {block}
                  </h4>
                );
              }
              if (block.split('\n').every((l) => /^([•●◦▪*-])\s+/.test(l.trim()))) {
                return (
                  <ul key={idx} className="list-disc pl-6 space-y-1.5">
                    {block.split('\n').map((line, li) => (
                      <li key={li}>{renderFormattedInline(line.replace(/^([•●◦▪*-])\s+/, ''))}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={idx} className="break-words">
                  {renderFormattedInline(block)}
                </p>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
