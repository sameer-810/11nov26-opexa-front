import { useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type HostInstance } from 'react-native';
import { palette } from '../shared/designSystem';
import { useAuth } from '../shared/store/useAuthStore';
import { lit } from '../shared/ui/Glass';
import { Icon, type IconName } from '../shared/ui/Icon';
import { BRAND } from '../shared/brand';
import { brandName } from '../shared/format';
import { NotificationPanel } from '../modules/notification/components/NotificationPanel';
import { projectApi } from '../modules/project/api/projectApi';
import { ROLE_LABEL } from '../modules/team/types';
import { can, PERMS } from '../shared/permissions';
import { setUiMode, useUiMode } from '../shared/uiMode';
import { cached } from '../shared/api/apiClient';
import { activeEntry, companyMenu, projectMenu } from './menu';

// Light blue side menu with navy ink (white text is unreadable on it).
const side = { bg: '#9CCEFF', text: palette.navy, muted: palette.navy, line: '#4F7DB5', active: '#FFFFFF' };

// The open project's code and name, for the project menu and the phone header.
// The page you are on, for a screen reader on the web (React Native has no type for it).
const current = (here: boolean) => (here ? ({ 'aria-current': 'page' } as object) : {});

export function useProjectTitle(projectId?: string | null) {
  const [project, setProject] = useState<{ code: string; name: string } | null>(null);
  useEffect(() => {
    let live = true;
    setProject(null);
    if (projectId) cached(() => projectApi.get(projectId), (p) => { if (live) setProject({ code: p.code, name: brandName(p.name) }); }).catch(() => undefined);
    return () => { live = false; };
  }, [projectId]);
  return project;
}

type Props = { route?: string; tab?: unknown; go: (route: string, params?: object) => void; projectId?: string | null; unread: number; onUnread: (count: number) => void };

// The menu can be folded to icons only; the choice is remembered on this computer.
const KEY = 'opexa.sidebar.collapsed';
const stored = () => { try { return Platform.OS === 'web' && globalThis.localStorage?.getItem(KEY) === '1'; } catch { return false; } };
function useCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(stored);
  const toggle = () => setCollapsed((c) => {
    try { globalThis.localStorage?.setItem(KEY, c ? '0' : '1'); } catch { /* private mode: not remembered */ }
    return !c;
  });
  return [collapsed, toggle];
}

function Small({ label, icon, onPress, testID, badge, box, open }: { label: string; icon: IconName; onPress: () => void; testID: string; badge?: number; box?: RefObject<HostInstance | null>; open?: boolean }) {
  return (
    <Pressable ref={box} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} aria-expanded={open} testID={testID} style={(s) => [styles.small, lit(s) && styles.hover]} {...({ title: label } as object)}>
      <Icon name={icon} size={19} color={side.text} />
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </Pressable>
  );
}

