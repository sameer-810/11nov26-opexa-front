import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { projectApi } from '../api/projectApi';
import type { ProjectOverviewRow } from '../types';

type Props = { projectId: string; onOpen: () => void };

// Project hub: the project's one site (location, PM, site engineer, work areas, pending work) with Open site.
export function ProjectSitesPanel({ projectId, onOpen }: Props) {
  const [site, setSite] = useState<ProjectOverviewRow | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    projectApi.overview(projectId).then((rows) => { setSite(rows[0] ?? null); setFailed(false); }).catch(() => setFailed(true));
  }, [projectId]));
  const pending = site ? [site.openRequests ? `${site.openRequests} open request${site.openRequests === 1 ? '' : 's'}` : '', site.lotsOnTheWay ? `${site.lotsOnTheWay} lot${site.lotsOnTheWay === 1 ? '' : 's'} on the way` : ''].filter(Boolean) : [];

  return (
    <View style={styles.panel} testID="project-sites-panel">
      <View style={styles.row}>
        <Icon name="pin" size={20} color={colors.primary} />
        <Text style={styles.title}>Site</Text>
      </View>
      {failed ? <Text style={styles.muted}>The site could not be loaded.</Text> : null}
      {site ? (
        <Pressable onPress={onOpen} style={({ pressed }) => [styles.card, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`Open the site of ${site.name}`} testID="site-card">
          <View style={styles.cardTop}>
            <Text style={styles.siteName} numberOfLines={1}>{site.address || 'No address yet'}</Text>
            <StatusChip label={site.status === 'closed' ? 'Closed' : 'Open'} tone={site.status === 'closed' ? 'neutral' : 'success'} />
          </View>
          <Text style={styles.line} numberOfLines={1}>PM: {site.projectManager?.name || 'Not set'} · Engineer: {site.engineer?.name || 'Not assigned'}</Text>
          {site.workAreas.length ? <Text style={styles.line} numberOfLines={2} testID="site-card-areas">Work areas: {site.workAreas.join(', ')}</Text> : null}
          <Text style={[styles.line, pending.length ? styles.pending : styles.muted]} numberOfLines={2}>{pending.length ? pending.join(' · ') : 'Nothing pending'}</Text>
          <Text style={styles.open}>Open site ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  card: { maxWidth: 520, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceAlt },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  siteName: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  line: { fontSize: 13, color: colors.text },
  pending: { color: colors.warning, fontWeight: '700' },
  open: { marginTop: 4, color: colors.primary, fontWeight: '700', fontSize: 14 },
});
