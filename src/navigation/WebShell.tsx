import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { notificationApi } from '../modules/notification/api/notificationApi';
import { cached } from '../shared/api/apiClient';
import { Backdrop } from '../shared/ui/Glass';
import { UpdatingNote } from '../shared/ui/UpdatingNote';
import { Sidebar } from './Sidebar';

type Props = { route?: string; tab?: unknown; go: (route: string, params?: object) => void; projectId?: string | null; children: ReactNode };

// Wide-screen web frame: the navy side menu (with messages and the account) and the page.
export function WebShell({ route, tab, go, projectId, children }: Props) {
  const [unread, setUnread] = useState(0);
  // Refresh the bell whenever the page changes.
  useEffect(() => { cached(() => notificationApi.list(), (r) => setUnread(r.unread)).catch(() => undefined); }, [route]);
  return (
    <View style={styles.root}>
      <Backdrop />
      <Sidebar route={route} tab={tab} go={go} projectId={projectId} unread={unread} onUnread={setUnread} />
      <View style={styles.main}>
        {children}
        <View style={styles.updating} pointerEvents="none"><UpdatingNote /></View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  updating: { position: 'absolute', bottom: 8, right: 16 },
});
