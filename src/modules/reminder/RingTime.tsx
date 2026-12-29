import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '../../shared/api/apiClient';
import { useAuth } from '../../shared/store/useAuthStore';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ChoiceBoxes } from '../../shared/ui/ChoiceBoxes';
import type { User } from '../auth/types';
import { errText } from '../inventory/ui';

const RINGS = [{ value: '30', label: '30 Seconds' }, { value: '60', label: '1 Minute' }] as const;

// How long this person's reminders and alarms ring: chosen once here, followed every time, for this person only.
export function RingTime() {
  const { user, setCurrentUser } = useAuth();
  const [want, setWant] = useState<'30' | '60' | null>(null); // shown at once, while the server is told
  const [problem, setProblem] = useState('');
  const pick = async (v: '30' | '60') => {
    if (want) return;
    setWant(v); setProblem('');
    try { setCurrentUser(await api<User>('/auth/me/preferences', { method: 'PATCH', body: { reminderRingSeconds: Number(v) } })); } catch (e) { setProblem(`Not saved. ${errText(e)}`); } finally { setWant(null); }
  };
  return (
    <View style={styles.box}>
      <ChoiceBoxes label="All My Reminders And Alarms Ring For" options={RINGS} value={[want ?? (user?.reminderRingSeconds === 60 ? '60' : '30')]} onPick={(v) => void pick(v)} testID="ring-time" />
      {problem ? <ErrorBanner message={problem} testID="ring-time-problem" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ box: { width: '100%', maxWidth: 340, gap: 8 } });
