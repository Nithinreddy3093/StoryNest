import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { useApp } from '../context/AppContext';
import { Story, Chapter, ReaderTheme, User } from '../types';
import { downloadStoryPdfFile } from '../utils/pdfStorage';
import {
  normalizeExtractedParagraphs,
  isCoverOrMetadataPage,
  formatCleanChapterTitle,
  isProseSubheading,
  isSceneBreak,
  isClosingMarker,
  normalizeClosingMarker,
} from '../utils/pdfExtractor';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

import {
  saveStoryOffline,
  removeStoryOffline,
  isStorySavedOffline,
  getStoryRemainingMinutes,
  formatReadTime,
} from '../utils/readingStats';
import { AudioMiniPlayer } from '../components/AudioMiniPlayer';
import {
  QuoteShareModal,
  SavedQuoteSnapshot,
  copyTextWithFallback,
} from '../components/QuoteShareModal';
import { SITE_URL } from '../config/site';

const ReportModal = lazy(() =>
  import('../components/ReportModal').then((m) => ({ default: m.ReportModal }))
);
const PdfViewerModal = lazy(() =>
  import('../components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal }))
);
import {
  ArrowLeft,
  Bookmark,
  Heart,
  Eye,
  Download,
  Share2,
  FileText,
  Volume2,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  Flag,
  Copy,
  MessageSquare,
  Send,
  Sliders,
  AlertCircle,
  Loader2,
  ExternalLink,
  BookOpen,
  Trash2,
  Sparkles,
  Clock,
  User as UserIcon,
  LogIn,
  Layers,
  Lock,
  List,
  Type,
  X,
  WifiOff,
  Check,
  RotateCcw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface StoryReaderPageProps {
  storyId: string;
  initialChapterId?: string;
  navigate: (route: string) => void;
}

const SPACING_PRESETS = [
  { key: 'compact', label: 'Compact', lineHeight: 1.55, paragraphGap: '0.75em' },
  { key: 'normal', label: 'Normal', lineHeight: 1.75, paragraphGap: '1.1em' },
  { key: 'relaxed', label: 'Relaxed', lineHeight: 1.95, paragraphGap: '1.4em' },
] as const;

type SpacingLineHeight = (typeof SPACING_PRESETS)[number]['lineHeight'];

export const StoryReaderPage: React.FC<StoryReaderPageProps> = ({
  storyId,
  initialChapterId,
  navigate,
}) => {
  const {
    stories,
    isBookmarked,
    toggleBookmark,
    isLiked,
    toggleLike,
    recordView,
    readingProgress,
    updateReadingProgress,
    resetReadingProgress,
    addToast,
    currentUser,
    openShareModal,
    canViewUserStories,
    getUserByIdOrPenName,
    toggleFollowUser,
    getFollowStatus,
    reflections,
    reflectionsLoading,
    subscribeToStoryReflections,
    addReflection,
    deleteReflection,
    toggleLikeReflection,
    getStoryReflections,
    setShowAuthModal,
    getSeriesById,
    getStoriesForSeries,
  } = useApp();

  // Story state
  const [story, setStory] = useState<Story | null>(() => {
    return stories.find((s) => s.id === storyId) || null;
  });
  const [authorUser, setAuthorUser] = useState<User | null>(null);
  const [isFetchingStory, setIsFetchingStory] = useState<boolean>(!story);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const seriesInfo = story?.seriesId ? getSeriesById(story.seriesId) : null;
  const seriesStories = story?.seriesId ? getStoriesForSeries(story.seriesId) : [];
  const currentPart = story?.seriesPart || 1;
  const nextStoryInSeries = seriesStories.find((s) => (s.seriesPart || 0) > currentPart && s.id !== story?.id);

  // Active chapter index
  const [currentChapterIndex, setCurrentChapterIndex] = useState<number>(0);

  // Reading settings (persisted for comfortable return sessions)
  const [theme, setTheme] = useState<ReaderTheme>(() => {
    try {
      const saved = localStorage.getItem('storynest_reader_theme');
      if (saved === 'dark' || saved === 'sepia' || saved === 'light' || saved === 'midnight') {
        return saved;
      }
    } catch {}
    return 'dark';
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('storynest_reader_font_size'));
      if (!Number.isNaN(saved) && saved >= 14 && saved <= 26) return saved;
    } catch {}
    return 18;
  });
  const [lineHeight, setLineHeight] = useState<SpacingLineHeight>(() => {
    try {
      const saved = Number(localStorage.getItem('storynest_reader_line_height'));
      if (saved === 1.55 || saved === 1.65) return 1.55;
      if (saved === 1.95 || saved === 2.05) return 1.95;
      if (saved === 1.75 || saved === 1.85) return 1.75;
    } catch {}
    return 1.75;
  });
  const activeSpacing =
    SPACING_PRESETS.find((p) => p.lineHeight === lineHeight) || SPACING_PRESETS[1];
  const [autoScrollActive, setAutoScrollActive] = useState<boolean>(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<number>(1);
  const [fontFamily, setFontFamily] = useState<'serif' | 'sans' | 'soft'>(() => {
    try {
      const saved = localStorage.getItem('storynest_reader_font_family');
      if (saved === 'serif' || saved === 'sans' || saved === 'soft') return saved;
    } catch {}
    return 'serif';
  });
  const [readingWidth, setReadingWidth] = useState<'narrow' | 'medium' | 'wide'>(() => {
    try {
      const saved = localStorage.getItem('storynest_reader_width');
      if (saved === 'narrow' || saved === 'medium' || saved === 'wide') return saved;
    } catch {}
    return 'medium';
  });
  const [dimmerLevel, setDimmerLevel] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('storynest_reader_dimmer'));
      if (!Number.isNaN(saved) && saved >= 65 && saved <= 100) return saved;
    } catch {}
    return 100;
  });

  // Mobile bottom sheet state ('chapters' | 'display' | null)
  const [mobileSheet, setMobileSheet] = useState<'chapters' | 'display' | null>(null);

  // Resume banner state
  const [resumedBanner, setResumedBanner] = useState<{ chapter: number } | null>(null);
  const hasAttemptedResumeRef = useRef<string | null>(null);

  // Offline save state
  const [savedOffline, setSavedOffline] = useState<boolean>(() => isStorySavedOffline(storyId));

  // Quote selection & share card modal
  const proseContainerRef = useRef<HTMLDivElement>(null);
  const [activeQuote, setActiveQuote] = useState<string>('');
  const [savedQuote, setSavedQuote] = useState<SavedQuoteSnapshot | null>(null);
  const [quoteModalOpen, setQuoteModalOpen] = useState<boolean>(false);

  // Persist reading settings
  useEffect(() => {
    try {
      localStorage.setItem('storynest_reader_theme', theme);
      localStorage.setItem('storynest_reader_font_size', String(fontSize));
      localStorage.setItem('storynest_reader_line_height', String(lineHeight));
      localStorage.setItem('storynest_reader_font_family', fontFamily);
      localStorage.setItem('storynest_reader_width', readingWidth);
      localStorage.setItem('storynest_reader_dimmer', String(dimmerLevel));
    } catch {}
  }, [theme, fontSize, lineHeight, fontFamily, readingWidth, dimmerLevel]);

  // Enhanced Text-To-Speech Mini-Player
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [audioPlayerOpen, setAudioPlayerOpen] = useState<boolean>(false);
  const [audioParagraphIndex, setAudioParagraphIndex] = useState<number>(0);
  const [audioRate, setAudioRate] = useState<number>(1);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const audioActiveRef = useRef<boolean>(false);

  // Modals
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);

  // Reflections / thoughts state
  const [commentInput, setCommentInput] = useState<string>('');
  const [guestNameInput, setGuestNameInput] = useState<string>('');
  const [isSpoilerDraft, setIsSpoilerDraft] = useState<boolean>(false);
  const [reflectionSort, setReflectionSort] = useState<'newest' | 'top'>('newest');
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [isSubmittingReflection, setIsSubmittingReflection] = useState<boolean>(false);
  const [deletingReflectionId, setDeletingReflectionId] = useState<string | null>(null);

  const storyReflections = useMemo(() => {
    const raw = getStoryReflections(story?.id || storyId).filter((r) => !r.hidden);
    const sorted = [...raw].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (reflectionSort === 'top') {
        return (b.likes || 0) - (a.likes || 0);
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    return sorted;
  }, [getStoryReflections, story?.id, storyId, reflectionSort, reflections]);

  // Scroll ref
  const readerContentRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  const storiesRef = useRef(stories);
  storiesRef.current = stories;

  // Subscribe to reflections only for this story while reading
  useEffect(() => {
    subscribeToStoryReflections(storyId);
    return () => {
      subscribeToStoryReflections(null);
    };
  }, [storyId, subscribeToStoryReflections]);

  // Fetch story once per storyId (without re-running when views/likes update in stories[])
  useEffect(() => {
    let isMounted = true;
    const loadStory = async () => {
      const existing = storiesRef.current.find((s) => s.id === storyId);
      if (existing) {
        setStory(existing);
        setIsFetchingStory(false);
        setFetchError(null);
        recordView(existing.id);
        getUserByIdOrPenName(existing.authorId || existing.author).then((u) => {
          if (isMounted) setAuthorUser(u);
        });
        return;
      }

      // If not yet in context, fetch directly from Firestore
      try {
        setIsFetchingStory(true);
        setFetchError(null);
        const docRef = doc(db, 'stories', storyId);
        const snap = await getDoc(docRef);

        if (snap.exists() && isMounted) {
          const loaded = { id: snap.id, ...snap.data() } as Story;
          setStory(loaded);
          recordView(loaded.id);
          getUserByIdOrPenName(loaded.authorId || loaded.author).then((u) => {
            if (isMounted) setAuthorUser(u);
          });
        } else if (isMounted) {
          setStory(null);
          setFetchError('Story unavailable. The story with this ID does not exist.');
        }
      } catch (err: any) {
        if (isMounted) {
          console.error('Error fetching story:', err);
          setFetchError('Failed to load story details.');
        }
      } finally {
        if (isMounted) setIsFetchingStory(false);
      }
    };

    loadStory();
    return () => {
      isMounted = false;
    };
  }, [storyId, recordView, getUserByIdOrPenName]);

  // Lightweight live sync when stories collection updates (likes, views, edits)
  useEffect(() => {
    const updated = stories.find((s) => s.id === storyId);
    if (updated) {
      setStory(updated);
      setIsFetchingStory(false);
    }
  }, [stories, storyId]);

  // Set initial chapter if requested
  useEffect(() => {
    if (story && initialChapterId) {
      const idx = story.chapters.findIndex((c) => c.id === initialChapterId);
      if (idx !== -1) {
        setCurrentChapterIndex(idx);
      }
    }
  }, [story, initialChapterId]);

  // Restore chapter & scroll position once per story visit
  useEffect(() => {
    if (!story || initialChapterId || hasAttemptedResumeRef.current === story.id) return;
    const saved = readingProgress[story.id];
    if (!saved) {
      hasAttemptedResumeRef.current = story.id;
      return;
    }
    const targetChapterIdx = Math.max(
      0,
      Math.min((story.chapters?.length || 1) - 1, (saved.chapterIndex ?? (saved.currentChapter || 1) - 1))
    );
    const savedScrollPct = saved.scrollPercent ?? 0;
    if (targetChapterIdx > 0 || savedScrollPct > 8) {
      setCurrentChapterIndex(targetChapterIdx);
      setResumedBanner({ chapter: targetChapterIdx + 1 });
      if (savedScrollPct > 5) {
        setTimeout(() => {
          const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
          if (totalHeight > 0) {
            window.scrollTo({ top: (savedScrollPct / 100) * totalHeight, behavior: 'auto' });
          }
        }, 180);
      }
    }
    hasAttemptedResumeRef.current = story.id;
  }, [story, initialChapterId, readingProgress]);

  // Track and update reading progress (chapter + scrollPercent)
  useEffect(() => {
    if (story && story.chapters && story.chapters.length > 0) {
      const total = story.chapters.length;
      const progressPercent = Math.min(
        100,
        Math.round(((currentChapterIndex + scrollProgress / 100) / total) * 100)
      );
      updateReadingProgress(story.id, currentChapterIndex + 1, progressPercent, {
        scrollPercent: scrollProgress,
        chapterIndex: currentChapterIndex,
        completed: progressPercent >= 95,
      });
    }
  }, [currentChapterIndex, story?.id, Math.round(scrollProgress / 5)]);

  // Track window scroll progress & text selection inside prose container for quote sharing
  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const currentProgress = (window.scrollY / totalHeight) * 100;
        setScrollProgress(Math.min(100, Math.max(0, currentProgress)));
      }
    };

    let selectionTimer: number | null = null;

    const isInteractiveElement = (node: Node | null): boolean => {
      const el =
        node instanceof Element
          ? node
          : node?.parentElement || null;
      if (!el) return false;
      return Boolean(
        el.closest(
          'input, textarea, select, button, [contenteditable="true"], [role="dialog"], [data-quote-toolbar="true"]'
        )
      );
    };

    const evaluateSelection = (eventTarget?: EventTarget | null) => {
      if (quoteModalOpen) return;
      if (
        eventTarget instanceof Element &&
        eventTarget.closest('[data-quote-toolbar="true"]')
      ) {
        return;
      }

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        setActiveQuote('');
        return;
      }

      const proseEl = proseContainerRef.current;
      if (!proseEl) {
        setActiveQuote('');
        return;
      }

      if (
        isInteractiveElement(selection.anchorNode) ||
        isInteractiveElement(selection.focusNode)
      ) {
        setActiveQuote('');
        return;
      }

      const range = selection.getRangeAt(0);
      const insideProse =
        proseEl.contains(selection.anchorNode) ||
        proseEl.contains(selection.focusNode) ||
        range.intersectsNode(proseEl);

      if (!insideProse) {
        setActiveQuote('');
        return;
      }

      const text = selection.toString().replace(/\s+/g, ' ').trim();
      if (text.length >= 8 && text.length <= 420) {
        setActiveQuote(text);
      } else if (text.length === 0) {
        setActiveQuote('');
      } else {
        setActiveQuote('');
      }
    };

    const handleSelectionChange = () => {
      if (selectionTimer !== null) {
        window.clearTimeout(selectionTimer);
      }
      selectionTimer = window.setTimeout(() => {
        evaluateSelection();
      }, 120);
    };

    const handlePointerSelectionEnd = (e: MouseEvent | TouchEvent) => {
      if (selectionTimer !== null) {
        window.clearTimeout(selectionTimer);
      }
      const target = e.target;
      selectionTimer = window.setTimeout(() => {
        evaluateSelection(target);
      }, 40);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mouseup', handlePointerSelectionEnd);
    document.addEventListener('touchend', handlePointerSelectionEnd);
    return () => {
      if (selectionTimer !== null) {
        window.clearTimeout(selectionTimer);
      }
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mouseup', handlePointerSelectionEnd);
      document.removeEventListener('touchend', handlePointerSelectionEnd);
    };
  }, [quoteModalOpen]);

  // Auto-scroll loop
  useEffect(() => {
    let scrollInterval: any = null;
    if (autoScrollActive) {
      scrollInterval = setInterval(() => {
        window.scrollBy({ top: autoScrollSpeed * 1.5, behavior: 'auto' });
      }, 50);
    }
    return () => {
      if (scrollInterval) clearInterval(scrollInterval);
    };
  }, [autoScrollActive, autoScrollSpeed]);

  // Keyboard shortcuts (←/→ chapters, Space pause/resume auto-scroll, Esc close sheets/modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setMobileSheet(null);
        setShowReportModal(false);
        setShowPdfModal(false);
        setQuoteModalOpen(false);
        setSavedQuote(null);
        setActiveQuote('');
      } else if (e.key === ' ' && autoScrollActive) {
        e.preventDefault();
        setAutoScrollActive(false);
      } else if (e.key === 'ArrowRight' && currentChapterIndex < (story?.chapters?.length || 1) - 1) {
        setCurrentChapterIndex((i) => i + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'ArrowLeft' && currentChapterIndex > 0) {
        setCurrentChapterIndex((i) => i - 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [autoScrollActive, currentChapterIndex, story?.chapters?.length]);

  // Stop speech when unmounting or chapter changes
  useEffect(() => {
    return () => {
      audioActiveRef.current = false;
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentChapterIndex]);

  // Chapter handling: normalize legacy PDF-extracted chapters for clean reading display
  const chapters = useMemo<Chapter[]>(() => {
    const raw = story?.chapters || [];
    if (raw.length === 0) return [];

    const filtered =
      raw.length > 1
        ? raw.filter((ch, idx) => !isCoverOrMetadataPage(ch.content || '', idx))
        : raw;
    const base = filtered.length > 0 ? filtered : raw;

    return base.map((ch, idx) => ({
      ...ch,
      chapterNumber: idx + 1,
      chapterTitle: formatCleanChapterTitle(ch.chapterTitle, idx),
      content: normalizeExtractedParagraphs(ch.content || ''),
    }));
  }, [story?.chapters]);

  const currentChapter: Chapter | undefined = chapters[currentChapterIndex] || chapters[0];

  const chapterParagraphs = useMemo<string[]>(() => {
    if (!currentChapter?.content) return [];
    return currentChapter.content
      .split('\n\n')
      .map((b) => b.trim())
      .filter((b) => b.length > 0);
  }, [currentChapter?.content]);

  const speakParagraphAt = (index: number, rateOverride?: number, voiceURIOverride?: string) => {
    if (!('speechSynthesis' in window)) {
      addToast('Text-to-speech is not supported on this browser.', 'warning');
      return;
    }
    const text = chapterParagraphs[index];
    if (!text) {
      audioActiveRef.current = false;
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    setAudioParagraphIndex(index);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rateOverride ?? audioRate;
    const targetURI = voiceURIOverride ?? selectedVoiceURI;
    if (targetURI) {
      const voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === targetURI);
      if (voice) utterance.voice = voice;
    }
    utterance.onend = () => {
      if (!audioActiveRef.current) return;
      if (index + 1 < chapterParagraphs.length) {
        speakParagraphAt(index + 1, rateOverride, voiceURIOverride);
      } else {
        audioActiveRef.current = false;
        setIsSpeaking(false);
      }
    };
    utterance.onerror = () => {
      audioActiveRef.current = false;
      setIsSpeaking(false);
    };
    audioActiveRef.current = true;
    setIsSpeaking(true);
    setAudioPlayerOpen(true);
    window.speechSynthesis.speak(utterance);

    const el = document.getElementById(`reader-para-${index}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const toggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      addToast('Text-to-speech is not supported on this browser.', 'warning');
      return;
    }
    if (isSpeaking) {
      audioActiveRef.current = false;
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      if (chapterParagraphs.length === 0) {
        addToast('No selectable text available to read.', 'warning');
        return;
      }
      speakParagraphAt(audioParagraphIndex < chapterParagraphs.length ? audioParagraphIndex : 0);
    }
  };

  const stopSpeech = () => {
    audioActiveRef.current = false;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setAudioParagraphIndex(0);
  };

  const handleToggleOffline = () => {
    if (!story) return;
    if (savedOffline) {
      removeStoryOffline(story.id);
      setSavedOffline(false);
      addToast('Removed from offline reading.', 'info');
    } else {
      const ok = saveStoryOffline(story);
      if (ok) {
        setSavedOffline(true);
        addToast('Saved for offline reading.', 'success');
      } else {
        addToast('Device storage is full. Could not save offline.', 'warning');
      }
    }
  };

  const readingFontClass =
    fontFamily === 'sans'
      ? 'font-sans-ui'
      : fontFamily === 'soft'
      ? 'font-[Lora,Georgia,serif]'
      : 'font-reading';

  const readingWidthClass =
    readingWidth === 'narrow'
      ? 'max-w-[55ch]'
      : readingWidth === 'wide'
      ? 'max-w-[76ch]'
      : 'max-w-[65ch]';

  const remainingReadLabel = useMemo(() => {
    if (!story) return '';
    const pct = readingProgress[story.id]?.progressPercentage ?? readingProgress[story.id]?.progressPercent ?? 0;
    const mins = getStoryRemainingMinutes(story, pct);
    return mins > 0 ? `${formatReadTime(mins)} left` : 'Finished';
  }, [story, readingProgress]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    addToast('Story link copied to clipboard!', 'success');
  };

  const formatReflectionTime = (isoString?: string): string => {
    if (!isoString) return 'Recently';
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffSec = Math.floor(diffMs / 1000);
      const diffMin = Math.floor(diffSec / 60);
      const diffHours = Math.floor(diffMin / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSec < 45) return 'Just now';
      if (diffMin < 60) return `${diffMin}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });
    } catch {
      return 'Recently';
    }
  };

  const handlePostReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentInput.trim();
    if (!text || isSubmittingReflection) return;

    setIsSubmittingReflection(true);
    try {
      const activeStoryId = story?.id || storyId;
      const result = await addReflection(activeStoryId, text, guestNameInput, { isSpoiler: isSpoilerDraft });
      if (result) {
        setCommentInput('');
        setIsSpoilerDraft(false);
      }
    } catch (err) {
      console.error('Error posting reflection:', err);
    } finally {
      setIsSubmittingReflection(false);
    }
  };

  const handleDeleteReflection = async (refId: string) => {
    if (window.confirm('Are you sure you want to remove this reflection?')) {
      setDeletingReflectionId(refId);
      await deleteReflection(refId);
      setDeletingReflectionId(null);
    }
  };

  const handleToggleLikeReflection = async (refId: string) => {
    await toggleLikeReflection(refId);
  };

  const handleDownloadOriginalPdf = async () => {
    if (!story) return;
    try {
      await downloadStoryPdfFile(story);
      addToast('PDF download started', 'success');
    } catch (e) {
      console.error('Download error:', e);
      addToast('Unable to download PDF file.', 'error');
    }
  };

  // Dynamic Reader Themes with full contrast pairing across dark, sepia, light, and OLED
  const isLightSurface = theme === 'light' || theme === 'sepia';

  const getThemeClasses = () => {
    switch (theme) {
      case 'sepia':
        return 'bg-[#f4e9d6] text-[#2b1f12] selection:bg-amber-700/20';
      case 'light':
        return 'bg-[#f8f7f4] text-[#1a1d23] selection:bg-amber-300/40';
      case 'midnight':
        return 'bg-[#000000] text-[#d6dae2] selection:bg-amber-500/30';
      case 'dark':
      default:
        return 'bg-[#070b14] text-slate-100 selection:bg-amber-500/30';
    }
  };

  const getContainerBg = () => {
    switch (theme) {
      case 'sepia':
        return 'bg-[#fbf3e4] border-[#dcc7a4] text-[#2b1f12] shadow-sm';
      case 'light':
        return 'bg-white border-slate-200 text-slate-900 shadow-sm';
      case 'midnight':
        return 'bg-[#090a0d] border-zinc-800/90 text-zinc-200';
      case 'dark':
      default:
        return 'bg-[#0b111e] border-slate-800/90 text-slate-100';
    }
  };

  const getHeaderClasses = () => {
    switch (theme) {
      case 'sepia':
        return 'bg-[#f4e9d6]/95 border-[#dcc7a4] text-[#2b1f12]';
      case 'light':
        return 'bg-white/95 border-slate-200 text-slate-900';
      case 'midnight':
        return 'bg-black/95 border-zinc-800 text-zinc-100';
      case 'dark':
      default:
        return 'bg-[#070b14]/95 border-slate-800/80 text-slate-100';
    }
  };

  const getMutedTextClass = () => {
    if (theme === 'sepia') return 'text-[#4a3723]';
    if (theme === 'light') return 'text-slate-600';
    return 'text-slate-400';
  };

  const getSubtleButtonClass = () => {
    if (theme === 'sepia') {
      return 'bg-[#efe1c8] hover:bg-[#e7d4b3] border-[#d4bb94] text-[#3a2a19]';
    }
    if (theme === 'light') {
      return 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800';
    }
    return 'bg-slate-900 hover:bg-slate-800 border-slate-700/90 text-slate-200';
  };

  const getDividerBorderClass = () => {
    if (theme === 'sepia') return 'border-[#dcc7a4]';
    if (theme === 'light') return 'border-slate-200';
    return 'border-slate-800/80';
  };

  const getInputSurfaceClass = () => {
    if (theme === 'sepia') {
      return 'bg-[#f4e9d6] border-[#d4bb94] text-[#2b1f12] placeholder-[#7e674b]';
    }
    if (theme === 'light') {
      return 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500';
    }
    return 'bg-black/40 border-slate-700/80 text-slate-100 placeholder-slate-500';
  };

  // Loading State
  if (isFetchingStory) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-10 h-10 text-amber-400 animate-spin" />
        <p className="text-xs text-slate-400 font-medium">Opening Story in Reading Room...</p>
      </div>
    );
  }

  // Error / Story Unavailable State (STRICT: NO SILENT FALLBACK)
  if (!story || fetchError) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-2xl bg-[#0b111e] border border-slate-800 text-center space-y-4 shadow-2xl">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="font-serif-heading text-xl font-bold">Story Unavailable</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {fetchError || `The story with ID "${storyId}" could not be found or has been removed.`}
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('stories')}
              className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors"
            >
              Browse Library Stories
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isAuthorPrivate =
    authorUser?.accountPrivacy === 'private' ||
    authorUser?.isPrivate === true ||
    story.authorId === 'user-private-1';
  const hasAccess = canViewUserStories(story.authorId, authorUser?.accountPrivacy, isAuthorPrivate);

  if (!hasAccess) {
    const authorFollowStatus = getFollowStatus(story.authorId);
    const authorHandle = authorUser?.username || story.author.toLowerCase().replace(/\s+/g, '_');

    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full p-8 rounded-3xl bg-[#0b111e] border border-slate-800 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
              Private Story
            </span>
            <h2 className="font-serif-heading text-2xl font-bold text-slate-100 pt-2">
              "{story.title}"
            </h2>
            <p className="text-xs text-amber-400 font-mono">By @{authorHandle}</p>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed max-w-sm mx-auto">
            This manuscript is published under a private account. You must follow @{authorHandle} and have your request approved to read this story and its serialized chapters.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {authorFollowStatus === 'pending' ? (
              <button
                onClick={() => toggleFollowUser(story.authorId)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-bold hover:bg-amber-500/20 transition-all"
              >
                Follow Request Pending (Click to Cancel)
              </button>
            ) : (
              <button
                onClick={() => toggleFollowUser(story.authorId)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Request to Follow @{authorHandle}</span>
              </button>
            )}

            <button
              onClick={() => navigate('stories')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
            >
              Browse Library
            </button>
          </div>
        </div>
      </div>
    );
  }

  const bookmarked = isBookmarked(story.id);
  const liked = isLiked(story.id);

  return (
    <div className={`min-h-screen transition-colors duration-300 ${getThemeClasses()}`}>
      {/* Top Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 h-1 bg-amber-500 z-50 transition-all duration-100"
        style={{ width: `${scrollProgress}%` }}
      />

      {/* Single Slim Reader Navigation Header (52px mobile / 56px desktop) */}
      <header
        className={`sticky top-0 z-40 h-[52px] sm:h-14 px-2.5 sm:px-8 border-b backdrop-blur-md flex items-center justify-between gap-2 transition-colors ${getHeaderClasses()}`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            onClick={() => navigate('stories')}
            className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 shrink-0 active:scale-95 ${getSubtleButtonClass()}`}
            aria-label="Back to Library"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="whitespace-nowrap">Library</span>
          </button>

          <div className={`hidden sm:block h-4 w-px ${isLightSurface ? 'bg-slate-300' : 'bg-slate-800'}`} />

          <span className={`text-xs sm:text-sm font-serif-heading italic truncate ${getMutedTextClass()}`}>
            {story.title}
          </span>
        </div>

        {/* Action Header Tools */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Open in PDF E-Reader */}
          <button
            onClick={() => setShowPdfModal(true)}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors shadow-sm ${
              isLightSurface
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 border-amber-500/40'
                : 'bg-slate-800 hover:bg-slate-700 text-amber-400 border-slate-700'
            }`}
            title="Open in PDF E-Reader"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="whitespace-nowrap">PDF View</span>
          </button>

          {/* Full Screen Dedicated PDF Reader route */}
          <button
            onClick={() => navigate(`pdf-reader:${story.id}`)}
            className={`hidden md:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl transition-colors ${
              isLightSurface ? 'text-slate-600 hover:bg-slate-200/70' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="Open dedicated full-screen PDF viewer"
            aria-label="Open full-screen PDF viewer"
          >
            <ExternalLink className="w-4 h-4" />
          </button>

          {/* Share Story Button (desktop) */}
          <button
            onClick={() => openShareModal({ story })}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
              isLightSurface
                ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 border-amber-500/35'
                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30'
            }`}
            title="Share this story link"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          {/* Bookmark */}
          <button
            onClick={() => toggleBookmark(story.id)}
            className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-xl border transition-all active:scale-95 ${
              bookmarked
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : getSubtleButtonClass()
            }`}
            aria-label={bookmarked ? 'Remove Bookmark' : 'Bookmark Story'}
            title={bookmarked ? 'Remove Bookmark' : 'Bookmark Story'}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} />
          </button>

          {/* Like */}
          <button
            onClick={() => toggleLike(story.id)}
            className={`min-h-[44px] sm:min-h-[38px] flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-all active:scale-95 tabular-nums ${
              liked
                ? 'bg-rose-500/20 border-rose-500 text-rose-400'
                : getSubtleButtonClass()
            }`}
            aria-label="Like this story"
            title="Like this story"
          >
            <Heart className={`w-4 h-4 ${liked ? 'fill-current text-rose-400' : ''}`} />
            <span>{story.likes}</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Reading Workspace — generous desktop reading measure (60ch–68ch) */}
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-24 sm:py-8 lg:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_220px] xl:grid-cols-[260px_minmax(0,1fr)_260px] gap-6 xl:gap-7 items-start">
          {/* ================= LEFT STORY META SIDEBAR ================= */}
          <aside className="order-2 lg:order-1 space-y-5 lg:sticky lg:top-20 min-w-0">
            {/* Story Card & Cover */}
            <div className={`p-4 sm:p-5 rounded-2xl border shadow-xl ${getContainerBg()}`}>
              <div className="flex sm:block gap-4 items-center sm:items-start mb-4">
                <div className="relative aspect-[3/4] w-24 sm:w-full shrink-0 rounded-xl overflow-hidden shadow-lg border border-amber-500/20 bg-gradient-to-br from-slate-900 to-slate-950">
                  <img
                    src={story.coverImage}
                    alt={story.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=1000&auto=format&fit=crop';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent z-[2]" />
                  <div className="absolute bottom-2 left-2 right-2 z-[3]">
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/90 text-slate-950 text-[9px] font-bold uppercase tracking-wider">
                      {story.genre}
                    </span>
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <h2 className="font-serif-heading text-base sm:text-lg font-bold leading-snug truncate sm:whitespace-normal">
                    {story.title}
                  </h2>

                  {/* Series Saga Banner if in a series */}
                  {seriesInfo && (
                    <button
                      onClick={() => navigate(`series:${seriesInfo.id}`)}
                      className="mt-1.5 w-full text-left p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-semibold flex items-center gap-1.5 hover:bg-amber-500/20 transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">
                        Part {story.seriesPart || 1} of {seriesInfo.title}
                      </span>
                    </button>
                  )}

                  <div className={`text-xs mt-1 flex items-center gap-1 ${getMutedTextClass()}`}>
                    <span>By</span>
                    <button
                      onClick={() => navigate(`user:${story.authorId || 'author'}`)}
                      className={`font-semibold hover:underline text-left truncate ${
                        theme === 'sepia' ? 'text-[#8a4f0a] hover:text-[#6b3c06]' : 'text-amber-500 hover:text-amber-400'
                      }`}
                      title={`View ${story.author}'s Profile`}
                    >
                      {story.author}
                    </button>
                  </div>

                  <p className={`text-xs mt-2 leading-relaxed whitespace-pre-line hidden sm:block ${getMutedTextClass()}`}>
                    {story.description}
                  </p>
                </div>
              </div>

              <p className={`text-xs mt-1 leading-relaxed whitespace-pre-line sm:hidden ${getMutedTextClass()}`}>
                {story.description}
              </p>

              {/* Stats Bar */}
              <div className={`flex items-center justify-between mt-4 pt-3 border-t text-[11px] font-medium ${getDividerBorderClass()} ${getMutedTextClass()}`}>
                <div className="flex items-center gap-1.5">
                  <Eye className={`w-3.5 h-3.5 ${theme === 'sepia' ? 'text-[#8a4f0a]' : 'text-amber-500'}`} />
                  <span>{story.views} reads</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Heart className={`w-3.5 h-3.5 ${theme === 'sepia' ? 'text-rose-700' : 'text-rose-400'}`} />
                  <span>{story.likes} likes</span>
                </div>
              </div>
            </div>

            {/* Table of Contents */}
            <div className={`p-4 sm:p-5 rounded-2xl border shadow-xl ${getContainerBg()}`}>
              <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center justify-between ${getMutedTextClass()}`}>
                <span>Table of Contents</span>
                <span
                  className={`text-[11px] font-sans font-semibold normal-case tracking-normal tabular-nums ${
                    theme === 'sepia' ? 'text-[#8a4f0a]' : 'text-amber-500'
                  }`}
                >
                  {`${chapters.length} ${chapters.length === 1 ? 'Chapter' : 'Chapters'}`}
                </span>
              </h4>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {chapters.map((ch, idx) => {
                  const isActive = idx === currentChapterIndex;
                  return (
                    <button
                      key={ch.id}
                      onClick={() => {
                        setCurrentChapterIndex(idx);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`w-full text-left p-2.5 rounded-xl text-xs transition-all flex items-center justify-between gap-2 min-h-[40px] active:scale-[0.98] ${
                        isActive
                          ? 'bg-amber-500 text-slate-950 font-bold shadow-md'
                          : isLightSurface
                          ? 'hover:bg-black/5 text-[#2b1f12]'
                          : 'hover:bg-slate-800/60 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            isActive
                              ? 'text-slate-950 font-bold'
                              : theme === 'sepia'
                              ? 'text-[#8a4f0a]'
                              : 'text-amber-400'
                          }`}
                        >
                          {ch.chapterNumber.toString().padStart(2, '0')}
                        </span>
                        <span className="truncate">{ch.chapterTitle}</span>
                      </div>
                      <span className={`text-[10px] shrink-0 ${isActive ? 'text-slate-950/80' : getMutedTextClass()}`}>
                        {ch.readTime || '4m'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Tools */}
            <div className="space-y-2">
              <button
                onClick={() => openShareModal({ story })}
                className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs border shadow-md transition-all min-h-[44px] active:scale-[0.98] ${
                  theme === 'sepia'
                    ? 'bg-[#e7d4b3] hover:bg-[#dfc8a0] text-[#3a2407] border-[#c4a26d]'
                    : theme === 'light'
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                }`}
              >
                <Share2 className={`w-4 h-4 ${isLightSurface ? 'text-amber-700' : 'text-amber-400'}`} />
                <span>Share Story Link</span>
              </button>

              <button
                onClick={handleDownloadOriginalPdf}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-all min-h-[44px] active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                <span>Download Story PDF</span>
              </button>

              <button
                onClick={() => setShowPdfModal(true)}
                className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-xs border transition-colors min-h-[44px] active:scale-[0.98] ${getSubtleButtonClass()}`}
              >
                <FileText className={`w-4 h-4 ${theme === 'sepia' ? 'text-[#8a4f0a]' : 'text-amber-500'}`} />
                <span>Open in PDF E-Reader</span>
              </button>

              <button
                onClick={() => setShowReportModal(true)}
                className={`w-full flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-medium transition-colors min-h-[38px] ${getMutedTextClass()} ${
                  isLightSurface ? 'hover:text-rose-700' : 'hover:text-rose-400'
                }`}
              >
                <Flag className="w-3 h-3" />
                <span>Report Story / Copyright</span>
              </button>
            </div>
          </aside>

          {/* ================= CENTER READING VIEWPORT ================= */}
          <main ref={readerContentRef} className="order-1 lg:order-2 min-w-0 space-y-6 sm:space-y-8">
            <div className={`px-4 py-6 sm:px-10 sm:py-10 rounded-2xl border shadow-2xl ${getContainerBg()}`}>
              {currentChapter ? (
                <>
                  {/* Chapter Header */}
                  <div className="text-center pb-6 border-b border-amber-500/25">
                    <div className="inline-flex items-center gap-2 text-amber-500 font-semibold text-xs uppercase tracking-[0.22em] mb-2">
                      <span>Chapter {currentChapter.chapterNumber}</span>
                    </div>
                    <h1 className="font-serif-heading text-2xl sm:text-3xl lg:text-4xl font-bold leading-snug mt-1 text-balance">
                      {currentChapter.chapterTitle}
                    </h1>
                    <div className={`flex items-center justify-center gap-2 mt-3 text-xs ${getMutedTextClass()}`}>
                      <span>{story.author}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{currentChapter.readTime || '4 min read'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {currentChapterIndex + 1} / {chapters.length}
                      </span>
                    </div>
                  </div>

                  {/* Notice for scanned or image-based PDF */}
                  {story.hasSelectableText === false && (
                    <div className="my-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3">
                      <BookOpen className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <p className="text-sm font-bold">Scanned / Image-Based PDF Document</p>
                        <p className={`text-sm leading-relaxed ${getMutedTextClass()}`}>
                          This document does not contain selectable digital text. Open the continuous PDF Reader to view every original page with zoom and Night/Sepia paper tints.
                        </p>
                        <button
                          onClick={() => setShowPdfModal(true)}
                          className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-sm rounded-xl hover:bg-amber-400 transition-colors"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Open PDF Reader</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Resume Pill */}
                  {resumedBanner && (
                    <div
                      className={`mt-5 inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border text-xs font-medium ${
                        theme === 'sepia'
                          ? 'bg-[#e9d7b5] border-[#a97834] text-[#4a2b06]'
                          : theme === 'light'
                            ? 'bg-amber-50 border-amber-400 text-amber-900'
                            : 'bg-amber-500/12 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      <span>Resumed from Chapter {resumedBanner.chapter}</span>
                      <button
                        type="button"
                        onClick={() => {
                          resetReadingProgress(story.id);
                          setCurrentChapterIndex(0);
                          setResumedBanner(null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`inline-flex items-center gap-1 underline underline-offset-2 font-semibold cursor-pointer ${
                          theme === 'sepia'
                            ? 'text-[#3a2003] hover:text-[#1f1000]'
                            : theme === 'light'
                              ? 'text-amber-950 hover:text-black'
                              : 'hover:text-amber-200'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        Start over
                      </button>
                      <button
                        type="button"
                        onClick={() => setResumedBanner(null)}
                        aria-label="Dismiss resume notice"
                        className="opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Story Body Content — Natural left-aligned measure, tied line-height & paragraph gap */}
                  <div
                    ref={proseContainerRef}
                    style={{
                      fontSize: `${fontSize}px`,
                      lineHeight,
                      rowGap: activeSpacing.paragraphGap,
                      filter:
                        (theme === 'dark' || theme === 'midnight') && dimmerLevel < 100
                          ? `brightness(${dimmerLevel / 100})`
                          : undefined,
                    }}
                    className={`pt-7 sm:pt-8 flex flex-col ${readingFontClass} text-left hyphens-none text-pretty ${readingWidthClass} mx-auto break-words transition-[filter] duration-200`}
                  >
                    {currentChapter.content ? (
                      chapterParagraphs.map((trimmed, pIndex) => {
                        const isAudioActive = audioPlayerOpen && isSpeaking && audioParagraphIndex === pIndex;

                        if (isSceneBreak(trimmed)) {
                          return (
                            <div
                              key={pIndex}
                              id={`reader-para-${pIndex}`}
                              role="separator"
                              className={`py-2 text-center tracking-[0.45em] text-sm select-none ${
                                theme === 'sepia' ? 'text-[#8a4f0a]/80' : 'text-amber-500/75'
                              }`}
                            >
                              ✦ ✦ ✦
                            </div>
                          );
                        }

                        if (isClosingMarker(trimmed)) {
                          return (
                            <div
                              key={pIndex}
                              id={`reader-para-${pIndex}`}
                              className={`py-4 text-center font-serif-heading font-semibold uppercase tracking-[0.22em] text-sm select-none ${
                                theme === 'sepia'
                                  ? 'text-[#6e3e08]'
                                  : theme === 'light'
                                    ? 'text-slate-700'
                                    : 'text-amber-400/90'
                              }`}
                            >
                              {normalizeClosingMarker(trimmed)}
                            </div>
                          );
                        }

                        if (isProseSubheading(trimmed)) {
                          return (
                            <h3
                              key={pIndex}
                              id={`reader-para-${pIndex}`}
                              className={`font-serif-heading font-bold tracking-tight text-[1.28em] leading-snug text-left indent-0 ${
                                pIndex === 0 ? 'mt-0' : 'mt-[1.15em]'
                              } mb-[0.1em] ${
                                theme === 'sepia'
                                  ? 'text-[#3a2407]'
                                  : theme === 'light'
                                    ? 'text-slate-900'
                                    : 'text-amber-200/95'
                              }`}
                            >
                              {trimmed}
                            </h3>
                          );
                        }

                        return (
                          <p
                            key={pIndex}
                            id={`reader-para-${pIndex}`}
                            className={`indent-0 m-0 rounded-lg transition-colors duration-200 ${
                              isAudioActive ? 'bg-amber-500/15 -mx-2 px-2 py-0.5' : ''
                            }`}
                          >
                            {trimmed}
                          </p>
                        );
                      })
                    ) : (
                      <p className={`italic text-center py-10 ${getMutedTextClass()}`}>
                        No text content in this section.
                      </p>
                    )}
                  </div>

                  {/* Chapter End Marker */}
                  <div className="text-center pt-10 pb-4">
                    <div className="inline-flex items-center gap-2 text-amber-500/80 text-xs">
                      <span aria-hidden="true">❖</span>
                      <span className="font-serif-heading italic">End of Chapter {currentChapter.chapterNumber}</span>
                      <span aria-hidden="true">❖</span>
                    </div>
                  </div>

                  {/* Next in Series Promotion when at the end of the book */}
                  {currentChapterIndex === chapters.length - 1 && nextStoryInSeries && (
                    <div className="p-4 rounded-xl bg-amber-500/12 border border-amber-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-left mb-4">
                      <div className="space-y-0.5">
                        <span className="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5" /> Next in {seriesInfo?.title}
                        </span>
                        <h4 className="font-serif-heading text-base font-bold">
                          Part {nextStoryInSeries.seriesPart}: {nextStoryInSeries.title}
                        </h4>
                      </div>
                      <button
                        onClick={() => {
                          navigate(`read:${nextStoryInSeries.id}`);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 transition-all shadow-md shrink-0"
                      >
                        <span>Read Part {nextStoryInSeries.seriesPart}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Chapter Pagination Navigation */}
                  <div className={`flex items-center justify-between pt-6 border-t gap-2 sm:gap-3 ${getDividerBorderClass()}`}>
                    <button
                      disabled={currentChapterIndex === 0}
                      onClick={() => {
                        setCurrentChapterIndex((prev) => Math.max(0, prev - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`min-h-[44px] flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl border disabled:opacity-35 text-xs sm:text-sm font-semibold transition-colors active:scale-95 ${getSubtleButtonClass()}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span className="sm:hidden">Prev</span>
                      <span className="hidden sm:inline">Previous Chapter</span>
                    </button>

                    <span className={`text-xs font-mono tabular-nums ${getMutedTextClass()}`}>
                      {currentChapterIndex + 1} / {chapters.length}
                    </span>

                    <button
                      disabled={currentChapterIndex === chapters.length - 1}
                      onClick={() => {
                        setCurrentChapterIndex((prev) =>
                          Math.min(chapters.length - 1, prev + 1)
                        );
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-35 text-xs sm:text-sm font-bold transition-colors shadow-md active:scale-95"
                    >
                      <span className="sm:hidden">Next</span>
                      <span className="hidden sm:inline">Next Chapter</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className={`py-12 text-center ${getMutedTextClass()}`}>
                  <p className="text-sm">No chapters available for this story.</p>
                </div>
              )}
            </div>

            {/* Reader Reflections & Notes */}
            <div id="comments-section" className={`p-4 sm:p-7 rounded-2xl border shadow-xl scroll-mt-20 ${getContainerBg()}`}>
              <div className={`flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b ${getDividerBorderClass()}`}>
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4 text-amber-500" />
                  </div>
                  <div>
                    <h3 className="font-serif-heading text-base sm:text-lg font-bold flex items-center gap-2">
                      <span>Reader Reflections</span>
                      <span className={`text-xs font-sans font-semibold tabular-nums ${getMutedTextClass()}`}>
                        · {storyReflections.length}
                      </span>
                    </h3>
                    <p className={`text-xs ${getMutedTextClass()}`}>Share your thoughts and impressions with the author</p>
                  </div>
                </div>
                {storyReflections.length > 1 && (
                  <div className="flex items-center gap-1 p-1 rounded-xl border border-slate-800/60 bg-black/15">
                    {(['newest', 'top'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setReflectionSort(s)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                          reflectionSort === s
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : getMutedTextClass()
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Reflection Composer */}
              <form
                onSubmit={handlePostReflection}
                className={`mb-6 space-y-3 p-3.5 sm:p-4 rounded-xl border ${
                  isLightSurface ? 'bg-black/[0.03] border-black/10' : 'bg-black/25 border-white/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  {currentUser ? (
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center overflow-hidden">
                        {currentUser.avatar ? (
                          <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10px] font-bold text-amber-500">{currentUser.name.charAt(0)}</span>
                        )}
                      </div>
                      <span className="font-semibold">{currentUser.name}</span>
                      {currentUser.role === 'admin' && (
                        <span className="text-[10px] text-amber-500 font-semibold">· Admin</span>
                      )}
                      {currentUser.role === 'author' && (
                        <span className="text-[10px] text-amber-500 font-semibold">· Author</span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2">
                      <div className="flex items-center gap-2 flex-1">
                        <UserIcon className={`w-4 h-4 shrink-0 ${getMutedTextClass()}`} />
                        <input
                          type="text"
                          placeholder="Your Name (or Anonymous)"
                          value={guestNameInput}
                          onChange={(e) => setGuestNameInput(e.target.value)}
                          className={`w-full sm:w-56 border rounded-lg px-3 py-2 text-base sm:text-xs focus:outline-none focus:border-amber-500 ${getInputSurfaceClass()}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAuthModal(true)}
                        className="text-xs text-amber-500 hover:text-amber-400 font-medium flex items-center gap-1 transition-colors self-start sm:self-auto"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Sign in</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <textarea
                    rows={3}
                    maxLength={1500}
                    placeholder="Share a thoughtful reflection on this chapter..."
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    className={`w-full border rounded-xl p-3 text-base sm:text-sm focus:outline-none focus:border-amber-500 resize-none leading-relaxed ${getInputSurfaceClass()}`}
                  />
                  <div className={`absolute bottom-2.5 right-3 text-[11px] font-mono tabular-nums ${getMutedTextClass()}`}>
                    {commentInput.length} / 1500
                  </div>
                </div>

                {/* Quick thought starters */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className={`hidden sm:flex items-center gap-1.5 text-xs ${getMutedTextClass()}`}>
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Quick:</span>
                    <button
                      type="button"
                      onClick={() => setCommentInput((prev) => (prev ? prev + ' Deeply evocative prose!' : 'Deeply evocative prose!'))}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${getSubtleButtonClass()}`}
                    >
                      Evocative prose
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommentInput((prev) => (prev ? prev + ' Beautiful world-building.' : 'Beautiful world-building.'))}
                      className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${getSubtleButtonClass()}`}
                    >
                      World-building
                    </button>
                  </div>

                  <label className={`inline-flex items-center gap-2 text-xs cursor-pointer select-none ${getMutedTextClass()}`}>
                    <input
                      type="checkbox"
                      checked={isSpoilerDraft}
                      onChange={(e) => setIsSpoilerDraft(e.target.checked)}
                      className="rounded border-slate-600 accent-amber-500"
                    />
                    <span>Contains spoiler</span>
                  </label>

                  <button
                    type="submit"
                    disabled={!commentInput.trim() || isSubmittingReflection}
                    className="ml-auto min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                  >
                    {isSubmittingReflection ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Posting...</span>
                      </>
                    ) : (
                      <>
                        <span>Post Reflection</span>
                        <Send className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Reflections Stream */}
              {reflectionsLoading ? (
                <div className={`py-8 text-center text-sm flex items-center justify-center gap-2 ${getMutedTextClass()}`}>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Loading reflections...</span>
                </div>
              ) : storyReflections.length === 0 ? (
                <div
                  className={`text-center py-8 px-4 rounded-xl border border-dashed ${
                    isLightSurface ? 'bg-black/[0.02] border-black/15' : 'bg-black/15 border-slate-800'
                  }`}
                >
                  <BookOpen className="w-7 h-7 text-amber-500/60 mx-auto mb-2" />
                  <p className="text-sm font-medium mb-1">No reflections shared yet</p>
                  <p className={`text-xs max-w-sm mx-auto leading-relaxed ${getMutedTextClass()}`}>
                    Be the very first reader to share your feelings, reflections, or favorite passages.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {storyReflections.map((r) => {
                    const isLikedByMe = currentUser
                      ? (r.likedBy || []).includes(currentUser.id)
                      : (r.likedBy || []).includes('guest_' + (sessionStorage.getItem('storynest_guest_id') || ''));
                    const canDelete =
                      (currentUser && (currentUser.id === r.userId || currentUser.role === 'admin')) ||
                      r.userId.startsWith('guest_');

                    return (
                      <motion.div
                        key={r.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-4 rounded-xl border transition-all text-sm ${
                          isLightSurface
                            ? 'bg-black/[0.025] border-black/10'
                            : 'bg-black/25 border-slate-800/80 hover:border-slate-700/80'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center overflow-hidden shrink-0">
                              {r.userAvatar ? (
                                <img src={r.userAvatar} alt={r.userName} className="w-full h-full object-cover" />
                              ) : (
                                <span className="font-bold text-amber-500 text-xs">
                                  {r.userName.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                <span className="font-semibold">{r.userName}</span>
                                {r.userUsername && (
                                  <span className={getMutedTextClass()}>@{r.userUsername}</span>
                                )}
                                {r.userRole === 'admin' && (
                                  <span className="text-amber-500 font-semibold">· Admin</span>
                                )}
                                {(r.userRole === 'author' || r.userId === story?.authorId) && (
                                  <span className="text-amber-500 font-semibold">· Author</span>
                                )}
                              </div>
                              <div className={`flex items-center gap-1 text-[11px] mt-0.5 ${getMutedTextClass()}`}>
                                <Clock className="w-3 h-3" />
                                <span>{formatReflectionTime(r.createdAt)}</span>
                              </div>
                            </div>
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteReflection(r.id)}
                              disabled={deletingReflectionId === r.id}
                              title="Delete reflection"
                              aria-label="Delete reflection"
                              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:text-red-400 hover:bg-red-500/10 transition-colors ${getMutedTextClass()}`}
                            >
                              {deletingReflectionId === r.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>

                        {r.isSpoiler && !revealedSpoilers[r.id] ? (
                          <div className="pl-0 sm:pl-10 pr-1 py-2">
                            <button
                              type="button"
                              onClick={() => setRevealedSpoilers((prev) => ({ ...prev, [r.id]: true }))}
                              className="min-h-[34px] px-3 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold cursor-pointer"
                            >
                              Contains spoiler · Reveal reflection
                            </button>
                          </div>
                        ) : (
                          <p className="leading-relaxed whitespace-pre-line pl-0 sm:pl-10 pr-1 text-sm">
                            {r.content}
                          </p>
                        )}

                        {r.authorReply && (
                          <div className="mt-3 ml-0 sm:ml-10 pl-3.5 border-l-2 border-amber-500/50 space-y-0.5 text-xs">
                            <p className="font-semibold text-amber-400 inline-flex items-center gap-1.5">
                              <span>{r.authorReply.authorName}</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] tracking-wide font-bold">
                                AUTHOR
                              </span>
                            </p>
                            <p className="leading-relaxed opacity-90">{r.authorReply.content}</p>
                          </div>
                        )}

                        <div className={`flex items-center justify-between pt-2.5 mt-3 border-t pl-0 sm:pl-10 ${getDividerBorderClass()}`}>
                          <button
                            type="button"
                            onClick={() => handleToggleLikeReflection(r.id)}
                            className={`min-h-[36px] flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg transition-colors tabular-nums ${
                              isLikedByMe
                                ? 'text-rose-400 bg-rose-500/10 border border-rose-500/25'
                                : `${getMutedTextClass()} hover:opacity-100`
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isLikedByMe ? 'fill-rose-400 text-rose-400' : ''}`} />
                            <span>{r.likes || 0}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`"${r.content}" — ${r.userName} on StoryNest`);
                              addToast('Reflection quote copied!', 'info');
                            }}
                            className={`min-h-[36px] px-2 text-xs transition-colors flex items-center gap-1.5 ${getMutedTextClass()}`}
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy quote</span>
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          {/* ================= RIGHT CONTROLS SIDEBAR ================= */}
          <aside className="order-3 lg:order-3 space-y-5 lg:sticky lg:top-20 min-w-0">
            {/* Reading Preferences Card */}
            <div className={`p-4 sm:p-5 rounded-2xl border shadow-xl ${getContainerBg()}`}>
              <h4 className="font-serif-heading text-sm font-bold mb-4 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-400" />
                Reader Controls
              </h4>

              {/* Theme Selector */}
              <div className="space-y-2 mb-5">
                <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Theme</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'dark', label: 'Dark', bg: 'bg-[#070b14] text-slate-100 border-slate-700' },
                    { id: 'sepia', label: 'Sepia', bg: 'bg-[#fbf0d9] text-[#2d2013] border-amber-300' },
                    { id: 'light', label: 'Light', bg: 'bg-white text-slate-900 border-slate-300' },
                    { id: 'midnight', label: 'OLED', bg: 'bg-black text-slate-300 border-slate-800' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTheme(t.id as ReaderTheme)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-all ${t.bg} ${
                        theme === t.id ? 'ring-2 ring-amber-500 font-bold scale-105' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Size Adjuster */}
              <div className="space-y-2 mb-5">
                <div className={`flex justify-between items-center text-xs font-semibold ${getMutedTextClass()}`}>
                  <span>Text Size</span>
                  <span className={`font-mono tabular-nums ${theme === 'sepia' ? 'text-[#8a4f0a]' : 'text-amber-500'}`}>{fontSize}px</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setFontSize((s) => Math.max(14, s - 2))}
                    className={`flex-1 min-h-[40px] rounded-xl border text-xs font-bold ${getSubtleButtonClass()}`}
                  >
                    A-
                  </button>
                  <button
                    onClick={() => setFontSize(18)}
                    className={`px-3 min-h-[40px] rounded-xl border text-xs ${getSubtleButtonClass()}`}
                  >
                    Reset
                  </button>
                  <button
                    onClick={() => setFontSize((s) => Math.min(26, s + 2))}
                    className={`flex-1 min-h-[40px] rounded-xl border text-xs font-bold ${getSubtleButtonClass()}`}
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Line Spacing Adjuster */}
              <div className="space-y-2 mb-5">
                <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Line Spacing</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {SPACING_PRESETS.map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setLineHeight(opt.lineHeight)}
                      className={`min-h-[38px] rounded-xl text-xs font-medium border transition-all ${
                        lineHeight === opt.lineHeight
                          ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                          : getSubtleButtonClass()
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Family Switcher */}
              <div className="space-y-2 mb-5">
                <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Font Style</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'serif', label: 'Serif' },
                    { id: 'soft', label: 'Soft' },
                    { id: 'sans', label: 'Sans' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFontFamily(opt.id as 'serif' | 'sans' | 'soft')}
                      className={`min-h-[38px] rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                        fontFamily === opt.id
                          ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                          : getSubtleButtonClass()
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reading Width Switcher */}
              <div className="space-y-2 mb-5">
                <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Reading Width</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'narrow', label: 'Narrow' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'wide', label: 'Wide' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReadingWidth(opt.id as 'narrow' | 'medium' | 'wide')}
                      className={`min-h-[38px] rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                        readingWidth === opt.id
                          ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                          : getSubtleButtonClass()
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Late-Night Dimmer (Dark / OLED only) */}
              {(theme === 'dark' || theme === 'midnight') && (
                <div className="space-y-2 mb-5">
                  <div className={`flex justify-between items-center text-xs font-semibold ${getMutedTextClass()}`}>
                    <span>Night Dimmer</span>
                    <span className="tabular-nums text-amber-400">{dimmerLevel}%</span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={100}
                    step={5}
                    value={dimmerLevel}
                    onChange={(e) => setDimmerLevel(Number(e.target.value))}
                    aria-label="Late-night screen dimmer"
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              )}

              {/* Auto-Scroll Toggle */}
              <div className="space-y-2 mb-5">
                <div className={`flex justify-between items-center text-xs font-semibold ${getMutedTextClass()}`}>
                  <span>Auto-Scroll</span>
                  <button
                    onClick={() => setAutoScrollActive(!autoScrollActive)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      autoScrollActive
                        ? 'bg-emerald-500 text-slate-950'
                        : getSubtleButtonClass()
                    }`}
                  >
                    {autoScrollActive ? 'On' : 'Off'}
                  </button>
                </div>
                {autoScrollActive && (
                  <div className="flex gap-1.5 pt-1">
                    {[
                      { speed: 1, label: 'Slow' },
                      { speed: 2, label: 'Med' },
                      { speed: 3, label: 'Fast' },
                    ].map((opt) => (
                      <button
                        key={opt.speed}
                        onClick={() => setAutoScrollSpeed(opt.speed)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          autoScrollSpeed === opt.speed
                            ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                            : getSubtleButtonClass()
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Offline Save & Audio Narration */}
              <div className={`pt-3 border-t space-y-2.5 ${getDividerBorderClass()}`}>
                <div className={`flex items-center justify-between text-xs ${getMutedTextClass()}`}>
                  <span>Estimated remaining</span>
                  <span className="font-semibold text-amber-400 tabular-nums">{remainingReadLabel}</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleOffline}
                  className={`w-full min-h-[42px] flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all border cursor-pointer ${
                    savedOffline
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : getSubtleButtonClass()
                  }`}
                >
                  {savedOffline ? <Check className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                  <span>{savedOffline ? 'Saved for Offline' : 'Save for Offline'}</span>
                </button>
                <button
                  onClick={toggleSpeech}
                  className={`w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    isSpeaking
                      ? 'bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-500/20'
                      : getSubtleButtonClass()
                  }`}
                >
                  {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-500" />}
                  <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                </button>
              </div>
            </div>

            {/* Share Story Card */}
            <div className={`p-4 rounded-2xl border shadow-xl ${getContainerBg()}`}>
              <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 ${getMutedTextClass()}`}>
                Share this Story
              </h4>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyLink}
                  className={`flex-1 min-h-[44px] flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${getSubtleButtonClass()}`}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Link</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Read "${story.title}" by ${story.author} on StoryNest: ${window.location.href}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-950/60 border border-emerald-600/40 text-emerald-400 hover:bg-emerald-900/60 transition-colors"
                  title="Share on WhatsApp"
                  aria-label="Share on WhatsApp"
                >
                  <Share2 className="w-4 h-4" />
                </a>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MOBILE THUMB-ZONE READER BAR (< lg) — Instant Access Without Scroll */}
      {/* =================================================================== */}
      <nav
        aria-label="Mobile reader tools"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] px-2 border-t backdrop-blur-lg grid grid-cols-4 items-center gap-1 transition-colors ${getHeaderClasses()}`}
      >
        <button
          type="button"
          onClick={() => setMobileSheet(mobileSheet === 'chapters' ? null : 'chapters')}
          className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            mobileSheet === 'chapters' ? 'text-amber-500' : getMutedTextClass()
          }`}
        >
          <List className="w-4 h-4" />
          <span>Chapters</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSheet(mobileSheet === 'display' ? null : 'display')}
          className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            mobileSheet === 'display' ? 'text-amber-500' : getMutedTextClass()
          }`}
        >
          <Type className="w-4 h-4" />
          <span>Display</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileSheet(null);
            setShowPdfModal(true);
          }}
          className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-amber-500 transition-colors active:scale-95"
        >
          <FileText className="w-4 h-4" />
          <span>PDF View</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileSheet(null);
            openShareModal({ story });
          }}
          className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${getMutedTextClass()}`}
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Sheets for Chapters & Display Preferences */}
      <AnimatePresence>
        {mobileSheet && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSheet(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`relative z-10 w-full max-h-[78dvh] rounded-t-3xl border-t p-5 pb-7 overflow-y-auto shadow-2xl ${getContainerBg()}`}
            >
              {/* Drag Handle */}
              <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto mb-4" />

              {mobileSheet === 'chapters' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-serif-heading text-lg font-bold">Chapters</h3>
                      <p className={`text-xs ${getMutedTextClass()}`}>
                        {chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'} · {story.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border ${getSubtleButtonClass()}`}
                      aria-label="Close chapters"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {chapters.map((ch, idx) => {
                      const isActive = idx === currentChapterIndex;
                      return (
                        <button
                          key={ch.id}
                          onClick={() => {
                            setCurrentChapterIndex(idx);
                            setMobileSheet(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`w-full min-h-[48px] text-left px-3.5 py-3 rounded-xl text-sm transition-all flex items-center justify-between gap-3 border ${
                            isActive
                              ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                              : getSubtleButtonClass()
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`text-xs font-mono tabular-nums ${isActive ? 'text-slate-950 font-bold' : 'text-amber-500'}`}>
                              {ch.chapterNumber.toString().padStart(2, '0')}
                            </span>
                            <span className="truncate">{ch.chapterTitle}</span>
                          </div>
                          <span className="text-xs opacity-75 shrink-0">{ch.readTime || '4m'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {mobileSheet === 'display' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif-heading text-lg font-bold">Reading Display</h3>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border ${getSubtleButtonClass()}`}
                      aria-label="Close display settings"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Theme Selector */}
                  <div className="space-y-2">
                    <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Theme</label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { id: 'dark', label: 'Dark', bg: 'bg-[#070b14] text-slate-100 border-slate-700' },
                        { id: 'sepia', label: 'Sepia', bg: 'bg-[#f4e9d6] text-[#2b1f12] border-amber-400/70' },
                        { id: 'light', label: 'Light', bg: 'bg-white text-slate-900 border-slate-300' },
                        { id: 'midnight', label: 'OLED', bg: 'bg-black text-slate-200 border-slate-700' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTheme(t.id as ReaderTheme)}
                          className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-all ${t.bg} ${
                            theme === t.id ? 'ring-2 ring-amber-500 font-bold' : 'opacity-80'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font Size */}
                  <div className="space-y-2">
                    <div className={`flex justify-between items-center text-xs font-semibold ${getMutedTextClass()}`}>
                      <span>Text Size</span>
                      <span className="font-mono tabular-nums text-amber-500">{fontSize}px</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFontSize((s) => Math.max(14, s - 2))}
                        className={`min-h-[44px] rounded-xl border text-sm font-bold ${getSubtleButtonClass()}`}
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        onClick={() => setFontSize(18)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold ${getSubtleButtonClass()}`}
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setFontSize((s) => Math.min(26, s + 2))}
                        className={`min-h-[44px] rounded-xl border text-sm font-bold ${getSubtleButtonClass()}`}
                      >
                        A+
                      </button>
                    </div>
                  </div>

                  {/* Line Spacing */}
                  <div className="space-y-2">
                    <label className={`text-xs font-semibold ${getMutedTextClass()}`}>Line Spacing</label>
                    <div className="grid grid-cols-3 gap-2">
                      {SPACING_PRESETS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setLineHeight(opt.lineHeight)}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold ${
                            lineHeight === opt.lineHeight
                              ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                              : getSubtleButtonClass()
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Audio & Auto-Scroll */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={toggleSpeech}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                        isSpeaking ? 'bg-rose-500 text-white border-rose-500' : getSubtleButtonClass()
                      }`}
                    >
                      {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-500" />}
                      <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAutoScrollActive(!autoScrollActive)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                        autoScrollActive ? 'bg-emerald-500 text-slate-950 border-emerald-500' : getSubtleButtonClass()
                      }`}
                    >
                      <span>Auto-Scroll: {autoScrollActive ? 'On' : 'Off'}</span>
                    </button>
                  </div>

                  {/* Direct Full-Screen PDF link */}
                  <div className={`pt-3 border-t flex gap-2 ${getDividerBorderClass()}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheet(null);
                        navigate(`pdf-reader:${story.id}`);
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <FileText className="w-4 h-4" />
                      <span>Open Full-Screen PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadOriginalPdf}
                      className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${getSubtleButtonClass()}`}
                    >
                      <Download className="w-4 h-4" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Report Story Modal (lazy-loaded only when opened) */}
      {showReportModal && (
        <Suspense fallback={null}>
          <ReportModal
            story={story}
            isOpen={showReportModal}
            onClose={() => setShowReportModal(false)}
          />
        </Suspense>
      )}

      {/* PDF E-Reader Modal (lazy-loaded only when opened) */}
      {showPdfModal && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-[#070b14]/90 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
              <p className="text-sm text-slate-300 font-medium">Opening PDF Viewer...</p>
            </div>
          }
        >
          <PdfViewerModal
            story={story}
            isOpen={showPdfModal}
            onClose={() => setShowPdfModal(false)}
          />
        </Suspense>
      )}

      {/* Floating Quote Selection Pill — docked cleanly above bottom bar on mobile */}
      {activeQuote && !quoteModalOpen && (
        <div
          data-quote-toolbar="true"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-8 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-1.5 px-2.5 py-2 rounded-full bg-[#0b111e]/95 border border-amber-500/45 shadow-2xl backdrop-blur-xl max-w-[calc(100vw-1.5rem)]"
        >
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              const quoteText = activeQuote;
              const cleanUrl = `${SITE_URL}/read/${encodeURIComponent(story.id)}`;
              try {
                await copyTextWithFallback(
                  `"${quoteText}"\n— ${story.author}, ${story.title}\n${cleanUrl}`
                );
                addToast('Quote copied', 'success');
              } catch (err) {
                console.error('Failed to copy quote from selection toolbar:', err);
                addToast('Could not copy quote.', 'error');
              } finally {
                setActiveQuote('');
                window.getSelection()?.removeAllRanges();
              }
            }}
            className="min-h-[36px] px-3.5 rounded-full text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap transition-colors cursor-pointer"
          >
            Copy Quote
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const cleanHandle = authorUser?.username
                ? `@${authorUser.username.replace(/^@/, '')}`
                : undefined;
              const snapshot: SavedQuoteSnapshot = {
                text: activeQuote,
                storyTitle: story.title,
                authorName: story.author,
                authorHandle: cleanHandle,
                url: `${SITE_URL}/read/${encodeURIComponent(story.id)}`,
              };
              setSavedQuote(snapshot);
              setQuoteModalOpen(true);
              setActiveQuote('');
              window.getSelection()?.removeAllRanges();
            }}
            className="min-h-[36px] px-4 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            Share Card
          </button>
        </div>
      )}

      {/* Docked Read Aloud Mini-Player */}
      <AudioMiniPlayer
        isOpen={audioPlayerOpen}
        isPlaying={isSpeaking}
        currentIndex={audioParagraphIndex}
        totalParagraphs={chapterParagraphs.length}
        rate={audioRate}
        selectedVoiceURI={selectedVoiceURI}
        onTogglePlay={toggleSpeech}
        onStop={stopSpeech}
        onPrev={() => speakParagraphAt(Math.max(0, audioParagraphIndex - 1))}
        onNext={() => speakParagraphAt(Math.min(chapterParagraphs.length - 1, audioParagraphIndex + 1))}
        onRateChange={(newRate) => {
          setAudioRate(newRate);
          if (isSpeaking) speakParagraphAt(audioParagraphIndex, newRate);
        }}
        onVoiceChange={(uri) => {
          setSelectedVoiceURI(uri);
          if (isSpeaking) speakParagraphAt(audioParagraphIndex, audioRate, uri);
        }}
        onClose={() => {
          stopSpeech();
          setAudioPlayerOpen(false);
        }}
      />

      {/* Branded Quote Share Card Modal */}
      <QuoteShareModal
        isOpen={quoteModalOpen && Boolean(savedQuote)}
        quote={savedQuote?.text || ''}
        storyTitle={savedQuote?.storyTitle || story.title}
        author={savedQuote?.authorName || story.author}
        authorHandle={savedQuote?.authorHandle}
        storyUrl={savedQuote?.url || `${SITE_URL}/read/${encodeURIComponent(story.id)}`}
        onClose={() => {
          setQuoteModalOpen(false);
          setSavedQuote(null);
          setActiveQuote('');
        }}
      />
    </div>
  );
};
