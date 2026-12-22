import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Story, StoryReflection } from '../types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  BookOpen,
  Layers,
  BarChart3,
  MessageSquare,
  Plus,
  ArrowUp,
  ArrowDown,
  Eye,
  Heart,
  Bookmark,
  Trash2,
  Share2,
  Pin,
  EyeOff,
  Reply,
  Globe,
  Clock,
  FileEdit,
} from 'lucide-react';
import { getCleanedChapters, getStoryReadMinutes, formatReadTime } from '../utils/readingStats';

interface CreatorStudioPageProps {
  navigate: (route: string) => void;
}

type StudioTab = 'stories' | 'series' | 'analytics' | 'reflections';

export const CreatorStudioPage: React.FC<CreatorStudioPageProps> = ({ navigate }) => {
  const {
    currentUser,
    stories,
    series,
    deleteStory,
    updateStoryStatus,
    openShareModal,
    getStoriesForSeries,
    reorderSeriesStories,
    updateSeries,
    replyToReflection,
    togglePinReflection,
    toggleHideReflection,
    setShowAuthModal,
    setAuthModalMode,
    addToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<StudioTab>('stories');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'pending'>('all');
  const [authorReflections, setAuthorReflections] = useState<StoryReflection[]>([]);
  const [loadingReflections, setLoadingReflections] = useState(false);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [releaseNotes, setReleaseNotes] = useState<Record<string, string>>({});

  const myStories = useMemo(() => {
    if (!currentUser) return [];
    const isAdmin = currentUser.role === 'admin';
    return stories
      .filter((s) =>
        isAdmin
          ? true
          : s.authorId === currentUser.id ||
            (currentUser.uid && s.authorId === currentUser.uid) ||
            (s.author && s.author.toLowerCase() === (currentUser.displayName || currentUser.name || '').toLowerCase())
      )
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  }, [stories, currentUser]);

  const filteredStories = useMemo(() => {
    if (statusFilter === 'all') return myStories;
    return myStories.filter((s) => s.status === statusFilter);
  }, [myStories, statusFilter]);

  const mySeries = useMemo(() => {
    if (!currentUser) return [];
    const isAdmin = currentUser.role === 'admin';
    return series.filter((sr) => isAdmin || sr.authorId === currentUser.id || sr.authorId === currentUser.uid);
  }, [series, currentUser]);

  const myStoryIds = useMemo(() => new Set(myStories.map((s) => s.id)), [myStories]);

  // Fetch reflections across author's stories when Reflections tab or Analytics opens
  useEffect(() => {
    if ((activeTab !== 'reflections' && activeTab !== 'analytics') || myStories.length === 0) return;
    let cancelled = false;
    setLoadingReflections(true);
    const load = async () => {
      try {
        const ids = myStories.slice(0, 10).map((s) => s.id);
        const snap = await getDocs(query(collection(db, 'reflections'), where('storyId', 'in', ids)));
        if (cancelled) return;
        const rows: StoryReflection[] = [];
        snap.forEach((d) => rows.push({ ...(d.data() as StoryReflection), id: d.id }));
        rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setAuthorReflections(rows);
      } catch {
        // Fallback silently if index/quota prevents query
      } finally {
        if (!cancelled) setLoadingReflections(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [activeTab, myStories]);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-serif-heading text-3xl font-semibold text-white">Creator Studio</h1>
        <p className="text-sm text-slate-400">
          Sign in to manage your published stories, drafts, series order, analytics, and reader reflections.
        </p>
        <button
          type="button"
          onClick={() => {
            setAuthModalMode('login');
            setShowAuthModal(true);
          }}
          className="min-h-[46px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const totalViews = myStories.reduce((sum, s) => sum + (s.views || 0), 0);
  const totalLikes = myStories.reduce((sum, s) => sum + (s.likes || 0), 0);
  const publishedCount = myStories.filter((s) => s.status === 'published').length;
  const draftCount = myStories.filter((s) => s.status === 'draft').length;
  const pendingCount = myStories.filter((s) => s.status === 'pending').length;

  const handleMoveEpisode = async (seriesId: string, list: Story[], index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    await reorderSeriesStories(
      seriesId,
      next.map((s) => s.id)
    );
  };

  const handleSaveReleaseNote = async (seriesId: string) => {
    const note = (releaseNotes[seriesId] ?? '').trim();
    await updateSeries(seriesId, { releaseNote: note });
  };

  const handlePostReply = async (reflectionId: string) => {
    if (!replyDraft.trim()) return;
    const ok = await replyToReflection(reflectionId, replyDraft.trim());
    if (ok) {
      setAuthorReflections((prev) =>
        prev.map((r) =>
          r.id === reflectionId
            ? {
                ...r,
                authorReply: {
                  content: replyDraft.trim(),
                  authorName: currentUser.displayName || currentUser.name || 'Author',
                  authorAvatar: currentUser.avatar || currentUser.photoURL,
                  authorId: currentUser.id,
                  createdAt: new Date().toISOString(),
                },
              }
            : r
        )
      );
      setReplyDraft('');
      setReplyingId(null);
    }
  };

  const handlePinToggle = async (r: StoryReflection) => {
    const next = await togglePinReflection(r.id);
    setAuthorReflections((prev) => prev.map((item) => (item.id === r.id ? { ...item, isPinned: next } : item)));
  };

  const handleHideToggle = async (r: StoryReflection) => {
    const next = await toggleHideReflection(r.id);
    setAuthorReflections((prev) => prev.map((item) => (item.id === r.id ? { ...item, hidden: next } : item)));
  };

  const storyTitleById = (id: string) => myStories.find((s) => s.id === id)?.title || 'Story';

  const tabs: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'stories', label: `Stories (${myStories.length})`, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'series', label: `Series (${mySeries.length})`, icon: <Layers className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'reflections', label: 'Reflections', icon: <MessageSquare className="w-4 h-4" /> },
  ];

  // Top stories bar chart data (normalized)
  const topByViews = [...myStories].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 6);
  const maxViews = Math.max(1, ...topByViews.map((s) => s.views || 0));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8 min-h-[75vh]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">Author Workspace</p>
          <h1 className="font-serif-heading text-3xl sm:text-4xl font-semibold text-white tracking-tight mt-1">
            Creator Studio
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage stories, reorder series episodes, review performance, and reply to readers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('upload')}
          className="self-start sm:self-auto min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Story
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none border-b border-slate-800 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* STORIES TAB */}
      {activeTab === 'stories' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${myStories.length})` },
              { id: 'published', label: `Published (${publishedCount})` },
              { id: 'draft', label: `Drafts (${draftCount})` },
              { id: 'pending', label: `Under Review (${pendingCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id as typeof statusFilter)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredStories.length === 0 ? (
            <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-3">
              <FileEdit className="w-7 h-7 text-amber-400/70 mx-auto" />
              <p className="text-sm text-slate-400">No stories in this view yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredStories.map((story) => {
                const chapters = getCleanedChapters(story);
                const readMin = getStoryReadMinutes(story);
                return (
                  <div
                    key={story.id}
                    className="rounded-2xl bg-[#0c1322]/80 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center gap-4"
                  >
                    <img
                      src={story.coverImage}
                      alt={story.title}
                      onClick={() => navigate(`read:${story.id}`)}
                      className="w-16 h-22 object-cover rounded-xl shrink-0 cursor-pointer bg-slate-900"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif-heading text-base font-semibold text-white truncate">
                          {story.title}
                        </h3>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full capitalize ${
                            story.status === 'published'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : story.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {story.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        {story.genre} · {chapters.length || 1} {chapters.length === 1 ? 'chapter' : 'chapters'} · {formatReadTime(readMin)}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" /> {(story.views || 0).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3.5 h-3.5" /> {(story.likes || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`read:${story.id}`)}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openShareModal({ story })}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateStoryStatus(story.id, story.status === 'published' ? 'draft' : 'published')
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {story.status === 'published' ? <Clock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                        {story.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStory(story.id);
                          addToast('Story deleted.', 'info');
                        }}
                        aria-label={`Delete ${story.title}`}
                        className="min-h-[38px] w-[38px] rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SERIES TAB */}
      {activeTab === 'series' && (
        mySeries.length === 0 ? (
          <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-3">
            <Layers className="w-7 h-7 text-amber-400/70 mx-auto" />
            <p className="text-sm text-slate-400">
              No series yet. Group multi-part stories from the Publish page or Series screen.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {mySeries.map((sr) => {
              const episodes = getStoriesForSeries(sr.id);
              return (
                <div key={sr.id} className="rounded-2xl bg-[#0c1322]/80 border border-slate-800 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif-heading text-xl font-semibold text-white">{sr.title}</h3>
                      <p className="text-xs text-slate-400 capitalize mt-0.5">
                        {sr.status} · {episodes.length} {episodes.length === 1 ? 'episode' : 'episodes'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`series:${sr.id}`)}
                      className="self-start sm:self-auto min-h-[38px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium cursor-pointer"
                    >
                      View Series
                    </button>
                  </div>

                  {/* Release Note */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={releaseNotes[sr.id] ?? sr.releaseNote ?? ''}
                      onChange={(e) => setReleaseNotes((prev) => ({ ...prev, [sr.id]: e.target.value }))}
                      placeholder="Optional release note (e.g. New episodes every Sunday)"
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#070b14] border border-slate-800 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400/60"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveReleaseNote(sr.id)}
                      className="min-h-[40px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold cursor-pointer"
                    >
                      Save Note
                    </button>
                  </div>

                  {/* Reorder Episodes */}
                  <div className="space-y-2">
                    {episodes.map((ep, idx) => (
                      <div
                        key={ep.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#070b14] border border-slate-800/80"
                      >
                        <div className="min-w-0">
                          <p className="text-sm text-slate-200 truncate">
                            <span className="text-amber-400 font-semibold mr-2">Part {idx + 1}</span>
                            {ep.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {getCleanedChapters(ep).length || 1} chapters · {formatReadTime(getStoryReadMinutes(ep))}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveEpisode(sr.id, episodes, idx, -1)}
                            aria-label="Move episode up"
                            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === episodes.length - 1}
                            onClick={() => handleMoveEpisode(sr.id, episodes, idx, 1)}
                            aria-label="Move episode down"
                            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ANALYTICS TAB */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Reads', value: totalViews.toLocaleString(), icon: <Eye className="w-4 h-4 text-amber-400" /> },
              { label: 'Total Likes', value: totalLikes.toLocaleString(), icon: <Heart className="w-4 h-4 text-rose-400" /> },
              { label: 'Published Stories', value: publishedCount.toString(), icon: <BookOpen className="w-4 h-4 text-emerald-400" /> },
              { label: 'Reflections', value: authorReflections.length.toString(), icon: <MessageSquare className="w-4 h-4 text-sky-400" /> },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl bg-[#0c1322]/80 border border-slate-800 p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  {kpi.icon}
                  {kpi.label}
                </div>
                <p className="font-serif-heading text-2xl sm:text-3xl font-semibold text-white tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#0c1322]/80 border border-slate-800 p-6 space-y-4">
            <h2 className="font-serif-heading text-lg font-semibold text-white">Reads by Story</h2>
            {topByViews.length === 0 ? (
              <p className="text-sm text-slate-400">Publish a story to start seeing readership metrics.</p>
            ) : (
              <div className="space-y-3.5">
                {topByViews.map((s) => {
                  const pct = Math.max(4, Math.round(((s.views || 0) / maxViews) * 100));
                  return (
                    <div key={s.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-3">
                        <span className="text-slate-200 font-medium truncate">{s.title}</span>
                        <span className="text-slate-400 tabular-nums shrink-0">
                          {(s.views || 0).toLocaleString()} reads · {(s.likes || 0).toLocaleString()} likes
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REFLECTIONS INBOX */}
      {activeTab === 'reflections' && (
        loadingReflections ? (
          <p className="text-sm text-slate-400 py-8 text-center">Loading reader reflections…</p>
        ) : authorReflections.length === 0 ? (
          <div className="rounded-2xl bg-[#0c1322]/70 border border-slate-800 p-10 text-center space-y-3">
            <MessageSquare className="w-7 h-7 text-amber-400/70 mx-auto" />
            <p className="text-sm text-slate-400">
              Reader reflections on your stories will appear here so you can reply, pin favorites, or moderate.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {authorReflections.map((ref) => (
              <div
                key={ref.id}
                className={`rounded-2xl border p-4 space-y-3 ${
                  ref.hidden
                    ? 'bg-slate-900/40 border-slate-800/50 opacity-65'
                    : 'bg-[#0c1322]/80 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {ref.userName}
                      <span className="text-xs text-slate-500 font-normal ml-2">
                        on {storyTitleById(ref.storyId)}
                      </span>
                    </p>
                    <p className="text-sm text-slate-300 mt-1 leading-relaxed">{ref.content}</p>
                  </div>
                  {ref.isPinned && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 shrink-0">
                      Pinned
                    </span>
                  )}
                </div>

                {ref.authorReply && (
                  <div className="pl-3.5 border-l-2 border-amber-500/40 text-xs text-slate-300 space-y-0.5">
                    <p className="font-semibold text-amber-300">
                      {ref.authorReply.authorName} · AUTHOR
                    </p>
                    <p>{ref.authorReply.content}</p>
                  </div>
                )}

                {replyingId === ref.id ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write a warm reply as the author…"
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#070b14] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => handlePostReply(ref.id)}
                      className="min-h-[40px] px-4 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Post Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(null);
                        setReplyDraft('');
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(ref.id);
                        setReplyDraft(ref.authorReply?.content || '');
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Reply className="w-3.5 h-3.5" />
                      {ref.authorReply ? 'Edit Reply' : 'Reply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinToggle(ref)}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      {ref.isPinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleHideToggle(ref)}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      {ref.hidden ? 'Restore' : 'Hide'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
