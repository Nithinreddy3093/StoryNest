import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { StoryCard } from '../components/StoryCard';
import { HeroAtmosphere } from '../components/HeroAtmosphere';
import { GENRE_DATA } from '../data/genres';
import {
  Sparkles,
  ArrowRight,
  Play,
  Star,
  BookOpen,
  Heart,
  Theater,
  Smile,
  HeartCrack,
  FileText,
  CassetteTape,
  Users,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatReadTime, getStoryRemainingMinutes } from '../utils/readingStats';
import { ReadingProgressItem } from '../types';

interface HomeProps {
  navigate: (route: string) => void;
  onOpenHowItWorks: () => void;
}

// Add additional hero artwork paths here (e.g., '/hero-2.jpg') to enable 12s/2s cross-fading.
const HERO_ARTWORK_SLIDES: string[] = ['/assets/aistudio/image_8f5aa173.png'];

export const Home: React.FC<HomeProps> = ({ navigate, onOpenHowItWorks }) => {
  const { stories, storiesLoading, currentUser, isFollowingUser, readingProgress } = useApp();
  const [heroSlides, setHeroSlides] = useState<string[]>(HERO_ARTWORK_SLIDES);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setActiveSlideIndex((prev) => (prev + 1) % heroSlides.length);
      }
    }, 12000);

    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const handleSlideError = (failedSrc: string) => {
    setHeroSlides((prev) => {
      const next = prev.filter((src) => src !== failedSrc);
      if (next.length > 0 && activeSlideIndex >= next.length) {
        setActiveSlideIndex(0);
      }
      return next;
    });
  };

  const continueReadingItems = (Object.values(readingProgress) as ReadingProgressItem[])
    .filter((p) => {
      const pct = p.progressPercentage ?? p.progressPercent ?? 0;
      return !p.completed && pct > 0 && pct < 95 && stories.some((s) => s.id === p.storyId);
    })
    .sort((a, b) => (b.updatedAt || b.lastReadAt || '').localeCompare(a.updatedAt || a.lastReadAt || ''))
    .slice(0, 3)
    .map((p) => ({
      progress: p,
      story: stories.find((s) => s.id === p.storyId)!,
    }));

  const publishedStories = stories.filter((s) => {
    if (s.status !== 'published') return false;
    const vis = s.visibility || 'public';
    if (vis === 'unlisted') {
      return currentUser && (currentUser.id === s.authorId || currentUser.name === s.author);
    }
    if (vis === 'private') {
      const isAuthor = currentUser && (currentUser.id === s.authorId || currentUser.name === s.author);
      const isFollower = s.authorId ? isFollowingUser(s.authorId) : false;
      return isAuthor || isFollower;
    }
    return true;
  });

  const flaggedFeatured = publishedStories.filter((s) => s.featured);
  const featuredStories = (flaggedFeatured.length > 0 ? flaggedFeatured : publishedStories).slice(0, 6);
  const showExplorePromoTile = featuredStories.length === 5;

  const getGenreIcon = (name: string) => {
    switch (name) {
      case 'Romance':
        return <Heart className="w-4 h-4 text-[#DFB07A]" />;
      case 'Drama':
        return <Theater className="w-4 h-4 text-[#DFB07A]" />;
      case 'Emotional':
        return <Smile className="w-4 h-4 text-[#DFB07A]" />;
      case 'Tragedy':
        return <HeartCrack className="w-4 h-4 text-[#DFB07A]" />;
      case 'Short Story':
        return <FileText className="w-4 h-4 text-[#DFB07A]" />;
      case "90's Vibes":
        return <CassetteTape className="w-4 h-4 text-[#DFB07A]" />;
      case 'Friendship':
        return <Users className="w-4 h-4 text-[#DFB07A]" />;
      default:
        return <MoreHorizontal className="w-4 h-4 text-[#DFB07A]" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#101116] text-[#F4F0E8] flex flex-col">
      {/* Hero Section */}
      <section className="relative min-h-[540px] md:min-h-[620px] flex items-center justify-start overflow-hidden bg-[#101116]">
        {/* Hand-painted Hero Artwork Layer with Slow Ken Burns & Optional 12s/2s Cross-Fade */}
        <div className="absolute inset-0 z-0 overflow-hidden bg-[#101116]" aria-hidden="true">
          {heroSlides.map((src, idx) => (
            <img
              key={src}
              src={src}
              alt=""
              loading="eager"
              decoding="async"
              onError={() => handleSlideError(src)}
              className={`absolute inset-0 w-full h-full object-cover object-[70%_center] md:object-right hero-ken-burns transition-opacity duration-[2000ms] ease-in-out ${
                idx === activeSlideIndex ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
        </div>

        {/* Mobile Dark Scrim for Razor-Sharp Copy */}
        <div
          className="absolute inset-0 z-[1] md:hidden bg-[#101116]/60 pointer-events-none"
          aria-hidden="true"
        />

        {/* Left Edge Scrim for Crisp Headline Contrast */}
        <div
          className="absolute inset-0 z-[1] pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, #101116 0%, rgba(16,17,22,0.88) 32%, rgba(16,17,22,0.28) 58%, transparent 100%)',
          }}
          aria-hidden="true"
        />

        {/* Lightweight Canvas Atmosphere Overlay (Petals, Fireflies, Rare Shooting Star) */}
        <HeroAtmosphere />

        {/* Seamless Bottom Fade straight into #101116 page background */}
        <div
          className="absolute inset-0 z-[3] pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, #101116 0%, rgba(16,17,22,0.68) 24%, transparent 58%)',
          }}
          aria-hidden="true"
        />

        {/* Hero Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 w-full">
          <div className="max-w-2xl">
            {/* Main Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
              className="font-serif-heading text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#F4F0E8] leading-[1.15] text-balance"
            >
              Stories that <br />
              touch <span className="text-[#DFB07A] font-normal italic">hearts</span>
            </motion.h1>

            {/* Supporting Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="text-base sm:text-lg text-[#C9C3B9] mt-4 leading-relaxed font-sans-ui max-w-lg"
            >
              Read beautiful stories, short or long. <br />
              Love, loss, hope and more...
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16 }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 mt-7 sm:mt-8 max-w-md sm:max-w-none"
            >
              <button
                onClick={() => navigate('stories')}
                className="min-h-[48px] px-6 py-3.5 sm:py-3 rounded-xl bg-[#DFB07A] hover:bg-[#e8bf90] text-[#101116] font-semibold text-sm transition-colors duration-200 active:scale-[0.98] text-center cursor-pointer"
              >
                Explore Stories
              </button>

              <button
                onClick={onOpenHowItWorks}
                className="min-h-[48px] flex items-center justify-center gap-2 px-5 py-3.5 sm:py-3 rounded-xl bg-[#181920]/75 hover:bg-[#22242e] text-[#F4F0E8] border border-white/[0.12] font-medium text-sm transition-colors duration-200 backdrop-blur-md cursor-pointer"
              >
                <div className="w-5 h-5 rounded-full bg-[#DFB07A]/15 text-[#DFB07A] flex items-center justify-center">
                  <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                </div>
                <span>How it works</span>
              </button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Continue Reading Shelf (shown only when user has stories in progress) */}
      {continueReadingItems.length > 0 && (
        <section className="relative z-10 -mt-2 pt-6 pb-4 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full bg-[#101116]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#DFB07A]" />
              <h2 className="font-serif-heading text-lg sm:text-xl font-bold text-[#F4F0E8]">
                Continue Reading
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="flex items-center gap-1 text-xs font-semibold text-[#DFB07A] hover:text-[#e8bf90] py-1 px-2 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <span>My Library</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {continueReadingItems.map(({ story, progress }) => {
              const pct = progress.progressPercentage ?? progress.progressPercent ?? 0;
              const ch = progress.currentChapter ?? progress.chapterNumber ?? 1;
              const left = getStoryRemainingMinutes(story, pct);
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => navigate(`read:${story.id}`)}
                  className="text-left flex items-center gap-3.5 p-3 rounded-2xl bg-[#181920] border border-white/[0.08] hover:border-[#DFB07A]/40 transition-colors cursor-pointer"
                >
                  <img
                    src={story.coverImage}
                    alt={story.title}
                    className="w-14 h-20 object-cover rounded-xl shrink-0 bg-[#101116]"
                    loading="lazy"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <h3 className="font-serif-heading text-sm font-semibold text-[#F4F0E8] truncate">
                      {story.title}
                    </h3>
                    <p className="text-xs text-[#A39E96]">
                      Ch. {ch} · {left > 0 ? `${formatReadTime(left)} left` : 'Almost done'}
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div className="h-full bg-[#DFB07A] rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Featured Stories Section */}
      <section className="py-8 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full bg-[#101116]">
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-[#DFB07A] fill-[#DFB07A]/15" />
            <h2 className="font-serif-heading text-lg sm:text-2xl font-bold text-[#F4F0E8]">
              Featured Stories
            </h2>
          </div>
          <button
            onClick={() => navigate('stories')}
            className="flex items-center gap-1 text-xs font-semibold text-[#DFB07A] hover:text-[#e8bf90] transition-colors group py-1 px-2 rounded-lg hover:bg-white/[0.04] cursor-pointer"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        {/* Featured Stories Grid */}
        {storiesLoading && featuredStories.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5" aria-label="Loading stories">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl overflow-hidden bg-[#181920] border border-white/[0.08] animate-pulse"
              >
                <div className="aspect-[3/4] bg-white/[0.05]" />
                <div className="p-3 sm:p-4 space-y-2.5">
                  <div className="h-4 bg-white/[0.06] rounded w-4/5" />
                  <div className="h-3 bg-white/[0.05] rounded w-1/2" />
                  <div className="h-3 bg-white/[0.04] rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : featuredStories.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
            {featuredStories.map((story) => (
              <StoryCard
                key={story.id}
                story={story}
                onSelectStory={(id) => navigate(`read:${id}`)}
              />
            ))}
            {showExplorePromoTile && (
              <button
                type="button"
                onClick={() => navigate('stories')}
                className="group relative flex flex-col items-center justify-center text-center p-6 rounded-2xl bg-[#181920] border border-dashed border-[#DFB07A]/30 hover:border-[#DFB07A]/60 transition-colors duration-200 cursor-pointer min-h-[260px]"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#DFB07A]/10 border border-[#DFB07A]/25 flex items-center justify-center text-[#DFB07A] mb-3 group-hover:scale-105 transition-transform">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="font-serif-heading text-lg sm:text-xl font-bold text-[#F4F0E8] group-hover:text-[#DFB07A] transition-colors">
                  View All Stories
                </h3>
                <p className="text-xs sm:text-sm text-[#A39E96] mt-1.5 max-w-[200px] leading-relaxed">
                  Explore the full library of stories, series, and PDFs.
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DFB07A]/12 border border-[#DFB07A]/30 text-[#DFB07A] text-xs font-semibold group-hover:bg-[#DFB07A] group-hover:text-[#101116] transition-colors">
                  <span>Browse Library</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="py-12 px-6 rounded-2xl bg-[#181920] border border-white/[0.08] text-center flex flex-col items-center justify-center max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#DFB07A]/10 border border-[#DFB07A]/20 flex items-center justify-center text-[#DFB07A] mb-3">
              <BookOpen className="w-6 h-6" />
            </div>
            <h3 className="font-serif-heading text-lg font-semibold text-[#F4F0E8] mb-1">
              No stories available yet
            </h3>
            <p className="text-sm text-[#A39E96] mb-5 max-w-sm leading-relaxed">
              Be the first storyteller to publish your heartfelt stories, poetry, or memories on StoryNest.
            </p>
            <button
              onClick={() => navigate('upload')}
              className="min-h-[44px] flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#DFB07A] hover:bg-[#e8bf90] text-[#101116] font-semibold text-sm transition-colors active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Publish Your Story</span>
            </button>
          </div>
        )}
      </section>

      {/* Browse by Genre Section */}
      <section className="py-8 sm:py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full border-t border-white/[0.08] mb-10 sm:mb-12">
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#DFB07A]" />
            <h2 className="font-serif-heading text-xl sm:text-2xl font-bold text-[#F4F0E8]">
              Browse by Genre
            </h2>
          </div>
          <button
            onClick={() => navigate('genres')}
            className="min-h-[40px] flex items-center text-sm sm:text-xs font-semibold text-[#DFB07A] hover:text-[#e8bf90] transition-colors px-2.5 rounded-lg hover:bg-white/[0.04] cursor-pointer"
          >
            All Genres →
          </button>
        </div>

        {/* Genre Buttons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3">
          {[
            'Romance',
            'Drama',
            'Emotional',
            'Tragedy',
            'Short Story',
            "90's Vibes",
            'Friendship',
            'More',
          ].map((genreName) => (
            <button
              key={genreName}
              onClick={() => {
                if (genreName === 'More') {
                  navigate('genres');
                } else {
                  navigate(`stories:${genreName}`);
                }
              }}
              className="flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-[#181920] hover:bg-[#20222b] border border-white/[0.08] hover:border-[#DFB07A]/45 transition-colors duration-200 text-[#F4F0E8] hover:text-[#DFB07A] group text-sm sm:text-xs font-medium min-h-[46px] active:scale-[0.98] cursor-pointer"
            >
              {getGenreIcon(genreName)}
              <span className="truncate">{genreName}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
