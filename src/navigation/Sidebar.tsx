import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, glass } from '../shared/designSystem';
import { useAuth } from '../shared/store/useAuthStore';
import { lit } from '../shared/ui/Glass';
import { Icon, type IconName } from '../shared/ui/Icon';
import { BrandMark } from '../shared/ui/BrandMark';
import { BRAND } from '../shared/brand';
import { activeItem, groupedNav, NAV_ITEMS } from './navItems';
import { activeProjectItem, projectSections } from './projectNav';
import { useEffect, useState } from 'react';
import { brandName } from '../shared/format';
import { projectApi } from '../modules/project/api/projectApi';
import { cached } from '../shared/api/apiClient';

// The open project's code and name, for the project menu and the top bar.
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

type Props = { route?: string; go: (route: string, params?: object) => void; projectId?: string | null; project?: { code: string; name: string } | null };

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

function Item({ label, icon, active, onPress, testID, collapsed }: { label: string; icon: IconName; active: boolean; onPress: () => void; testID: string; collapsed?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} accessibilityState={{ selected: active }} testID={testID}
      style={(s) => [styles.item, collapsed && styles.itemCollapsed, lit(s) && styles.hover, active && styles.active]} {...(collapsed ? ({ title: label } as object) : {})}>
      {active ? <View style={styles.marker} /> : null}
      <Icon name={icon} size={18} color={active ? colors.primary : glass.inkMuted} />
      {collapsed ? null : <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{label}</Text>}
    </Pressable>
  );
}

function Fold({ collapsed, toggle }: { collapsed: boolean; toggle: () => void }) {
  return (
    <View style={styles.footer}>
      <Item label={collapsed ? 'Expand menu' : 'Collapse menu'} icon={collapsed ? 'chevronRight' : 'chevronLeft'} active={false} onPress={toggle} testID="sidebar-collapse" collapsed={collapsed} />
    </View>
  );
}

// Project workspace menu: shown instead of the company menu while a project is open. Every entry opens that
// module for this project only.
function ProjectSidebar({ route, go, projectId, project }: { route?: string; go: Props['go']; projectId: string; project?: Props['project'] }) {
  const { user } = useAuth();
  const [collapsed, toggle] = useCollapsed();
  const current = activeProjectItem(route);
  return (
    <View style={[styles.bar, collapsed && styles.barCollapsed]} testID="project-sidebar" accessibilityRole="menu">
      <Item label="All projects" icon="chevronLeft" active={false} onPress={() => go('Projects')} testID="pnav-back" collapsed={collapsed} />
      {collapsed ? null : (
        <View style={styles.project}>
          <Text style={styles.code} numberOfLines={1}>{project?.code ?? 'Project'}</Text>
          <Text style={styles.projectName} numberOfLines={2} testID="project-sidebar-name">{project?.name ?? ''}</Text>
        </View>
      )}
      <ScrollView style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {projectSections(user).filter((s) => s.items.length).map((s, n) => (
          <View key={s.key} style={styles.group} testID={`pnav-group-${s.key}`}>
            {collapsed ? (n ? <View style={styles.rule} /> : null) : <Text style={styles.groupLabel} accessibilityRole="header">{s.label}</Text>}
            {s.items.map((i) => (
              <Item key={i.key} label={i.label} icon={i.icon} active={current === i.key} onPress={() => go(i.route, i.params(projectId))} testID={`pnav-${i.key}`} collapsed={collapsed} />
            ))}
          </View>
        ))}
      </ScrollView>
      <Fold collapsed={collapsed} toggle={toggle} />
    </View>
  );
}

// Left navigation for the wide web layout: the company menu, or the project menu while a project is open.
export function Sidebar({ route, go, projectId, project }: Props) {
  const { user, organization } = useAuth();
  const [collapsed, toggle] = useCollapsed();
  if (projectId) return <ProjectSidebar route={route} go={go} projectId={projectId} project={project} />;
  const current = activeItem(route);
  return (
    <View style={[styles.bar, collapsed && styles.barCollapsed]} testID="sidebar" accessibilityRole="menu">
      <View style={[styles.brand, collapsed && styles.brandCollapsed]}>
        <BrandMark showName={false} />
        {collapsed ? null : (
          <View style={styles.flex}>
            <Text style={styles.brandName} numberOfLines={2}>{BRAND.name}</Text>
            <Text style={styles.org} numberOfLines={1}>{brandName(organization?.name) || 'HVAC projects'}</Text>
          </View>
        )}
      </View>
      {/* Scrolls with the wheel or touchpad when the menu is taller than the window; no scrollbar shown. */}
      <ScrollView style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {groupedNav(NAV_ITEMS.filter((i) => i.show(user, organization))).map(({ group, items }, n) => (
          <View key={group} style={styles.group} testID={`nav-group-${group}`}>
            {collapsed ? (n ? <View style={styles.rule} /> : null) : <Text style={styles.groupLabel} accessibilityRole="header">{group}</Text>}
            {items.map((i) => (
              <Item key={i.id ?? i.route} label={i.label} icon={i.icon} active={current === i.route} onPress={() => go(i.to?.(user, organization) ?? i.route)} testID={`nav-${i.id ?? i.route}`} collapsed={collapsed} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <Item label="Password" icon="lock" active={route === 'ChangePassword'} onPress={() => go('ChangePassword')} testID="nav-ChangePassword" collapsed={collapsed} />
      </View>
      <Fold collapsed={collapsed} toggle={toggle} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { width: 252, alignSelf: 'stretch', paddingVertical: 10, paddingHorizontal: 8, gap: 6, backgroundColor: '#FFFFFF', borderRightWidth: 1, borderColor: glass.line },
  barCollapsed: { width: 60 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingBottom: 10, borderBottomWidth: 1, borderColor: glass.line },
  brandCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
  brandName: { fontSize: 15, fontWeight: '800', color: glass.ink },
  org: { fontSize: 11, color: glass.inkMuted },
  project: { paddingHorizontal: 12, paddingVertical: 8, gap: 2, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: glass.line },
  code: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 0.6 },
  projectName: { fontSize: 14, fontWeight: '700', color: glass.ink },
  list: { gap: 2 },
  group: { gap: 2, marginBottom: 8 },
  groupLabel: { fontSize: 11.5, fontWeight: '700', color: glass.inkMuted, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 },
  rule: { height: 1, backgroundColor: glass.line, marginVertical: 4, marginHorizontal: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 36, paddingHorizontal: 12, borderRadius: 7 },
  itemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },
  hover: { backgroundColor: '#EEF2F6' },
  active: { backgroundColor: colors.primarySoft },
  marker: { position: 'absolute', left: 0, top: 8, bottom: 8, width: 3, borderRadius: 2, backgroundColor: colors.primary },
  label: { flex: 1, fontSize: 13.5, color: '#334155', fontWeight: '500' },
  labelActive: { color: colors.primaryDark, fontWeight: '700' },
  footer: { borderTopWidth: 1, borderColor: glass.line, paddingTop: 6 },
});
