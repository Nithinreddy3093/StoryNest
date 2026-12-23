import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
  limit,
  increment,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  fbSignOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  updatePassword,
  linkWithCredential,
  linkWithPopup,
  EmailAuthProvider,
  GoogleAuthProvider,
  OperationType,
  handleFirestoreError,
  FirebaseUser,
} from '../firebase';
import {
  Story,
  User,
  StoryReport,
  ContactSubmission,
  StoryGenre,
  StoryStatus,
  ReadingProgressItem,
  FollowRelation,
  AppNotification,
  StoryReflection,
  Series,
  SeriesStatus,
} from '../types';

export interface ToastMessage {
  id: string;
  message: string;
  type?: 'success' | 'info' | 'warning' | 'error';
}

export interface AuthResult {
  success: boolean;
  errorCode?: string;
  errorMessage?: string;
}

interface AppContextType {
  // User & Auth
  currentUser: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  showAuthModal: boolean;
  setShowAuthModal: (show: boolean) => void;
  authModalMode: 'login' | 'signup' | 'forgot';
  setAuthModalMode: (mode: 'login' | 'signup' | 'forgot') => void;
  authErrorCode: string | null;
  setAuthErrorCode: (code: string | null) => void;
  authErrorMessage: string | null;
  setAuthErrorMessage: (msg: string | null) => void;
  pendingGoogleLinkEmail: string | null;
  clearPendingGoogleLink: () => void;
  login: (email: string, password?: string, role?: 'admin' | 'author' | 'reader') => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  signup: (name: string, email: string, password?: string, role?: 'author' | 'reader', username?: string) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  linkPasswordToAccount: (password: string) => Promise<boolean>;
  linkGoogleToAccount: () => Promise<boolean>;
  getLinkedProviders: () => string[];
  logout: () => Promise<void>;
  updateUserProfile: (data: Partial<User>) => Promise<boolean>;
  deleteAccount: () => Promise<void>;

  // Social & Follow System
  follows: FollowRelation[];
  toggleFollowUser: (targetUserId: string) => Promise<boolean>;
  getFollowStatus: (targetUserId: string) => 'following' | 'pending' | 'none';
  isFollowingUser: (targetUserId: string) => boolean;
  hasPendingFollowRequest: (targetUserId: string) => boolean;
  getFollowers: (userId: string) => FollowRelation[];
  getFollowerUserIds: (userId: string) => string[];
  getFollowing: (userId: string) => FollowRelation[];
  getFollowingUserIds: (userId: string) => string[];
  getFollowRequests: (userId: string) => FollowRelation[];
  getFollowRequestUserIds: (userId: string) => string[];
  acceptFollowRequest: (requesterId: string) => Promise<void>;
  rejectFollowRequest: (requesterId: string) => Promise<void>;
  canViewUserStories: (authorId: string, authorAccountPrivacy?: string, isAuthorPrivate?: boolean) => boolean;
  getUserByIdOrPenName: (idOrPenName: string) => Promise<User | null>;
  getUserByUsername: (username: string) => Promise<User | null>;
  isUsernameAvailable: (username: string, currentUserId?: string) => Promise<boolean>;

  // Notifications
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;

  // Share Modal State
  shareModalData: { story?: Story | null; user?: User | null; isOpen: boolean };
  openShareModal: (item: { story?: Story; user?: User }) => void;
  closeShareModal: () => void;

  // Search & Global filters
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Stories
  stories: Story[];
  storiesLoading: boolean;
  addStory: (story: Story | Partial<Story>) => Promise<Story>;
  updateStoryStatus: (storyId: string, status: StoryStatus, reason?: string) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;

  // Series
  series: Series[];
  seriesLoading: boolean;
  createSeries: (data: {
    title: string;
    description?: string;
    coverUrl?: string;
    status?: SeriesStatus;
    visibility?: 'public' | 'private' | 'unlisted';
  }) => Promise<Series>;
  updateSeries: (seriesId: string, updates: Partial<Series>) => Promise<void>;
  deleteSeries: (seriesId: string) => Promise<void>;
  addStoryToSeries: (storyId: string, seriesId: string, seriesPart?: number) => Promise<void>;
  removeStoryFromSeries: (storyId: string) => Promise<void>;
  reorderSeriesStories: (seriesId: string, orderedStoryIds: string[]) => Promise<void>;
  getSeriesById: (seriesId: string) => Series | undefined;
  getStoriesForSeries: (seriesId: string) => Story[];
  getSeriesForAuthor: (authorId: string) => Series[];
  toggleFollowSeries: (seriesId: string) => Promise<boolean>;
  isFollowingSeries: (seriesId: string) => boolean;

  // Interactions
  toggleBookmark: (storyId: string) => Promise<boolean>;
  isBookmarked: (storyId: string) => boolean;
  removeBookmark: (storyId: string) => Promise<void>;
  toggleLike: (storyId: string) => Promise<boolean>;
  isLiked: (storyId: string) => boolean;
  recordView: (storyId: string) => Promise<void>;

  // Reader Reflections & Comments
  reflections: StoryReflection[];
  reflectionsLoading: boolean;
  subscribeToStoryReflections: (storyId: string | null) => void;
  addReflection: (
    storyId: string,
    content: string,
    guestName?: string,
    options?: { isSpoiler?: boolean }
  ) => Promise<StoryReflection | null>;
  deleteReflection: (reflectionId: string) => Promise<boolean>;
  toggleLikeReflection: (reflectionId: string) => Promise<boolean>;
  replyToReflection: (reflectionId: string, replyContent: string) => Promise<boolean>;
  togglePinReflection: (reflectionId: string) => Promise<boolean>;
  toggleHideReflection: (reflectionId: string) => Promise<boolean>;
  getStoryReflections: (storyId: string) => StoryReflection[];

  // Reading Progress
  readingProgress: Record<string, ReadingProgressItem>;
  updateReadingProgress: (
    storyId: string,
    currentChapterOrId: number | string,
    progressPercentage?: number,
    options?: { scrollPercent?: number; completed?: boolean; chapterIndex?: number }
  ) => Promise<void>;
  resetReadingProgress: (storyId: string) => Promise<void>;
  getStoryProgress: (storyId: string) => number;

  // Reports and Moderation
  reports: StoryReport[];
  submitReport: (storyId: string, storyTitle: string, reason: StoryReport['reason'], details: string) => Promise<void>;
  updateReportStatus: (reportId: string, status: StoryReport['status']) => Promise<void>;
  resolveReport: (reportId: string, status: StoryReport['status']) => Promise<void>;

  // Contact
  contacts: ContactSubmission[];
  contactMessages: ContactSubmission[];
  submitContact: (name: string, email: string, subject: string, message: string) => Promise<void>;

