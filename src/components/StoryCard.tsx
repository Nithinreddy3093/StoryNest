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
      className="group relative flex flex-col bg-[#181920] border border-white/[0.08] hover:border-[#DFB07A]/40 rounded-2xl overflow-hidden transition-colors duration-200 cursor-pointer"
      onClick={() => onSelectStory(story.id)}
    >
      {/* Cover Image Container with Authentic 3:4 Book Ratio */}
      <a
        href={storyHref}
        onClick={handleCardLinkClick}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#101116] block"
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
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#181920] via-[#181920]/30 to-transparent pointer-events-none" />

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
          <h3 className="font-serif-heading text-sm sm:text-base font-semibold text-[#F4F0E8] group-hover:text-[#DFB07A] transition-colors line-clamp-2 leading-snug">
            <a href={storyHref} onClick={handleCardLinkClick}>
              {story.title}
            </a>
          </h3>

          {/* Author attribution */}
          <div className="flex items-center gap-1 text-xs text-[#A39E96]">
            <span className="shrink-0">By</span>
            <a
              href={authorHref}
              onClick={handleAuthorClick}
              className="text-[#DFB07A] hover:text-[#e8bf90] hover:underline font-medium truncate text-left text-xs py-0.5"
              title={`View ${story.author}'s Profile`}
            >
              {story.author}
            </a>
          </div>

          {/* Clean unboxed genre & read-time metadata */}
          <div className="flex items-center gap-1.5 text-xs text-[#A39E96] truncate pt-0.5 min-w-0">
            <span className="truncate">{story.genre}</span>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
              <Clock className="w-3 h-3 text-[#A39E96]/70 shrink-0" />
              {formatReadTime(getStoryReadMinutes(story))}
            </span>
          </div>

          {/* Chapter / format label kept on its own clean row so action buttons never clip */}
          <div className="flex items-center gap-1 text-[11px] text-[#DFB07A]/90 min-w-0" title="Story format">
            <FileText className="w-3 h-3 text-[#DFB07A] shrink-0" />
            <span className="font-semibold tracking-wide truncate">
              {getStoryFormatLabel(story)}
            </span>
          </div>
        </div>

        {/* Stats & Actions */}
        <div className="flex items-center justify-between gap-2 min-w-0 text-xs text-[#A39E96] pt-2 border-t border-white/[0.08] tabular-nums">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1 shrink-0" title={`${story.views.toLocaleString()} views`}>
              <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-xs">{formatCount(story.views)}</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleLike(story.id);
              }}
              className={`flex items-center gap-1 shrink-0 transition-colors hover:text-rose-400 py-1 cursor-pointer ${
                liked ? 'text-rose-400 font-medium' : 'text-slate-400'
              }`}
              aria-label={`Like story (${story.likes})`}
              title={`${story.likes.toLocaleString()} likes`}
            >
              <Heart className={`w-3.5 h-3.5 shrink-0 ${liked ? 'fill-rose-400' : ''}`} />
              <span className="text-xs">{formatCount(story.likes)}</span>
            </button>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openShareModal({ story });
              }}
              className="p-1.5 rounded-lg text-[#A39E96] hover:text-[#DFB07A] hover:bg-white/[0.06] transition-colors w-8 h-8 shrink-0 flex items-center justify-center cursor-pointer"
              aria-label="Share story link"
              title="Share Story Link"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleBookmark(story.id);
              }}
              className={`p-1.5 rounded-lg transition-colors w-8 h-8 shrink-0 flex items-center justify-center cursor-pointer ${
                bookmarked
                  ? 'text-[#DFB07A] bg-[#DFB07A]/15 hover:bg-[#DFB07A]/25'
                  : 'text-[#A39E96] hover:text-[#DFB07A] hover:bg-white/[0.06]'
              }`}
              aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
              title={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
            >
              <Bookmark className={`w-3.5 h-3.5 shrink-0 ${bookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
