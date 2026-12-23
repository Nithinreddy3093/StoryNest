import React from 'react';
import { SITE_URL } from '../config/site';

export interface ParsedRoute {
  /** Internal route identifier used by App.tsx renderers */
  route: string;
  /** Clean canonical pathname starting with '/' (no query or hash) */
  canonicalPath: string;
  /** Full path + search query if present */
  fullPath: string;
  /** URLSearchParams parsed from current search string */
  searchParams: URLSearchParams;
  /** Optional auth modal trigger for /login and /signup */
  authModalMode?: 'login' | 'signup';
  /** True when the path does not match any known StoryNest route */
  isNotFound?: boolean;
}

const STATIC_ROUTE_TO_PATH: Record<string, string> = {
  home: '/',
  stories: '/stories',
  series: '/series',
  genres: '/genres',
  'top-reads': '/top-reads',
  about: '/about',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  guidelines: '/guidelines',
  library: '/library',
  upload: '/write',
  write: '/write',
  'studio/new': '/write',
  studio: '/studio',
  dashboard: '/studio',
  admin: '/admin',
  profile: '/profile',
  login: '/login',
  signin: '/login',
  auth: '/login',
  signup: '/signup',
  register: '/signup',
};

/**
 * Converts either an internal StoryNest route key (e.g. "read:story-123",
 * "stories:Romance", "upload", "home") or a clean path (e.g. "/stories")
 * into a canonical History API path starting with "/".
 */
export function routeToPath(routeOrPath: string): string {
  const raw = (routeOrPath || '').trim();
  if (!raw || raw === 'home' || raw === '/') return '/';

  // Already a clean path starting with "/"
  if (raw.startsWith('/')) {
    const cleaned = raw.replace(/\/{2,}/g, '/');
    return cleaned.length > 1 ? cleaned.replace(/\/+$/, '') : '/';
  }

  // Direct static mapping
  if (STATIC_ROUTE_TO_PATH[raw]) {
    return STATIC_ROUTE_TO_PATH[raw];
  }

  // Parameterized internal routes
  if (raw.startsWith('read:')) {
    const rest = raw.slice('read:'.length).split(':');
    const storyId = encodeURIComponent(rest[0] || '');
    const chapterId = rest[1] ? `/${encodeURIComponent(rest[1])}` : '';
    return `/read/${storyId}${chapterId}`;
  }

  if (raw.startsWith('pdf-reader:') || raw.startsWith('pdf-reader/')) {
    const sep = raw.includes(':') ? ':' : '/';
    const id = raw.slice('pdf-reader'.length + 1);
    return `/pdf/${encodeURIComponent(id)}`;
  }

  if (raw.startsWith('series:') || raw.startsWith('series/')) {
    const sep = raw.includes(':') ? ':' : '/';
    const id = raw.slice('series'.length + 1);
    return `/series/${encodeURIComponent(id)}`;
  }

  if (raw.startsWith('stories:')) {
    const genre = raw.slice('stories:'.length);
    return genre && genre !== 'All'
      ? `/stories?genre=${encodeURIComponent(genre)}`
      : '/stories';
  }

  if (raw.startsWith('user:') || raw.startsWith('user/')) {
    const id = raw.slice('user'.length + 1);
    return `/author/${encodeURIComponent(id)}`;
  }

  if (raw.startsWith('author:') || raw.startsWith('author/')) {
    const nameOrId = raw.slice('author'.length + 1);
    return `/author/${encodeURIComponent(nameOrId)}`;
  }

  if (raw.startsWith('profile:') || raw.startsWith('profile/')) {
    const sub = raw.slice('profile'.length + 1);
    return sub ? `/profile/${sub.split('/').map(encodeURIComponent).join('/')}` : '/profile';
  }

  return `/${raw}`;
}

/**
 * Parses a legacy hash URL (e.g. "#stories", "#read:story-123", "#series:abc",
 * "#privacy", "#profile/username") into its clean History API path, or returns
 * null if the hash is not a recognized legacy route.
 */
