import { File, Directory, Paths } from 'expo-file-system';

// Tales saved for reading without internet. Each one is a JSON file in the
// app's own documents folder, with its cover picture next to it.
// Pictures inside the tale are not downloaded (they show when back online).
const dir = () => new Directory(Paths.document, 'offline-tales');
const fileFor = (slug) => new File(dir(), `${encodeURIComponent(slug)}.json`);
const coverFor = (slug) => new File(dir(), `${encodeURIComponent(slug)}.cover`);

function ensureDir() {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export function isSaved(slug) {
  try { return fileFor(slug).exists; } catch { return false; }
}

export async function saveStory(story) {
  ensureDir();
  let coverUri = null;
  if (story.coverImage?.url) {
    try {
      const out = coverFor(story.slug);
      if (out.exists) out.delete();
      const downloaded = await File.downloadFileAsync(story.coverImage.url, out);
      coverUri = downloaded.uri;
    } catch { /* the tale still works without its cover */ }
  }
  const { related, likes, ...rest } = story; // not needed offline
  const copy = { ...rest, offlineCoverUri: coverUri, savedAt: Date.now() };
  fileFor(story.slug).write(JSON.stringify(copy));
  return copy;
}

export async function loadStory(slug) {
  try {
    const f = fileFor(slug);
    if (!f.exists) return null;
    return JSON.parse(await f.text());
  } catch { return null; }
}

export function removeStory(slug) {
  try { const f = fileFor(slug); if (f.exists) f.delete(); } catch { /* already gone */ }
  try { const c = coverFor(slug); if (c.exists) c.delete(); } catch { /* already gone */ }
}

// Every saved tale (light fields only), newest first.
export async function listSaved() {
  try {
    const d = dir();
    if (!d.exists) return [];
    const files = d.list().filter((f) => f instanceof File && f.name.endsWith('.json'));
    const out = [];
    for (const f of files) {
      try {
        const s = JSON.parse(await f.text());
        out.push({
          _id: s._id, slug: s.slug, title: s.title, country: s.country, category: s.category,
          shortDescription: s.shortDescription, averageRating: s.averageRating, views: s.views,
          coverImage: s.offlineCoverUri ? { url: s.offlineCoverUri } : s.coverImage, savedAt: s.savedAt,
        });
      } catch { /* skip a broken file */ }
    }
    return out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch { return []; }
}

export function removeAll() {
  try { const d = dir(); if (d.exists) d.delete(); } catch { /* nothing saved */ }
}
