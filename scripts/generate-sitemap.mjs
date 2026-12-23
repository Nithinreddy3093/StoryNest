import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = (process.env.VITE_SITE_URL || 'https://my-story-nest.vercel.app').replace(/\/+$/, '');
const today = new Date().toISOString().slice(0, 10);

const coreRoutes = [
  { loc: '/', changefreq: 'daily', priority: '1.0' },
  { loc: '/stories', changefreq: 'daily', priority: '0.9' },
  { loc: '/series', changefreq: 'daily', priority: '0.8' },
  { loc: '/genres', changefreq: 'weekly', priority: '0.8' },
  { loc: '/top-reads', changefreq: 'daily', priority: '0.8' },
  { loc: '/about', changefreq: 'monthly', priority: '0.6' },
  { loc: '/contact', changefreq: 'monthly', priority: '0.5' },
  { loc: '/guidelines', changefreq: 'monthly', priority: '0.5' },
  { loc: '/privacy', changefreq: 'yearly', priority: '0.3' },
  { loc: '/terms', changefreq: 'yearly', priority: '0.3' },
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getStringField(fields, key) {
  return fields?.[key]?.stringValue || '';
}

function getBoolField(fields, key) {
  return fields?.[key]?.booleanValue === true;
}

async function fetchCollection(baseUrl, collectionName) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(`${baseUrl}/${collectionName}?pageSize=300`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.documents) ? json.documents : [];
  } catch {
    return [];
  }
}

async function main() {
  const entries = coreRoutes.map((r) => ({
    loc: `${SITE_URL}${r.loc}`,
    lastmod: today,
    changefreq: r.changefreq,
    priority: r.priority,
  }));

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const projectId = cfg.projectId;
      const dbId = cfg.firestoreDatabaseId || '(default)';
      const restBase = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${encodeURIComponent(dbId)}/documents`;

      const [storiesDocs, seriesDocs, userDocs] = await Promise.all([
        fetchCollection(restBase, 'stories'),
        fetchCollection(restBase, 'series'),
        fetchCollection(restBase, 'users'),
      ]);

      for (const doc of storiesDocs) {
        const f = doc.fields || {};
        const status = getStringField(f, 'status') || 'published';
        const visibility = getStringField(f, 'visibility') || 'public';
        if (status !== 'published' || visibility !== 'public') continue;
        const id = getStringField(f, 'id') || doc.name.split('/').pop();
        if (!id) continue;
        const updatedAt = (getStringField(f, 'updatedAt') || getStringField(f, 'createdAt') || today).slice(0, 10);
        entries.push({
          loc: `${SITE_URL}/read/${encodeURIComponent(id)}`,
          lastmod: /^\d{4}-\d{2}-\d{2}$/.test(updatedAt) ? updatedAt : today,
          changefreq: 'weekly',
          priority: '0.8',
        });
      }

      for (const doc of seriesDocs) {
        const f = doc.fields || {};
        const visibility = getStringField(f, 'visibility') || 'public';
        if (visibility !== 'public') continue;
        const id = getStringField(f, 'id') || doc.name.split('/').pop();
        if (!id) continue;
        const updatedAt = (getStringField(f, 'updatedAt') || getStringField(f, 'createdAt') || today).slice(0, 10);
        entries.push({
          loc: `${SITE_URL}/series/${encodeURIComponent(id)}`,
          lastmod: /^\d{4}-\d{2}-\d{2}$/.test(updatedAt) ? updatedAt : today,
          changefreq: 'weekly',
          priority: '0.7',
        });
      }

      for (const doc of userDocs) {
        const f = doc.fields || {};
        const privacy = getStringField(f, 'accountPrivacy') || 'public';
        if (privacy === 'private' || getBoolField(f, 'isPrivate')) continue;
        const handle = getStringField(f, 'username') || getStringField(f, 'id') || doc.name.split('/').pop();
        if (!handle) continue;
        entries.push({
          loc: `${SITE_URL}/author/${encodeURIComponent(handle)}`,
          lastmod: today,
          changefreq: 'weekly',
          priority: '0.6',
        });
      }
    }
  } catch {
    // Graceful fallback: keep core routes only
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map(
      (e) =>
        `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;

  const outPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
  fs.writeFileSync(outPath, xml, 'utf8');
  console.log(`Generated sitemap.xml with ${entries.length} URL(s).`);
}

main();
