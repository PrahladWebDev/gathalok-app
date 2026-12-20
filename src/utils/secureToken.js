import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// The sign-in token lives in the phone's encrypted keychain / keystore,
// not in plain AsyncStorage. Older versions of the app kept it in
// AsyncStorage, so the first read moves it across once.
// It is also kept in memory, so requests don't hit the keychain every time.
const KEY = 'gathalok_token';
let cached; // undefined = not read yet, null = signed out

export async function getToken() {
  if (cached !== undefined) return cached;
  try {
    let t = await SecureStore.getItemAsync(KEY);
    if (!t) {
      const legacy = await AsyncStorage.getItem(KEY);
      if (legacy) {
        await SecureStore.setItemAsync(KEY, legacy);
        await AsyncStorage.removeItem(KEY);
        t = legacy;
      }
    }
    cached = t || null;
  } catch {
    // Keychain not available (e.g. web) — fall back to AsyncStorage.
    cached = (await AsyncStorage.getItem(KEY).catch(() => null)) || null;
  }
  return cached;
}

export async function setToken(token) {
  cached = token || null;
  try {
    if (token) await SecureStore.setItemAsync(KEY, token);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    if (token) await AsyncStorage.setItem(KEY, token);
    else await AsyncStorage.removeItem(KEY);
  }
}

export const clearToken = () => setToken(null);
