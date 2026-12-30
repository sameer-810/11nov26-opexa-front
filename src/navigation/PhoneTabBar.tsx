import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { notificationApi } from '../modules/notification/api/notificationApi';
import { NotificationPanel } from '../modules/notification/components/NotificationPanel';
import { receivingApi } from '../modules/receiving/api/receivingApi';
import { colors, glass, touch } from '../shared/designSystem';
import { can, canSeeApprovals, PERMS } from '../shared/permissions';
import { useAuth } from '../shared/store/useAuthStore';
import { setUiMode, useUiMode } from '../shared/uiMode';
import { lit } from '../shared/ui/Glass';
import { Icon, type IconName } from '../shared/ui/Icon';
import { UpdatingNote } from '../shared/ui/UpdatingNote';
import { Button } from '../shared/ui/Button';
import { PhoneFrameContext, type PhoneFrame } from '../shared/ui/shell';
import { activeEntry, companyMenu, projectMenu, type SectionKey } from './menu';
import { groupOfRoute, NAV_GROUPS, NAV_ITEMS } from './navItems';
import { useProjectTitle } from './Sidebar';
import { phoneMenu } from './phoneMenu';

type Props = { route?: string; go: (route: string, params?: object) => void; projectId?: string | null; children: ReactNode };
type Action = { id?: string; label: string; icon: IconName; route: string; params?: object };

