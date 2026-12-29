import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { api, ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { colors, spacing } from '../../../shared/designSystem';
import type { User } from '../../auth/types';
import { playSound, type PlayResult, type SoundName } from '../../../shared/sound/alertSounds';

// One of the person's own switches: it moves at once, and goes back with a message if the server did not save it.
function usePreference(key: 'emailNotifications' | 'notificationSound') {
  const { user, setCurrentUser } = useAuth();
  const [want, setWant] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const change = async (value: boolean) => {
    if (want !== null) return;
    setWant(value); setError('');
    try { setCurrentUser(await api<User>('/auth/me/preferences', { method: 'PATCH', body: { [key]: value } })); } catch (e) {
      setError(`Not saved, so it is back as it was. ${e instanceof ApiError ? e.message : ''}`.trim());
    } finally { setWant(null); }
  };
  return { on: want ?? user?.[key] !== false, change: (v: boolean) => void change(v), error };
}

// The person's own switch for approval e-mails (Q1). Phone and in-app notifications are not affected.
export function EmailPreference() {
  const { user } = useAuth();
  const { on, change, error } = usePreference('emailNotifications');
  if (!user) return null;
  return (
    <View style={styles.row}>
      <Switch value={on} onValueChange={change} testID="email-pref" accessibilityLabel="Send Me A Mail For Approvals" />
      <Text onPress={() => change(!on)} style={[styles.text, styles.beside]}>Send Me A Mail For Approvals{user.email ? ` (${user.email})` : ''}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

// The person's own switch for the alert sound (the pop-up still shows when the sound is off).
export function SoundPreference() {
  const { user } = useAuth();
  const { on, change, error } = usePreference('notificationSound');
  const [testResult, setTestResult] = useState('');
  if (!user) return null;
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
      <Switch value={on} onValueChange={change} testID="sound-pref" accessibilityLabel="Play A Sound For New Messages" />
      <Text onPress={() => change(!on)} style={[styles.text, styles.name]}>Play A Sound For New Messages</Text>
      <Text onPress={() => void testSound('notification-short')} style={styles.test} accessibilityRole="button" testID="sound-test">Try The Sound</Text>
      <Text onPress={() => void testSound('reminder-alert')} style={styles.test} accessibilityRole="button" testID="sound-test-reminder">Try The Reminder Sound</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {testResult ? <Text style={styles.text} testID="sound-test-result">{testResult}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  text: { fontSize: 15, color: colors.text },
  name: { paddingVertical: 12 }, // the words can be pressed too: the switch alone is small for a finger
  beside: { flex: 1, minWidth: 200, paddingVertical: 12 }, // stays next to its switch in the narrow panel
  error: { color: colors.danger },
  test: { color: colors.primary, fontSize: 15, fontWeight: '600', paddingVertical: 13 },
});