export function parseLegacyHash(rawHash: string): string | null {
  const trimmed = (rawHash || '').replace(/^#\/?/, '').trim();
  if (!trimmed) return null;

  // Separate optional query inside hash (rare, e.g. #stories?genre=Romance)
  const qIndex = trimmed.indexOf('?');
  const hashRoute = qIndex >= 0 ? trimmed.slice(0, qIndex) : trimmed;
  const hashQuery = qIndex >= 0 ? trimmed.slice(qIndex) : '';

  const lower = hashRoute.toLowerCase();

  if (lower === 'home') return '/';
  if (lower === 'stories') return `/stories${hashQuery}`;
  if (lower === 'series') return '/series';
  if (lower === 'genres') return '/genres';
  if (lower === 'top-reads') return '/top-reads';
  if (lower === 'about') return '/about';
  if (lower === 'contact') return '/contact';
  if (lower === 'privacy') return '/privacy';
  if (lower === 'terms') return '/terms';
  if (lower === 'guidelines') return '/guidelines';
  if (lower === 'library') return '/library';
  if (lower === 'upload' || lower === 'write' || lower === 'studio/new') return '/write';
  if (lower === 'studio' || lower === 'dashboard') return '/studio';
  if (lower === 'admin') return '/admin';
  if (lower === 'login' || lower === 'signin' || lower === 'auth') return '/login';
  if (lower === 'signup' || lower === 'register') return '/signup';
  if (lower === 'profile') return '/profile';

  if (hashRoute.startsWith('read:')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('pdf-reader:') || hashRoute.startsWith('pdf-reader/')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('series:') || hashRoute.startsWith('series/')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('stories:')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('user:') || hashRoute.startsWith('user/')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('author:') || hashRoute.startsWith('author/')) {
    return routeToPath(hashRoute);
  }
  if (hashRoute.startsWith('profile:') || hashRoute.startsWith('profile/')) {
    return routeToPath(hashRoute);
  }

  return null;
}

/**
 * Resolves a clean pathname + search string into StoryNest's internal route descriptor.
 */
export function pathToRoute(pathname: string, search: string = ''): ParsedRoute {
  const normalizedPath =
    (pathname || '/').replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(search || '');
  const fullPath = `${normalizedPath}${search || ''}`;

  const safeDecode = (val: string) => {
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  };

  if (normalizedPath === '/') {
    return { route: 'home', canonicalPath: '/', fullPath, searchParams };
  }

  // Exact static paths
  switch (normalizedPath) {
    case '/stories': {
      const genre = searchParams.get('genre');
      return {
        route: genre && genre.toLowerCase() !== 'all' ? `stories:${genre}` : 'stories',
        canonicalPath: '/stories',
        fullPath,
        searchParams,
      };
    }
    case '/series':
      return { route: 'series', canonicalPath: '/series', fullPath, searchParams };
    case '/genres':
      return { route: 'genres', canonicalPath: '/genres', fullPath, searchParams };
    case '/top-reads':
      return { route: 'top-reads', canonicalPath: '/top-reads', fullPath, searchParams };
    case '/about':
      return { route: 'about', canonicalPath: '/about', fullPath, searchParams };
    case '/contact':
      return { route: 'contact', canonicalPath: '/contact', fullPath, searchParams };
    case '/privacy':
      return { route: 'privacy', canonicalPath: '/privacy', fullPath, searchParams };
    case '/terms':
      return { route: 'terms', canonicalPath: '/terms', fullPath, searchParams };
    case '/guidelines':
      return { route: 'guidelines', canonicalPath: '/guidelines', fullPath, searchParams };
    case '/library':
      return { route: 'library', canonicalPath: '/library', fullPath, searchParams };
    case '/write':
    case '/upload':
    case '/studio/new':
      return { route: 'write', canonicalPath: '/write', fullPath, searchParams };
    case '/studio':
    case '/dashboard':
      return { route: 'studio', canonicalPath: '/studio', fullPath, searchParams };
    case '/admin':
      return { route: 'admin', canonicalPath: '/admin', fullPath, searchParams };
    case '/profile':
      return { route: 'profile', canonicalPath: '/profile', fullPath, searchParams };
    case '/login':
    case '/signin':
    case '/auth':
      return {
        route: 'home',
        canonicalPath: '/login',
        fullPath,
        searchParams,
        authModalMode: 'login',
      };
    case '/signup':
    case '/register':
      return {
        route: 'home',
        canonicalPath: '/signup',
        fullPath,
        searchParams,
        authModalMode: 'signup',
      };
  }

  // Dynamic routes
  const segments = normalizedPath.split('/').filter(Boolean);

  // /read/:storyId or /read/:storyId/:chapterId
  if (segments[0] === 'read' && segments[1]) {
    const storyId = safeDecode(segments[1]);
    const chapterId = segments[2] ? safeDecode(segments[2]) : undefined;
    return {
      route: chapterId ? `read:${storyId}:${chapterId}` : `read:${storyId}`,
      canonicalPath: `/read/${encodeURIComponent(storyId)}`,
      fullPath,
      searchParams,
    };
  }

  // /pdf/:storyId or /pdf-reader/:storyId
  if ((segments[0] === 'pdf' || segments[0] === 'pdf-reader') && segments[1]) {
    const storyId = safeDecode(segments[1]);
    return {
      route: `pdf-reader:${storyId}`,
      canonicalPath: `/pdf/${encodeURIComponent(storyId)}`,
      fullPath,
      searchParams,
    };
  }

  // /series/:seriesId
  if (segments[0] === 'series' && segments[1]) {
    const seriesId = safeDecode(segments[1]);
    return {
      route: `series:${seriesId}`,
      canonicalPath: `/series/${encodeURIComponent(seriesId)}`,
      fullPath,
      searchParams,
    };
  }

  // /author/:idOrHandle (alias: /user/:id)
  if ((segments[0] === 'author' || segments[0] === 'user') && segments[1]) {
    const idOrHandle = safeDecode(segments[1]);
    return {
      route: `user:${idOrHandle}`,
      canonicalPath: `/author/${encodeURIComponent(idOrHandle)}`,
      fullPath,
      searchParams,
    };
  }

  // /profile/:subroute
  if (segments[0] === 'profile' && segments[1]) {
    const sub = segments.slice(1).map(safeDecode).join(':');
    return {
      route: `profile:${sub}`,
      canonicalPath: normalizedPath,
      fullPath,
      searchParams,
    };
  }

  return {
    route: 'not-found',
    canonicalPath: normalizedPath,
    fullPath,
    searchParams,
    isNotFound: true,
  };
}

/**
 * Builds an absolute canonical URL for sharing, canonical tags, and Open Graph.
 */
export function buildAbsoluteUrl(routeOrPath: string): string {
  const path = routeToPath(routeOrPath);
  return `${SITE_URL}${path === '/' ? '/' : path}`;
}

/**
 * Handles clicks on internal <a href="/..."> links so normal left-clicks use
 * smooth SPA navigation while Ctrl/Cmd/Shift/middle-click open in a new tab.
 */
export function handleSpaLinkClick(
  event: React.MouseEvent<HTMLAnchorElement>,
  targetRouteOrPath: string,
  navigate: (route: string, options?: { keepSearch?: boolean; replace?: boolean }) => void,
  options?: { keepSearch?: boolean; replace?: boolean; onAfter?: () => void }
): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigate(targetRouteOrPath, { keepSearch: options?.keepSearch, replace: options?.replace });
  options?.onAfter?.();
}
