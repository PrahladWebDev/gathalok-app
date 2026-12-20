import AsyncStorage from '@react-native-async-storage/async-storage';

// Where you stopped in each tale, kept on the phone, so a tale opens where you
// left it and Home can offer "Continue reading".
//   { slug, title, cover, country, ratio (0–1 through the tale), y, at }
const KEY = 'gathalok_reading_positions';
const MAX = 30;

async function all() {
  try { return JSON.parse(await AsyncStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export async function getPosition(slug) {
  return (await all())[slug] || null;
}

export async function savePosition(entry) {
  if (!entry?.slug) return;
  const list = await all();
  list[entry.slug] = { ...list[entry.slug], ...entry, at: Date.now() };
  // Keep only the most recent tales.
  const keep = Object.values(list).sort((a, b) => b.at - a.at).slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep.map((e) => [e.slug, e])))).catch(() => {});
}

export async function clearPosition(slug) {
  const list = await all();
  delete list[slug];
  await AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => {});
}

// Tales started but not finished, newest first.
export async function continueReading(limit = 6) {
  return Object.values(await all())
    .filter((e) => e.ratio > 0.03 && e.ratio < 0.95)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}
