import { Story, Chapter } from '../types';
import { isCoverOrMetadataPage } from './manuscriptParser';

const WORDS_PER_MINUTE = 215;

export function countWords(text?: string): number {
  if (!text) return 0;
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function getCleanedChapters(story: Story | null | undefined): Chapter[] {
  if (!story) return [];
  const raw = Array.isArray(story.chapters) ? story.chapters : [];
  const nonEmpty = raw.filter((ch) => (ch?.content || '').trim().length > 0);
  if (nonEmpty.length > 0) {
    const filtered =
      nonEmpty.length > 1
        ? nonEmpty.filter((ch, idx) => !isCoverOrMetadataPage(ch.content || '', idx))
        : nonEmpty;
    return filtered.length > 0 ? filtered : nonEmpty;
  }
  if (story.extractedText && story.extractedText.trim().length > 0) {
    return [
      {
        id: `${story.id}-ch-1`,
        storyId: story.id,
        chapterNumber: 1,
        chapterTitle: story.title || 'Chapter 1',
        content: story.extractedText.trim(),
        wordCount: countWords(story.extractedText),
      },
    ];
  }
  return [];
}

export function getStoryWordCount(story: Story | null | undefined): number {
  if (!story) return 0;
  const chapters = getCleanedChapters(story);
  if (chapters.length > 0) {
    return chapters.reduce((sum, ch) => sum + (ch.wordCount || countWords(ch.content)), 0);
  }
  if (story.extractedText) {
    return countWords(story.extractedText);
  }
  if (story.pageCount) {
    return story.pageCount * 220;
  }
  return countWords(story.description);
}

export function getChapterReadMinutes(chapter: Chapter | null | undefined): number {
  if (!chapter) return 1;
  const words = chapter.wordCount || countWords(chapter.content);
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function getStoryReadMinutes(story: Story | null | undefined): number {
  const words = getStoryWordCount(story);
  if (words <= 0) return 1;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function formatReadTime(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

export function getStoryRemainingMinutes(
  story: Story | null | undefined,
  progressPercent: number = 0
): number {
  const total = getStoryReadMinutes(story);
  const pct = Math.min(100, Math.max(0, progressPercent));
  if (pct >= 98) return 0;
  return Math.max(1, Math.ceil(total * (1 - pct / 100)));
}

export function getSeriesStats(stories: Story[]) {
  const totalChapters = stories.reduce((sum, s) => {
    const cleaned = getCleanedChapters(s);
    return sum + Math.max(cleaned.length, s.pdfUrl && cleaned.length === 0 ? 1 : 0);
  }, 0);
  const totalMinutes = stories.reduce((sum, s) => sum + getStoryReadMinutes(s), 0);
  const totalWords = stories.reduce((sum, s) => sum + getStoryWordCount(s), 0);
  return {
    partCount: stories.length,
    totalChapters,
    totalMinutes,
    totalWords,
    formattedReadTime: formatReadTime(totalMinutes),
  };
}

export function getStoryFormatLabel(story: Story | null | undefined): string {
  if (!story) return 'Story';
  const chapters = getCleanedChapters(story);
  if (story.pdfUrl && chapters.length <= 1) return 'PDF';
  if (chapters.length > 1) return `${chapters.length} Chapters`;
  if (chapters.length === 1) return '1 Chapter';
  return story.pdfUrl ? 'PDF' : 'Story';
}

// Offline Story Cache (IndexedDB with localStorage fallback)
const OFFLINE_STORIES_KEY = 'storynest_offline_stories_v1';

export function getOfflineStoryIds(): string[] {
  try {
    const raw = localStorage.getItem(OFFLINE_STORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? Object.keys(parsed) : [];
  } catch {
    return [];
  }
}

export function isStorySavedOffline(storyId: string): boolean {
  return getOfflineStoryIds().includes(storyId);
}

export function saveStoryOffline(story: Story): boolean {
  try {
    const raw = localStorage.getItem(OFFLINE_STORIES_KEY);
    const map: Record<string, { story: Story; savedAt: string }> = raw ? JSON.parse(raw) : {};
    map[story.id] = {
      story: {
        ...story,
        chapters: story.chapters || [],
      },
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(OFFLINE_STORIES_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

export function removeStoryOffline(storyId: string): void {
  try {
    const raw = localStorage.getItem(OFFLINE_STORIES_KEY);
    if (!raw) return;
    const map: Record<string, unknown> = JSON.parse(raw);
    delete map[storyId];
    localStorage.setItem(OFFLINE_STORIES_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getOfflineStory(storyId: string): Story | null {
  try {
    const raw = localStorage.getItem(OFFLINE_STORIES_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    return map?.[storyId]?.story || null;
  } catch {
    return null;
  }
}
