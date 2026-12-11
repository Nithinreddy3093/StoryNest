import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Story, User } from '../types';
import { ContinuousPdfViewer } from '../components/ContinuousPdfViewer';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { AlertCircle, Loader2, Lock } from 'lucide-react';

interface PdfReaderPageProps {
  storyId: string;
  navigate: (route: string) => void;
}

export const PdfReaderPage: React.FC<PdfReaderPageProps> = ({ storyId, navigate }) => {
  const {
    stories,
    addToast,
    recordView,
    canViewUserStories,
    getUserByIdOrPenName,
    toggleFollowUser,
    getFollowStatus,
  } = useApp();

  const [story, setStory] = useState<Story | null>(() => {
    return stories.find((s) => s.id === storyId) || null;
  });
  const [authorUser, setAuthorUser] = useState<User | null>(null);
  const [isFetchingStory, setIsFetchingStory] = useState<boolean>(!story);
  const storiesRef = useRef(stories);
  storiesRef.current = stories;

  // Fetch story once per storyId if not in context
  useEffect(() => {
    let isMounted = true;
    const fetchStoryDoc = async () => {
      const cached = storiesRef.current.find((s) => s.id === storyId);
      if (cached) {
        setStory(cached);
        setIsFetchingStory(false);
        recordView(cached.id);
        getUserByIdOrPenName(cached.authorId || cached.author).then((u) => {
          if (isMounted) setAuthorUser(u);
        });
        return;
      }

      try {
        setIsFetchingStory(true);
        const storyRef = doc(db, 'stories', storyId);
        const snap = await getDoc(storyRef);
        if (snap.exists() && isMounted) {
          const loadedStory = { id: snap.id, ...snap.data() } as Story;
          setStory(loadedStory);
          recordView(loadedStory.id);
          getUserByIdOrPenName(loadedStory.authorId || loadedStory.author).then((u) => {
            if (isMounted) setAuthorUser(u);
          });
        } else if (isMounted) {
          setStory(null);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Error fetching story:', err);
          setStory(null);
        }
      } finally {
        if (isMounted) setIsFetchingStory(false);
      }
    };

    fetchStoryDoc();
    return () => {
      isMounted = false;
    };
  }, [storyId, recordView, getUserByIdOrPenName]);

  // Keep story metadata in sync if Firestore updates it
  useEffect(() => {
    const updated = stories.find((s) => s.id === storyId);
    if (updated) {
      setStory(updated);
      setIsFetchingStory(false);
    }
  }, [stories, storyId]);

  if (isFetchingStory) {
    return (
      <div className="min-h-dvh bg-[#070b14] text-slate-100 flex flex-col items-center justify-center p-6 space-y-4">
        <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
        <p className="text-sm text-slate-300 font-medium">Opening PDF Reader...</p>
      </div>
    );
  }

  // Story unavailable error state (NO SILENT FALLBACK)
  if (!story) {
    return (
      <div className="min-h-dvh bg-[#070b14] text-slate-100 flex items-center justify-center p-5">
        <div className="max-w-md w-full p-7 rounded-2xl bg-[#0b111e] border border-slate-800 text-center space-y-4 shadow-2xl">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="font-serif-heading text-xl font-bold">Story Unavailable</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            The requested story could not be found or has been removed.
          </p>
          <button
            onClick={() => navigate('stories')}
            className="min-h-[44px] px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm rounded-xl transition-colors"
          >
            Browse Stories
          </button>
        </div>
      </div>
    );
  }

  // Check private access permission
  const isAuthorPrivate =
    authorUser?.accountPrivacy === 'private' ||
    authorUser?.isPrivate === true ||
    story.authorId === 'user-private-1';
  const hasAccess = canViewUserStories(story.authorId, authorUser?.accountPrivacy, isAuthorPrivate);

  if (!hasAccess) {
    const authorFollowStatus = getFollowStatus(story.authorId);
    const authorHandle = authorUser?.username || story.author.toLowerCase().replace(/\s+/g, '_');

    return (
      <div className="min-h-dvh bg-[#070b14] text-slate-100 flex items-center justify-center p-5">
        <div className="max-w-lg w-full p-7 sm:p-8 rounded-3xl bg-[#0b111e] border border-slate-800 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-amber-400">Private PDF Edition</p>
            <h2 className="font-serif-heading text-2xl font-bold text-slate-100">
              "{story.title}"
            </h2>
            <p className="text-sm text-amber-400/90 font-mono">By @{authorHandle}</p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-sm mx-auto">
            Direct access to this PDF edition is protected. Follow @{authorHandle} to request access to this manuscript.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            {authorFollowStatus === 'pending' ? (
              <button
                onClick={() => toggleFollowUser(story.authorId)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-sm font-semibold hover:bg-amber-500/20 transition-all"
              >
                Follow Request Pending
              </button>
            ) : (
              <button
                onClick={() => toggleFollowUser(story.authorId)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                <span>Request to Follow @{authorHandle}</span>
              </button>
            )}

            <button
              onClick={() => navigate('stories')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold border border-slate-700 transition-colors"
            >
              Browse Library
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ContinuousPdfViewer
      story={story}
      mode="page"
      onBack={() => navigate(`read:${story.id}`)}
      onOpenWebReader={() => navigate(`read:${story.id}`)}
      onDownloadSuccess={() => addToast('PDF download initiated', 'success')}
      onDownloadError={() => addToast('Could not download PDF.', 'error')}
    />
  );
};
