import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatDate, formatNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { materialApi } from '../api/materialApi';
import { errorText } from '../errorText';
import { RETURN_STATUS_LABEL, type ExecutionSource } from '../types';

const WHY = { cancelled: 'Cancelled', no_boq_line: 'No matching BOQ line', pending_acceptance: 'Waiting for acceptance', no_recipient: 'No receiver written' };
const SETTLED = { found: 'came later', shortage: 'lost on the way', back_to_site: 'still with the holder' };

type Props = { projectId: string; workOrderItemId?: string; title: string; onClose: () => void; onOpen?: (usageId: string) => void; stamp?: number };

// The store issues behind a BOQ line's execution quantity (read only). Without a line: what is not counted yet.
export function ExecutionSources({ projectId, workOrderItemId, title, onClose, onOpen, stamp }: Props) {
  const [data, setData] = useState<{ executionQty: number; sources: ExecutionSource[] } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => materialApi.sources(projectId, workOrderItemId).then(setData).catch((e) => setError(errorText(e))), [projectId, workOrderItemId]);
  useEffect(() => { void load(); }, [load, stamp]);
  const n = formatNumber;
  return (
    <Dialog title={title} onClose={onClose} width={680} testID="sources-window" footer={<Button title="Close" variant="outline" onPress={onClose} testID="sources-close" />}>
      {error ? <ErrorBanner message={error} testID="sources-error" /> : null}
      {!data && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {data && workOrderItemId ? <Text style={styles.bold} testID="sources-total">Execution quantity {n(data.executionQty)} {data.sources[0]?.unit ?? ''}</Text> : null}
      {data && !data.sources.length ? <Text style={styles.muted} testID="sources-empty">{workOrderItemId ? 'No material is given for this line yet.' : 'Every entry is counted.'}</Text> : null}
      {data?.sources.map((s) => (
        <View key={s.lineId} style={styles.card} testID={`source-${s.lineId}`}>
          <Text style={styles.bold}>{formatDate(s.date)}, {s.kind === 'issue' ? 'Material Given' : 'Work Done'}: {s.serialNo} {s.description}</Text>
          <Text style={styles.text}>To {[s.recipient || 'no one written', s.contractor].filter(Boolean).join(', ')}{s.requisitionNumber ? `, request ${s.requisitionNumber}` : ''}{s.issuedBy ? `, by ${s.issuedBy}` : ''}</Text>
          <Text style={styles.text}>Given {n(s.qty)}, returned {n(s.qtyReturned)}, net {n(s.netQty)} {s.unit}{s.returnPendingQty ? `, ${n(s.returnPendingQty)} on the way back` : ''}, can return {n(s.returnableQty)}</Text>
          {s.acceptedAt ? <Text style={styles.muted}>Received by {s.receiverName || s.acceptedBy?.name || s.recipient} on {formatDate(s.acceptedAt)}</Text> : null}
          {s.uncountedReason ? <Text style={styles.bad}>{WHY[s.uncountedReason]}{s.cancelled?.reason ? `: ${s.cancelled.reason}` : ''}</Text> : null}
          {s.returns.map((r) => (
            <Text key={r.returnId} style={styles.muted}>{r.number}, {RETURN_STATUS_LABEL[r.status]}: requested {n(r.requestedQty)}{r.acceptedQty === null ? '' : `, received ${n(r.acceptedQty)}`}{r.resolution ? `, ${SETTLED[r.resolution]}` : ''}</Text>
          ))}
          {onOpen ? <Button title="Open" variant="outline" onPress={() => onOpen(s.usageId)} testID={`source-open-${s.lineId}`} /> : null}
        </View>
      ))}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  text: { fontSize: 14.5, lineHeight: 20, color: colors.text },
  bold: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  bad: { fontSize: 14, lineHeight: 19, color: colors.danger, fontWeight: '600' },
});