// Left menu of the wide web layout. The same nine parts for the whole company or, while a project is open, for that
// project only; the part you are in shows its pages. Leave Project goes back to all projects.
export function Sidebar({ route, tab, go, projectId, unread, onUnread }: Props) {
  const { user, organization, signOut } = useAuth();
  const mode = useUiMode(user);
  const project = useProjectTitle(projectId);
  const [folded, fold] = useCollapsed();
  // The BOQ sheet needs the whole width: there the menu starts folded, and opening it lasts until the next page.
  const sheet = route === 'ProjectDetail';
  const [openOnSheet, setOpenOnSheet] = useState(false);
  const collapsed = sheet ? !openOnSheet : folded;
  const toggle = () => (sheet ? setOpenOnSheet((o) => !o) : fold());
  const [account, setAccount] = useState(false);
  const bell = useRef<HostInstance | null>(null);
  const [notices, setNotices] = useState(false);
  useEffect(() => { setAccount(false); setOpenOnSheet(false); setNotices(false); }, [route]);
  const menu = projectId ? projectMenu(user, projectId) : companyMenu(user, organization);
  // Settings pages sit with the person's name at the foot of the menu, not among the nine parts.
  const settings = companyMenu(user, organization).find((s) => s.key === 'settings')?.items.filter((i) => i.route !== 'ChangePassword') ?? [];
  const here = activeEntry(menu, route, tab);
  const tid = (id: string) => `${projectId ? 'pnav' : 'nav'}-${id}`;
  return (
    <View style={[styles.bar, collapsed && styles.barCollapsed]} testID={projectId ? 'project-sidebar' : 'sidebar'} role="navigation" aria-label="Main menu">
      <View style={[styles.brand, collapsed && styles.brandCollapsed]}>
        {collapsed ? null : <Text style={styles.brandName} numberOfLines={1}>{BRAND.name}</Text>}
        <Small label={unread ? `Notifications, ${unread} unread` : 'Notifications'} icon="bell" onPress={() => setNotices(true)} testID="topbar-bell" badge={unread} box={bell} open={notices} />
        <NotificationPanel anchorRef={bell} visible={notices} onClose={() => setNotices(false)} go={go} projectId={projectId} onUnread={onUnread} />
      </View>
      {collapsed ? null : projectId ? (
        <Pressable onPress={() => go('ProjectWorkspace', { id: projectId })} accessibilityRole="link" accessibilityLabel={`Project ${project?.name ?? ''}`} style={[styles.place, styles.placeOne]} testID="topbar-project">
          <Text style={styles.placeOneText} numberOfLines={1} testID="project-sidebar-name">{project?.name ?? 'Project'}</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => go('Projects')} accessibilityRole="link" accessibilityLabel="All Projects. Choose a project" style={styles.place} testID="topbar-all-projects">
          <Text style={styles.placeText}>All Projects</Text><Icon name="chevronDown" size={17} color="#12203A" />
        </Pressable>
      )}
      {/* Scrolls with the wheel or touchpad when the menu is taller than the window; no scrollbar shown. */}
      <ScrollView style={styles.flex} showsVerticalScrollIndicator={false}>
        {menu.filter((s) => s.key !== 'settings').map((s) => {
          const open = here?.section === s.key;
          return (
            <View key={s.key} testID={tid(`group-${s.key}`)}>
              <Pressable onPress={() => go(s.items[0].route, s.items[0].params)} accessibilityRole="link" accessibilityLabel={s.label} accessibilityState={{ selected: open }} aria-expanded={open} testID={tid(s.key)}
                style={(st) => [styles.item, collapsed && styles.itemCollapsed, lit(st) && styles.hover, open && styles.active]} {...(collapsed ? ({ title: s.label } as object) : {})}>
                <Icon name={s.icon} size={19} color={open ? side.text : side.muted} />
                {collapsed ? null : <Text style={[styles.label, open && styles.labelActive]} numberOfLines={1}>{s.label}</Text>}
              </Pressable>
              {open && !collapsed && s.items.length > 1 ? (
                <View style={styles.subs}>
                  {s.items.map((i) => (
                    <Pressable key={i.id} onPress={() => go(i.route, i.params)} accessibilityRole="link" accessibilityState={{ selected: here?.id === i.id }} {...current(here?.id === i.id)} testID={tid(i.id)}
                      style={(st) => [styles.sub, here?.id === i.id && styles.subOn, lit(st) && styles.hover]}>
                      <Text style={[styles.subText, here?.id === i.id && styles.labelActive]} numberOfLines={1}>{i.label}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      {projectId ? (
        <Pressable onPress={() => go('Projects')} accessibilityRole="link" accessibilityLabel="Leave Project" testID="pnav-back" style={(s) => [styles.leave, lit(s) && styles.hover]}>
          <Icon name="chevronLeft" size={17} color={side.text} />{collapsed ? null : <Text style={styles.leaveText}>Leave Project</Text>}
        </Pressable>
      ) : null}
      {account ? (
        <View style={styles.menu}>
          {settings.map((i) => <MenuRow key={i.id} icon="sliders" label={i.label} onPress={() => { setAccount(false); go(i.route, i.params); }} testID={`nav-${i.id}`} />)}
          <MenuRow icon="panel" label={collapsed ? 'Open Menu' : 'Fold Menu'} onPress={() => { setAccount(false); toggle(); }} testID="sidebar-collapse" />
          <MenuRow icon="lock" label="Change Password" onPress={() => go('ChangePassword')} testID="nav-ChangePassword" />
          {user && mode !== 'simple' && can(user, PERMS.REQUISITION_CREATE) ? <MenuRow icon="sliders" label="Simple View" onPress={() => { setAccount(false); void setUiMode(user.id, 'simple'); go('Dashboard'); }} testID="topbar-simple-mode" /> : null}
          <MenuRow icon="logout" label="Sign Out" onPress={() => void signOut()} testID="topbar-signout" />
        </View>
      ) : null}
      <View style={[styles.foot, here?.section === 'settings' && styles.active, collapsed && styles.footCollapsed]}>
        <Pressable onPress={() => setAccount((a) => !a)} accessibilityRole="button" accessibilityState={{ expanded: account }} aria-expanded={account} accessibilityLabel={collapsed ? 'Account menu' : undefined} accessibilityHint="Account menu" testID="topbar-user" style={(s) => [styles.user, lit(s) && styles.hover]}>
          {collapsed ? <Icon name="users" size={18} color={side.text} /> : <Text style={styles.userText} numberOfLines={1}>{user?.name}{user ? `, ${ROLE_LABEL[user.role] ?? user.role}` : ''}</Text>}
        </Pressable>
        {collapsed ? <Small label="Open menu" icon="chevronRight" onPress={toggle} testID="sidebar-expand" /> : <Small label="Settings" icon="sliders" onPress={() => { const first = settings[0]; if (first) go(first.route, first.params); }} testID="nav-settings" />}
      </View>
    </View>
  );
}

function MenuRow({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={(s) => [styles.menuItem, lit(s) && styles.menuLit]}>
      <Icon name={icon} size={17} color="#12203A" /><Text style={styles.placeText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { width: 232, alignSelf: 'stretch', paddingTop: 16, paddingBottom: 10, paddingHorizontal: 14, backgroundColor: side.bg },
  barCollapsed: { width: 68, paddingHorizontal: 10, zIndex: 1 }, // the 220 px account menu sticks out of the folded bar: keep it above the page
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 10, marginBottom: 12 },
  brandCollapsed: { justifyContent: 'center', paddingLeft: 0 },
  brandName: { flex: 1, fontSize: 18, fontWeight: '600', color: side.text },
  small: { width: 36, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 0, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: palette.orange, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  place: { minHeight: 42, borderRadius: 7, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginBottom: 14 },
  placeOne: { backgroundColor: side.active },
  placeText: { fontSize: 15, fontWeight: '500', color: '#12203A' },
  placeOneText: { flex: 1, fontSize: 15, fontWeight: '600', color: side.text },
  item: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 44, paddingHorizontal: 11, borderRadius: 7, marginBottom: 2 },
  itemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
  hover: { backgroundColor: 'rgba(255,255,255,0.45)' },
  active: { backgroundColor: side.active },
  label: { flex: 1, fontSize: 16, color: side.muted },
  labelActive: { color: side.text, fontWeight: '600' },
  subs: { marginLeft: 42, marginTop: 2, marginBottom: 6 },
  sub: { minHeight: 30, justifyContent: 'center', paddingLeft: 12, borderLeftWidth: 2, borderColor: side.line },
  subOn: { borderColor: side.text },
  subText: { fontSize: 15, color: side.muted },
  leave: { flexDirection: 'row', gap: 8, height: 40, borderRadius: 7, borderWidth: 1, borderColor: side.line, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  leaveText: { fontSize: 15.5, fontWeight: '600', color: side.text },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, borderRadius: 7 },
  footCollapsed: { flexDirection: 'column' },
  user: { flex: 1, minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 7 },
  userText: { fontSize: 15, color: side.muted },
  menu: { position: 'absolute', left: 14, bottom: 56, width: 220, zIndex: 20, backgroundColor: '#FFFFFF', borderRadius: 9, padding: 6, borderWidth: 1, borderColor: '#D8DFE9', boxShadow: '0px 8px 24px rgba(18,32,58,0.28)' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42, paddingHorizontal: 10, borderRadius: 6 },
  menuLit: { backgroundColor: '#EDF4FE' },
});
