import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { isDate } from '../../../shared/ui/DateField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Panel } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { DateBox } from '../../team/components/DateBox';
import { attendanceApi } from '../api/attendanceApi';
import type { RouteDay } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'RouteHistory'>;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const time = (at: string) => new Date(at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
const dataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
const STATUS = { pending: 'Image is being prepared', failed: 'Image could not be made', ready: '' };

// One day's route images, for the people the server lets this viewer see.
export function RouteHistoryScreen({ navigation }: Props) {
  const [date, setDate] = useState(today);
  const [routes, setRoutes] = useState<RouteDay[] | null>(null);
  const [shown, setShown] = useState<{ id: string; uri: string } | null>(null);
  const [opening, setOpening] = useState('');
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const asked = useRef(0); // an answer for a day or person no longer chosen is dropped

  const load = useCallback(async () => {
    const mine = ++asked.current;
    setRoutes(null);
    setShown(null);
    setOpening('');
    setLoadError('');
    setError('');
    if (!isDate(date)) return; // still being typed
    try {
      const found = await attendanceApi.gpsRoutes(date);
      if (mine === asked.current) setRoutes(found);
    } catch (e) {
      if (mine === asked.current) setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [date]);
  useEffect(() => { void load(); }, [load]);

  const open = async (r: RouteDay) => {
    const mine = ++asked.current;
    setShown(null);
    setError('');
    setOpening(r.id);
    try {
      const uri = await dataUrl(await attendanceApi.gpsRouteImage(r.id));
      if (mine === asked.current) setShown({ id: r.id, uri });
    } catch (e) {
      if (mine === asked.current) setError(e instanceof ApiError ? e.message : 'Could not load the image');
    }
    if (mine === asked.current) setOpening('');
  };

  return (
    <AppScreen title="Route History" onBack={() => navigation.navigate('Dashboard')} testID="route-history-screen">
      <DateBox label="Date" value={date} onChange={setDate} testID="route-date" />
      {error ? <ErrorBanner message={error} testID="route-error" /> : null}
      {loadError ? <ErrorState message={loadError} onRetry={load} />
        : !isDate(date) ? <Text style={styles.muted}>Choose a date to see its routes.</Text>
        : routes === null ? <ActivityIndicator />
          : (
            <Panel title="Routes" note="A route appears about a minute after check-out, for people with GPS tracking on.">
              {routes.length ? routes.map((r) => (
                <View key={r.id} style={styles.row} testID={`route-row-${r.id}`}>
                  <View style={styles.line}>
                    <View style={styles.who}>
                      <Text style={styles.name}>{r.name}</Text>
                      <Text style={styles.muted}>{time(r.checkInAt)} to {r.checkOutAt ? time(r.checkOutAt) : 'no check-out'}</Text>
                    </View>
                    {r.status === 'ready'
                      ? <Button title={opening === r.id ? 'Loading' : 'View Route'} variant="outline" onPress={() => void open(r)} testID={`route-view-${r.id}`} />
                      : <Text style={styles.muted}>{STATUS[r.status]}</Text>}
                  </View>
                  {shown?.id === r.id ? <Image source={{ uri: shown.uri }} style={styles.image} resizeMode="contain" accessibilityLabel={`Route of ${r.name}, ${r.pointCount ?? 0} points`} testID="route-image" /> : null}
                </View>
              )) : <Text style={styles.muted} testID="route-empty">No routes for this day.</Text>}
            </Panel>
          )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  who: { flexShrink: 1 },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  image: { width: '100%', aspectRatio: 4 / 3 },
});
