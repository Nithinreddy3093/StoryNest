import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';

interface AudioMiniPlayerProps {
  isOpen: boolean;
  isPlaying: boolean;
  currentIndex: number;
  totalParagraphs: number;
  rate: number;
  selectedVoiceURI: string;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRateChange: (rate: number) => void;
  onVoiceChange: (uri: string) => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export const AudioMiniPlayer: React.FC<AudioMiniPlayerProps> = ({
  isOpen,
  isPlaying,
  currentIndex,
  totalParagraphs,
  rate,
  selectedVoiceURI,
  onTogglePlay,
  onStop,
  onPrev,
  onNext,
  onRateChange,
  onVoiceChange,
  onClose,
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        const englishFirst = [...list].sort((a, b) => {
          const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
          const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
          return aEn - bEn || a.name.localeCompare(b.name);
        });
        setVoices(englishFirst.slice(0, 25));
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  if (!isOpen) return null;

  const progressPct = totalParagraphs > 0 ? ((currentIndex + 1) / totalParagraphs) * 100 : 0;

  return (
    <div
      className="fixed bottom-[72px] lg:bottom-5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[460px] z-40 rounded-2xl bg-[#0b111e]/95 backdrop-blur-xl border border-amber-500/25 shadow-[0_18px_50px_rgba(0,0,0,0.6)] overflow-hidden"
      role="region"
      aria-label="Read aloud player"
    >
      {/* Thin Progress Line */}
      <div className="h-[2px] w-full bg-slate-800">
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>

      {/* Expandable Speed & Voice Panel */}
      {showSettings && (
        <div className="px-4 py-3 border-b border-slate-800/80 space-y-2.5 bg-[#080d18]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">Speed</span>
            <div className="flex items-center gap-1">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onRateChange(opt)}
                  className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    rate === opt
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {opt}×
                </button>
              ))}
            </div>
          </div>

          {voices.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium shrink-0">Voice</span>
              <select
                value={selectedVoiceURI}
                onChange={(e) => onVoiceChange(e.target.value)}
                aria-label="Select narration voice"
                className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-amber-400"
              >
                <option value="">System Default</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Main Controls */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <Volume2 className={`w-4 h-4 text-amber-400 ${isPlaying ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-100 truncate">Read Aloud</p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {totalParagraphs > 0 ? `${currentIndex + 1} / ${totalParagraphs}` : 'Ready'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex <= 0}
            aria-label="Previous paragraph"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause narration' : 'Play narration'}
            className="w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center shadow-md cursor-pointer transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={currentIndex >= totalParagraphs - 1}
            aria-label="Next paragraph"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop narration"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-300 hover:bg-slate-800 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            aria-label="Narration speed and voice"
            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
              showSettings ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {rate}×
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Read Aloud player"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
