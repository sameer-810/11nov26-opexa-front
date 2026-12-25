import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { notificationApi } from '../modules/notification/api/notificationApi';
import { ROLE_LABEL } from '../modules/team/types';
import { colors, glass } from '../shared/designSystem';
import { can, PERMS } from '../shared/permissions';
import { useAuth } from '../shared/store/useAuthStore';
import { setUiMode, useUiMode } from '../shared/uiMode';
import { lit, Backdrop } from '../shared/ui/Glass';
import { Icon } from '../shared/ui/Icon';
import { Sidebar, useProjectTitle } from './Sidebar';
import { cached } from '../shared/api/apiClient';
import { UpdatingNote } from '../shared/ui/UpdatingNote';

type Props = { route?: string; go: (route: string, params?: object) => void; projectId?: string | null; children: ReactNode };

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

// Wide-screen web frame: glass sidebar, top bar (date, notifications, account) and the page.
export function WebShell({ route, go, projectId, children }: Props) {
  const { user, signOut } = useAuth();
  const mode = useUiMode(user);
  const [unread, setUnread] = useState(0);
  const [menu, setMenu] = useState(false);
  const project = useProjectTitle(projectId);

  // Refresh the bell whenever the page changes.
  useEffect(() => {
    cached(() => notificationApi.list(), (r) => setUnread(r.unread)).catch(() => undefined);
    setMenu(false);
  }, [route]);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <View style={styles.root}>
      <Backdrop />
      <Sidebar route={route} go={go} projectId={projectId} project={project} />
      <View style={styles.main}>
        <View style={styles.top} accessibilityRole="header">
          {projectId ? (
            <View style={styles.crumbs}>
              <Pressable onPress={() => go('Projects')} accessibilityRole="link" testID="topbar-all-projects" style={(s) => [styles.crumb, lit(s) && styles.crumbHover]}>
                <Text style={styles.crumbText}>All Projects</Text>
              </Pressable>
              <Icon name="chevronRight" size={14} color={glass.inkMuted} />
              {project ? (
                <Pressable onPress={() => go('ProjectWorkspace', { id: projectId })} accessibilityRole="link" accessibilityLabel={`Project ${project.name}`} testID="topbar-project" style={(s) => [styles.crumb, styles.projectCrumb, lit(s) && styles.crumbHover]}>
                  <Text style={styles.code}>{project.code}</Text>
                  <Text style={styles.projectName} numberOfLines={1}>{project.name}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : <View style={styles.flex} />}
          <UpdatingNote />
          <View style={styles.date}>
            <Icon name="calendar" size={15} color={glass.inkMuted} />
            <Text style={styles.dateText}>{today}</Text>
          </View>
          <Pressable onPress={() => go('Notifications')} accessibilityRole="button" accessibilityLabel={`Notifications, ${unread} unread`} testID="topbar-bell" style={(s) => [styles.bell, lit(s) && styles.crumbHover]}>
            <Icon name="bell" size={18} color={glass.ink} />
            {unread ? <View style={styles.badge}><Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
          </Pressable>
          <View>
            <Pressable onPress={() => setMenu((m) => !m)} accessibilityRole="button" accessibilityLabel="Account menu" testID="topbar-user" style={(s) => [styles.user, lit(s) && styles.crumbHover]}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{initials(user?.name)}</Text></View>
              <View style={styles.who}>
                <Text style={styles.userName} numberOfLines={1}>{user?.name}</Text>
                <Text style={styles.userRole} numberOfLines={1}>{user ? ROLE_LABEL[user.role] ?? user.role : ''}</Text>
              </View>
              <Icon name="chevronDown" size={14} color={glass.inkMuted} />
            </Pressable>
            {menu ? (
              <View style={styles.menu}>
                <Pressable style={(s) => [styles.menuItem, lit(s) && styles.menuHover]} onPress={() => go('ChangePassword')}>
                  <Icon name="lock" size={16} color={glass.ink} /><Text style={styles.menuText}>Change password</Text>
                </Pressable>
                {user && mode !== 'simple' && can(user, PERMS.REQUISITION_CREATE) ? (
                  <Pressable style={(s) => [styles.menuItem, lit(s) && styles.menuHover]} onPress={() => { setMenu(false); void setUiMode(user.id, 'simple'); go('Dashboard'); }} testID="topbar-simple-mode">
                    <Icon name="sliders" size={16} color={glass.ink} /><Text style={styles.menuText}>Simple view</Text>
                  </Pressable>
                ) : null}
                <Pressable style={(s) => [styles.menuItem, lit(s) && styles.menuHover]} onPress={() => void signOut()} testID="topbar-signout">
                  <Icon name="logout" size={16} color={glass.pink} /><Text style={[styles.menuText, { color: glass.pink }]}>Sign out</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.flex}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  flex: { flex: 1 },
  main: { flex: 1, minWidth: 0 },
  // One bar of fixed height: where you are on the left, date, alerts and account on the right.
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: glass.line, backgroundColor: '#FFFFFF', zIndex: 10 },
  crumbs: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 10, borderRadius: 8 },
  crumbHover: { backgroundColor: colors.surfaceAlt },
  crumbText: { fontSize: 13.5, fontWeight: '600', color: glass.inkMuted },
  projectCrumb: { flexShrink: 1, minWidth: 0 },
  code: { fontSize: 12, fontWeight: '800', color: colors.primary, backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, letterSpacing: 0.4 },
  projectName: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: glass.ink },
  date: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  dateText: { fontSize: 13, color: glass.inkMuted },
  bell: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: glass.line },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  user: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 8, borderRadius: 8 },
  avatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  who: { maxWidth: 160 },
  userName: { fontSize: 13.5, fontWeight: '700', color: glass.ink },
  userRole: { fontSize: 11.5, color: glass.inkMuted },
  menu: { position: 'absolute', top: 46, right: 0, width: 200, backgroundColor: colors.surface, borderRadius: 8, padding: 6, borderWidth: 1, borderColor: colors.border, boxShadow: '0px 8px 20px rgba(17,24,39,0.08)' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 6 },
  menuHover: { backgroundColor: colors.surfaceAlt },
  menuText: { fontSize: 14, color: glass.ink, fontWeight: '600' },
});