const TABS: { key: SectionKey; label: string; name: string; icon: IconName }[] = [
  { key: 'dashboard', label: 'Dashboard', name: 'Dashboard', icon: 'home' }, { key: 'boq', label: 'BOQ', name: 'BOQ', icon: 'table' },
  { key: 'request', label: 'Material', name: 'Material Request', icon: 'clipboard' }, { key: 'store', label: 'Store', name: 'Store', icon: 'box' },
];
// Phone / narrow-window frame: the page (its navy header shows the open project and the messages) and a bottom bar of
// five places: Dashboard, BOQ, MR, Store and More (quick actions and every other page, phones have no side menu).
export function PhoneShell({ route, go, projectId, children }: Props) {
  const { user, organization, signOut } = useAuth();
  const mode = useUiMode(user);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notices, setNotices] = useState(false);
  const [lotProjects, setLotProjects] = useState<string[] | null>(null); // projects with a delivery on the way
  const site = can(user, PERMS.RECEIVING_RECORD);

  useEffect(() => {
    notificationApi.list().then((r) => setUnread(r.unread)).catch(() => undefined);
    if (site) receivingApi.toReceive().then((lots) => setLotProjects(lots.map((l) => l.projectId))).catch(() => undefined);
    setOpen(false); setNotices(false);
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
  // The same five places everywhere: for the whole company, or for the open project only.
  const menu = projectId ? projectMenu(user, projectId) : companyMenu(user, organization);
  const place = activeEntry(menu, route)?.section;
  const tabs = TABS.flatMap((t) => { const first = menu.find((m) => m.key === t.key)?.items[0]; return first ? [{ ...t, route: first.route as string, params: first.params }] : []; });
  const onTab = tabs.some((t) => t.key === place);
  // More: every module this person may open that is not a tab, under the same groups as the desktop menu.
  const listed = phoneMenu(user, organization);
  const seen = new Set<string>(['Dashboard', ...listed.filter((m) => !m.params).map((m) => m.route)]); // a filtered view (Over BOQ requests) does not stand in for the full page
  const extra = NAV_ITEMS.filter((i) => !i.id && !seen.has(i.route) && i.show(user, organization)).map((i) => ({ id: i.route.toLowerCase(), label: i.label, icon: i.icon, route: i.route as string }));
  const sections: { group: string; items: Action[] }[] = projectId
    ? menu.map((m) => ({ group: m.label, items: m.items.map((i) => ({ id: `p-${i.id}`, label: i.label, icon: m.icon, route: i.route, params: i.params })) }))
    : NAV_GROUPS.map((group) => ({ group, items: [...extra, ...listed].filter((m) => groupOfRoute(m.route) === group) })).filter((s) => s.items.length);
  const frame: PhoneFrame = {
    place: projectId ? project?.name ?? 'Project' : 'All Projects', inProject: Boolean(projectId), unread,
    openPlace: () => (projectId ? go('ProjectWorkspace', { id: projectId }) : go('Projects')),
    openMessages: () => setNotices(true),
  };

  const row = (a: Action, testID: string, onPress = () => go(a.route, a.params)) => (
    <Pressable key={testID} onPress={onPress} style={(s) => [styles.action, lit(s) && styles.lit]} accessibilityRole="button" testID={testID}>
      <View style={styles.actionIcon}><Icon name={a.icon} size={18} color={glass.indigo} /></View>
      <Text style={styles.actionText}>{a.label}</Text>
      <Icon name="chevronRight" size={16} color={glass.inkMuted} />
    </Pressable>
  );

  const tab = (t: (typeof tabs)[number]) => {
    const active = place === t.key && !open;
    return (
      <Pressable key={t.key} onPress={() => go(t.route, t.params)} style={(s) => [styles.tab, lit(s) && styles.lit]} accessibilityRole="tab" accessibilityLabel={t.label === t.name ? t.name : `${t.label}, ${t.name}`} accessibilityState={{ selected: active }} aria-selected={active} testID={`tab-${t.key}`}>
        <Icon name={t.icon} size={23} color={active ? colors.action : glass.ink} />
        <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{t.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      <PhoneFrameContext.Provider value={frame}><View style={styles.flex}>{children}</View></PhoneFrameContext.Provider>
      <NotificationPanel visible={notices} onClose={() => setNotices(false)} go={go} projectId={projectId} onUnread={setUnread} />
      <View style={styles.updating}><UpdatingNote /></View>
      {open ? (
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close menu" testID="quick-close">
          <View style={[styles.sheet, { marginBottom: 72 + insets.bottom }]} testID="phone-menu">
            <ScrollView showsVerticalScrollIndicator={false}>
              {projectId ? <Button title="Leave Project" icon="chevronLeft" variant="outline" onPress={() => { setOpen(false); go('Projects'); }} style={styles.leave} testID="menu-leave-project" /> : null}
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
              {user ? row({ label: 'Sign Out', icon: 'logout', route: 'Dashboard' }, 'menu-signout', () => { void signOut(); }) : null}
            </ScrollView>
          </View>
        </Pressable>
      ) : null}
      <View style={[styles.bar, { paddingBottom: 8 + insets.bottom }]} testID="phone-tabbar">
        <View style={styles.tabs} accessibilityRole="tablist">{tabs.map(tab)}</View>
        <Pressable onPress={() => setOpen((o) => !o)} style={(s) => [styles.tab, lit(s) && styles.lit]} accessibilityRole="button" accessibilityLabel={open ? 'Close menu' : 'More: quick actions and all modules'} accessibilityState={{ expanded: open }} aria-expanded={open} testID="tab-fab">
          <Icon name="list" size={23} color={open || !onTab ? colors.action : glass.ink} />
          <Text style={[styles.label, (open || !onTab) && styles.labelActive]}>More</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  updating: { alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#fff', paddingTop: 6, borderTopWidth: 1, borderColor: glass.line, boxShadow: 'none' },
  tabs: { flex: 4, flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: touch + 6, justifyContent: 'center' },
  lit: { opacity: 0.7 },
  label: { fontSize: 12.5, color: glass.ink },
  labelActive: { color: colors.action, fontWeight: '700' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(18,32,58,0.45)', justifyContent: 'flex-end', paddingHorizontal: 16, zIndex: 5 },
  sheet: { backgroundColor: '#fff', borderRadius: 16, padding: 16, maxHeight: '78%' },
  sheetTitle: { fontSize: 13, fontWeight: '700', color: glass.inkMuted, marginBottom: 2 },
  leave: { marginBottom: 14 },
  sheetNext: { marginTop: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: touch + 4 },
  actionIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EDF4FE', alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, fontSize: 15, fontWeight: '600', color: glass.ink },
});
