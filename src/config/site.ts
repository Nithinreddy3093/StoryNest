export const SITE_URL = (
  import.meta.env?.VITE_SITE_URL || 'https://my-story-nest.vercel.app'
).replace(/\/+$/, '');

export const SITE_NAME = 'StoryNest';
export const SITE_TAGLINE = 'Stories that stay with you';
export const DEFAULT_DESCRIPTION =
  'Read heartfelt stories, short or long. Discover romance, drama, mystery, and multi-part series, or write and publish your own story on StoryNest.';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
