import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/ToastContainer';
import { AppBackground } from './components/AppBackground';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  pathToRoute,
  routeToPath,
  parseLegacyHash,
  ParsedRoute,
} from './utils/routing';
import {
  updatePageSEO,
  getStaticRouteSEO,
  buildStoryJsonLd,
  buildSeriesJsonLd,
  buildAuthorJsonLd,
} from './utils/seo';
import { Loader2, Lock, ShieldAlert, LogIn, ArrowLeft } from 'lucide-react';

// Eager Home for instant first paint
import { Home } from './pages/Home';

// Lazy-loaded pages (keeps heavy PDF/upload/admin bundles off initial load)
const StoriesPage = lazy(() => import('./pages/StoriesPage').then((m) => ({ default: m.StoriesPage })));
const GenresPage = lazy(() => import('./pages/GenresPage').then((m) => ({ default: m.GenresPage })));
const TopReadsPage = lazy(() => import('./pages/TopReadsPage').then((m) => ({ default: m.TopReadsPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const UploadStoryPage = lazy(() => import('./pages/UploadStoryPage').then((m) => ({ default: m.UploadStoryPage })));
const StoryReaderPage = lazy(() => import('./pages/StoryReaderPage').then((m) => ({ default: m.StoryReaderPage })));
const PdfReaderPage = lazy(() => import('./pages/PdfReaderPage').then((m) => ({ default: m.PdfReaderPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const SeriesDetailPage = lazy(() => import('./pages/SeriesDetailPage').then((m) => ({ default: m.SeriesDetailPage })));
const SeriesListPage = lazy(() => import('./pages/SeriesListPage').then((m) => ({ default: m.SeriesListPage })));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/TermsPage').then((m) => ({ default: m.TermsPage })));
const MyLibraryPage = lazy(() => import('./pages/MyLibraryPage').then((m) => ({ default: m.MyLibraryPage })));
const GuidelinesPage = lazy(() => import('./pages/GuidelinesPage').then((m) => ({ default: m.GuidelinesPage })));
const CreatorStudioPage = lazy(() => import('./pages/CreatorStudioPage').then((m) => ({ default: m.CreatorStudioPage })));

// Lazy-loaded modals (only fetched when opened)
const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const HowItWorksModal = lazy(() =>
  import('./components/HowItWorksModal').then((m) => ({ default: m.HowItWorksModal }))
);

const PageFallback: React.FC = () => (
  <div className="min-h-[55vh] flex flex-col items-center justify-center p-6 text-center">
    <Loader2 className="w-7 h-7 text-amber-400 animate-spin mb-2.5" />
    <p className="text-xs text-slate-400 font-medium">Loading...</p>
  </div>
);

interface ProtectedRouteProps {
  children: React.ReactNode;
  navigate: (route: string, options?: { keepSearch?: boolean; replace?: boolean }) => void;
  requiredRole?: 'admin' | 'author' | 'reader';
  redirectRoute?: string;
  fallbackMessage?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  navigate,
  requiredRole,
  redirectRoute = '/',
  fallbackMessage,
}) => {
  const { currentUser, authReady, setShowAuthModal, setAuthModalMode, addToast } = useApp();

  useEffect(() => {
    if (!authReady) return;

    if (!currentUser) {
      addToast(
        fallbackMessage || 'Please sign in to access this page.',
        'warning'
      );
      setAuthModalMode('login');
      setShowAuthModal(true);
      navigate(redirectRoute, { replace: true });
      return;
    }

    if (requiredRole === 'admin' && currentUser.role !== 'admin') {
      addToast('Administrator privileges required to access this area.', 'error');
      navigate(redirectRoute, { replace: true });
      return;
    }
  }, [authReady, currentUser, requiredRole, navigate, redirectRoute, fallbackMessage, setShowAuthModal, setAuthModalMode, addToast]);

  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin mb-3" />
        <p className="text-xs text-slate-400 font-medium">Verifying authentication session...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-[#070b14]">
        <div className="max-w-md w-full bg-[#0b111e] border border-slate-800/80 rounded-2xl p-8 text-center space-y-5 shadow-2xl shadow-black/40">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-serif-heading text-slate-100 mb-1.5">
              Authentication Required
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {fallbackMessage || 'You need to be signed in to access this section of StoryNest.'}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => {
                setAuthModalMode('login');
                setShowAuthModal(true);
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-amber-500/20"
            >
              <LogIn className="w-4 h-4" />
              Sign In to Continue
            </button>
            <button
              onClick={() => navigate(redirectRoute)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-all border border-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requiredRole === 'admin' && currentUser.role !== 'admin') {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6 bg-[#070b14]">
        <div className="max-w-md w-full bg-[#0b111e] border border-rose-500/30 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-serif-heading text-slate-100 mb-1.5">
              Admin Privileges Required
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your account ({currentUser.email}) does not have administrative clearance for the moderation desk.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-center">
            <button
              onClick={() => navigate(redirectRoute)}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5 transition-all border border-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

function resolveInitialLocation(): ParsedRoute {
  if (typeof window === 'undefined') {
    return { route: 'home', canonicalPath: '/', fullPath: '/', searchParams: new URLSearchParams() };
  }

  // Seamlessly redirect legacy #hash URLs (from older WhatsApp/Instagram shares) to clean paths
  if (window.location.hash) {
    const legacyPath = parseLegacyHash(window.location.hash);
    if (legacyPath) {
      window.history.replaceState(null, '', legacyPath);
      const url = new URL(legacyPath, window.location.origin);
      return pathToRoute(url.pathname, url.search);
    }
  }

  return pathToRoute(window.location.pathname, window.location.search);
}

const AppContent: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    setAuthModalMode,
    setSearchQuery,
    stories,
    series,
    allUsers,
  } = useApp();

  const [locationState, setLocationState] = useState<ParsedRoute>(() => resolveInitialLocation());
  const [showHowItWorks, setShowHowItWorks] = useState<boolean>(false);

  const currentRoute = locationState.route;

  // Apply initial ?q= search query or /login /signup modal trigger
  useEffect(() => {
    const q = locationState.searchParams.get('q');
    if (q) {
      setSearchQuery(q);
    }
    if (locationState.authModalMode) {
      setAuthModalMode(locationState.authModalMode);
      setShowAuthModal(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to browser Back / Forward (popstate) and legacy hashchange events
  useEffect(() => {
    const handlePopState = () => {
      if (window.location.hash) {
        const legacyPath = parseLegacyHash(window.location.hash);
        if (legacyPath) {
          window.history.replaceState(null, '', legacyPath);
        }
      }
      const parsed = pathToRoute(window.location.pathname, window.location.search);
      setLocationState(parsed);

      const q = parsed.searchParams.get('q');
      if (parsed.canonicalPath === '/stories' && q !== null) {
        setSearchQuery(q);
      } else if (parsed.canonicalPath !== '/stories') {
        setSearchQuery('');
      }

      if (parsed.authModalMode) {
        setAuthModalMode(parsed.authModalMode);
        setShowAuthModal(true);
      }
    };

    const handleHashChange = () => {
      if (!window.location.hash) return;
      const legacyPath = parseLegacyHash(window.location.hash);
      if (legacyPath) {
        window.history.replaceState(null, '', legacyPath);
        const url = new URL(legacyPath, window.location.origin);
        const parsed = pathToRoute(url.pathname, url.search);
        setLocationState(parsed);
        if (parsed.authModalMode) {
          setAuthModalMode(parsed.authModalMode);
          setShowAuthModal(true);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [setAuthModalMode, setSearchQuery, setShowAuthModal]);

  // Centralized History API navigator (accepts either clean paths "/stories" or legacy keys "stories")
  const navigate = useCallback(
    (routeOrPath: string, options?: { keepSearch?: boolean; replace?: boolean }) => {
      if (!options?.keepSearch) {
        setSearchQuery('');
      }

      const targetPath = routeToPath(routeOrPath);
      const url = new URL(targetPath, window.location.origin);

      // Preserve search query in URL when navigating to /stories with keepSearch
      if (options?.keepSearch && url.pathname === '/stories' && !url.search) {
        const currentQ = window.location.search;
        if (currentQ) {
          url.search = currentQ;
        }
      }

      const nextFull = `${url.pathname}${url.search}`;
      const currentFull = `${window.location.pathname}${window.location.search}`;

      if (nextFull !== currentFull || window.location.hash) {
        if (options?.replace) {
          window.history.replaceState(null, '', nextFull);
        } else {
          window.history.pushState(null, '', nextFull);
        }
      }

      const parsed = pathToRoute(url.pathname, url.search);
      setLocationState(parsed);

      if (parsed.authModalMode) {
        setAuthModalMode(parsed.authModalMode);
        setShowAuthModal(true);
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setAuthModalMode, setSearchQuery, setShowAuthModal]
  );

  // Dynamic per-page SEO metadata, canonical link, Open Graph, robots & JSON-LD
  useEffect(() => {
    // Story Reader or PDF Reader
    if (currentRoute.startsWith('read:') || currentRoute.startsWith('pdf-reader:')) {
      const isPdf = currentRoute.startsWith('pdf-reader:');
      const storyId = currentRoute.split(':')[1];
      const story = stories.find((s) => s.id === storyId);
      if (story) {
        updatePageSEO({
          title: isPdf
            ? `${story.title} (PDF) by ${story.author} — StoryNest`
            : `${story.title} by ${story.author} — StoryNest`,
          description: story.description || `Read "${story.title}" by ${story.author} on StoryNest.`,
          path: isPdf ? `/pdf/${encodeURIComponent(story.id)}` : `/read/${encodeURIComponent(story.id)}`,
          image: story.coverImage,
          type: 'article',
          noIndex: story.visibility === 'private' || story.visibility === 'unlisted' || story.status !== 'published',
          jsonLd: buildStoryJsonLd(story),
        });
        return;
      }
      updatePageSEO({
        title: isPdf ? 'PDF E-Reader — StoryNest' : 'Story Reader — StoryNest',
        description: 'Read heartfelt stories on StoryNest.',
        path: locationState.canonicalPath,
        type: 'article',
      });
      return;
    }

    // Series detail
    if (currentRoute.startsWith('series:')) {
      const seriesId = currentRoute.split(':')[1];
      const foundSeries = series.find((s) => s.id === seriesId);
      if (foundSeries) {
        updatePageSEO({
          title: `${foundSeries.title} — StoryNest Series`,
          description: foundSeries.description || `Explore ${foundSeries.title} on StoryNest.`,
          path: `/series/${encodeURIComponent(foundSeries.id)}`,
          image: foundSeries.coverUrl,
          type: 'book',
          noIndex: foundSeries.visibility === 'private' || foundSeries.visibility === 'unlisted',
          jsonLd: buildSeriesJsonLd(foundSeries),
        });
        return;
      }
    }

    // Author profile
    if (currentRoute.startsWith('user:') || currentRoute.startsWith('author:')) {
      const idOrHandle = currentRoute.slice(currentRoute.indexOf(':') + 1);
      const foundUser = allUsers.find(
        (u) =>
          u.id === idOrHandle ||
          (u.username && u.username.toLowerCase() === idOrHandle.toLowerCase()) ||
          u.name.toLowerCase() === idOrHandle.toLowerCase()
      );
      if (foundUser) {
        const handleLabel = foundUser.username ? ` (@${foundUser.username})` : '';
        updatePageSEO({
          title: `${foundUser.name}${handleLabel} — StoryNest`,
          description: foundUser.bio || `Explore stories written by ${foundUser.name} on StoryNest.`,
          path: `/author/${encodeURIComponent(foundUser.username || foundUser.id)}`,
          image: foundUser.avatar,
          type: 'profile',
          noIndex: Boolean(foundUser.isPrivate || foundUser.accountPrivacy === 'private'),
          jsonLd: buildAuthorJsonLd(foundUser, foundUser.username || foundUser.id),
        });
        return;
      }
      updatePageSEO({
        title: `${idOrHandle} — StoryNest Author`,
        description: `Explore stories and updates by ${idOrHandle} on StoryNest.`,
        path: locationState.canonicalPath,
        type: 'profile',
      });
      return;
    }

    // Static routes, /login, /signup, 404, etc.
    updatePageSEO(getStaticRouteSEO(currentRoute, locationState.canonicalPath));
  }, [currentRoute, locationState.canonicalPath, stories, series, allUsers]);

  // Route Dispatcher
  const renderCurrentPage = () => {
    if (locationState.isNotFound || currentRoute === 'not-found') {
      return <NotFoundPage navigate={navigate} path={locationState.canonicalPath} />;
    }

    // 1. Reader Route: /read/:storyId or /read/:storyId/:chapterId
    if (currentRoute.startsWith('read:')) {
      const parts = currentRoute.split(':');
      const storyId = parts[1];
      const chapterId = parts[2];
      return (
        <StoryReaderPage
          storyId={storyId}
          initialChapterId={chapterId}
          navigate={navigate}
        />
      );
    }

    // 1b. PDF E-Reader Route: /pdf/:storyId
    if (currentRoute.startsWith('pdf-reader:')) {
      const storyId = currentRoute.slice('pdf-reader:'.length);
      return <PdfReaderPage storyId={storyId} navigate={navigate} />;
    }

    // 1c. Series Detail Route: /series/:seriesId
    if (currentRoute.startsWith('series:')) {
      const seriesId = currentRoute.slice('series:'.length);
      return <SeriesDetailPage seriesId={seriesId} navigate={navigate} />;
    }

    // 2. Stories with initial genre: /stories?genre=Romance
    if (currentRoute.startsWith('stories:')) {
      const genre = currentRoute.slice('stories:'.length);
      return <StoriesPage navigate={navigate} initialGenre={genre} />;
    }

    // 3. Profile & Author Routes
    if (
      currentRoute.startsWith('profile:') ||
      currentRoute.startsWith('user:') ||
      currentRoute.startsWith('author:')
    ) {
      const sepIdx = currentRoute.indexOf(':');
      const subroute = currentRoute.slice(sepIdx + 1);
      return <ProfilePage navigate={navigate} subroute={subroute} />;
    }

    // Standard Routes
    switch (currentRoute) {
      case 'home':
        return (
          <Home
            navigate={navigate}
            onOpenHowItWorks={() => setShowHowItWorks(true)}
          />
        );
      case 'stories':
        return <StoriesPage navigate={navigate} />;
      case 'series':
        return <SeriesListPage navigate={navigate} />;
      case 'genres':
        return <GenresPage navigate={navigate} />;
      case 'top-reads':
        return <TopReadsPage navigate={navigate} />;
      case 'about':
        return <AboutPage navigate={navigate} />;
      case 'contact':
        return <ContactPage navigate={navigate} />;
      case 'privacy':
        return <PrivacyPage navigate={navigate} />;
      case 'terms':
        return <TermsPage navigate={navigate} />;
      case 'library':
        return <MyLibraryPage navigate={navigate} />;
      case 'guidelines':
        return <GuidelinesPage navigate={navigate} />;
      case 'studio':
        return (
          <ProtectedRoute
            navigate={navigate}
            fallbackMessage="Please sign in to open Creator Studio."
          >
            <CreatorStudioPage navigate={navigate} />
          </ProtectedRoute>
        );
      case 'upload':
      case 'studio/new':
        return (
          <ProtectedRoute
            navigate={navigate}
            fallbackMessage="Please sign in to open the StoryNest Publishing Studio."
          >
            <UploadStoryPage navigate={navigate} initialSourceMode="choose" />
          </ProtectedRoute>
        );
      case 'write':
        return (
          <ProtectedRoute
            navigate={navigate}
            fallbackMessage="Please sign in to start writing your story in StoryNest."
          >
            <UploadStoryPage navigate={navigate} initialSourceMode="editor" />
          </ProtectedRoute>
        );
      case 'profile':
        return (
          <ProtectedRoute
            navigate={navigate}
            fallbackMessage="Please sign in to view your personal profile, bookmarks, and reading library."
          >
            <ProfilePage navigate={navigate} />
          </ProtectedRoute>
        );
      case 'admin':
        return (
          <ProtectedRoute
            navigate={navigate}
            requiredRole="admin"
            fallbackMessage="Please sign in with administrator credentials to access the moderation console."
          >
            <AdminPage navigate={navigate} />
          </ProtectedRoute>
        );
      default:
        return <NotFoundPage navigate={navigate} path={locationState.canonicalPath} />;
    }
  };

  const isReadingPage =
    currentRoute.startsWith('read:') || currentRoute.startsWith('pdf-reader:');

  return (
    <div className="relative min-h-screen bg-[#070b14] text-slate-100 flex flex-col font-sans-ui selection:bg-amber-500/30 selection:text-amber-200">
      <AppBackground isReadingPage={isReadingPage} />

      {!isReadingPage && (
        <div className="relative z-30">
          <Navbar currentRoute={currentRoute} navigate={navigate} />
        </div>
      )}

      <main className="relative z-10 flex-1 w-full">
        <Suspense fallback={<PageFallback />}>{renderCurrentPage()}</Suspense>
      </main>

      {!isReadingPage && (
        <div className="relative z-20">
          <Footer navigate={navigate} />
        </div>
      )}

      <div className="relative z-50">
        <ToastContainer />
      </div>

      {showAuthModal && (
        <Suspense fallback={null}>
          <AuthModal navigate={navigate} />
        </Suspense>
      )}

      <OfflineIndicator />

      {showHowItWorks && (
        <Suspense fallback={null}>
          <HowItWorksModal
            isOpen={showHowItWorks}
            onClose={() => setShowHowItWorks(false)}
            onExplore={() => navigate('/stories')}
            onUpload={() => navigate('/write')}
          />
        </Suspense>
      )}
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;
