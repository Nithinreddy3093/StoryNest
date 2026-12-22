import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { BookOpen, Bookmark, CheckCircle2, Clock, ArrowRight, RotateCcw, WifiOff } from 'lucide-react';
import { formatReadTime, getStoryRemainingMinutes, getStoryReadMinutes, getOfflineStoryIds } from '../utils/readingStats';
import { ReadingProgressItem } from '../types';

interface MyLibraryPageProps {
  navigate: (route: string) => void;
}

type LibraryTab = 'reading' | 'bookmarks' | 'completed';

export const MyLibraryPage: React.FC<MyLibraryPageProps> = ({ navigate }) => {
  const { stories, currentUser, readingProgress, resetReadingProgress, removeBookmark, setShowAuthModal, setAuthModalMode } = useApp();
  const [activeTab, setActiveTab] = useState<LibraryTab>('reading');
  const offlineIds = useMemo(() => new Set(getOfflineStoryIds()), [activeTab, stories.length]);

  const storyMap = useMemo(() => {
    const map = new Map(stories.map((s) => [s.id, s]));
    return map;
  }, [stories]);

  const currentlyReading = useMemo(() => {
    return (Object.values(readingProgress) as ReadingProgressItem[])
      .filter((p) => {
        const pct = p.progressPercentage ?? p.progressPercent ?? 0;
        return !p.completed && pct > 0 && pct < 95 && storyMap.has(p.storyId);
      })
      .sort((a, b) => (b.updatedAt || b.lastReadAt || '').localeCompare(a.updatedAt || a.lastReadAt || ''))
      .map((p) => ({ progress: p, story: storyMap.get(p.storyId)! }));
  }, [readingProgress, storyMap]);

  const completed = useMemo(() => {
    return (Object.values(readingProgress) as ReadingProgressItem[])
      .filter((p) => {
        const pct = p.progressPercentage ?? p.progressPercent ?? 0;
        return (p.completed || pct >= 95) && storyMap.has(p.storyId);
      })
      .sort((a, b) => (b.updatedAt || b.lastReadAt || '').localeCompare(a.updatedAt || a.lastReadAt || ''))
      .map((p) => ({ progress: p, story: storyMap.get(p.storyId)! }));
  }, [readingProgress, storyMap]);

  const bookmarkedStories = useMemo(() => {
    const ids = currentUser?.bookmarkedStoryIds || currentUser?.bookmarks || [];
    return ids.map((id) => storyMap.get(id)).filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [currentUser, storyMap]);

  const tabs: { id: LibraryTab; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'reading', label: 'Currently Reading', count: currentlyReading.length, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'bookmarks', label: 'Saved Bookmarks', count: bookmarkedStories.length, icon: <Bookmark className="w-4 h-4" /> },
    { id: 'completed', label: 'Completed', count: completed.length, icon: <CheckCircle2 className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 min-h-[70vh]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-heading text-3xl sm:text-4xl font-semibold text-white tracking-tight">
            My Library
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            {currentUser
              ? 'Your reading progress, bookmarks, and finished stories synced across devices.'
              : 'Your reading progress is saved on this device. Sign in anytime to sync across devices.'}
          </p>
        </div>
        {!currentUser && (
          <button
            type="button"
            onClick={() => {
              setAuthModalMode('login');
              setShowAuthModal(true);
            }}
            className="self-start sm:self-auto min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            Sign in to sync
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none border-b border-slate-800 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-medium flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            {tab.icon}
            {tab.label}
            <span className="text-xs opacity-75 tabular-nums">({tab.count})</span>
          </button>
        ))}
      </div>

      {/* Currently Reading */}
      {activeTab === 'reading' && (
        currentlyReading.length === 0 ? (
          <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-4">
            <BookOpen className="w-8 h-8 text-amber-400/70 mx-auto" />
            <h2 className="font-serif-heading text-xl text-white">No stories in progress yet</h2>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              Start any story and StoryNest will automatically remember your exact chapter and scroll position.
            </p>
            <button
              type="button"
              onClick={() => navigate('stories')}
              className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              Browse Stories
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {currentlyReading.map(({ story, progress }) => {
              const pct = progress.progressPercentage ?? progress.progressPercent ?? 0;
              const ch = progress.currentChapter ?? progress.chapterNumber ?? 1;
              const left = getStoryRemainingMinutes(story, pct);
              return (
                <div
                  key={story.id}
                  className="flex gap-4 p-4 rounded-2xl bg-[#0c1322]/80 border border-slate-800 hover:border-amber-500/35 transition-colors"
                >
                  <img
                    src={story.coverImage}
                    alt={story.title}
                    onClick={() => navigate(`read:${story.id}`)}
                    className="w-20 h-28 object-cover rounded-xl shrink-0 cursor-pointer bg-slate-900"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          onClick={() => navigate(`read:${story.id}`)}
                          className="font-serif-heading text-base font-semibold text-white hover:text-amber-300 transition-colors line-clamp-1 cursor-pointer"
                        >
                          {story.title}
                        </h3>
                        {offlineIds.has(story.id) && (
                          <WifiOff className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-1" aria-label="Saved offline" />
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">by {story.author}</p>
                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-2">
                        <span>Chapter {ch}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {left > 0 ? `${formatReadTime(left)} left` : 'Almost done'}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2 mt-3">
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`read:${story.id}`)}
                          className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          Resume Reading
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => resetReadingProgress(story.id)}
                          aria-label={`Reset progress for ${story.title}`}
                          className="text-xs text-slate-500 hover:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Start over
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Bookmarks */}
      {activeTab === 'bookmarks' && (
        bookmarkedStories.length === 0 ? (
          <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-4">
            <Bookmark className="w-8 h-8 text-amber-400/70 mx-auto" />
            <h2 className="font-serif-heading text-xl text-white">No saved bookmarks</h2>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              {currentUser
                ? 'Tap the bookmark icon on any story to save it for later reading.'
                : 'Sign in to bookmark stories and keep them synced across your devices.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bookmarkedStories.map((story) => (
              <div
                key={story.id}
                className="flex gap-4 p-4 rounded-2xl bg-[#0c1322]/80 border border-slate-800 hover:border-amber-500/35 transition-colors"
              >
                <img
                  src={story.coverImage}
                  alt={story.title}
                  onClick={() => navigate(`read:${story.id}`)}
                  className="w-20 h-28 object-cover rounded-xl shrink-0 cursor-pointer bg-slate-900"
                />
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <h3
                      onClick={() => navigate(`read:${story.id}`)}
                      className="font-serif-heading text-base font-semibold text-white hover:text-amber-300 line-clamp-1 cursor-pointer"
                    >
                      {story.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">by {story.author}</p>
                    <p className="text-xs text-slate-500 mt-2">
                      {story.genre} · {formatReadTime(getStoryReadMinutes(story))} read
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`read:${story.id}`)}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Open Story
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBookmark(story.id)}
                      className="text-xs text-slate-500 hover:text-rose-300 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Completed */}
      {activeTab === 'completed' && (
        completed.length === 0 ? (
          <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-4">
            <CheckCircle2 className="w-8 h-8 text-emerald-400/70 mx-auto" />
            <h2 className="font-serif-heading text-xl text-white">No finished stories yet</h2>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              Stories you finish will collect here so you can revisit favorites anytime.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {completed.map(({ story }) => (
              <div
                key={story.id}
                className="flex gap-4 p-4 rounded-2xl bg-[#0c1322]/80 border border-slate-800 hover:border-emerald-500/35 transition-colors"
              >
                <img
                  src={story.coverImage}
                  alt={story.title}
                  onClick={() => navigate(`read:${story.id}`)}
                  className="w-20 h-28 object-cover rounded-xl shrink-0 cursor-pointer bg-slate-900"
                />
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-medium mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </div>
                    <h3
                      onClick={() => navigate(`read:${story.id}`)}
                      className="font-serif-heading text-base font-semibold text-white hover:text-amber-300 line-clamp-1 cursor-pointer"
                    >
                      {story.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">by {story.author}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`read:${story.id}`)}
                    className="self-start text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer mt-3"
                  >
                    Read again
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
