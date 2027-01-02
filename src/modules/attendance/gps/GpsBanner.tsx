import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { gpsFlush, gpsResume, gpsSample, gpsStop, gpsStore } from './tracker';

// Shown on every page while location is being recorded or is still waiting to be sent. Renders nothing otherwise.
export function GpsBanner({ userId }: { userId: string }) {
  const { status, waiting, lastSent } = useSyncExternalStore(gpsStore.subscribe, gpsStore.get, gpsStore.get);
  useEffect(() => {
    void gpsResume(userId);
    if (typeof window === 'undefined' || !window.addEventListener || typeof document === 'undefined') return gpsStop;
    const online = () => void gpsFlush();
    const shown = () => { if (document.visibilityState === 'visible') { gpsSample(); void gpsFlush(); } };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', shown);
    return () => {
      window.removeEventListener('online', online);
      document.removeEventListener('visibilitychange', shown);
      gpsStop();
    };
  }, [userId]);

  if (status === 'off' && !waiting) return null;
  const text = {
    recording: 'Your location is being recorded until you check out.',
    blocked: 'Location is blocked in this browser, so this time is not recorded. Allow location to record it.',
    noSignal: 'No location signal. This time is not recorded.',
    off: 'Location recording has stopped.',
  }[status];
  const sync = waiting ? `${waiting} ${waiting === 1 ? 'point' : 'points'} waiting to be sent.` : lastSent ? `Last sent ${new Date(lastSent).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : '';
  return (
    <View style={styles.bar} testID="gps-banner" accessibilityLiveRegion="polite">
      <View style={[styles.dot, { backgroundColor: status === 'recording' ? colors.success : colors.textMuted }]} />
      <Text style={styles.text}>{text}{sync ? ` ${sync}` : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderStrong },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { fontSize: 13, color: colors.text, flexShrink: 1 },
});
