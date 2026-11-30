import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../api/projectApi';
import type { ProjectSite, SiteStockRow } from '../types';

type Props = { projectId: string; siteId: string; canMove: boolean; onMoved: () => void };

const COLS: [keyof SiteStockRow | 'item', string, number][] = [
  ['item', 'Item', 260], ['received', 'Received', 90], ['purchased', 'Bought locally', 110], ['transferredIn', 'Moved in', 90], ['transferredOut', 'Moved out', 90], ['returned', 'Returned', 90],
  ['issued', 'Issued', 80], ['consumed', 'Installed', 90], ['adjusted', 'Adjusted', 90], ['onHand', 'At this site', 100],
];

// Phase 3: this site's own stock (each site keeps its own), and moving material to another site of the project.
export function SiteStockPanel({ projectId, siteId, canMove, onMoved }: Props) {
  const [rows, setRows] = useState<SiteStockRow[] | null>(null);
  const [sites, setSites] = useState<ProjectSite[]>([]);
  const [moving, setMoving] = useState(false);
  const [to, setTo] = useState('');
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    projectApi.siteStock(projectId, siteId).then(setRows).catch(() => setRows([]));
  }, [projectId, siteId]);
  useEffect(() => { load(); projectApi.sites(projectId).then((s) => setSites(s.filter((x) => x.isActive && x.id !== siteId))).catch(() => setSites([])); }, [load, projectId, siteId]);
  const movable = (rows ?? []).filter((r) => r.workOrderItemId && r.onHand > 1e-9);

  const save = async () => {
    setError('');
    if (!to) return setError('Choose the site it is going to');
    if (reason.trim().length < 3) return setError('Say why it is moved');
    const lines = movable.map((r) => ({ workOrderItemId: r.workOrderItemId as string, qty: parseNumber(qtys[r.materialId] ?? '') ?? 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return setError('Enter a quantity for at least one item');
    const over = movable.find((r) => (parseNumber(qtys[r.materialId] ?? '') ?? 0) > r.onHand + 1e-9);
    if (over) return setError(`Only ${formatNumber(over.onHand)} ${over.unit} of ${over.name} at this site`);
    setBusy(true);
    try {
      const r = await projectApi.moveBetweenSites(projectId, { fromSiteId: siteId, toSiteId: to, reason: reason.trim(), lines });
      setDone(`${r.number}: moved to ${sites.find((s) => s.id === to)?.name ?? 'the other site'}`);
      setMoving(false); setQtys({}); setReason(''); setTo('');
      load();
      onMoved();
    } catch (e) {
      setError(e instanceof ApiError ? (e.details.length ? e.details.map((d) => d.message).join('; ') : e.message) : 'Could not move the material');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box} testID="site-stock">
      <View style={styles.head}>
        <Text style={styles.title}>Stock at this site</Text>
        {canMove && movable.length && sites.length && !moving ? <Button title="Move to another site" variant="outline" onPress={() => { setMoving(true); setDone(''); }} testID="site-move-open" /> : null}
      </View>
      <Text style={styles.muted}>Each site keeps its own stock. Received = supplier lots and challans checked in here; bought locally = approved local purchases received here.</Text>
      {done ? <Text style={styles.ok} testID="site-move-done">{done}</Text> : null}
      {rows && !rows.length ? <Text style={styles.muted} testID="site-stock-empty">No stock at this site yet.</Text> : null}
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
      {moving ? (
        <View style={styles.form} testID="site-move-form">
          <ChoiceChips label="Move to site" value={to} onChange={setTo} options={sites.map((s) => ({ value: s.id, label: s.name }))} testID="site-move-to" />
          {movable.map((r) => (
            <View key={r.materialId} style={styles.line}>
              <Text style={[styles.cellText, styles.flex]}>{r.serialNo ? `${r.serialNo}. ` : ''}{r.name}: {formatNumber(r.onHand)} {r.unit} here</Text>
              <TextInput value={qtys[r.materialId] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [r.materialId]: v }))} placeholder="Qty" keyboardType="decimal-pad" inputMode="decimal" style={styles.input} accessibilityLabel={`Quantity of ${r.name} to move`} testID={`site-move-qty-${r.serialNo ?? r.code}`} />
            </View>
          ))}
          <TextField label="Why is it moved?" value={reason} onChangeText={setReason} placeholder="e.g. needed on the first floor" testID="site-move-reason" />
          {error ? <ErrorBanner message={error} testID="site-move-error" /> : null}
          <View style={styles.actions}>
            <Button title="Move" onPress={save} loading={busy} testID="site-move-save" />
            <Button title="Cancel" variant="ghost" onPress={() => { setMoving(false); setError(''); }} testID="site-move-cancel" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  ok: { fontSize: 14, color: colors.success, fontWeight: '700' },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  th: { backgroundColor: colors.surfaceAlt },
  cell: { padding: 10, fontSize: 14, color: colors.text },
  cellText: { fontSize: 14, color: colors.text },
  bold: { fontWeight: '700' },
  num: { textAlign: 'right' },
  form: { gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  input: { width: 110, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 10, fontSize: 15, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
