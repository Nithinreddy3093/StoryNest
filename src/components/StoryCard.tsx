import React from 'react';
import { Story } from '../types';
import { useApp } from '../context/AppContext';
import { Bookmark, Eye, Heart, FileText, Share2, Lock, Globe } from 'lucide-react';
import { motion } from 'motion/react';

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

  const handleAuthorClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const target = story.authorId ? `#user:${story.authorId}` : `#author:${encodeURIComponent(story.author)}`;
    window.location.hash = target;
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
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950">
        {/* Soft Ambient Blurred Backing */}
        <img
          src={story.coverImage}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover blur-md scale-110 opacity-30 pointer-events-none"
        />

        {/* Primary Story Cover Image */}
        <img
          src={story.coverImage}
          alt={story.title}
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.target as HTMLImageElement).src =
              'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=1000&auto=format&fit=crop';
          }}
          className="relative z-[1] w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />

        {/* Ambient Dark Gradient on Cover */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b111e] via-transparent to-black/30 pointer-events-none z-[2]" />

        {/* Floating Actions: Share & Bookmark */}
        <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
          <button
            onClick={(e) => {
              e.stopPropagation();
              openShareModal({ story });
            }}
            className="p-2 rounded-xl backdrop-blur-md bg-black/65 text-slate-200 hover:text-amber-400 hover:bg-black/85 transition-all duration-200 min-w-[38px] min-h-[38px] flex items-center justify-center active:scale-95"
            aria-label="Share story link"
            title="Share Story Link"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleBookmark(story.id);
            }}
            className={`p-2 rounded-xl backdrop-blur-md transition-all duration-200 min-w-[38px] min-h-[38px] flex items-center justify-center active:scale-95 ${
              bookmarked
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30'
                : 'bg-black/65 text-slate-200 hover:text-amber-400 hover:bg-black/85'
            }`}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>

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
      </div>

      {/* Story Metadata Details */}
      <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between gap-2.5">
        <div className="space-y-1">
          <h3 className="font-serif-heading text-sm sm:text-base font-semibold text-slate-100 group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
            {story.title}
          </h3>

          {/* Author attribution */}
          <div className="flex items-center gap-1 text-xs text-slate-400">
            <span className="shrink-0">By</span>
            <button
              type="button"
              onClick={handleAuthorClick}
              className="text-amber-400 hover:text-amber-300 hover:underline font-medium truncate text-left text-xs py-0.5"
              title={`View ${story.author}'s Profile`}
            >
              {story.author}
            </button>
          </div>

          {/* Clean unboxed genre metadata */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate pt-0.5">
            <span className="truncate">{story.genre}</span>
            {story.secondaryGenre && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{story.secondaryGenre}</span>
              </>
            )}
          </div>
        </div>

        {/* Stats and PDF indicator */}
        <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/70 tabular-nums">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1" title={`${story.views.toLocaleString()} views`}>
              <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-xs">{formatCount(story.views)}</span>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleLike(story.id);
              }}
              className={`flex items-center gap-1 transition-colors hover:text-rose-400 py-1 ${
                liked ? 'text-rose-400 font-medium' : 'text-slate-400'
              }`}
              aria-label={`Like story (${story.likes})`}
              title={`${story.likes.toLocaleString()} likes`}
            >
              <Heart className={`w-3.5 h-3.5 shrink-0 ${liked ? 'fill-rose-400' : ''}`} />
              <span className="text-xs">{formatCount(story.likes)}</span>
            </button>
          </div>

          <div className="flex items-center gap-1 text-amber-300/90" title="PDF format available">
            <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-semibold text-[11px] tracking-wide">PDF</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
