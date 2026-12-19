import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { projectApi } from '../api/projectApi';
import type { SiteStockRow } from '../types';

type Props = { projectId: string };

const COLS: [keyof SiteStockRow | 'item', string, number][] = [
  ['item', 'Item', 260], ['received', 'Received', 90], ['purchased', 'Bought locally', 110], ['transferredIn', 'Moved in', 90], ['transferredOut', 'Moved out', 90], ['returned', 'Returned', 90],
  ['issued', 'Issued', 80], ['consumed', 'Installed', 90], ['adjusted', 'Adjusted', 90], ['onHand', 'At site', 100],
];

// The project's own stock at its site (one project = one site).
export function SiteStockPanel({ projectId }: Props) {
  const [rows, setRows] = useState<SiteStockRow[] | null>(null);
  useEffect(() => { projectApi.stock(projectId).then(setRows).catch(() => setRows([])); }, [projectId]);

  return (
    <View style={styles.box} testID="site-stock">
      <Text style={styles.title}>Stock at site</Text>
      <Text style={styles.muted}>Received = supplier lots and challans checked in at the site; bought locally = approved local purchases received there.</Text>
      {rows && !rows.length ? <Text style={styles.muted} testID="site-stock-empty">No stock at the site yet.</Text> : null}
      {rows?.length ? (
        <ScrollView horizontal>
          <View style={styles.table}>
            <View style={[styles.row, styles.th]}>{COLS.map(([k, label, w]) => <Text key={k} style={[styles.cell, styles.bold, { width: w }, k !== 'item' && styles.num]}>{label}</Text>)}</View>
            {rows.map((r) => (
              <View key={r.materialId} style={styles.row} testID={`site-stock-${r.serialNo ?? r.code}`}>
                {COLS.map(([k, , w]) => (
                  <Text key={k} style={[styles.cell, { width: w }, k !== 'item' && styles.num, k === 'onHand' && styles.bold]} numberOfLines={2}>
                    {k === 'item' ? `${r.serialNo ? `${r.serialNo}. ` : ''}${r.name} (${r.unit})` : formatNumber(r[k] as number)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  th: { backgroundColor: colors.surfaceAlt },
  cell: { padding: 10, fontSize: 14, color: colors.text },
  bold: { fontWeight: '700' },
  num: { textAlign: 'right' },
});
