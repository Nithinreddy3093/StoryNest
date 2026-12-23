import React from 'react';
import { Story } from '../types';
import { useApp } from '../context/AppContext';
import { Bookmark, Eye, Heart, FileText, Share2, Lock, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { formatReadTime, getStoryReadMinutes, getStoryFormatLabel } from '../utils/readingStats';

interface StoryCardProps {
  story: Story;
  onSelectStory: (storyId: string) => void;
  layout?: 'grid' | 'compact';
}

export const StoryCard: React.FC<StoryCardProps> = ({ story, onSelectStory }) => {
  const { isBookmarked, toggleBookmark, isLiked, toggleLike, openShareModal } = useApp();

  const bookmarked = isBookmarked(story.id);
  const liked = isLiked(story.id);

  const formatCount = (num: number): string => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    }
    return num.toString();
  };

  const storyHref = `/read/${encodeURIComponent(story.id)}`;
  const authorHref = `/author/${encodeURIComponent(story.authorId || story.author)}`;

  const handleCardLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    onSelectStory(story.id);
  };

  const handleAuthorClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    window.history.pushState(null, '', authorHref);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className="group relative flex flex-col bg-[#0b111e]/90 border border-slate-800/80 hover:border-amber-500/40 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl hover:shadow-amber-500/5 transition-all duration-300 cursor-pointer"
      onClick={() => onSelectStory(story.id)}
    >
      {/* Cover Image Container with Authentic 3:4 Book Ratio */}
      <a
        href={storyHref}
        onClick={handleCardLinkClick}
        className="relative aspect-[3/4] w-full overflow-hidden bg-gradient-to-br from-slate-900 to-slate-950 block"
      >
        {/* Primary Story Cover Image */}
        <img
          src={story.coverImage}
          alt={story.title}
          width={360}
          height={480}
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.target as HTMLImageElement).src =
              'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=1000&auto=format&fit=crop';
          }}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Subtle Bottom Edge Blend into Card Body */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b111e] via-[#0b111e]/30 to-transparent pointer-events-none" />

        {/* Status Badge if not published or visibility tag */}
        <div className="absolute top-2 left-2 flex items-center gap-1.5 z-10">
          {story.status !== 'published' ? (
            <div className="px-2 py-1 rounded-md text-[11px] font-semibold backdrop-blur-md bg-amber-500/95 text-slate-950">
              {story.status === 'pending' ? 'Under Review' : story.status}
            </div>
          ) : story.visibility === 'private' ? (
            <div className="px-2 py-0.5 rounded-md text-[11px] font-semibold backdrop-blur-md bg-slate-900/90 text-slate-200 border border-slate-700 flex items-center gap-1">
              <Lock className="w-3 h-3 text-amber-400" />
              <span>Private</span>
            </div>
          ) : null}
        </div>
      </a>

      {/* Story Metadata Details */}
      <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2.5">
        <div className="space-y-1">
          <h3 className="font-serif-heading text-sm sm:text-base font-semibold text-slate-100 group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
            <a href={storyHref} onClick={handleCardLinkClick}>
              {story.title}
            </a>
          </h3>

          {/* Author attribution */}
          <div className="flex items-center gap-1 text-xs text-slate-400">
            <span className="shrink-0">By</span>
            <a
              href={authorHref}
              onClick={handleAuthorClick}
              className="text-amber-400 hover:text-amber-300 hover:underline font-medium truncate text-left text-xs py-0.5"
              title={`View ${story.author}'s Profile`}
            >
              {story.author}
            </a>
          </div>

          {/* Clean unboxed genre & read-time metadata */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate pt-0.5">
            <span className="truncate">{story.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
              <Clock className="w-3 h-3 text-slate-500" />
              {formatReadTime(getStoryReadMinutes(story))}
            </span>
          </div>
        </div>

        {/* Stats, Actions & PDF Indicator */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/70 tabular-nums">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1" title={`${story.views.toLocaleString()} views`}>
              <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-xs">{formatCount(story.views)}</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleLike(story.id);
              }}
              className={`flex items-center gap-1 transition-colors hover:text-rose-400 py-1 cursor-pointer ${
                liked ? 'text-rose-400 font-medium' : 'text-slate-400'
              }`}
              aria-label={`Like story (${story.likes})`}
              title={`${story.likes.toLocaleString()} likes`}
            >
              <Heart className={`w-3.5 h-3.5 shrink-0 ${liked ? 'fill-rose-400' : ''}`} />
              <span className="text-xs">{formatCount(story.likes)}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <div className="hidden sm:flex items-center gap-1 text-amber-300/90 mr-1" title="Story format">
              <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-semibold text-[10px] tracking-wide whitespace-nowrap">
                {getStoryFormatLabel(story)}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openShareModal({ story });
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800/80 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center cursor-pointer"
              aria-label="Share story link"
              title="Share Story Link"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleBookmark(story.id);
              }}
              className={`p-1.5 rounded-lg transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center cursor-pointer ${
                bookmarked
                  ? 'text-amber-400 bg-amber-500/15 hover:bg-amber-500/25'
                  : 'text-slate-400 hover:text-amber-400 hover:bg-slate-800/80'
              }`}
              aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
              title={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