  // Toast Notifications
  toasts: ToastMessage[];
  addToast: (message: string, type?: ToastMessage['type']) => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORIES_CACHE_KEY = 'storynest_stories_fast_cache_v1';
const SERIES_CACHE_KEY = 'storynest_series_fast_cache_v1';
const GUEST_PROGRESS_KEY = 'storynest_guest_progress_v1';
const GUEST_FOLLOWED_SERIES_KEY = 'storynest_followed_series_v1';
const USER_CACHE_TTL_MS = 5 * 60 * 1000;

function readGuestProgress(): Record<string, ReadingProgressItem> {
  try {
    const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeGuestProgress(map: Record<string, ReadingProgressItem>) {
  try {
    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function readGuestFollowedSeries(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_FOLLOWED_SERIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readCachedArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedStories(items: Story[]) {
  try {
    const lightweight = items.slice(0, 40).map((s) => {
      const { extractedText: _omit, ...rest } = s;
      return rest;
    });
    const serialized = JSON.stringify(lightweight);
    if (serialized.length < 1_500_000) {
      localStorage.setItem(STORIES_CACHE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function writeCachedSeries(items: Series[]) {
  try {
    const serialized = JSON.stringify(items.slice(0, 40));
    if (serialized.length < 400_000) {
      localStorage.setItem(SERIES_CACHE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Auth state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Instant fast-start hydration from last Firestore snapshot (overwritten by live listener)
  const initialCachedStories = useMemo(() => readCachedArray<Story>(STORIES_CACHE_KEY), []);
  const initialCachedSeries = useMemo(() => readCachedArray<Series>(SERIES_CACHE_KEY), []);

  // Core collections state - ZERO mock data, purely from Firestore
  const [stories, setStories] = useState<Story[]>(initialCachedStories);
  const [storiesLoading, setStoriesLoading] = useState(initialCachedStories.length === 0);
  const [series, setSeries] = useState<Series[]>(initialCachedSeries);
  const [seriesLoading, setSeriesLoading] = useState(initialCachedSeries.length === 0);
  const [reflections, setReflections] = useState<StoryReflection[]>([]);
  const [reflectionsLoading, setReflectionsLoading] = useState(false);
  const [activeReflectionStoryId, setActiveReflectionStoryId] = useState<string | null>(null);
  const [follows, setFollows] = useState<FollowRelation[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [reports, setReports] = useState<StoryReport[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactSubmission[]>([]);

  // Stable refs & user lookup cache to prevent redundant Firestore reads and spinner loops
  const currentUserRef = useRef<User | null>(currentUser);
  currentUserRef.current = currentUser;
  const userCacheRef = useRef<Map<string, { user: User | null; ts: number }>>(new Map());
  const userInFlightRef = useRef<Map<string, Promise<User | null>>>(new Map());

  // UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);
  const [pendingGoogleLinkEmail, setPendingGoogleLinkEmail] = useState<string | null>(null);
  const pendingGoogleCredRef = useRef<ReturnType<typeof GoogleAuthProvider.credentialFromError> | null>(null);
  const [guestProgress, setGuestProgress] = useState<Record<string, ReadingProgressItem>>(() => readGuestProgress());
  const [cloudProgress, setCloudProgress] = useState<Record<string, ReadingProgressItem>>({});
  const [guestFollowedSeries, setGuestFollowedSeries] = useState<string[]>(() => readGuestFollowedSeries());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastToastRef = useRef<{ msg: string; ts: number }>({ msg: '', ts: 0 });
  const lastProgressWriteRef = useRef<Record<string, number>>({});

  const clearPendingGoogleLink = useCallback(() => {
    setPendingGoogleLinkEmail(null);
    pendingGoogleCredRef.current = null;
  }, []);

  const subscribeToStoryReflections = useCallback((storyId: string | null) => {
    setActiveReflectionStoryId(storyId);
  }, []);

  // Toast Helper (deduplicates identical active messages)
  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const clean = message.trim();
    if (!clean) return;
    const now = Date.now();
    if (lastToastRef.current.msg === clean && now - lastToastRef.current.ts < 3000) {
      return;
    }
    lastToastRef.current = { msg: clean, ts: now };

    const id = now.toString() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => {
      if (prev.some((t) => t.message === clean)) {
        return prev;
      }
      return [...prev.slice(-2), { id, message: clean, type }];
    });
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  }, [removeToast]);

  // Helper: derive clean and unique username from email or display name
  const generateUniqueUsername = async (nameOrEmail: string, excludeUid?: string): Promise<string> => {
    const raw = (nameOrEmail || 'reader')
      .toLowerCase()
      .split('@')[0]
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 20);
    
    const base = raw.length >= 3 ? raw : `${raw || 'user'}_reader`;
    
    // Check if base username is already available
    const baseAvail = await isUsernameAvailable(base, excludeUid);
    if (baseAvail) return base;

    // Suffix checks
    for (let i = 1; i <= 50; i++) {
      const candidate = `${base.slice(0, 20)}_${i}`;
      const avail = await isUsernameAvailable(candidate, excludeUid);
      if (avail) return candidate;
    }

    return `${base.slice(0, 16)}_${Math.floor(1000 + Math.random() * 9000)}`;
  };

  // 1. Firebase Auth listener + Redirect Result handling
  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          addToast(`Welcome back, ${result.user.displayName || 'Reader'}.`, 'success');
          setShowAuthModal(false);
        }
      })
      .catch((error: any) => {
        const code = error?.code || '';
        if (code === 'auth/account-exists-with-different-credential') {
          const cred = GoogleAuthProvider.credentialFromError(error);
          const email = error?.customData?.email || null;
          if (cred) {
            pendingGoogleCredRef.current = cred;
            setPendingGoogleLinkEmail(email);
          }
          setAuthErrorCode(code);
          setAuthErrorMessage(
            'An account with this email already uses a password. Sign in with your password once and we will link Google automatically.'
          );
          setAuthModalMode('login');
          setShowAuthModal(true);
        } else if (code && code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          console.warn('Google redirect sign-in notice:', code);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (fbUser) {
        setShowAuthModal(false);
        const isAdmin = fbUser.email?.toLowerCase() === 'mudiyamnamitha7@gmail.com';
        try {
          const userDocRef = doc(db, 'users', fbUser.uid);
          const userSnap = await getDoc(userDocRef);

          if (isAdmin) {
            try {
              const adminDocRef = doc(db, 'admins', fbUser.uid);
              await setDoc(
                adminDocRef,
                { email: fbUser.email, role: 'admin', createdAt: new Date().toISOString() },
                { merge: true }
              );
            } catch {
              // Admin record note
            }
          }

          if (userSnap.exists()) {
            const data = userSnap.data() as User;
            const finalUser: User = {
              ...data,
              id: fbUser.uid,
              role: isAdmin ? 'admin' : (data.role || 'reader'),
              displayName: data.displayName || data.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'StoryNest User',
              name: data.name || data.displayName || fbUser.displayName || fbUser.email?.split('@')[0] || 'StoryNest User',
              email: fbUser.email || data.email || '',
              photoURL: fbUser.photoURL || data.photoURL || data.avatar || null,
              avatar: data.avatar || fbUser.photoURL || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=300&auto=format&fit=crop',
              accountPrivacy: data.accountPrivacy || (data.isPrivate ? 'private' : 'public'),
              isPrivate: data.accountPrivacy === 'private' || !!data.isPrivate,
              followers: Array.isArray(data.followers) ? data.followers : [],
              following: Array.isArray(data.following) ? data.following : [],
              followRequests: Array.isArray(data.followRequests) ? data.followRequests : [],
              followedSeriesIds: Array.isArray(data.followedSeriesIds) ? data.followedSeriesIds : [],
              bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : (Array.isArray(data.bookmarkedStoryIds) ? data.bookmarkedStoryIds : []),
              bookmarkedStoryIds: Array.isArray(data.bookmarkedStoryIds) ? data.bookmarkedStoryIds : (Array.isArray(data.bookmarks) ? data.bookmarks : []),
              likedStoryIds: Array.isArray(data.likedStoryIds) ? data.likedStoryIds : [],
              readingHistory: Array.isArray(data.readingHistory) ? data.readingHistory : [],
              readingTheme: data.readingTheme || 'dark',
              fontSize: data.fontSize || 16,
              autoScroll: !!data.autoScroll,
            };
            setCurrentUser(finalUser);
          } else {
            const generatedUser = await generateUniqueUsername(fbUser.email || fbUser.displayName || 'user', fbUser.uid);
            const initialDisplayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'StoryNest User';
            const newUser: User = {
              id: fbUser.uid,
              name: initialDisplayName,
              displayName: initialDisplayName,
              username: generatedUser,
              penName: initialDisplayName,
              email: fbUser.email || '',
              photoURL: fbUser.photoURL || null,
              avatar: fbUser.photoURL || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=300&auto=format&fit=crop',
              role: isAdmin ? 'admin' : 'reader',
              bio: '',
              joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
              accountPrivacy: 'public',
              isPrivate: false,
              followers: [],
              following: [],
              followRequests: [],
              followedSeriesIds: [],
              bookmarks: [],
              bookmarkedStoryIds: [],
              likedStoryIds: [],
              readingHistory: [],
              readingTheme: 'dark',
              fontSize: 16,
              autoScroll: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            try {
              await setDoc(userDocRef, newUser);
            } catch (err) {
              console.warn('User creation Firestore note:', err);
            }
            setCurrentUser(newUser);
          }

          // Load synced reading progress subcollection
          try {
            const progressSnap = await getDocs(collection(db, 'users', fbUser.uid, 'readingProgress'));
            const loaded: Record<string, ReadingProgressItem> = {};
            progressSnap.forEach((pDoc) => {
              loaded[pDoc.id] = pDoc.data() as ReadingProgressItem;
            });
            setCloudProgress(loaded);
          } catch {
            // Subcollection rules may not be deployed yet — fall back to readingHistory array seamlessly
          }
        } catch {
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
        setCloudProgress({});
      }
    });

    return () => unsubscribe();
  }, [addToast]);

  // 2. Real-time stories listener from Firestore (bounded for speed & quota efficiency)
  useEffect(() => {
    const storiesQuery = query(collection(db, 'stories'), limit(100));
    const unsubscribe = onSnapshot(
      storiesQuery,
      (snapshot) => {
        const loadedStories: Story[] = [];
        snapshot.forEach((docSnap) => {
          const s = docSnap.data() as Story;
          loadedStories.push({
            ...s,
            id: docSnap.id,
            views: typeof s.views === 'number' ? s.views : 0,
            likes: typeof s.likes === 'number' ? s.likes : 0,
          });
        });
        setStories(loadedStories);
        setStoriesLoading(false);
        writeCachedStories(loadedStories);
      },
      (err) => {
        console.warn('Stories listener error:', err);
        setStoriesLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // 2b. Real-time series listener from Firestore (bounded)
  useEffect(() => {
    const seriesQuery = query(collection(db, 'series'), limit(60));
    const unsubscribe = onSnapshot(
      seriesQuery,
      (snapshot) => {
        const loadedSeries: Series[] = [];
        snapshot.forEach((docSnap) => {
          const s = docSnap.data() as Series;
          loadedSeries.push({
            ...s,
            id: docSnap.id,
            storyCount: typeof s.storyCount === 'number' ? s.storyCount : 0,
          });
        });
        setSeries(loadedSeries);
        setSeriesLoading(false);
        writeCachedSeries(loadedSeries);
      },
      (err) => {
        console.warn('Series listener error:', err);
        setSeriesLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // 3. Real-time follows listener from Firestore (bounded)
  useEffect(() => {
    const followsQuery = query(collection(db, 'follows'), limit(300));
    const unsubscribe = onSnapshot(
      followsQuery,
      (snapshot) => {
        const loadedFollows: FollowRelation[] = [];
        snapshot.forEach((docSnap) => {
          loadedFollows.push(docSnap.data() as FollowRelation);
        });
        setFollows(loadedFollows);
      },
      (err) => {
        console.warn('Follows listener note:', err);
      }
    );

    return () => unsubscribe();
  }, []);

  // 4. Real-time notifications listener for currentUser (bounded)
  useEffect(() => {
    if (!currentUser || !auth.currentUser) {
      setNotifications([]);
      return;
    }

    try {
      const notifsRef = collection(db, 'notifications');
      const q = query(notifsRef, where('recipientId', '==', currentUser.id), limit(50));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const list: AppNotification[] = [];
          snap.forEach((docSnap) => {
            list.push(docSnap.data() as AppNotification);
          });
          list.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setNotifications(list);
        },
        () => {
          setNotifications([]);
        }
      );
      return () => unsub();
    } catch {
      setNotifications([]);
    }
  }, [currentUser?.id]);

  // 5. Real-time reports listener for Admins
  useEffect(() => {
    if (!authReady || !firebaseUser || currentUser?.role !== 'admin') {
      setReports([]);
      return;
    }

    const reportsRef = collection(db, 'reports');
    const unsubscribe = onSnapshot(
      reportsRef,
      (snapshot) => {
        const loaded: StoryReport[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push(docSnap.data() as StoryReport);
        });
        setReports(loaded);
      },
      () => {
        setReports([]);
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, currentUser?.role]);

  // 6. Real-time contact messages listener for Admins
  useEffect(() => {
    if (!authReady || !firebaseUser || currentUser?.role !== 'admin') {
      setContactMessages([]);
      return;
    }

    const contactsRef = collection(db, 'contacts');
    const unsubscribe = onSnapshot(
      contactsRef,
      (snapshot) => {
        const loaded: ContactSubmission[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push(docSnap.data() as ContactSubmission);
        });
        setContactMessages(loaded);
      },
      () => {
        setContactMessages([]);
      }
    );

    return () => unsubscribe();
  }, [authReady, firebaseUser, currentUser?.role]);

  // 7. On-demand Reader Reflections listener (only active when reading a story)
  useEffect(() => {
    if (!activeReflectionStoryId) {
      setReflectionsLoading(false);
      return;
    }

    setReflectionsLoading(true);
    const reflectionsQuery = query(
      collection(db, 'reflections'),
      where('storyId', '==', activeReflectionStoryId),
      limit(100)
    );
    const unsubscribe = onSnapshot(
      reflectionsQuery,
      (snapshot) => {
        const loadedReflections: StoryReflection[] = [];
        snapshot.forEach((docSnap) => {
          const r = docSnap.data() as StoryReflection;
          loadedReflections.push({
            ...r,
            id: docSnap.id,
            likes: typeof r.likes === 'number' ? r.likes : 0,
            likedBy: Array.isArray(r.likedBy) ? r.likedBy : [],
          });
        });
        // Sort newest first
        loadedReflections.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setReflections(loadedReflections);
        setReflectionsLoading(false);
      },
      (err) => {
        console.warn('Reflections listener notice:', err);
        setReflectionsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [activeReflectionStoryId]);

  // Auth Methods
  const signInWithGoogle = async (): Promise<AuthResult> => {
    setAuthErrorCode(null);
    setAuthErrorMessage(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      addToast(`Welcome to StoryNest, ${user.displayName || 'Friend'}.`, 'success');
      setShowAuthModal(false);
      return { success: true };
    } catch (error: any) {
      const errorCode = error?.code || '';
      setAuthErrorCode(errorCode);

      if (errorCode === 'auth/popup-closed-by-user' || errorCode === 'auth/cancelled-popup-request') {
        // Silent cancel — user closed dialog intentionally
        return { success: false, errorCode };
      }

      if (errorCode === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return { success: true };
        } catch (redirectErr: any) {
          const msg = 'Your browser blocked Google Sign-In. Please allow popups for this site and try again.';
          setAuthErrorMessage(msg);
          return { success: false, errorCode: redirectErr?.code || errorCode, errorMessage: msg };
        }
      }

      if (errorCode === 'auth/unauthorized-domain') {
        const msg = 'Google Sign-In is temporarily unavailable on this domain. Please sign in with email and password, or contact support.';
        setAuthErrorMessage(msg);
        return { success: false, errorCode, errorMessage: msg };
      }

      if (errorCode === 'auth/account-exists-with-different-credential') {
        const cred = GoogleAuthProvider.credentialFromError(error);
        const email = error?.customData?.email || null;
        if (cred) {
          pendingGoogleCredRef.current = cred;
          setPendingGoogleLinkEmail(email);
        }
        const msg =
          'An account already exists with this email using a password. Sign in with your password below and we will connect Google automatically.';
        setAuthErrorMessage(msg);
        return { success: false, errorCode, errorMessage: msg };
      }

      const msg = 'We could not complete Google Sign-In right now. Please try again.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode, errorMessage: msg };
    }
  };

  const login = async (
    email: string,
    password?: string,
    _role: 'admin' | 'author' | 'reader' = 'reader'
  ): Promise<AuthResult> => {
    setAuthErrorCode(null);
    setAuthErrorMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      const msg = 'Please enter your email address.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/missing-email', errorMessage: msg };
    }
    if (!password) {
      const msg = 'Please enter your password.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/missing-password', errorMessage: msg };
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCredential.user;

      // Auto-link pending Google credential if user hit account-exists-with-different-credential
      if (pendingGoogleCredRef.current) {
        try {
          await linkWithCredential(fbUser, pendingGoogleCredRef.current);
          addToast('Google account connected to your StoryNest profile.', 'success');
        } catch (linkErr: any) {
          if (linkErr?.code !== 'auth/provider-already-linked') {
            console.warn('Pending Google link note:', linkErr?.code);
          }
        } finally {
          clearPendingGoogleLink();
        }
      }

      const isAdmin = fbUser.email?.toLowerCase() === 'mudiyamnamitha7@gmail.com';
      const userDocRef = doc(db, 'users', fbUser.uid);
      const snap = await getDoc(userDocRef);

      if (snap.exists()) {
        const data = snap.data() as User;
        const finalUser: User = {
          ...data,
          id: fbUser.uid,
          role: isAdmin ? 'admin' : (data.role || 'reader'),
        };
        setCurrentUser(finalUser);
        addToast(`Welcome back, ${finalUser.name || finalUser.displayName || 'Reader'}.`, 'success');
      } else {
        const generatedUser = await generateUniqueUsername(fbUser.email || fbUser.displayName || 'user', fbUser.uid);
        const initialDisplayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'StoryNest User';
        const newUser: User = {
          id: fbUser.uid,
          name: initialDisplayName,
          displayName: initialDisplayName,
          username: generatedUser,
          penName: initialDisplayName,
          email: fbUser.email || cleanEmail,
          photoURL: fbUser.photoURL || null,
          avatar: fbUser.photoURL || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=300&auto=format&fit=crop',
          role: isAdmin ? 'admin' : 'reader',
          bio: '',
          joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          accountPrivacy: 'public',
          isPrivate: false,
          followers: [],
          following: [],
          followRequests: [],
          followedSeriesIds: [],
          bookmarks: [],
          bookmarkedStoryIds: [],
          likedStoryIds: [],
          readingHistory: [],
          readingTheme: 'dark',
          fontSize: 16,
          autoScroll: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        try {
          await setDoc(userDocRef, newUser);
        } catch (setErr) {
          console.warn('User profile creation note:', setErr);
        }
        setCurrentUser(newUser);
        addToast(`Welcome to StoryNest, ${newUser.name}.`, 'success');
      }

      setShowAuthModal(false);
      return { success: true };
    } catch (error: any) {
      const errorCode = error?.code || '';
      setAuthErrorCode(errorCode);

      let userFriendlyMsg = 'We could not sign you in right now. Please try again.';
      if (
        errorCode === 'auth/user-not-found' ||
        errorCode === 'auth/wrong-password' ||
        errorCode === 'auth/invalid-credential'
      ) {
        userFriendlyMsg =
          "We couldn't sign you in with that email and password. If you previously signed up with Google, use Continue with Google above — or click Forgot password? to set or reset your StoryNest password.";
      } else if (errorCode === 'auth/invalid-email') {
        userFriendlyMsg = 'Please enter a valid email address.';
      } else if (errorCode === 'auth/user-disabled') {
        userFriendlyMsg = 'This account has been disabled. Please contact support.';
      } else if (errorCode === 'auth/too-many-requests') {
        userFriendlyMsg = 'Too many attempts. Please wait a few minutes or reset your password.';
      } else if (errorCode === 'auth/operation-not-allowed') {
        userFriendlyMsg = 'Email sign-in is currently unavailable. Please continue with Google.';
      } else if (errorCode === 'auth/account-exists-with-different-credential') {
        userFriendlyMsg = 'This email is already linked to Google. Please use Continue with Google above.';
      } else if (errorCode === 'auth/network-request-failed') {
        userFriendlyMsg = 'Connection lost. Check your internet and try again.';
      }

      setAuthErrorMessage(userFriendlyMsg);
      return { success: false, errorCode, errorMessage: userFriendlyMsg };
    }
  };

  const signup = async (
    name: string,
    email: string,
    password?: string,
    role: 'author' | 'reader' = 'reader',
    customUsername?: string
  ): Promise<AuthResult> => {
    setAuthErrorCode(null);
    setAuthErrorMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!cleanName) {
      const msg = 'Please enter your name.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/missing-name', errorMessage: msg };
    }
    if (!cleanEmail) {
      const msg = 'Please enter your email address.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/missing-email', errorMessage: msg };
    }
    if (!password || password.length < 6) {
      const msg = 'Choose a password with at least 6 characters.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/weak-password', errorMessage: msg };
    }

    const cleanUsername = customUsername
      ? customUsername.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_')
      : await generateUniqueUsername(cleanName || cleanEmail);

    const available = await isUsernameAvailable(cleanUsername);
    if (!available) {
      const msg = `Username @${cleanUsername} is already taken. Please try another.`;
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/username-taken', errorMessage: msg };
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = userCredential.user;

      if (cleanName) {
        try {
          await updateProfile(fbUser, { displayName: cleanName });
        } catch (pErr) {
          console.warn('Update profile note:', pErr);
        }
      }

      const isAdmin = cleanEmail === 'mudiyamnamitha7@gmail.com';
      const newUser: User = {
        id: fbUser.uid,
        name: cleanName || cleanEmail.split('@')[0],
        displayName: cleanName || cleanEmail.split('@')[0],
        username: cleanUsername,
        penName: cleanName || 'Author',
        email: cleanEmail,
        photoURL: null,
        avatar: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=300&auto=format&fit=crop',
        role: isAdmin ? 'admin' : role,
        bio: '',
        joinedDate: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        accountPrivacy: 'public',
        isPrivate: false,
        followers: [],
        following: [],
        followRequests: [],
        followedSeriesIds: [],
        bookmarks: [],
        bookmarkedStoryIds: [],
        likedStoryIds: [],
        readingHistory: [],
        readingTheme: 'dark',
        fontSize: 16,
        autoScroll: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const userDocRef = doc(db, 'users', fbUser.uid);
      await setDoc(userDocRef, newUser);

      if (isAdmin) {
        try {
          const adminDocRef = doc(db, 'admins', fbUser.uid);
          await setDoc(
            adminDocRef,
            { email: cleanEmail, role: 'admin', createdAt: new Date().toISOString() },
            { merge: true }
          );
        } catch {
          // admin doc note
        }
      }

      setCurrentUser(newUser);
      setShowAuthModal(false);
      addToast(`Welcome to StoryNest, @${newUser.username}.`, 'success');
      return { success: true };
    } catch (error: any) {
      const errorCode = error?.code || '';
      setAuthErrorCode(errorCode);

      let userMsg = 'Could not create your account right now. Please try again.';
      if (errorCode === 'auth/email-already-in-use') {
        userMsg = 'An account already exists with this email. Sign in instead, or continue with Google.';
      } else if (errorCode === 'auth/invalid-email') {
        userMsg = 'Please enter a valid email address.';
      } else if (errorCode === 'auth/weak-password') {
        userMsg = 'Please choose a stronger password (at least 6 characters).';
      } else if (errorCode === 'auth/operation-not-allowed') {
        userMsg = 'Email sign-up is currently unavailable. Please continue with Google.';
      } else if (errorCode === 'auth/account-exists-with-different-credential') {
        userMsg = 'This email is already linked to Google. Please continue with Google.';
      } else if (errorCode === 'auth/network-request-failed') {
        userMsg = 'Connection lost. Check your internet and try again.';
      }

      setAuthErrorMessage(userMsg);
      return { success: false, errorCode, errorMessage: userMsg };
    }
  };

  const resetPassword = async (email: string): Promise<AuthResult> => {
    setAuthErrorCode(null);
    setAuthErrorMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      const msg = 'Please enter your email address.';
      setAuthErrorMessage(msg);
      return { success: false, errorCode: 'auth/missing-email', errorMessage: msg };
    }

    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      const successMsg = `Check your inbox at ${cleanEmail} for a password reset link.`;
      return { success: true, errorMessage: successMsg };
    } catch (error: any) {
      const errorCode = error?.code || '';
      setAuthErrorCode(errorCode);

      let userMsg = 'Could not send reset email right now.';
      if (errorCode === 'auth/user-not-found') {
        userMsg = `If an account exists for ${cleanEmail}, we have sent a password reset link.`;
        return { success: true, errorCode, errorMessage: userMsg };
      } else if (errorCode === 'auth/invalid-email') {
        userMsg = 'Please enter a valid email address.';
      } else if (errorCode === 'auth/too-many-requests') {
        userMsg = 'Too many attempts. Please wait a minute before trying again.';
      } else if (errorCode === 'auth/operation-not-allowed') {
        userMsg = 'Password reset is currently unavailable.';
      }

      setAuthErrorMessage(userMsg);
      return { success: false, errorCode, errorMessage: userMsg };
    }
  };

  // Provider linking: Add Email/Password to Google Account
  const linkPasswordToAccount = async (password: string): Promise<boolean> => {
    if (!auth.currentUser || !auth.currentUser.email) {
      addToast('You must be signed in with an email to set an account password.', 'error');
      return false;
    }
    if (!password || password.length < 6) {
      addToast('Password must be at least 6 characters long.', 'warning');
      return false;
    }
    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
      await linkWithCredential(auth.currentUser, credential);
      addToast('Password successfully linked to your account! You can now sign in using Google or Email/Password.', 'success');
      return true;
    } catch (error: any) {
      console.error('Link password error:', error);
      const code = error?.code || '';
      if (code === 'auth/provider-already-linked') {
        try {
          await updatePassword(auth.currentUser, password);
          addToast('Account password updated successfully!', 'success');
          return true;
        } catch (updateErr: any) {
          addToast(updateErr.message || 'Failed to update password.', 'error');
          return false;
        }
      } else if (code === 'auth/credential-already-in-use') {
        addToast('This email/password credential is already in use by another account.', 'error');
      } else if (code === 'auth/requires-recent-login') {
        addToast('For security, please sign out and sign in again before linking a password.', 'warning');
      } else {
        addToast(error.message || 'Failed to link password.', 'error');
      }
      return false;
    }
  };

  // Provider linking: Add Google to Email/Password Account
  const linkGoogleToAccount = async (): Promise<boolean> => {
    if (!auth.currentUser) {
      addToast('You must be signed in to link Google.', 'error');
      return false;
    }
    try {
      await linkWithPopup(auth.currentUser, googleProvider);
      addToast('Google account successfully linked to your StoryNest profile!', 'success');
      return true;
    } catch (error: any) {
      const code = error?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        console.info('Google account linking dialog closed by user.');
        addToast('Google linking cancelled.', 'info');
        return false;
      }
      if (code === 'auth/provider-already-linked') {
        addToast('Google is already linked to this account.', 'info');
        return true;
      } else if (code === 'auth/credential-already-in-use') {
        addToast('This Google account is already associated with another user.', 'error');
        return false;
      }
      console.error('Link Google error:', error);
      addToast(error.message || 'Failed to link Google account.', 'error');
      return false;
    }
  };

  const getLinkedProviders = (): string[] => {
    if (!auth.currentUser) return [];
    return auth.currentUser.providerData.map((p) => p.providerId);
  };

  const logout = async () => {
    try {
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
    } catch (e) {
      console.warn('Firebase logout note:', e);
    }
    setCurrentUser(null);
    addToast('You have signed out of StoryNest.', 'info');
  };

  // Share Modal State
  const [shareModalData, setShareModalData] = useState<{
    story?: Story | null;
    user?: User | null;
    isOpen: boolean;
  }>({
    story: null,
    user: null,
    isOpen: false,
  });

  const openShareModal = (item: { story?: Story; user?: User }) => {
    setShareModalData({
      story: item.story || null,
      user: item.user || null,
      isOpen: true,
    });
  };

  const closeShareModal = () => {
    setShareModalData((prev) => ({ ...prev, isOpen: false }));
  };

  // Check username uniqueness in Firestore
  const isUsernameAvailable = async (
    username: string,
    currentUserId?: string
  ): Promise<boolean> => {
    const clean = username.toLowerCase().trim();
    if (!/^[a-z0-9_]{3,30}$/.test(clean)) return false;

    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('username', '==', clean));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const found = snap.docs.find((d) => d.id !== currentUserId);
        if (found) return false;
      }
    } catch {
      // Offline fallback
    }

    return true;
  };

  // Update profile
  const updateUserProfile = async (data: Partial<User>): Promise<boolean> => {
    if (!currentUser) return false;

    if (data.username && data.username.toLowerCase() !== currentUser.username?.toLowerCase()) {
      const cleanUsername = data.username.toLowerCase().trim();
      if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
        addToast(
          'Username must be 3-30 characters with letters, numbers, or underscores only.',
          'error'
        );
        return false;
      }

      const available = await isUsernameAvailable(cleanUsername, currentUser.id);
      if (!available) {
        addToast(`@${cleanUsername} is already taken. Please choose another username.`, 'error');
        return false;
      }
      data.username = cleanUsername;
    }

    if (data.accountPrivacy !== undefined) {
      data.isPrivate = data.accountPrivacy === 'private';
    } else if (data.isPrivate !== undefined) {
      data.accountPrivacy = data.isPrivate ? 'private' : 'public';
    }

    const updated: User = {
      ...currentUser,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    setCurrentUser(updated);

    // Keep cached profile lookups fresh after updates
    const nowTs = Date.now();
    const cacheKeys = [updated.id, updated.username, updated.penName, updated.name]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase());
    cacheKeys.forEach((k) => userCacheRef.current.set(k, { user: updated, ts: nowTs }));

    const cleanData: Record<string, any> = {};
    Object.entries(updated).forEach(([k, v]) => {
      if (v !== undefined) cleanData[k] = v;
    });

    if (auth.currentUser) {
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await updateDoc(userDocRef, cleanData);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
      }
    }

    addToast('Profile updated.', 'success');
    return true;
  };

  // Account deletion
  const deleteAccount = async () => {
    if (!currentUser) return;
    const uid = currentUser.id;

    if (auth.currentUser && auth.currentUser.uid === uid) {
      try {
        await deleteDoc(doc(db, 'users', uid));
      } catch (e) {
        console.warn('Delete account error:', e);
      }
      try {
        await fbSignOut(auth);
      } catch (e) {
        console.warn('Signout after delete error:', e);
      }
    }

    setCurrentUser(null);
    addToast('Your StoryNest account has been permanently deleted.', 'info');
  };

  // Social & Follow System (Single Source of Truth: Firestore 'follows' collection)
  const getFollowers = (userId: string): FollowRelation[] => {
    if (!userId) return [];
    return follows.filter((f) => f.followingId === userId && f.status === 'following');
  };

  const getFollowerUserIds = (userId: string): string[] => {
    return getFollowers(userId).map((f) => f.followerId);
  };

  const getFollowing = (userId: string): FollowRelation[] => {
    if (!userId) return [];
    return follows.filter((f) => f.followerId === userId && f.status === 'following');
  };

  const getFollowingUserIds = (userId: string): string[] => {
    return getFollowing(userId).map((f) => f.followingId);
  };

  const getFollowRequests = (userId: string): FollowRelation[] => {
    if (!userId) return [];
    return follows.filter((f) => f.followingId === userId && f.status === 'pending');
  };

  const getFollowRequestUserIds = (userId: string): string[] => {
    return getFollowRequests(userId).map((f) => f.followerId);
  };

  const getFollowStatus = (targetUserIdOrHandle: string): 'following' | 'pending' | 'none' => {
    if (!currentUser || !targetUserIdOrHandle) return 'none';
    if (currentUser.id === targetUserIdOrHandle) return 'none';

    // 1. Direct match on followerId == currentUser.id and followingId == targetUserId
    const match = follows.find(
      (f) =>
        f.followerId === currentUser.id &&
        (f.followingId === targetUserIdOrHandle ||
          (f.followingUsername && f.followingUsername.toLowerCase() === targetUserIdOrHandle.toLowerCase()))
    );

    if (match) {
      if (match.status === 'following') return 'following';
      if (match.status === 'pending') return 'pending';
    }

    return 'none';
  };

  const isFollowingUser = (targetUserId: string): boolean => {
    return getFollowStatus(targetUserId) === 'following';
  };

  const hasPendingFollowRequest = (targetUserId: string): boolean => {
    return getFollowStatus(targetUserId) === 'pending';
  };

  const canViewUserStories = (
    authorId: string,
    authorAccountPrivacy?: string,
    isAuthorPrivate?: boolean
  ): boolean => {
    const isPrivate =
      authorAccountPrivacy === 'private' || isAuthorPrivate === true;

    if (!isPrivate) return true;

    if (currentUser && (currentUser.id === authorId || currentUser.uid === authorId)) {
      return true;
    }

    if (currentUser?.role === 'admin') {
      return true;
    }

    if (currentUser && isFollowingUser(authorId)) {
      return true;
    }

    return false;
  };

  const toggleFollowUser = async (targetUserIdOrHandle: string): Promise<boolean> => {
    if (!currentUser) {
      setShowAuthModal(true);
      setAuthModalMode('login');
      addToast('Please sign in to follow authors.', 'warning');
      return false;
    }

    // Resolve target user by ID, username, or penName to guarantee we use the true Firestore Auth UID
    const targetUser = await getUserByIdOrPenName(targetUserIdOrHandle);
    if (!targetUser || !targetUser.id) {
      addToast('Author not found.', 'error');
      return false;
    }

    const actualTargetUid = targetUser.id;
    const actualCurrentUid = currentUser.id;

    if (actualCurrentUid === actualTargetUid) {
      addToast('You cannot follow your own profile.', 'info');
      return false;
    }

    const currentStatus = getFollowStatus(actualTargetUid);
    const followDocId = `${actualCurrentUid}_${actualTargetUid}`;
    const isTargetPrivate =
      targetUser.accountPrivacy === 'private' || targetUser.isPrivate === true;

    // CASE 1: Currently Following -> Unfollow
    if (currentStatus === 'following') {
      setFollows((prev) => prev.filter((f) => f.id !== followDocId));

      try {
        await deleteDoc(doc(db, 'follows', followDocId));
      } catch (e) {
        console.warn('Firestore unfollow error:', e);
      }

      addToast(`Unfollowed @${targetUser.username || targetUser.name || 'author'}.`, 'info');
      return false;
    }

    // CASE 2: Currently Pending Request -> Cancel Request
    if (currentStatus === 'pending') {
      setFollows((prev) => prev.filter((f) => f.id !== followDocId));

      try {
        await deleteDoc(doc(db, 'follows', followDocId));
      } catch (e) {
        console.warn('Firestore cancel request error:', e);
      }

      addToast('Follow request cancelled.', 'info');
      return false;
    }

    // CASE 3: Not Following, Target is PRIVATE -> Send Follow Request
    if (isTargetPrivate) {
      const newFollowDoc: FollowRelation = {
        id: followDocId,
        followerId: actualCurrentUid,
        followerName: currentUser.name || currentUser.displayName || 'Reader',
        followerUsername: currentUser.username || '',
        followerAvatar: currentUser.avatar || '',
        followingId: actualTargetUid,
        followingName: targetUser.name || targetUser.displayName || 'Author',
        followingUsername: targetUser.username || '',
        followingAvatar: targetUser.avatar || '',
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setFollows((prev) => [...prev.filter((f) => f.id !== followDocId), newFollowDoc]);

      const newNotif: AppNotification = {
        id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        recipientId: actualTargetUid,
        type: 'follow_request',
        actorId: actualCurrentUid,
        actorName: currentUser.name || 'Reader',
        actorUsername: currentUser.username || '',
        actorAvatar: currentUser.avatar || '',
        read: false,
        createdAt: new Date().toISOString(),
      };

      try {
        await setDoc(doc(db, 'follows', followDocId), newFollowDoc);
        await setDoc(doc(db, 'notifications', newNotif.id), newNotif);
      } catch (err) {
        console.warn('Follow request write note:', err);
      }

      addToast(
        `Follow request sent to @${targetUser.username || targetUser.name || 'author'}.`,
        'success'
      );
      return false;
    }

    // CASE 4: Not Following, Target is PUBLIC -> Follow Immediately
    const newFollowDoc: FollowRelation = {
      id: followDocId,
      followerId: actualCurrentUid,
      followerName: currentUser.name || currentUser.displayName || 'Reader',
      followerUsername: currentUser.username || '',
      followerAvatar: currentUser.avatar || '',
      followingId: actualTargetUid,
      followingName: targetUser.name || targetUser.displayName || 'Author',
      followingUsername: targetUser.username || '',
      followingAvatar: targetUser.avatar || '',
      status: 'following',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setFollows((prev) => [...prev.filter((f) => f.id !== followDocId), newFollowDoc]);

    const newNotif: AppNotification = {
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      recipientId: actualTargetUid,
      type: 'new_follower',
      actorId: actualCurrentUid,
      actorName: currentUser.name || 'Reader',
      actorUsername: currentUser.username || '',
      actorAvatar: currentUser.avatar || '',
      read: false,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'follows', followDocId), newFollowDoc);
      await setDoc(doc(db, 'notifications', newNotif.id), newNotif);
    } catch (err) {
      console.warn('Follow document write note:', err);
    }

    addToast(
      `Now following @${targetUser.username || targetUser.name || 'author'}!`,
      'success'
    );
    return true;
  };

  const acceptFollowRequest = async (requesterId: string) => {
    if (!currentUser) return;

    const followDocId = `${requesterId}_${currentUser.id}`;

    setFollows((prev) =>
      prev.map((f) =>
        f.id === followDocId
          ? { ...f, status: 'following', updatedAt: new Date().toISOString() }
          : f
      )
    );

    const requester = await getUserByIdOrPenName(requesterId);

    const newNotif: AppNotification = {
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      recipientId: requesterId,
      type: 'follow_accepted',
      actorId: currentUser.id,
      actorName: currentUser.name || 'Author',
      actorUsername: currentUser.username || '',
      actorAvatar: currentUser.avatar || '',
      read: false,
      createdAt: new Date().toISOString(),
    };

    try {
      await updateDoc(doc(db, 'follows', followDocId), {
        status: 'following',
        updatedAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'notifications', newNotif.id), newNotif);
    } catch (err) {
      console.warn('Accept follow error:', err);
    }

    addToast(
      `Accepted follow request from @${requester?.username || requester?.name || 'user'}.`,
      'success'
    );
  };

  const rejectFollowRequest = async (requesterId: string) => {
    if (!currentUser) return;

    const followDocId = `${requesterId}_${currentUser.id}`;

    setFollows((prev) => prev.filter((f) => f.id !== followDocId));

    try {
      await deleteDoc(doc(db, 'follows', followDocId));
    } catch (err) {
      console.warn('Reject follow error:', err);
    }

    addToast('Follow request removed.', 'info');
  };

  // Real User Lookup from Firestore with in-memory TTL cache & in-flight deduplication
  const getUserByIdOrPenName = useCallback(async (idOrPenName: string): Promise<User | null> => {
    if (!idOrPenName) return null;
    const cleanId = decodeURIComponent(idOrPenName).trim();
    const cacheKey = cleanId.toLowerCase();

    // 1. Current logged in user (instant, zero network)
    const activeUser = currentUserRef.current;
    if (
      activeUser &&
      (activeUser.id === cleanId ||
        activeUser.username?.toLowerCase() === cacheKey ||
        activeUser.penName?.toLowerCase() === cacheKey ||
        activeUser.name.toLowerCase() === cacheKey)
    ) {
      return activeUser;
    }

    // 2. Check in-memory cache
    const cached = userCacheRef.current.get(cacheKey);
    if (cached && Date.now() - cached.ts < USER_CACHE_TTL_MS) {
      return cached.user;
    }

    // 3. Deduplicate concurrent lookups for the same key
    const existingPromise = userInFlightRef.current.get(cacheKey);
    if (existingPromise) {
      return existingPromise;
    }

    const fetchPromise = (async (): Promise<User | null> => {
      let foundUser: User | null = null;

      // Query Firestore users by ID
      try {
        const docRef = doc(db, 'users', cleanId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          foundUser = { ...(snap.data() as User), id: snap.id };
        }
      } catch {
        // Continue
      }

      // Query Firestore users by username
      if (!foundUser) {
        try {
          const usersRef = collection(db, 'users');
          const q = query(usersRef, where('username', '==', cacheKey), limit(1));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const first = snap.docs[0];
            foundUser = { ...(first.data() as User), id: first.id };
          }
        } catch {
          // Continue
        }
      }

      // Query Firestore users by penName
      if (!foundUser) {
        try {
          const usersRef = collection(db, 'users');
          const q = query(usersRef, where('penName', '==', cleanId), limit(1));
          const snap = await getDocs(q);
          if (!snap.empty) {
            const first = snap.docs[0];
            foundUser = { ...(first.data() as User), id: first.id };
          }
        } catch {
          // Continue
        }
      }

      const now = Date.now();
      userCacheRef.current.set(cacheKey, { user: foundUser, ts: now });
      if (foundUser) {
        if (foundUser.id) userCacheRef.current.set(foundUser.id.toLowerCase(), { user: foundUser, ts: now });
        if (foundUser.username) userCacheRef.current.set(foundUser.username.toLowerCase(), { user: foundUser, ts: now });
        if (foundUser.penName) userCacheRef.current.set(foundUser.penName.toLowerCase(), { user: foundUser, ts: now });
      }
      return foundUser;
    })();

    userInFlightRef.current.set(cacheKey, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      userInFlightRef.current.delete(cacheKey);
    }
  }, []);

  const getUserByUsername = useCallback(async (username: string): Promise<User | null> => {
    return getUserByIdOrPenName(username);
  }, [getUserByIdOrPenName]);

  // Notifications Helpers
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const markNotificationAsRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );

    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'notifications', id), { read: true });
      } catch {
        // offline
      }
    }
  };

  const markAllNotificationsAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    if (auth.currentUser) {
      try {
        const batch = writeBatch(db);
        notifications
          .filter((n) => !n.read)
          .forEach((n) => {
            batch.update(doc(db, 'notifications', n.id), { read: true });
          });
        await batch.commit();
      } catch {
        // offline
      }
    }
    addToast('All notifications marked as read.', 'info');
  };

  // Interactions
  const toggleBookmark = async (storyId: string): Promise<boolean> => {
    if (!currentUser) {
      setShowAuthModal(true);
      setAuthModalMode('login');
      addToast('Please log in to bookmark stories.', 'warning');
      return false;
    }

    const currentList = currentUser.bookmarks || currentUser.bookmarkedStoryIds || [];
    const isAlreadyBookmarked = currentList.includes(storyId);
    const updatedBookmarks = isAlreadyBookmarked
      ? currentList.filter((id) => id !== storyId)
      : [...currentList, storyId];

    const updatedUser = {
      ...currentUser,
      bookmarks: updatedBookmarks,
      bookmarkedStoryIds: updatedBookmarks,
    };
    setCurrentUser(updatedUser);

    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          bookmarks: updatedBookmarks,
          bookmarkedStoryIds: updatedBookmarks,
        });
      } catch (error) {
        console.warn('Firestore bookmark note:', error);
      }
    }

    if (isAlreadyBookmarked) {
      addToast('Removed from your bookmarks.', 'info');
    } else {
      addToast('Story bookmarked to your library!', 'success');
    }
    return !isAlreadyBookmarked;
  };

  const isBookmarked = (storyId: string): boolean => {
    if (!currentUser) return false;
    const currentList = currentUser.bookmarks || currentUser.bookmarkedStoryIds || [];
    return currentList.includes(storyId);
  };

  const removeBookmark = async (storyId: string) => {
    if (!currentUser) return;
    const currentList = currentUser.bookmarks || currentUser.bookmarkedStoryIds || [];
    const updated = currentList.filter((id) => id !== storyId);
    const updatedUser = {
      ...currentUser,
      bookmarks: updated,
      bookmarkedStoryIds: updated,
    };
    setCurrentUser(updatedUser);

    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          bookmarks: updated,
          bookmarkedStoryIds: updated,
        });
      } catch (error) {
        console.warn('Firestore removeBookmark note:', error);
      }
    }
    addToast('Bookmark removed', 'info');
  };

  const toggleLike = async (storyId: string): Promise<boolean> => {
    if (!currentUser) {
      setShowAuthModal(true);
      setAuthModalMode('login');
      addToast('Please log in to like stories.', 'warning');
      return false;
    }

    const currentLikes = currentUser.likedStoryIds || [];
    const isAlreadyLiked = currentLikes.includes(storyId);
    const updatedLikes = isAlreadyLiked
      ? currentLikes.filter((id) => id !== storyId)
      : [...currentLikes, storyId];

    setCurrentUser({
      ...currentUser,
      likedStoryIds: updatedLikes,
    });

    const targetStory = stories.find((s) => s.id === storyId);
    const currentCount = targetStory ? (targetStory.likes || 0) : 0;
    const newLikeCount = Math.max(0, currentCount + (isAlreadyLiked ? -1 : 1));

    setStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, likes: newLikeCount } : s))
    );

    // Sync to Firestore using atomic increment so concurrent likes stay accurate
    try {
      await updateDoc(doc(db, 'stories', storyId), {
        likes: increment(isAlreadyLiked ? -1 : 1),
      });
      if (auth.currentUser) {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          likedStoryIds: updatedLikes,
        });
      }
    } catch (error) {
      console.warn('Firestore like sync note:', error);
    }

    if (!isAlreadyLiked && targetStory && targetStory.authorId && targetStory.authorId !== currentUser.id) {
      const likeNotif: AppNotification = {
        id: 'notif-' + Date.now(),
        recipientId: targetStory.authorId,
        type: 'story_like',
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorUsername: currentUser.username,
        actorAvatar: currentUser.avatar,
        storyId: targetStory.id,
        storyTitle: targetStory.title,
        read: false,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'notifications', likeNotif.id), likeNotif);
      } catch {
        // offline
      }
    }

    if (isAlreadyLiked) {
      addToast('Like removed', 'info');
    } else {
      addToast('Liked! Thank you for supporting the author.', 'success');
    }
    return !isAlreadyLiked;
  };

  const isLiked = (storyId: string): boolean => {
    return currentUser ? (currentUser.likedStoryIds || []).includes(storyId) : false;
  };

  // Real view recording: records view once per session using atomic Firestore increment
  const recordView = useCallback(async (storyId: string) => {
    if (!storyId) return;
    const sessionKey = `storynest_viewed_${storyId}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    setStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, views: (s.views || 0) + 1 } : s))
    );

    try {
      await updateDoc(doc(db, 'stories', storyId), {
        views: increment(1),
      });
    } catch (e) {
      console.warn('Firestore view counter update note:', e);
    }
  }, []);

  // Reader Reflections / Comments Methods
  const addReflection = async (
    storyId: string,
    content: string,
    guestName?: string,
    options?: { isSpoiler?: boolean }
  ): Promise<StoryReflection | null> => {
    const trimmed = content.trim();
    if (!trimmed) return null;

    const reflectionId = 'ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const timestamp = new Date().toISOString();

    const authorName = currentUser?.displayName || currentUser?.name || guestName?.trim() || 'Anonymous Reader';
    const authorUsername = currentUser?.username || undefined;
    const authorAvatar = currentUser?.avatar || currentUser?.photoURL || undefined;
    const authorRole = currentUser?.role || 'reader';
    const authorUserId = currentUser?.id || ('guest_' + Math.random().toString(36).substring(2, 9));

    const newReflection: StoryReflection = {
      id: reflectionId,
      storyId,
      userId: authorUserId,
      userName: authorName,
      userUsername: authorUsername,
      userAvatar: authorAvatar,
      userRole: authorRole,
      content: trimmed,
      createdAt: timestamp,
      likes: 0,
      likedBy: [],
      isSpoiler: !!options?.isSpoiler,
      isPinned: false,
      hidden: false,
    };

    // Optimistic UI update
    setReflections((prev) => [newReflection, ...prev]);

    try {
      await setDoc(doc(db, 'reflections', reflectionId), newReflection);
    } catch (error) {
      console.error('Failed to persist reflection to Firestore:', error);
      handleFirestoreError(error, OperationType.CREATE, `reflections/${reflectionId}`);
      return null;
    }

    // Instagram-style comment notification for the story author / post creator
    try {
      let targetStory = stories.find((s) => s.id === storyId);
      if (!targetStory) {
        try {
          const sSnap = await getDoc(doc(db, 'stories', storyId));
          if (sSnap.exists()) {
            targetStory = sSnap.data() as Story;
          }
        } catch {
          // ignore
        }
      }

      if (targetStory) {
        let recipientAuthorId: string | null = null;
        if (targetStory.authorId && targetStory.authorId !== 'guest') {
          recipientAuthorId = targetStory.authorId;
        } else if (targetStory.author) {
          const authorUser = await getUserByIdOrPenName(targetStory.author);
          if (authorUser) {
            recipientAuthorId = authorUser.id;
          }
        }

        // Send notification to author if author is someone else
        if (
          recipientAuthorId &&
          recipientAuthorId !== authorUserId &&
          (!currentUser || (currentUser.id !== recipientAuthorId && currentUser.uid !== recipientAuthorId))
        ) {
          const notifId = 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
          const commentSnippet = trimmed.length > 80 ? trimmed.slice(0, 80) + '...' : trimmed;
          const reflectionNotif: AppNotification = {
            id: notifId,
            recipientId: recipientAuthorId,
            type: 'story_reflection',
            actorId: authorUserId,
            actorName: authorName,
            actorUsername: authorUsername,
            actorAvatar: authorAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80',
            storyId: targetStory.id,
            storyTitle: targetStory.title,
            message: commentSnippet,
            read: false,
            createdAt: timestamp,
          };
          await setDoc(doc(db, 'notifications', notifId), reflectionNotif);
        }
      }
    } catch (notifErr) {
      console.warn('Comment notification note:', notifErr);
    }

    addToast('Reflection posted successfully!', 'success');
    return newReflection;
  };

  const deleteReflection = async (reflectionId: string): Promise<boolean> => {
    const target = reflections.find((r) => r.id === reflectionId);
    if (!target) return false;

    const isAuthor = currentUser && target.userId === currentUser.id;
    const isAdminUser = currentUser?.role === 'admin';

    if (!isAuthor && !isAdminUser && !target.userId.startsWith('guest_')) {
      addToast('You can only delete your own reflections.', 'error');
      return false;
    }

    setReflections((prev) => prev.filter((r) => r.id !== reflectionId));

    try {
      await deleteDoc(doc(db, 'reflections', reflectionId));
      addToast('Reflection deleted.', 'info');
      return true;
    } catch (error) {
      console.error('Failed to delete reflection:', error);
      handleFirestoreError(error, OperationType.DELETE, `reflections/${reflectionId}`);
      return false;
    }
  };

  const toggleLikeReflection = async (reflectionId: string): Promise<boolean> => {
    const userId = currentUser?.id || 'guest_' + (sessionStorage.getItem('storynest_guest_id') || (() => {
      const g = Math.random().toString(36).substring(2, 9);
      sessionStorage.setItem('storynest_guest_id', g);
      return g;
    })());
    
    const target = reflections.find((r) => r.id === reflectionId);
    if (!target) return false;

    const likedBy = Array.isArray(target.likedBy) ? target.likedBy : [];
    const isAlreadyLiked = likedBy.includes(userId);
    const updatedLikedBy = isAlreadyLiked
      ? likedBy.filter((id) => id !== userId)
      : [...likedBy, userId];
    const newLikesCount = Math.max(0, (target.likes || 0) + (isAlreadyLiked ? -1 : 1));

    setReflections((prev) =>
      prev.map((r) =>
        r.id === reflectionId
          ? { ...r, likes: newLikesCount, likedBy: updatedLikedBy }
          : r
      )
    );

    try {
      await updateDoc(doc(db, 'reflections', reflectionId), {
        likes: newLikesCount,
        likedBy: updatedLikedBy,
      });
      return !isAlreadyLiked;
    } catch (error) {
      console.warn('Like reflection sync notice:', error);
      return !isAlreadyLiked;
    }
  };

  const replyToReflection = async (reflectionId: string, replyContent: string): Promise<boolean> => {
    if (!currentUser || !replyContent.trim()) return false;
    const target = reflections.find((r) => r.id === reflectionId);
    const reply = {
      content: replyContent.trim(),
      authorName: currentUser.displayName || currentUser.name || 'Author',
      authorAvatar: currentUser.avatar || currentUser.photoURL,
      authorId: currentUser.id,
      createdAt: new Date().toISOString(),
    };
    setReflections((prev) =>
      prev.map((r) => (r.id === reflectionId ? { ...r, authorReply: reply } : r))
    );
    try {
      await updateDoc(doc(db, 'reflections', reflectionId), { authorReply: reply });
      if (target && target.userId && target.userId !== currentUser.id && !target.userId.startsWith('guest_')) {
        const notifId = 'notif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
        const notif: AppNotification = {
          id: notifId,
          recipientId: target.userId,
          type: 'reflection_reply',
          actorId: currentUser.id,
          actorName: reply.authorName,
          actorAvatar: reply.authorAvatar || '',
          storyId: target.storyId,
          message: reply.content.slice(0, 100),
          read: false,
          createdAt: reply.createdAt,
        };
        await setDoc(doc(db, 'notifications', notifId), notif).catch(() => {});
      }
      addToast('Reply posted.', 'success');
      return true;
    } catch (err) {
      console.warn('Reply update notice:', err);
      addToast('Could not save reply right now.', 'error');
      return false;
    }
  };

  const togglePinReflection = async (reflectionId: string): Promise<boolean> => {
    const target = reflections.find((r) => r.id === reflectionId);
    if (!target) return false;
    const nextPinned = !target.isPinned;
    setReflections((prev) =>
      prev.map((r) => (r.id === reflectionId ? { ...r, isPinned: nextPinned } : r))
    );
    try {
      await updateDoc(doc(db, 'reflections', reflectionId), { isPinned: nextPinned });
      addToast(nextPinned ? 'Reflection pinned.' : 'Reflection unpinned.', 'info');
      return nextPinned;
    } catch {
      return nextPinned;
    }
  };

  const toggleHideReflection = async (reflectionId: string): Promise<boolean> => {
    const target = reflections.find((r) => r.id === reflectionId);
    if (!target) return false;
    const nextHidden = !target.hidden;
    setReflections((prev) =>
      prev.map((r) => (r.id === reflectionId ? { ...r, hidden: nextHidden } : r))
    );
    try {
      await updateDoc(doc(db, 'reflections', reflectionId), { hidden: nextHidden });
      addToast(nextHidden ? 'Reflection hidden from story.' : 'Reflection restored.', 'info');
      return nextHidden;
    } catch {
      return nextHidden;
    }
  };

  const getStoryReflections = (storyId: string): StoryReflection[] => {
    return reflections.filter((r) => r.storyId === storyId);
  };

  // Reading Progress Dict (guest localStorage + Firestore subcollection + legacy readingHistory)
  const readingProgress = useMemo<Record<string, ReadingProgressItem>>(() => {
    const dict: Record<string, ReadingProgressItem> = {};
    if (currentUser) {
      if (Array.isArray(currentUser.readingHistory)) {
        currentUser.readingHistory.forEach((item) => {
          dict[item.storyId] = item;
        });
      }
      (Object.entries(cloudProgress) as [string, ReadingProgressItem][]).forEach(([storyId, item]) => {
        dict[storyId] = { ...(dict[storyId] || {}), ...item, storyId };
      });
    } else {
      (Object.entries(guestProgress) as [string, ReadingProgressItem][]).forEach(([storyId, item]) => {
        dict[storyId] = { ...item, storyId };
      });
    }
    return dict;
  }, [currentUser, cloudProgress, guestProgress]);

  const updateReadingProgress = async (
    storyId: string,
    currentChapterOrId: number | string,
    progressPercentage: number = 0,
    options?: { scrollPercent?: number; completed?: boolean; chapterIndex?: number }
  ) => {
    const chapterNum = typeof currentChapterOrId === 'number' ? currentChapterOrId : 1;
    const chapterIndex = options?.chapterIndex ?? Math.max(0, chapterNum - 1);
    const progress = Math.min(100, Math.max(0, Math.round(progressPercentage)));
    const scrollPercent =
      typeof options?.scrollPercent === 'number'
        ? Math.min(100, Math.max(0, Math.round(options.scrollPercent)))
        : undefined;
    const completed = options?.completed ?? progress >= 95;
    const nowIso = new Date().toISOString();

    const newItem: ReadingProgressItem = {
      storyId,
      currentChapter: chapterNum,
      chapterNumber: chapterNum,
      chapterIndex,
      scrollPercent,
      progressPercentage: progress,
      progressPercent: progress,
      completed,
      lastReadAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = readingProgress[storyId];
    if (
      existing &&
      existing.currentChapter === chapterNum &&
      (existing.progressPercentage ?? existing.progressPercent ?? 0) === progress &&
      Math.abs((existing.scrollPercent ?? 0) - (scrollPercent ?? 0)) < 2 &&
      Boolean(existing.completed) === completed
    ) {
      return;
    }

    // Guest persistence in localStorage
    if (!currentUser || !auth.currentUser) {
      setGuestProgress((prev) => {
        const next = { ...prev, [storyId]: newItem };
        writeGuestProgress(next);
        return next;
      });
      return;
    }

    // Signed-in optimistic update
    setCloudProgress((prev) => ({ ...prev, [storyId]: newItem }));
    const existingList = currentUser.readingHistory || [];
    const existingIndex = existingList.findIndex((h) => h.storyId === storyId);
    const updatedHistory = [...existingList];
    if (existingIndex >= 0) {
      updatedHistory[existingIndex] = newItem;
    } else {
      updatedHistory.unshift(newItem);
    }
    setCurrentUser((prev) => (prev ? { ...prev, readingHistory: updatedHistory } : prev));

    // Throttle Firestore writes to ~1.5s per story (allow immediate save on 0% or 100%)
    const now = Date.now();
    const lastWrite = lastProgressWriteRef.current[storyId] || 0;
    if (progress > 0 && progress < 100 && now - lastWrite < 1500) {
      return;
    }
    lastProgressWriteRef.current[storyId] = now;

    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid, 'readingProgress', storyId), newItem, { merge: true });
    } catch {
      // Subcollection rules fallback to legacy user document array
    }
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        readingHistory: updatedHistory.slice(0, 60),
      });
    } catch (err) {
      console.warn('Firestore reading progress note:', err);
    }
  };

  const resetReadingProgress = async (storyId: string) => {
    if (!currentUser || !auth.currentUser) {
      setGuestProgress((prev) => {
        const next = { ...prev };
        delete next[storyId];
        writeGuestProgress(next);
        return next;
      });
      return;
    }

    setCloudProgress((prev) => {
      const next = { ...prev };
      delete next[storyId];
      return next;
    });
    const updatedHistory = (currentUser.readingHistory || []).filter((h) => h.storyId !== storyId);
    setCurrentUser((prev) => (prev ? { ...prev, readingHistory: updatedHistory } : prev));

    try {
      await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'readingProgress', storyId));
    } catch {
      // ignore
    }
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), { readingHistory: updatedHistory });
    } catch {
      // ignore
    }
  };

  const getStoryProgress = (storyId: string): number => {
    const record = readingProgress[storyId];
    return record ? record.progressPercentage || record.progressPercent || 0 : 0;
  };

  const isFollowingSeries = (seriesId: string): boolean => {
    if (currentUser?.followedSeriesIds?.includes(seriesId)) return true;
    return guestFollowedSeries.includes(seriesId);
  };

  const toggleFollowSeries = async (seriesId: string): Promise<boolean> => {
    const currently = isFollowingSeries(seriesId);
    const nextState = !currently;

    const updatedLocal = nextState
      ? Array.from(new Set([...guestFollowedSeries, seriesId]))
      : guestFollowedSeries.filter((id) => id !== seriesId);
    setGuestFollowedSeries(updatedLocal);
    try {
      localStorage.setItem(GUEST_FOLLOWED_SERIES_KEY, JSON.stringify(updatedLocal));
    } catch {
      // ignore
    }

    if (currentUser && auth.currentUser) {
      const updatedUserIds = nextState
        ? Array.from(new Set([...(currentUser.followedSeriesIds || []), seriesId]))
        : (currentUser.followedSeriesIds || []).filter((id) => id !== seriesId);
      setCurrentUser((prev) => (prev ? { ...prev, followedSeriesIds: updatedUserIds } : prev));
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          followedSeriesIds: updatedUserIds,
        });
      } catch {
        // ignore if rules pending
      }
    }

    addToast(
      nextState ? 'Following series — you will be notified of new episodes.' : 'Unfollowed series.',
      'info'
    );
    return nextState;
  };

  // Story Creation and Management
  const addStory = async (storyData: Story | Partial<Story>): Promise<Story> => {
    const storyId = storyData.id || 'story-' + Date.now();
    const newStory: Story = {
      id: storyId,
      title: storyData.title || 'Untitled Story',
      author: storyData.author || currentUser?.displayName || currentUser?.name || currentUser?.penName || 'Author',
      authorId: storyData.authorId || currentUser?.id || auth.currentUser?.uid || 'guest',
      description: storyData.description || '',
      genre: (storyData.genre as StoryGenre) || 'Romance',
      secondaryGenre: storyData.secondaryGenre,
      tags: storyData.tags || [],
      coverImage:
        storyData.coverImage ||
        'https://images.unsplash.com/photo-1518199266791-5375a83190b7?q=80&w=1000&auto=format&fit=crop',
      pdfUrl: storyData.pdfUrl || '',
      pdfStoragePath: storyData.pdfStoragePath || '',
      pdfFileName: storyData.pdfFileName || (storyData.pdfUrl ? `${storyData.title || 'Story'}.pdf` : undefined),
      pdfFileSize: storyData.pdfFileSize || undefined,
      hasSelectableText: storyData.hasSelectableText !== undefined ? storyData.hasSelectableText : true,
      pageCount: storyData.pageCount || (storyData.chapters?.length || 1),
      extractedText: storyData.extractedText,
      language: storyData.language || 'English',
      createdAt: storyData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      views: typeof storyData.views === 'number' ? storyData.views : 0,
      likes: typeof storyData.likes === 'number' ? storyData.likes : 0,
      status: storyData.status || 'published',
      visibility: storyData.visibility || 'public',
      rankingScore: 0,
      seriesId: storyData.seriesId || undefined,
      seriesPart: typeof storyData.seriesPart === 'number' ? storyData.seriesPart : undefined,
      subtitle: storyData.subtitle || undefined,
      storyType: storyData.storyType || undefined,
      completionStatus: storyData.completionStatus || undefined,
      chaptersCount:
        typeof storyData.chaptersCount === 'number'
          ? storyData.chaptersCount
          : storyData.chapters?.length || 1,
      totalReadingMinutes:
        typeof storyData.totalReadingMinutes === 'number'
          ? storyData.totalReadingMinutes
          : undefined,
      allowPdfDownload:
        typeof storyData.allowPdfDownload === 'boolean' ? storyData.allowPdfDownload : true,
      pdfOnlyMode:
        typeof storyData.pdfOnlyMode === 'boolean' ? storyData.pdfOnlyMode : false,
      sourceFormat: storyData.sourceFormat || undefined,
      chapters:
        storyData.chapters && storyData.chapters.length > 0
          ? storyData.chapters
          : [
              {
                id: 'chap-' + Date.now() + '-1',
                chapterNumber: 1,
                chapterTitle: 'The Beginning',
                content: storyData.description || 'This story begins with heart...',
              },
            ],
    };

    const cleanDocData: Record<string, any> = {};
    Object.entries(newStory).forEach(([key, val]) => {
      if (val !== undefined) {
        cleanDocData[key] = val;
      }
    });

    try {
      await setDoc(doc(db, 'stories', storyId), cleanDocData);
    } catch (error) {
      console.warn('Firestore setDoc during addStory error:', error);
    }

    setStories((prev) => {
      const existing = prev.findIndex((s) => s.id === storyId);
      if (existing >= 0) {
        const copy = [...prev];
        copy[existing] = newStory;
        return copy;
      }
      return [newStory, ...prev];
    });

    if (newStory.status === 'draft') {
      addToast('Draft saved to your Creator Studio.', 'success');
    } else if (newStory.status === 'pending') {
      addToast('Your story has been submitted and is awaiting editorial review.', 'info');
    } else {
      addToast('Your story has been published successfully!', 'success');
    }

    if (newStory.seriesId) {
      try {
        const countInSeries = stories.filter((s) => s.seriesId === newStory.seriesId && s.id !== storyId).length + 1;
        await updateDoc(doc(db, 'series', newStory.seriesId), {
          storyCount: countInSeries,
          updatedAt: new Date().toISOString(),
        });
        setSeries((prev) =>
          prev.map((s) =>
            s.id === newStory.seriesId ? { ...s, storyCount: countInSeries } : s
          )
        );
      } catch (err) {
        console.warn('Error updating series storyCount on addStory:', err);
      }
    }

    return newStory;
  };

  const updateStoryStatus = async (storyId: string, status: StoryStatus, reason?: string) => {
    setStories((prev) =>
      prev.map((s) =>
        s.id === storyId
          ? { ...s, status, rejectionReason: reason, updatedAt: new Date().toISOString() }
          : s
      )
    );

    try {
      await updateDoc(doc(db, 'stories', storyId), {
        status,
        rejectionReason: reason || '',
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
    }

    addToast(`Story status updated to: ${status.toUpperCase()}`, 'success');
  };

  const deleteStory = async (storyId: string) => {
    const targetStory = stories.find((s) => s.id === storyId);
    setStories((prev) => prev.filter((s) => s.id !== storyId));
    if (currentUser) {
      setCurrentUser((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          bookmarks: (prev.bookmarks || []).filter((id) => id !== storyId),
          bookmarkedStoryIds: (prev.bookmarkedStoryIds || []).filter((id) => id !== storyId),
          likedStoryIds: (prev.likedStoryIds || []).filter((id) => id !== storyId),
          readingHistory: (prev.readingHistory || []).filter((h) => h.storyId !== storyId),
        };
      });
    }
    try {
      await deleteDoc(doc(db, 'stories', storyId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
    }

    if (targetStory?.seriesId) {
      const remainingCount = stories.filter(
        (s) => s.seriesId === targetStory.seriesId && s.id !== storyId
      ).length;
      try {
        await updateDoc(doc(db, 'series', targetStory.seriesId), {
          storyCount: remainingCount,
          updatedAt: new Date().toISOString(),
        });
        setSeries((prev) =>
          prev.map((s) =>
            s.id === targetStory.seriesId ? { ...s, storyCount: remainingCount } : s
          )
        );
      } catch (err) {
        console.warn('Error updating series count on deleteStory:', err);
      }
    }

    addToast('Story deleted successfully.', 'info');
  };

  // Series Methods
  const createSeries = async (data: {
    title: string;
    description?: string;
    coverUrl?: string;
    status?: SeriesStatus;
    visibility?: 'public' | 'private' | 'unlisted';
  }): Promise<Series> => {
    if (!currentUser || !auth.currentUser) {
      setShowAuthModal(true);
      setAuthModalMode('login');
      throw new Error('Authentication required to create a series.');
    }

    const seriesId = 'series-' + Date.now();
    const newSeries: Series = {
      id: seriesId,
      title: data.title.trim() || 'Untitled Series',
      description: data.description?.trim() || '',
      coverUrl:
        data.coverUrl?.trim() ||
        'https://images.unsplash.com/photo-1518199266791-5375a83190b7?q=80&w=1000&auto=format&fit=crop',
      authorId: auth.currentUser.uid,
      authorName:
        currentUser.displayName ||
        currentUser.name ||
        currentUser.penName ||
        auth.currentUser.displayName ||
        'Author',
      status: data.status || 'ongoing',
      visibility: data.visibility || 'public',
      storyCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'series', seriesId), newSeries);
      setSeries((prev) => [newSeries, ...prev]);
      addToast('Series created successfully!', 'success');
      return newSeries;
    } catch (error) {
      console.error('Error creating series in Firestore:', error);
      handleFirestoreError(error, OperationType.CREATE, `series/${seriesId}`);
      throw error;
    }
  };

  const updateSeries = async (seriesId: string, updates: Partial<Series>): Promise<void> => {
    if (!currentUser || !auth.currentUser) {
      throw new Error('Authentication required to update a series.');
    }

    const existingSeries = series.find((s) => s.id === seriesId);
    if (existingSeries && existingSeries.authorId !== auth.currentUser.uid && currentUser.role !== 'admin') {
      throw new Error('You do not have permission to edit this series.');
    }

    const cleanUpdates: Record<string, any> = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    try {
      await updateDoc(doc(db, 'series', seriesId), cleanUpdates);
      setSeries((prev) =>
        prev.map((s) => (s.id === seriesId ? { ...s, ...cleanUpdates } : s))
      );
      addToast('Series updated successfully!', 'success');
    } catch (error) {
      console.error('Error updating series:', error);
      handleFirestoreError(error, OperationType.UPDATE, `series/${seriesId}`);
      throw error;
    }
  };

  const deleteSeries = async (seriesId: string): Promise<void> => {
    if (!currentUser || !auth.currentUser) {
      throw new Error('Authentication required to delete a series.');
    }

    const existingSeries = series.find((s) => s.id === seriesId);
    if (existingSeries && existingSeries.authorId !== auth.currentUser.uid && currentUser.role !== 'admin') {
      throw new Error('You do not have permission to delete this series.');
    }

    // Unlink all stories in this series
    const storiesInSeries = stories.filter((s) => s.seriesId === seriesId);
    for (const storyItem of storiesInSeries) {
      try {
        await updateDoc(doc(db, 'stories', storyItem.id), {
          seriesId: '',
          seriesPart: 0,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Error unlinking story from series:', err);
      }
    }

    setStories((prev) =>
      prev.map((s) =>
        s.seriesId === seriesId ? { ...s, seriesId: undefined, seriesPart: undefined } : s
      )
    );

    try {
      await deleteDoc(doc(db, 'series', seriesId));
      setSeries((prev) => prev.filter((s) => s.id !== seriesId));
      addToast('Series deleted. Stories remain safe in your library.', 'info');
    } catch (error) {
      console.error('Error deleting series:', error);
      handleFirestoreError(error, OperationType.DELETE, `series/${seriesId}`);
      throw error;
    }
  };

  const addStoryToSeries = async (
    storyId: string,
    seriesId: string,
    seriesPart?: number
  ): Promise<void> => {
    if (!currentUser || !auth.currentUser) {
      throw new Error('Authentication required.');
    }

    const targetStory = stories.find((s) => s.id === storyId);
    if (!targetStory) throw new Error('Story not found.');

    if (targetStory.authorId !== auth.currentUser.uid && currentUser.role !== 'admin') {
      throw new Error('You can only add your own stories to a series.');
    }

    const targetSeries = series.find((s) => s.id === seriesId);
    if (!targetSeries) throw new Error('Series not found.');

    if (targetSeries.authorId !== auth.currentUser.uid && currentUser.role !== 'admin') {
      throw new Error('You can only add stories to your own series.');
    }

    let assignedPart = seriesPart;
    if (!assignedPart || assignedPart <= 0) {
      const existingInSeries = stories.filter((s) => s.seriesId === seriesId && s.id !== storyId);
      const maxPart = existingInSeries.reduce(
        (max, s) => Math.max(max, s.seriesPart || 0),
        0
      );
      assignedPart = maxPart + 1;
    }

    try {
      await updateDoc(doc(db, 'stories', storyId), {
        seriesId,
        seriesPart: assignedPart,
        updatedAt: new Date().toISOString(),
      });

      const updatedCount = stories.filter((s) => s.seriesId === seriesId && s.id !== storyId).length + 1;
      await updateDoc(doc(db, 'series', seriesId), {
        storyCount: updatedCount,
        updatedAt: new Date().toISOString(),
      });

      setStories((prev) =>
        prev.map((s) =>
          s.id === storyId ? { ...s, seriesId, seriesPart: assignedPart } : s
        )
      );

      setSeries((prev) =>
        prev.map((s) => (s.id === seriesId ? { ...s, storyCount: updatedCount } : s))
      );

      addToast(`Added "${targetStory.title}" to "${targetSeries.title}" (Part ${assignedPart})`, 'success');
    } catch (error) {
      console.error('Error adding story to series:', error);
      handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
      throw error;
    }
  };

  const removeStoryFromSeries = async (storyId: string): Promise<void> => {
    if (!currentUser || !auth.currentUser) {
      throw new Error('Authentication required.');
    }

    const targetStory = stories.find((s) => s.id === storyId);
    if (!targetStory) throw new Error('Story not found.');

    if (targetStory.authorId !== auth.currentUser.uid && currentUser.role !== 'admin') {
      throw new Error('You can only remove stories you own.');
    }

    const previousSeriesId = targetStory.seriesId;

    try {
      await updateDoc(doc(db, 'stories', storyId), {
        seriesId: '',
        seriesPart: 0,
        updatedAt: new Date().toISOString(),
      });

      setStories((prev) =>
        prev.map((s) =>
          s.id === storyId ? { ...s, seriesId: undefined, seriesPart: undefined } : s
        )
      );

      if (previousSeriesId) {
        const remainingCount = stories.filter(
          (s) => s.seriesId === previousSeriesId && s.id !== storyId
        ).length;
        await updateDoc(doc(db, 'series', previousSeriesId), {
          storyCount: remainingCount,
          updatedAt: new Date().toISOString(),
        });
        setSeries((prev) =>
          prev.map((s) =>
            s.id === previousSeriesId ? { ...s, storyCount: remainingCount } : s
          )
        );
      }

      addToast(`Removed "${targetStory.title}" from series. Story remains safe in your library.`, 'info');
    } catch (error) {
      console.error('Error removing story from series:', error);
      handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
      throw error;
    }
  };

  const reorderSeriesStories = async (
    seriesId: string,
    orderedStoryIds: string[]
  ): Promise<void> => {
    if (!currentUser || !auth.currentUser) {
      throw new Error('Authentication required.');
    }

    for (let index = 0; index < orderedStoryIds.length; index++) {
      const storyId = orderedStoryIds[index];
      const partNum = index + 1;
      try {
        await updateDoc(doc(db, 'stories', storyId), {
          seriesId,
          seriesPart: partNum,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Error updating part order for story:', storyId, err);
      }
    }

    setStories((prev) =>
      prev.map((s) => {
        const idx = orderedStoryIds.indexOf(s.id);
        if (idx >= 0 && s.seriesId === seriesId) {
          return { ...s, seriesPart: idx + 1 };
        }
        return s;
      })
    );

    addToast('Series order saved successfully!', 'success');
  };

  const getSeriesById = (seriesId: string): Series | undefined => {
    return series.find((s) => s.id === seriesId);
  };

  const getStoriesForSeries = (seriesId: string): Story[] => {
    return stories
      .filter((s) => s.seriesId === seriesId)
      .sort((a, b) => (a.seriesPart ?? 999) - (b.seriesPart ?? 999));
  };

  const getSeriesForAuthor = (authorId: string): Series[] => {
    return series.filter((s) => s.authorId === authorId);
  };

  // Reports
  const submitReport = async (
    storyId: string,
    storyTitle: string,
    reason: StoryReport['reason'],
    details: string
  ) => {
    const reportId = 'report-' + Date.now();
    const newReport: StoryReport = {
      id: reportId,
      storyId,
      storyTitle,
      reporterEmail: currentUser?.email || 'anonymous@storynest.com',
      reason,
      details,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    setReports((prev) => [newReport, ...prev]);

    try {
      await setDoc(doc(db, 'reports', reportId), newReport);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
    }

    addToast('Report submitted to StoryNest moderation team.', 'success');
  };

  const updateReportStatus = async (reportId: string, status: StoryReport['status']) => {
    setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));

    try {
      await updateDoc(doc(db, 'reports', reportId), { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
    }

    addToast(`Report marked as ${status}.`, 'info');
  };

  const resolveReport = (reportId: string, status: StoryReport['status']) => {
    updateReportStatus(reportId, status);
  };

  // Contacts
  const submitContact = async (name: string, email: string, subject: string, message: string) => {
    const contactId = 'contact-' + Date.now();
    const newSubmission: ContactSubmission = {
      id: contactId,
      name,
      email,
      subject,
      message,
      createdAt: new Date().toISOString(),
      status: 'unread',
    };

    setContactMessages((prev) => [newSubmission, ...prev]);

    try {
      await setDoc(doc(db, 'contacts', contactId), newSubmission);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contacts/${contactId}`);
    }

    addToast('Thank you! Your message has been sent to the StoryNest team.', 'success');
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        firebaseUser,
        authReady,
        showAuthModal,
        setShowAuthModal,
        authModalMode,
        setAuthModalMode,
        authErrorCode,
        setAuthErrorCode,
        authErrorMessage,
        setAuthErrorMessage,
        pendingGoogleLinkEmail,
        clearPendingGoogleLink,
        login,
        signInWithGoogle,
        signup,
        resetPassword,
        linkPasswordToAccount,
        linkGoogleToAccount,
        getLinkedProviders,
        logout,
        updateUserProfile,
        deleteAccount,
        follows,
        toggleFollowUser,
        getFollowStatus,
        isFollowingUser,
        hasPendingFollowRequest,
        getFollowers,
        getFollowerUserIds,
        getFollowing,
        getFollowingUserIds,
        getFollowRequests,
        getFollowRequestUserIds,
        acceptFollowRequest,
        rejectFollowRequest,
        canViewUserStories,
        getUserByIdOrPenName,
        getUserByUsername,
        isUsernameAvailable,
        notifications,
        unreadNotificationsCount,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        shareModalData,
        openShareModal,
        closeShareModal,
        searchQuery,
        setSearchQuery,
        stories,
        storiesLoading,
        addStory,
        updateStoryStatus,
        deleteStory,
        series,
        seriesLoading,
        createSeries,
        updateSeries,
        deleteSeries,
        addStoryToSeries,
        removeStoryFromSeries,
        reorderSeriesStories,
        getSeriesById,
        getStoriesForSeries,
        getSeriesForAuthor,
        toggleFollowSeries,
        isFollowingSeries,
        toggleBookmark,
        isBookmarked,
        removeBookmark,
        toggleLike,
        isLiked,
        recordView,
        reflections,
        reflectionsLoading,
        subscribeToStoryReflections,
        addReflection,
        deleteReflection,
        toggleLikeReflection,
        replyToReflection,
        togglePinReflection,
        toggleHideReflection,
        getStoryReflections,
        readingProgress,
        updateReadingProgress,
        resetReadingProgress,
        getStoryProgress,
        reports,
        submitReport,
        updateReportStatus,
        resolveReport,
        contacts: contactMessages,
        contactMessages,
        submitContact,
        toasts,
        addToast,
        removeToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
