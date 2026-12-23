import {
  SITE_URL,
  SITE_NAME,
  SITE_TAGLINE,
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
} from '../config/site';
import { Story, Series, User } from '../types';

export interface SEOOptions {
  title: string;
  description?: string;
  path?: string;
  image?: string;
  type?: 'website' | 'article' | 'book' | 'profile';
  noIndex?: boolean;
  jsonLd?: Record<string, any> | Record<string, any>[] | null;
}

const LD_SCRIPT_ID = 'storynest-ld';

function trimDescription(text: string, maxLen = 158): string {
  const cleaned = (text || DEFAULT_DESCRIPTION).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 90 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

function resolveOgImage(img?: string): string {
  if (!img) return DEFAULT_OG_IMAGE;
  if (img.startsWith('http://') || img.startsWith('https://')) return img;
  if (img.startsWith('/')) return `${SITE_URL}${img}`;
  return DEFAULT_OG_IMAGE;
}

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(url: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

function setJsonLd(data?: Record<string, any> | Record<string, any>[] | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(LD_SCRIPT_ID);
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = LD_SCRIPT_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

/**
 * Updates <title>, description, canonical URL, Open Graph, Twitter cards,
 * robots directives, and JSON-LD structured data for the active route.
 */
export function updatePageSEO(options: SEOOptions): void {
  if (typeof document === 'undefined') return;

  const path = (options.path || '/').split('?')[0].split('#')[0] || '/';
  const normalizedPath = path === '/' ? '/' : path.replace(/\/+$/, '');
  const canonicalUrl = `${SITE_URL}${normalizedPath}`;
  const description = trimDescription(options.description || DEFAULT_DESCRIPTION);
  const image = resolveOgImage(options.image);
  const ogType = options.type || 'website';

  document.title = options.title;
  setMetaTag('name', 'description', description);
  setMetaTag('name', 'robots', options.noIndex ? 'noindex, nofollow' : 'index, follow');
  setCanonicalLink(canonicalUrl);

  // Open Graph
  setMetaTag('property', 'og:site_name', SITE_NAME);
  setMetaTag('property', 'og:title', options.title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:image', image);
  setMetaTag('property', 'og:type', ogType);

  // Twitter / X Cards
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', options.title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', image);

  // JSON-LD
  setJsonLd(options.jsonLd ?? null);
}

export function buildHomeJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: SITE_NAME,
        alternateName: 'Story Nest',
        url: SITE_URL,
        description: DEFAULT_DESCRIPTION,
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SITE_URL}/stories?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        name: SITE_NAME,
        url: SITE_URL,
        logo: DEFAULT_OG_IMAGE,
        sameAs: ['https://www.instagram.com/nithinreddy3093/'],
        slogan: SITE_TAGLINE,
      },
    ],
  };
}

export function buildStoryJsonLd(story: Story) {
  const storyUrl = `${SITE_URL}/read/${encodeURIComponent(story.id)}`;
  const isUrlImage =
    typeof story.coverImage === 'string' &&
    (story.coverImage.startsWith('http://') || story.coverImage.startsWith('https://'));

  return {
    '@context': 'https://schema.org',
    '@type': story.chapters && story.chapters.length > 2 ? 'Book' : 'Article',
    headline: story.title,
    name: story.title,
    description: trimDescription(story.description || DEFAULT_DESCRIPTION, 200),
    url: storyUrl,
    mainEntityOfPage: storyUrl,
    inLanguage: story.language || 'en',
    genre: story.genre,
    datePublished: story.createdAt,
    dateModified: story.updatedAt || story.createdAt,
    author: {
      '@type': 'Person',
      name: story.author || 'StoryNest Author',
      ...(story.authorId ? { url: `${SITE_URL}/author/${encodeURIComponent(story.authorId)}` } : {}),
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: DEFAULT_OG_IMAGE,
      },
    },
    ...(isUrlImage ? { image: story.coverImage } : { image: DEFAULT_OG_IMAGE }),
  };
}

export function buildSeriesJsonLd(series: Series) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BookSeries',
    name: series.title,
    description: trimDescription(series.description || DEFAULT_DESCRIPTION, 200),
    url: `${SITE_URL}/series/${encodeURIComponent(series.id)}`,
    ...(series.authorName
      ? {
          author: {
            '@type': 'Person',
            name: series.authorName,
          },
        }
      : {}),
  };
}

export function buildAuthorJsonLd(author: User, canonicalId: string) {
  const handle = author.username ? `@${author.username}` : undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: author.name || author.displayName || 'StoryNest Author',
    ...(handle ? { alternateName: handle } : {}),
    url: `${SITE_URL}/author/${encodeURIComponent(canonicalId)}`,
    ...(author.bio ? { description: trimDescription(author.bio, 180) } : {}),
    ...(author.avatar && author.avatar.startsWith('http') ? { image: author.avatar } : {}),
  };
}

