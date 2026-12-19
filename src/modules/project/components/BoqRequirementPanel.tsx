import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { projectFinanceApi, type BoqRequirement, type BoqTrace, type BoqTracking } from '../../projectFinance/projectFinanceApi';

type Track = BoqTracking['lines'][number];
const n = (v: number) => formatNumber(v);
const COLS: Column<Track>[] = [
  { key: 'serialNo', label: 'S.No', width: 60, render: (l) => l.serialNo, sort: (l) => l.serialNo },
  { key: 'description', label: 'Description', width: 240, render: (l) => l.description, search: (l) => l.description },
  { key: 'unit', label: 'Unit', width: 60, render: (l) => l.unit },
  { key: 'orig', label: 'Original', width: 80, align: 'right', render: (l) => n(l.originalQty) },
  { key: 'var', label: 'Variation', width: 80, align: 'right', render: (l) => n(l.approvedVariationQty) },
  { key: 'tot', label: 'Approved', width: 80, align: 'right', render: (l) => n(l.totalApprovedQty) },
  { key: 'req', label: 'Requested', width: 85, align: 'right', render: (l) => n(l.requestedQty) },
  { key: 'ord', label: 'Ordered', width: 80, align: 'right', render: (l) => n(l.orderedQty) },
  { key: 'rec', label: 'Received', width: 80, align: 'right', render: (l) => n(l.receivedQty) },
  { key: 'iss', label: 'Issued', width: 75, align: 'right', render: (l) => n(l.issuedQty) },
  { key: 'rem', label: 'Remaining', width: 85, align: 'right', render: (l) => n(l.remainingQty), sort: (l) => l.remainingQty },
];

// What an opened BOQ still needs requested (SITC: one tap makes the material request) and where its quantities stand.
export function BoqRequirementPanel({ projectId, boqId, canGenerate, onOpenRequest }: { projectId: string; boqId: string; canGenerate: boolean; onOpenRequest?: (id: string) => void }) {
  const [need, setNeed] = useState<BoqRequirement | null>(null);
  const [track, setTrack] = useState<BoqTracking | null>(null);
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [trace, setTrace] = useState<BoqTrace | null>(null);
  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([projectFinanceApi.requirements(projectId, boqId), projectFinanceApi.tracking(projectId, boqId)]); setNeed(a); setTrack(b); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not load material tracking'); }
  }, [projectId, boqId]);
  useEffect(() => { void load(); }, [load]);
  const generate = async () => {
    setBusy(true); setProblem(''); setMessage('');
    try { const mr = await projectFinanceApi.generateRequirement(projectId, { boqId }); setMessage(`${mr.number} created for approval`); await load(); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not create the request'); }
    setBusy(false);
  };
  return (
    <View style={styles.wrap} testID="boq-requirement-panel">
      <Text style={styles.title}>Material requirement</Text>
      {problem ? <ErrorBanner message={problem} /> : null}
      {message ? <Text style={styles.ok} testID="boq-requirement-message">{message}</Text> : null}
      {need ? (
        need.format === 'sitc' ? (
          <View style={styles.row}>
            <Text style={styles.muted}>{need.lines.length ? `${need.lines.length} item(s) still to be requested.` : 'Everything approved has been requested.'}{need.boqApproved ? '' : ' The BOQ must be approved first.'}</Text>
            {canGenerate && need.boqApproved && need.lines.length ? <Button title="Generate material request" onPress={generate} loading={busy} testID="boq-generate-mr" /> : null}
          </View>
        ) : <Text style={styles.muted}>Supply &amp; Installation: the site engineer raises the request from a site verification.</Text>
      ) : null}
      {track ? <DataTable columns={COLS} rows={track.lines} keyOf={(l) => l.workOrderItemId} testID="boq-tracking" empty="No items." onRowPress={async (l) => { try { setTrace(await projectFinanceApi.trace(projectId, l.workOrderItemId)); } catch (e) { setProblem(e instanceof ApiError ? e.message : 'Could not load the trace'); } }} /> : null}
      {track ? <Text style={styles.muted}>Tap an item to trace it from the BOQ to the store.</Text> : null}
      {trace ? (
        <View style={styles.wrap} testID="boq-trace">
          <View style={styles.row}><Text style={styles.title}>S.No {trace.item.serialNo} · {trace.item.description}</Text><Button title="Close" variant="ghost" onPress={() => setTrace(null)} /></View>
          <Text style={styles.muted}>{trace.item.boqNumber} · BOQ {n(trace.item.originalQty)} + variations {n(trace.item.approvedVariationQty)} = {n(trace.item.totalApprovedQty)} {trace.item.unit}</Text>
          {trace.requisitions.map((r) => <Text key={r.id} style={styles.muted}>Request {r.number} ({r.status.replace('_', ' ')}{r.source !== 'manual' ? `, ${r.source.replace('_', ' ')}` : ''}): {n(r.qtyApproved)} {trace.item.unit}</Text>)}
          {trace.orders.map((o) => <Text key={o.id} style={styles.muted}>Order {o.number} - {o.supplier} ({o.status.replace('_', ' ')}): {n(o.qty - o.cancelledQty)} {trace.item.unit}</Text>)}
          {trace.receipts.map((r) => <Text key={r.id} style={styles.muted}>Received {r.number}{r.challanNo ? ` (challan ${r.challanNo})` : ''}: {n(r.qtyReceived)}{r.qtyDamaged ? `, damaged ${n(r.qtyDamaged)}` : ''}{r.receivedBy ? ` by ${r.receivedBy}` : ''}</Text>)}
          {trace.issues.map((i) => <Text key={i.id} style={styles.muted}>Issued {i.date}: {n(i.qty)}{i.issuedToName ? ` to ${i.issuedToName}` : ''}{i.acknowledgedBy ? `, acknowledged by ${i.acknowledgedBy}` : ''}{i.returnable ? ' (returnable)' : ''}</Text>)}
          {trace.returns.map((r) => <Text key={r.id} style={styles.muted}>Return {r.number} ({r.direction}, {r.status}): {n(r.qty)}</Text>)}
          <Text style={styles.muted} testID="boq-trace-totals">Requested {n(trace.totals.requested)} · ordered {n(trace.totals.ordered)} · received {n(trace.totals.received)} · issued {n(trace.totals.issued)} · returned {n(trace.totals.returned)} · at site {n(trace.totals.atSite)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  ok: { color: colors.success, fontWeight: '600' },
});
