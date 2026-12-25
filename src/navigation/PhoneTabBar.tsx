import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { notificationApi } from '../modules/notification/api/notificationApi';
import { receivingApi } from '../modules/receiving/api/receivingApi';
import { colors, elevation, glass, touch } from '../shared/designSystem';
import { can, canSeeApprovals, PERMS } from '../shared/permissions';
import { useAuth } from '../shared/store/useAuthStore';
import { setUiMode, useUiMode } from '../shared/uiMode';
import { lit } from '../shared/ui/Glass';
import { Icon, type IconName } from '../shared/ui/Icon';
import { UpdatingNote } from '../shared/ui/UpdatingNote';
import { activeItem, groupOfRoute, NAV_GROUPS, NAV_ITEMS } from './navItems';
import { useProjectTitle } from './Sidebar';
import type { Organization, User } from '../modules/auth/types';
import { phoneMenu } from './phoneMenu';

type Props = { route?: string; go: (route: string, params?: object) => void; projectId?: string | null; children: ReactNode };
type Action = { id?: string; label: string; icon: IconName; route: string; params?: object };

type Tab = { id: string; route: string; label: string; icon: IconName };
// My Work opens the list a person acts on most: approvals for the people who approve, material requests for the
// people who raise, buy, store or receive material, then approvals for anyone else who has that page (accounts, HR),
// reminders for the rest. All three are existing pages, each under its own rule.
export const myWork = (u: User | null, org?: Organization | null) => {
  if (can(u, PERMS.APPROVAL_ACT)) return 'Approvals';
  if ([PERMS.REQUISITION_CREATE, PERMS.PURCHASE_MANAGE, PERMS.STORE_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(u, p))) return 'Requisitions';
  if (canSeeApprovals(u)) return 'Approvals';
  return NAV_ITEMS.find((i) => i.route === 'Requisitions')?.show(u, org) ? 'Requisitions' : 'Reminders';
};

