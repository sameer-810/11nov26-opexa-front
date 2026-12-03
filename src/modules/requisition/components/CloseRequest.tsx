import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { requisitionApi } from '../api/requisitionApi';
import type { Requisition } from '../types';

type Props = { req: Requisition; onClosed: (r: Requisition) => void };

// Close MR (brief 5.2): done once everything arrived; closing short needs a reason and gives the rest back to the BOQ.
export function CloseRequest({ req, onClosed }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const short = req.lines.filter((l) => l.status !== 'rejected' && (l.pending ?? 0) > 0);

  const close = async () => {
    if (short.length && reason.trim().length < 5) return setError('Say why the request is closed before everything arrived');
    setBusy(true);
    setError('');
    try {
      onClosed(await requisitionApi.close(req.id, reason.trim() || undefined));
      setOpen(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <Button title="Close MR" variant="outline" onPress={() => setOpen(true)} testID="req-close" style={styles.self} />;
  return (
    <View style={styles.box} testID="req-close-box">
      {short.length ? (
        <>
          <Text style={styles.text}>Not everything has arrived. Closing now stops further orders and receipts; what did not arrive goes back to the BOQ balance:</Text>
          {short.map((l) => <Text key={l.id} style={styles.muted}>S.No {l.serialNo} {l.description}: {formatNumber(l.pending ?? 0)} {l.unit} not received</Text>)}
          <TextField label="Why close it short?" value={reason} onChangeText={(v) => { setReason(v); setError(''); }} testID="req-close-reason" />
        </>
      ) : <Text style={styles.text}>All approved material has arrived. Close the request?</Text>}
      {error ? <ErrorBanner message={error} testID="req-close-error" /> : null}
      <View style={styles.row}>
        <Button title={short.length ? 'Close short' : 'Close request'} onPress={close} loading={busy} testID="req-close-confirm" />
        <Button title="Keep open" variant="ghost" onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  text: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
