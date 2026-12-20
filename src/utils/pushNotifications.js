import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/client';

// Phone push notifications (new followers, replies, approved tales, new tales
// from people you follow). The server sends them through Expo's push service
// to the token this file registers. Every call here is safe to make on a
// simulator or in Expo Go: it simply does nothing where push isn't available.

const TOKEN_KEY = 'gathalok_push_token';
const PREF_KEY = 'gathalok_push_enabled';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

export async function pushEnabled() {
  return (await AsyncStorage.getItem(PREF_KEY)) !== 'off';
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'GathaLok',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#C9A227',
  });
}

// Asks for permission (only if not decided yet, or when `ask` is true) and
// sends this phone's token to the server. Returns the token or null.
export async function registerPush({ ask = true } = {}) {
  try {
    if (!Device.isDevice) return null;
    if (!(await pushEnabled())) return null;
    await ensureChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token) return null;
    await api.post('/users/push-token', { token });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch (err) {
    // Expo Go on Android and older servers have no push — that is fine.
    return null;
  }
}

// Tells the server to stop sending to this phone (sign out, or switched off).
export async function unregisterPush() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await AsyncStorage.removeItem(TOKEN_KEY);
  await api.delete('/users/push-token', { data: { token } }).catch(() => {});
}

export async function setPushEnabled(on) {
  await AsyncStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  if (on) return registerPush({ ask: true });
  await unregisterPush();
  return null;
}

export const setAppBadge = (n) => Notifications.setBadgeCountAsync(Math.max(0, n || 0)).catch(() => {});

// The app link a tapped notification points at (gathalok://stories/…), or null.
export function notificationUrl(response) {
  const url = response?.notification?.request?.content?.data?.url;
  return typeof url === 'string' && url.startsWith('gathalok://') ? url : null;
}

export { Notifications };
