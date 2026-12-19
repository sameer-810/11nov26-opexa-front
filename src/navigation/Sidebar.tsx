import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, glass } from '../shared/designSystem';
import { useAuth } from '../shared/store/useAuthStore';
import { lit, GlassCard } from '../shared/ui/Glass';
import { Icon, type IconName } from '../shared/ui/Icon';
import { BrandMark } from '../shared/ui/BrandMark';
import { BRAND } from '../shared/brand';
import { activeItem, NAV_ITEMS } from './navItems';
import { activeProjectItem, PROJECT_NAV } from './projectNav';
import { useEffect, useState } from 'react';
import { projectApi } from '../modules/project/api/projectApi';

// The open project's code and name, for the project menu and the top bar.
export function useProjectTitle(projectId?: string | null) {
  const [project, setProject] = useState<{ code: string; name: string } | null>(null);
  useEffect(() => {
    let live = true;
    setProject(null);
    if (projectId) projectApi.get(projectId).then((p) => { if (live) setProject({ code: p.code, name: p.name }); }).catch(() => undefined);
    return () => { live = false; };
  }, [projectId]);
  return project;
}

type Props = { route?: string; go: (route: string, params?: object) => void; projectId?: string | null; project?: { code: string; name: string } | null };

function Item({ label, icon, active, onPress, testID }: { label: string; icon: IconName; active: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityState={{ selected: active }} testID={testID}
      style={(s) => [styles.item, lit(s) && styles.hover, active && styles.active]}>
      <Icon name={icon} size={19} color={active ? glass.indigo : glass.inkMuted} />
      <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
    </Pressable>
  );
}

// Project workspace menu: shown instead of the company menu while a project is open. Every entry opens that
// module for this project only.
function ProjectSidebar({ route, go, projectId, project }: { route?: string; go: Props['go']; projectId: string; project?: Props['project'] }) {
  const { user } = useAuth();
  const current = activeProjectItem(route);
  return (
    <GlassCard style={styles.bar} testID="project-sidebar">
      <Item label="All projects" icon="chevronDown" active={false} onPress={() => go('Projects')} testID="pnav-back" />
      <View style={styles.project}>
        <Text style={styles.org} numberOfLines={1}>{project?.code ?? 'Project'}</Text>
        <Text style={styles.brandName} numberOfLines={2} testID="project-sidebar-name">{project?.name ?? ''}</Text>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {PROJECT_NAV.filter((i) => i.show(user)).map((i) => (
          <Item key={i.key} label={i.label} icon={i.icon} active={current === i.key} onPress={() => go(i.route, i.params(projectId))} testID={`pnav-${i.key}`} />
        ))}
      </ScrollView>
    </GlassCard>
  );
}

// Left navigation for the wide web layout: the company menu, or the project menu while a project is open.
export function Sidebar({ route, go, projectId, project }: Props) {
  const { user, organization } = useAuth();
  if (projectId) return <ProjectSidebar route={route} go={go} projectId={projectId} project={project} />;
  const current = activeItem(route);
  return (
    <GlassCard style={styles.bar} testID="sidebar">
      <View style={styles.brand}>
        <BrandMark showName={false} />
        <View style={styles.flex}>
          <Text style={styles.brandName} numberOfLines={2}>{BRAND.name}</Text>
          <Text style={styles.org} numberOfLines={1}>{organization?.name ?? 'HVAC projects'}</Text>
        </View>
      </View>
      {/* Scrolls with the wheel or touchpad when the menu is taller than the window; no scrollbar shown. */}
      <ScrollView style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {NAV_ITEMS.filter((i) => i.show(user, organization)).map((i) => (
          <Item key={i.id ?? i.route} label={i.label} icon={i.icon} active={current === i.route} onPress={() => go(i.to?.(user, organization) ?? i.route)} testID={`nav-${i.id ?? i.route}`} />
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <Item label="Password" icon="lock" active={route === 'ChangePassword'} onPress={() => go('ChangePassword')} testID="nav-ChangePassword" />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { width: 236, flex: 1, padding: 14, gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, paddingBottom: 14 },
  brandName: { fontSize: 17, fontWeight: '800', color: glass.ink },
  org: { fontSize: 11, color: glass.inkMuted },
  project: { paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1, borderColor: glass.line },
  list: { gap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8 },
  hover: { backgroundColor: colors.surfaceAlt },
  active: { backgroundColor: colors.primarySoft },
  label: { fontSize: 14, color: glass.ink, fontWeight: '600' },
  labelActive: { color: glass.indigo },
  footer: { borderTopWidth: 1, borderColor: glass.line, paddingTop: 8 },
});
