import AsyncStorage from '@react-native-async-storage/async-storage';

// The last few things searched for in Explore.
const KEY = 'gathalok_recent_searches';
const MAX = 8;

export async function getRecentSearches() {
  try { return JSON.parse(await AsyncStorage.getItem(KEY)) || []; } catch { return []; }
}

export async function addRecentSearch(q) {
  const term = String(q || '').trim();
  if (term.length < 2) return getRecentSearches();
  const list = (await getRecentSearches()).filter((x) => x.toLowerCase() !== term.toLowerCase());
  const next = [term, ...list].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function clearRecentSearches() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
  return [];
}
