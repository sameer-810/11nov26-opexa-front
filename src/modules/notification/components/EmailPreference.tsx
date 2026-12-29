import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { api, ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { colors, spacing } from '../../../shared/designSystem';
import type { User } from '../../auth/types';
import { playSound, type PlayResult, type SoundName } from '../../../shared/sound/alertSounds';

// The person's own switch for approval e-mails (Q1). Phone and in-app notifications are not affected.
export function EmailPreference() {
  const { user, setCurrentUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;
  const on = user.emailNotifications !== false;
  const toggle = async (value: boolean) => {
    setBusy(true); setError('');
    try { setCurrentUser(await api<User>('/auth/me/preferences', { method: 'PATCH', body: { emailNotifications: value } })); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <View style={styles.row}>
      <Switch value={on} onValueChange={toggle} disabled={busy} testID="email-pref" accessibilityLabel="Send Me A Mail For Approvals" />
      <Text style={[styles.text, styles.beside]}>Send Me A Mail For Approvals{user.email ? ` (${user.email})` : ''}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

// The person's own switch for the alert sound (the pop-up still shows when the sound is off).
export function SoundPreference() {
  const { user, setCurrentUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState('');
  if (!user) return null;
  const toggle = async (value: boolean) => {
    setBusy(true);
    try { setCurrentUser(await api<User>('/auth/me/preferences', { method: 'PATCH', body: { notificationSound: value } })); } finally { setBusy(false); }
  };
  // Says what really happened: a browser can refuse sound, and a phone plays it with the notification itself.
  const RESULT: Record<PlayResult, string> = {
    played: 'Sound played.',
    busy: 'An alert sound is already playing.',
    blocked: 'The browser blocked the sound. Allow sound for this site, then try again.',
    unsupported: 'On a phone the sound comes with the notification itself.',
  };
  const testSound = async (name: SoundName) => setTestResult(RESULT[await playSound(name)]);
  return (
    <View style={styles.row}>
      <Switch value={user.notificationSound !== false} onValueChange={toggle} disabled={busy} testID="sound-pref" accessibilityLabel="Play A Sound For New Messages" />
      <Text style={styles.text}>Play A Sound For New Messages</Text>
      <Text onPress={() => void testSound('notification-short')} style={styles.test} accessibilityRole="button" testID="sound-test">Try The Sound</Text>
      <Text onPress={() => void testSound('reminder-alert')} style={styles.test} accessibilityRole="button" testID="sound-test-reminder">Try The Reminder Sound</Text>
      {testResult ? <Text style={styles.text} testID="sound-test-result">{testResult}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  text: { fontSize: 15, color: colors.text },
  beside: { flex: 1, minWidth: 200 }, // stays next to its switch in the narrow panel
  error: { color: colors.danger },
  test: { color: colors.primary, fontSize: 15, fontWeight: '600', paddingVertical: 12 },
});
