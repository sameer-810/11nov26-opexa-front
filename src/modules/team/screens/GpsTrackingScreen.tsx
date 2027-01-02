import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Panel } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { teamApi } from '../api/teamApi';
import { GPS_OPTIONS } from '../access';
import { ROLE_LABEL, type GpsPerson } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'GpsTracking'>;

// The GPS switch for people, for roles that may change it but do not manage the whole team (a project manager).
// Picking an option saves it at once through PUT /users/:id/gps-tracking.
export function GpsTrackingScreen({ navigation }: Props) {
  const { user: me } = useAuth();
  const [people, setPeople] = useState<GpsPerson[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setPeople(await teamApi.gpsList());
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const choose = async (p: GpsPerson, value: string) => {
    const gpsTracking = value === 'gps';
    if (gpsTracking === p.gpsTracking) return;
    setError('');
    setMessage('');
    try {
      const saved = await teamApi.setGps(p.id, gpsTracking);
      setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, gpsTracking: saved.gpsTracking } : x)) ?? null);
      setMessage(`GPS setting saved for ${p.name}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
  };

  const rows = (people ?? []).filter((p) => p.id !== me?.id);
  return (
    <AppScreen title="GPS Tracking" onBack={() => navigation.goBack()} testID="gps-tracking-screen">
      {message ? <Text style={styles.ok} testID="gps-message" accessibilityLiveRegion="polite">{message}</Text> : null}
      {error ? <ErrorBanner message={error} testID="gps-error" /> : null}
      {loadError ? <ErrorState message={loadError} onRetry={load} />
        : people === null ? <ActivityIndicator />
          : (
            <Panel title="People" note="Choose whether each person's attendance records their GPS location.">
              {rows.length ? rows.map((p) => (
                <View key={p.id} style={styles.row} testID={`gps-row-${p.id}`}>
                  <Text style={styles.name}>{p.name} · {ROLE_LABEL[p.role]}</Text>
                  <ChoiceChips label="GPS Tracking" value={p.gpsTracking ? 'gps' : 'standard'} onChange={(v) => void choose(p, v)} options={GPS_OPTIONS} testID={`gps-${p.id}`} />
                </View>
              )) : <Text style={styles.muted}>No people to show.</Text>}
            </Panel>
          )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
});
