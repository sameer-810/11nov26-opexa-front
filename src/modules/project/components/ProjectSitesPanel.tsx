import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { projectApi } from '../api/projectApi';
import type { SiteRow } from '../types';

type Props = { projectId: string; canCreate: boolean; onCreate: () => void; onOpen: (siteId: string) => void };

// Project hub: every site of the project as a card (location, PM, site engineer, status, pending work) with Open site;
// with no site yet, Create New Site is the one big action.
export function ProjectSitesPanel({ projectId, canCreate, onCreate, onOpen }: Props) {
  const [sites, setSites] = useState<SiteRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    projectApi.siteCards(projectId).then((s) => { setSites(s); setFailed(false); }).catch(() => setFailed(true));
  }, [projectId]));

  return (
    <View style={styles.panel} testID="project-sites-panel">
      <View style={styles.head}>
        <View style={styles.row}>
          <Icon name="pin" size={20} color={colors.primary} />
          <Text style={styles.title}>Sites</Text>
          {sites ? <Text style={styles.muted}>{sites.length}</Text> : null}
        </View>
        {canCreate && sites?.length ? <Button title="Create New Site" variant="outline" onPress={onCreate} testID="site-create-new" /> : null}
      </View>
      {failed ? <Text style={styles.muted}>Sites could not be loaded.</Text> : null}
      {sites && !sites.length ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No site yet. Create the first site to start its BOQ, material requests and receiving.</Text>
          {canCreate ? <Button title="Create New Site" onPress={onCreate} testID="site-create-first" /> : <Text style={styles.muted}>Ask the project manager to create a site.</Text>}
        </View>
      ) : null}
      <View style={styles.cards}>
        {(sites ?? []).map((s) => {
          const pending = [s.openRequests ? `${s.openRequests} open request${s.openRequests === 1 ? '' : 's'}` : '', s.lotsOnTheWay ? `${s.lotsOnTheWay} lot${s.lotsOnTheWay === 1 ? '' : 's'} on the way` : ''].filter(Boolean);
          return (
            <Pressable key={s.id} onPress={() => onOpen(s.id)} style={({ pressed }) => [styles.card, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`Open site ${s.name}`} testID={`site-card-${s.code}`}>
              <View style={styles.cardTop}>
                <Text style={styles.siteName} numberOfLines={1}><Text style={styles.code}>{s.code}</Text>  {s.name}</Text>
                <StatusChip label={s.isMain ? 'Main site' : s.isActive ? 'Open' : 'Closed'} tone={s.isActive ? 'success' : 'neutral'} />
              </View>
              <Text style={styles.line} numberOfLines={1}>{s.address || 'No address yet'}</Text>
              <Text style={styles.line} numberOfLines={1}>PM: {s.projectManager?.name || 'Not set'} · Engineer: {s.engineer?.name || 'Not assigned'}</Text>
              <Text style={[styles.line, pending.length ? styles.pending : styles.muted]} numberOfLines={2}>{pending.length ? pending.join(' · ') : 'Nothing pending'}</Text>
              <Text style={styles.open}>Open site ›</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, alignItems: 'flex-start', backgroundColor: colors.surface },
  emptyText: { fontSize: 15, color: colors.text },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { flexGrow: 1, flexBasis: 280, maxWidth: 420, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: 4, backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceAlt },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  siteName: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  code: { color: colors.primary, fontWeight: '800' },
  line: { fontSize: 13, color: colors.text },
  pending: { color: colors.warning, fontWeight: '700' },
  open: { marginTop: 4, color: colors.primary, fontWeight: '700', fontSize: 14 },
});