// Phone / narrow-window frame: the open project's name on top while inside a project, the page, and a bottom bar of
// five places: Home, My Work, Projects, Alerts and More (quick actions and every other module, phones have no sidebar).
export function PhoneShell({ route, go, projectId, children }: Props) {
  const { user, organization } = useAuth();
  const mode = useUiMode(user);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [lotProjects, setLotProjects] = useState<string[] | null>(null); // projects with a delivery on the way
  const site = can(user, PERMS.RECEIVING_RECORD);
  const current = route === 'Notifications' ? 'Notifications' : activeItem(route);

  useEffect(() => {
    notificationApi.list().then((r) => setUnread(r.unread)).catch(() => undefined);
    if (site) receivingApi.toReceive().then((lots) => setLotProjects(lots.map((l) => l.projectId))).catch(() => undefined);
    setOpen(false);
  }, [route, site]);

  const oneSite = lotProjects && new Set(lotProjects).size === 1 ? lotProjects[0] : null;
  const actions = [
    can(user, PERMS.ATTENDANCE_SELF) && { label: 'Check in / out', icon: 'clock', route: 'Attendance' },
    can(user, PERMS.REQUISITION_CREATE) && { label: 'New material request', icon: 'clipboard', route: mode === 'simple' ? 'RequestMaterials' : 'Projects' },
    // One site with lots on the way: straight to its deliveries; otherwise pick the project first.
    site && { id: 'receive', label: lotProjects?.length ? `Deliveries to check in (${lotProjects.length})` : 'Deliveries to check in', icon: 'truck', ...(oneSite ? { route: 'ProjectLots', params: { id: oneSite } } : { route: 'Projects' }) },
    can(user, PERMS.SERVICE_MANAGE) && { label: 'New complaint', icon: 'tool', route: 'NewTicket' },
    canSeeApprovals(user) && { label: 'My approvals', icon: 'check', route: 'Approvals' },
  ].filter(Boolean) as Action[];
  const project = useProjectTitle(projectId);
  const tabs: Tab[] = [
    { id: 'Dashboard', route: 'Dashboard', label: 'Home', icon: 'home' },
    { id: 'MyWork', route: myWork(user, organization), label: 'My Work', icon: 'check' },
    { id: 'Projects', route: 'Projects', label: 'Projects', icon: 'folder' },
    { id: 'Notifications', route: 'Notifications', label: 'Alerts', icon: 'bell' },
  ];
  // More: every module this person may open that is not a tab, under the same groups as the desktop menu.
  const listed = phoneMenu(user, organization);
  const seen = new Set<string>(['Dashboard', 'Projects', ...listed.filter((m) => !m.params).map((m) => m.route)]); // a filtered view (Over BOQ requests) does not stand in for the full page
  const extra = NAV_ITEMS.filter((i) => !i.id && !seen.has(i.route) && i.show(user, organization)).map((i) => ({ id: i.route.toLowerCase(), label: i.label, icon: i.icon, route: i.route as string }));
  const sections = NAV_GROUPS.map((group) => ({ group, items: [...extra, ...listed].filter((m) => groupOfRoute(m.route) === group) })).filter((s) => s.items.length);

  const row = (a: Action, testID: string, onPress = () => go(a.route, a.params)) => (
    <Pressable key={testID} onPress={onPress} style={(s) => [styles.action, lit(s) && styles.lit]} accessibilityRole="button" testID={testID}>
      <View style={styles.actionIcon}><Icon name={a.icon} size={18} color={glass.indigo} /></View>
      <Text style={styles.actionText}>{a.label}</Text>
      <Icon name="chevronRight" size={16} color={glass.inkMuted} />
    </Pressable>
  );

  const tab = (t: Tab) => {
    const active = current === t.route;
    return (
      <Pressable key={t.id} onPress={() => go(t.route)} style={(s) => [styles.tab, lit(s) && styles.lit]} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active }} testID={`tab-${t.id}`}>
        <View style={[styles.tabIcon, active && styles.tabIconOn]}>
          <Icon name={t.icon} size={22} color={active ? glass.indigo : glass.inkMuted} />
          {t.id === 'Notifications' && unread ? <View style={styles.badge}><Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
        </View>
        <Text style={[styles.label, active && styles.labelActive]}>{t.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      {projectId && project ? (
        <Pressable onPress={() => go('ProjectWorkspace', { id: projectId })} style={[styles.strip, { paddingTop: 6 + insets.top }]} accessibilityRole="link"
          accessibilityLabel={`Project ${project.code} ${project.name}. Open the project`} testID="phone-project">
          <Text style={styles.stripCode}>{project.code}</Text>
          <Text style={styles.stripName} numberOfLines={1}>{project.name}</Text>
          <Icon name="chevronRight" size={14} color={glass.inkMuted} />
        </Pressable>
      ) : null}
      <View style={styles.flex}>{children}</View>
      <View style={styles.updating}><UpdatingNote /></View>
      {open ? (
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close menu" testID="quick-close">
          <View style={[styles.sheet, { marginBottom: 72 + insets.bottom }]} testID="phone-menu">
            <ScrollView showsVerticalScrollIndicator={false}>
              {actions.length ? <Text style={styles.sheetTitle} accessibilityRole="header">Quick actions</Text> : null}
              {actions.map((a) => row(a, `quick-${a.id ?? a.route}`))}
              {sections.map((s, n) => (
                <View key={s.group}>
                  <Text style={[styles.sheetTitle, n || actions.length ? styles.sheetNext : null]} accessibilityRole="header">{s.group}</Text>
                  {s.items.map((m) => row(m, `menu-${m.id}`))}
                </View>
              ))}
              {user && mode !== 'simple' && can(user, PERMS.REQUISITION_CREATE)
                ? row({ label: 'Simple view', icon: 'sliders', route: 'Dashboard' }, 'menu-simple-mode', () => { void setUiMode(user.id, 'simple'); go('Dashboard'); })
                : null}
            </ScrollView>
          </View>
        </Pressable>
      ) : null}
      <View style={[styles.bar, { paddingBottom: 8 + insets.bottom }]} testID="phone-tabbar">
        {tabs.map(tab)}
        <Pressable onPress={() => setOpen((o) => !o)} style={(s) => [styles.tab, lit(s) && styles.lit]} accessibilityRole="button" accessibilityLabel={open ? 'Close menu' : 'More: quick actions and all modules'} accessibilityState={{ expanded: open }} testID="tab-fab">
          <View style={[styles.tabIcon, open && styles.tabIconOn]}><Icon name="list" size={22} color={open ? glass.indigo : glass.inkMuted} /></View>
          <Text style={[styles.label, open && styles.labelActive]}>More</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  updating: { alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#fff', paddingTop: 6, borderTopWidth: 1, borderColor: glass.line, boxShadow: elevation.sheet },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: touch + 8, justifyContent: 'center' },
  tabIcon: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabIconOn: { backgroundColor: colors.primarySoft },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 6, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: glass.line },
  stripCode: { fontSize: 12, fontWeight: '800', color: colors.primary, backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  stripName: { flex: 1, fontSize: 14, fontWeight: '700', color: glass.ink },
  lit: { opacity: 0.7 },
  label: { fontSize: 12, color: glass.inkMuted, fontWeight: '600' },
  labelActive: { color: glass.indigo, fontWeight: '800' },
  badge: { position: 'absolute', top: -2, right: 4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: glass.pink, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end', paddingHorizontal: 16, zIndex: 5 },
  sheet: { backgroundColor: '#fff', borderRadius: 16, padding: 16, maxHeight: '78%' },
  sheetTitle: { fontSize: 13, fontWeight: '700', color: glass.inkMuted, marginBottom: 2 },
  sheetNext: { marginTop: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch + 4 },
  actionIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(0,127,163,0.10)', alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, fontSize: 15, fontWeight: '600', color: glass.ink },
});
