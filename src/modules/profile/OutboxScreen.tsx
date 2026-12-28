import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { List, useWide } from '../../shared/ui/page';
import { StatusChip } from '../../shared/ui/StatusChip';
import { colors, palette, radius } from '../../shared/designSystem';
import { discard, flushOutbox, listOutbox, type OutboxItem } from '../../shared/offline/outbox';
import { useNetState } from '../../shared/offline/connectivity';
import { whenText } from '../reminder/when';

type Props = NativeStackScreenProps<RootStackParamList, 'Outbox'>;

// Work saved without internet: what waits to be sent, and what the server did not accept.
export function OutboxScreen({ navigation }: Props) {
  const net = useNetState();
  const phone = !useWide(600);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const load = useCallback(async () => setItems(await listOutbox()), []);
  useFocusEffect(useCallback(() => void load(), [load, net.pending, net.failed])); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = items.filter((i) => i.status === 'pending');
  const refused = items.filter((i) => i.status === 'failed');
  const send = waiting.length ? <Button title="Try Again" variant="outline" onPress={async () => { await flushOutbox(); void load(); }} loading={net.syncing} style={phone ? styles.fill : undefined} testID="outbox-send" /> : undefined;

  return (
    <AppScreen title={phone ? 'Saved On This Phone' : 'Saved On This Computer'} onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : send} footer={phone ? send : undefined} testID="outbox-screen" hideOfflineBar>
      {net.online ? null : (
        <View style={styles.offline} accessibilityRole="alert" testID="outbox-offline">
          <Icon name="alert" size={24} color={colors.text} />
          <View style={styles.fill}><Text style={styles.b}>No Internet</Text><Text style={styles.text}>Keep working. We send it when you are back.</Text></View>
        </View>
      )}
      {waiting.length ? <List title="Waiting To Send" items={waiting.map((i) => ({ key: i.id, title: i.label, sub: whenText(i.createdAt), right: <StatusChip label="Waiting" tone="warning" />, testID: 'outbox-pending' }))} /> : null}
      {refused.length ? (
        <>
          <List title="Not Accepted" items={refused.map((i) => ({
            key: i.id, title: i.label, sub: whenText(i.createdAt), testID: 'outbox-failed',
            right: <Button title="Remove" variant="outline" onPress={async () => { await discard(i.id); void load(); }} testID="outbox-discard" />,
            extra: i.error ? <Text style={styles.error} testID="outbox-error">{i.error}</Text> : undefined,
          }))} />
          <Text style={styles.small}>These were not saved in the app. Remove them, and fill them again if you still need them.</Text>
        </>
      ) : null}
      {items.length ? null : (
        <View style={styles.empty}>
          <Icon name="check" size={52} color={palette.blue} />
          <Text style={styles.emptyTitle}>Nothing Waiting</Text>
          <Text style={styles.emptyText}>Everything is sent.</Text>
        </View>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderWidth: 1, borderColor: '#E0A070', borderRadius: radius.md, backgroundColor: '#FCEADF' },
  b: { fontSize: 16, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  error: { fontSize: 14, lineHeight: 20, color: colors.danger },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 80 },
  emptyTitle: { fontSize: 24, lineHeight: 32, fontWeight: '600', color: colors.text },
  emptyText: { fontSize: 16, color: colors.textMuted },
});
