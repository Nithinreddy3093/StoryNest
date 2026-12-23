import React from 'react';
import { BookOpen, Home, Compass } from 'lucide-react';
import { handleSpaLinkClick } from '../utils/routing';

interface NotFoundPageProps {
  navigate: (route: string) => void;
  path?: string;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ navigate, path }) => {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-8 sm:p-10 text-center space-y-6 shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
          <BookOpen className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-400">
            Error 404
          </p>
          <h1 className="font-serif-heading text-3xl font-bold text-slate-100">
            Page not found
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            The chapter you&apos;re looking for doesn&apos;t exist or may have moved.
            {path ? (
              <span className="block mt-1 font-mono text-xs text-slate-500 truncate">
                {path}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <a
            href="/"
            onClick={(e) => handleSpaLinkClick(e, '/', navigate)}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/20"
          >
            <Home className="w-4 h-4" />
            <span>Back Home</span>
          </a>
          <a
            href="/stories"
            onClick={(e) => handleSpaLinkClick(e, '/stories', navigate)}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 flex items-center justify-center gap-2 transition-colors"
          >
            <Compass className="w-4 h-4 text-amber-400" />
            <span>Browse Stories</span>
          </a>
        </div>
      </div>
    </div>
  );
};
