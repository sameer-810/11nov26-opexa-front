import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors } from '../../../shared/designSystem';
import { useAuth } from '../../../shared/store/useAuthStore';
import { routeForLink } from '../../../navigation/routeForLink';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { Panel, useWide } from '../../../shared/ui/page';
import { useProjectNames } from '../../project/useProjectName';
import { dayText, timeText } from '../../reminder/when';
import { notificationApi, type AppNotification } from '../api/notificationApi';
import { messageProject, messageTitle } from '../words';
import { EmailPreference, SoundPreference } from '../components/EmailPreference';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;
const when = (n: AppNotification) => (dayText(n.createdAt) === 'Today' ? timeText(n.createdAt) : dayText(n.createdAt));

export function NotificationsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const names = useProjectNames();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setItems((await notificationApi.list()).items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the messages');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const open = async (n: AppNotification) => {
    if (!n.read) notificationApi.read(n.id).catch(() => undefined);
    const target = routeForLink(n.link, user);
    if (target) (navigation.navigate as (name: string, params?: object) => void)(target.name, target.params);
    else load();
  };
  const readAll = async () => {
    await notificationApi.readAll().catch(() => undefined);
    load();
  };

  const project = (n: AppNotification) => messageProject(n, names);
  const text = (n: AppNotification) => (
    <>
      <Text style={[styles.text, !n.read && styles.bold]} accessibilityLabel={n.read ? messageTitle(n) : `New message: ${messageTitle(n)}`}>{messageTitle(n)}</Text>
      {n.body && n.type !== 'approval.assigned' ? <Text style={styles.small} numberOfLines={2}>{n.body}</Text> : null}
    </>
  );
  const button = (n: AppNotification) => <Button title="Open" variant="outline" onPress={() => void open(n)} testID={`notif-open-${n.id}`} />;
  const columns: Column<AppNotification>[] = [
    { key: 'message', label: 'Message', width: 440, render: text },
    { key: 'project', label: 'Project', width: 220, render: project },
    { key: 'when', label: 'When', width: 150, render: when },
    { key: 'open', label: '', width: 100, align: 'right', render: button },
  ];
  const unread = items?.some((i) => !i.read);
  const readButton = unread ? <Button title="Mark All As Read" variant="outline" onPress={readAll} style={phone ? styles.fill : undefined} testID="read-all" /> : undefined;

  return (
    <AppScreen title="Messages" onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : readButton} footer={phone ? readButton : undefined} testID="notifications-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!items && !error ? <ActivityIndicator /> : null}
      {items?.length === 0 ? <EmptyState title="No Messages Yet" body="When someone asks, approves or sends something, you see it here." /> : null}
      {items?.length ? (
        <DataTable columns={columns} rows={items} keyOf={(n) => n.id} testID="messages" rowTestID={(n) => `notif-${n.type}`} onRowPress={(n) => void open(n)} compactBelow={600}
          phoneRow={(n) => ({ title: `${n.read ? '' : '• '}${messageTitle(n)}`, sub: [project(n), when(n)].filter(Boolean).join(', '), right: button(n) })} />
      ) : null}
      <Panel title="How You Get Messages" right={<Button title="Reminders" icon="bell" variant="outline" onPress={() => navigation.navigate('Reminders')} testID="open-reminders" />}>
        <EmailPreference />
        <SoundPreference />
      </Panel>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bold: { fontWeight: '700' },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