/**
 * Default static SEO metadata for non-detail routes.
 */
export function getStaticRouteSEO(route: string, canonicalPath: string): SEOOptions {
  if (canonicalPath === '/login') {
    return {
      title: 'Sign In — StoryNest',
      description: 'Sign in to StoryNest to save bookmarks, write stories, and track your reading progress.',
      path: '/login',
      noIndex: true,
    };
  }
  if (canonicalPath === '/signup') {
    return {
      title: 'Create Account — StoryNest',
      description: 'Create your free StoryNest account to read, bookmark, and publish original stories.',
      path: '/signup',
      noIndex: true,
    };
  }
  if (route === 'not-found') {
    return {
      title: 'Page Not Found — StoryNest',
      description: 'The page you are looking for could not be found on StoryNest.',
      path: canonicalPath,
      noIndex: true,
    };
  }

  switch (route) {
    case 'home':
      return {
        title: 'StoryNest — Stories that stay with you',
        description: DEFAULT_DESCRIPTION,
        path: '/',
        type: 'website',
        jsonLd: buildHomeJsonLd(),
      };
    case 'stories':
      return {
        title: 'All Stories — StoryNest',
        description: 'Browse all published stories on StoryNest — romance, drama, mystery, emotional reads, and short stories.',
        path: '/stories',
      };
    case 'series':
      return {
        title: 'Story Series & Sagas — StoryNest',
        description: 'Explore multi-part novels, ongoing series, and connected story collections on StoryNest.',
        path: '/series',
      };
    case 'genres':
      return {
        title: 'Explore Genres — StoryNest',
        description: 'Find stories by mood and genre including Romance, Drama, Emotional, Mystery, Friendship, and 90s Vibes.',
        path: '/genres',
      };
    case 'top-reads':
      return {
        title: 'Top Reads — StoryNest',
        description: 'Discover the most loved and most read stories on StoryNest right now.',
        path: '/top-reads',
      };
    case 'about':
      return {
        title: 'About StoryNest — Our Story & Mission',
        description: 'Learn about StoryNest, a calm home for heartfelt storytelling, reading, and independent authors.',
        path: '/about',
      };
    case 'contact':
      return {
        title: 'Contact & Help — StoryNest',
        description: 'Reach out to the StoryNest team for support, feedback, partnerships, or copyright reports.',
        path: '/contact',
      };
    case 'guidelines':
      return {
        title: 'Community & Publishing Guidelines — StoryNest',
        description: 'Read StoryNest guidelines for respectful reading, original storytelling, and safe publishing.',
        path: '/guidelines',
      };
    case 'privacy':
      return {
        title: 'Privacy Policy — StoryNest',
        description: 'Learn how StoryNest handles account data, uploaded manuscripts, cookies, and reader privacy.',
        path: '/privacy',
      };
    case 'terms':
      return {
        title: 'Terms of Service — StoryNest',
        description: 'Review StoryNest Terms of Service covering story ownership, publishing rights, and community use.',
        path: '/terms',
      };
    case 'library':
      return {
        title: 'My Library — StoryNest',
        description: 'Your saved bookmarks, reading progress, and offline stories on StoryNest.',
        path: '/library',
        noIndex: true,
      };
    case 'write':
    case 'upload':
    case 'studio/new':
      return {
        title: 'Write & Publish — StoryNest Studio',
        description: 'Write or import a story, review chapters, and publish to StoryNest.',
        path: '/write',
        noIndex: true,
      };
    case 'studio':
      return {
        title: 'Creator Studio — StoryNest',
        description: 'Manage your published stories, drafts, and series on StoryNest.',
        path: '/studio',
        noIndex: true,
      };
    case 'profile':
    case 'admin':
      return {
        title: route === 'admin' ? 'Admin Console — StoryNest' : 'Profile — StoryNest',
        description: 'Manage your StoryNest account and settings.',
        path: canonicalPath,
        noIndex: true,
      };
    default:
      if (route.startsWith('stories:')) {
        const g = route.slice('stories:'.length);
        return {
          title: `${g} Stories — StoryNest`,
          description: `Read heartfelt ${g.toLowerCase()} stories on StoryNest. Discover new voices and timeless tales.`,
          path: '/stories',
        };
      }
      if (route.startsWith('profile:')) {
        return {
          title: 'Profile — StoryNest',
          description: 'Manage your StoryNest profile, stories, and bookmarks.',
          path: canonicalPath,
          noIndex: true,
        };
      }
      return {
        title: 'StoryNest — Stories that stay with you',
        description: DEFAULT_DESCRIPTION,
        path: canonicalPath,
      };
  }
}
