import React from 'react';
import { Series } from '../types';
import { useApp } from '../context/AppContext';
import { Layers, BookOpen, User, Clock, ArrowRight } from 'lucide-react';
import { handleSpaLinkClick } from '../utils/routing';

interface SeriesCardProps {
  series: Series;
  navigate: (route: string) => void;
  showAuthor?: boolean;
}

export const SeriesCard: React.FC<SeriesCardProps> = ({
  series,
  navigate,
  showAuthor = true,
}) => {
  const { getStoriesForSeries } = useApp();
  const seriesStories = getStoriesForSeries(series.id);
  const actualCount = seriesStories.length || series.storyCount || 0;

  const statusColors: Record<string, { bg: string; text: string; border: string }> = {
    ongoing: {
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-400',
      border: 'border-emerald-500/30',
    },
    completed: {
      bg: 'bg-amber-500/10',
      text: 'text-amber-400',
      border: 'border-amber-500/30',
    },
    hiatus: {
      bg: 'bg-rose-500/10',
      text: 'text-rose-400',
      border: 'border-rose-500/30',
    },
  };

  const statusStyle = statusColors[series.status] || statusColors.ongoing;

  const href = `/series/${encodeURIComponent(series.id)}`;

  return (
    <a
      href={href}
      onClick={(e) => handleSpaLinkClick(e, href, navigate)}
      className="group relative flex flex-col bg-[#181920] border border-white/[0.08] hover:border-[#DFB07A]/40 rounded-2xl overflow-hidden transition-colors duration-200 cursor-pointer text-left"
    >
      {/* Cover and Stack Effect */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-800/70">
        <img
          src={
            series.coverUrl ||
            'https://images.unsplash.com/photo-1518199266791-5375a83190b7?q=80&w=1000&auto=format&fit=crop'
          }
          alt={series.title}
          width={640}
          height={400}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#181920] via-transparent to-black/30" />

        {/* Series Badge & Status */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
          <span className="px-2.5 py-1 rounded-lg bg-[#DFB07A] text-[#101116] text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Layers className="w-3 h-3" />
            Series
          </span>
          <span
            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase tracking-wider border backdrop-blur-md ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
          >
            {series.status}
          </span>
        </div>

        {/* Count Pill */}
        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {actualCount} {actualCount === 1 ? 'Part' : 'Parts'}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <h3 className="text-base font-bold font-serif-heading text-[#F4F0E8] group-hover:text-[#DFB07A] transition-colors line-clamp-1">
            {series.title}
          </h3>

          {showAuthor && series.authorName && (
            <p className="text-xs text-[#A39E96] flex items-center gap-1.5 mt-1 font-medium">
              <User className="w-3.5 h-3.5 text-[#DFB07A]/80" />
              <span>{series.authorName}</span>
            </p>
          )}

          {series.description && (
            <p className="text-xs text-[#A39E96] mt-2 line-clamp-2 leading-relaxed">
              {series.description}
            </p>
          )}
        </div>

        {/* Footer info & CTA */}
        <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#A39E96]">
          <span className="text-[11px] text-[#A39E96]">
            Updated {new Date(series.updatedAt || series.createdAt).toLocaleDateString()}
          </span>
          <span className="font-semibold text-[#DFB07A] group-hover:translate-x-1 transition-transform flex items-center gap-1 text-xs">
            Explore Saga <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </a>
  );
};
