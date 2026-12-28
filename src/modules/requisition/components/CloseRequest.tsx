import { useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel, Split, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { requisitionApi } from '../api/requisitionApi';
import type { Requisition, RequisitionLine } from '../types';

export type Page = (p: { title: string; help: string; right?: ReactNode; footer?: ReactNode; onBack?: () => void; children: ReactNode }) => ReactElement;
type Props = { req: Requisition; page: Page; onClosed: (r: Requisition) => void; onKeep: () => void };

const left = (l: RequisitionLine) => (l.status === 'rejected' ? 0 : l.pending ?? 0);
const COLS: Column<RequisitionLine>[] = [
  { key: 'item', label: 'Item', width: 240, render: (l) => l.description },
  { key: 'ordered', label: 'Approved', width: 110, align: 'right', render: (l) => `${formatNumber(l.qtyApproved ?? l.qtyRequested)} ${l.unit}` },
  { key: 'received', label: 'Received', width: 100, align: 'right', render: (l) => formatNumber(l.received ?? 0) },
  { key: 'left', label: 'Will Not Come', width: 120, align: 'right', render: (l) => <Text style={left(l) ? styles.bad : [styles.text, { textAlign: 'right' }]} testID={`close-left-${l.serialNo}`}>{left(l) ? formatNumber(left(l)) : 'None'}</Text> },
  { key: 'status', label: 'Status', width: 140, render: (l) => (left(l) ? <StatusChip label="Closed Short" tone="warning" /> : <StatusChip label="All Received" tone="success" />) },
];

// Close MR (brief 5.2): done once everything arrived; closing short needs a reason and gives the rest back to the BOQ.
export function CloseRequest({ req, page, onClosed, onKeep }: Props) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const wide = useWide(600);
  const grow = wide ? undefined : styles.flex;
  const lines = req.lines.filter((l) => l.status !== 'rejected');
  const short = lines.filter((l) => left(l) > 0);

  const close = async () => {
    if (short.length && reason.trim().length < 5) return setError('Write why the request is closed before everything came');
    setBusy(true);
    setError('');
    try {
      onClosed(await requisitionApi.close(req.id, reason.trim() || undefined));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const buttons = (
    <>
      <Button title="Keep It Open" variant="outline" onPress={onKeep} disabled={busy} style={grow} testID="req-close-keep" />
      <Button title="Close MR" onPress={close} loading={busy} style={grow} testID="req-close-confirm" />
    </>
  );
  return page({
    title: `Close ${req.number}`, help: short.length ? 'Close this request if the remaining material will not come.' : 'Everything has come. Close this request to finish it.',
    right: wide ? buttons : undefined, footer: wide ? undefined : buttons, onBack: onKeep,
    children: (
      <Split
        main={<DataTable columns={COLS} rows={lines} keyOf={(l) => l.id} rowTestID={(l) => `close-line-${l.serialNo}`} phoneRow={(l) => ({ title: l.description, sub: `${formatNumber(l.received ?? 0)} of ${formatNumber(l.qtyApproved ?? l.qtyRequested)} ${l.unit} received`, right: <Text style={left(l) ? styles.bad : styles.good}>{left(l) ? `${formatNumber(left(l))} will not come` : 'All Received'}</Text> })} />}
        side={
          <Panel title={short.length ? 'Why Close Now' : 'Close The Request'} testID="req-close-box">
            {short.length ? <TextField label="Reason" value={reason} onChangeText={(v) => { setReason(v); setError(''); }} multiline testID="req-close-reason" /> : null}
            {error ? <ErrorBanner message={error} testID="req-close-error" /> : null}
            <View><Text style={styles.text}>{short.length ? `${short.length} item${short.length === 1 ? ' has' : 's have'} not come in full. After closing, no more lots can be added. What is left goes back to Left To Ask in the BOQ.` : 'All approved material has come. After closing, no more lots can be added.'}</Text></View>
          </Panel>
        }
      />
    ),
  });
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bad: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'right', color: colors.danger },
  good: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.success },
});
