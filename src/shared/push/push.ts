import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from '../api/apiClient';
import { kvStore } from '../offline/kvStore';
import { BRAND } from '../brand';
import { SOUNDS } from '../sound/alertSounds';

const KEY = 'opexa.pushToken';
const isPhone = Platform.OS === 'ios' || Platform.OS === 'android';

if (isPhone) {
  // With the app open the pop-up (NotificationAlert) shows it, so no banner; the sound and the tray entry stay.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

// Asks for permission once and sends this phone's Expo push token to the API.
// Does nothing on the web, on emulators, or before the app is linked to an Expo project.
export async function registerForPush(): Promise<string | null> {
  if (!isPhone || !Device.isDevice) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: BRAND.name, importance: Notifications.AndroidImportance.HIGH });
      // One channel per alert sound (Android fixes a channel's sound when it is created). The person can still
      // silence or change either one in the phone's own settings.
      for (const s of Object.values(SOUNDS)) {
        await Notifications.setNotificationChannelAsync(s.channelId, { name: s.channelName, importance: Notifications.AndroidImportance.HIGH, sound: s.file });
      }
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('Push: no EAS projectId in app.json yet (run "eas init")');
      return null;
    }
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await api('/notifications/push-token', { method: 'POST', body: { token, platform: Platform.OS, sounds: true } });
    await kvStore.set(KEY, token);
    return token;
  } catch (e) {
    console.warn('Push registration failed', e);
    return null;
  }
}

// On sign-out: this phone should stop getting this person's notifications.
export async function unregisterPush(): Promise<void> {
  const token = await kvStore.get(KEY);
  if (!token) return;
  await api('/notifications/push-token', { method: 'DELETE', body: { token } }).catch(() => undefined);
  await kvStore.remove(KEY);
}

export function onPushReceived(cb: () => void): () => void {
  if (!isPhone) return () => undefined;
  const sub = Notifications.addNotificationReceivedListener(cb);
  return () => sub.remove();
}

// Calls back with the link of a tapped push (also the one that opened the app).
export function onPushTap(cb: (link: string | null) => void): () => void {
  if (!isPhone) return () => undefined;
  const linkOf = (r: Notifications.NotificationResponse | null) => (r?.notification.request.content.data?.link as string | undefined) ?? null;
  Notifications.getLastNotificationResponseAsync().then((r) => r && cb(linkOf(r))).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener((r) => cb(linkOf(r)));
  return () => sub.remove();
}
