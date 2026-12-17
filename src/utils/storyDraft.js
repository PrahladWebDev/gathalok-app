import AsyncStorage from '@react-native-async-storage/async-storage';

// Unsent work, kept on the phone, so a closed app or a lost connection costs nothing.
const key = (userId, storyId) => `gathalok:story:${userId}:${storyId || 'new'}`;

export const loadKept = async (userId, storyId) => { try { return JSON.parse(await AsyncStorage.getItem(key(userId, storyId))); } catch { return null; } };
export const keep = (userId, storyId, form) => AsyncStorage.setItem(key(userId, storyId), JSON.stringify({ form, at: Date.now() })).catch(() => {});
export const dropKept = (userId, storyId) => AsyncStorage.removeItem(key(userId, storyId)).catch(() => {});
