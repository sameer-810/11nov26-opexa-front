import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { Lines, Panel } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { projectApi } from '../../project/api/projectApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import { materialApi } from '../api/materialApi';
import { errorText } from '../errorText';
import { useSubmitKey } from '../submitKey';
import type { Usage, WarehouseChoice } from '../types';

export const usageStatus = (u: Usage) => (u.cancelledAt ? 'Cancelled' : u.acceptance === 'pending' ? 'Waiting For Acceptance' : u.counted === false ? 'Not Counted' : u.acceptance === 'accepted' ? 'Accepted' : '');

type Props = { projectId: string; usageId: string; onClose: () => void; onChanged: () => void; onReturned: (returnId: string) => void; page?: boolean };

// One issue or Work Done entry: the receiver accepts it, a recorder cancels it, or part of it goes back to the
// Main Store on a Return Challan. The server checks every step again.
export function IssueActions({ projectId, usageId, onClose, onChanged, onReturned, page = false }: Props) {
  const { user } = useAuth();
  const [u, setU] = useState<Usage | null>(null);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [open, setOpen] = useState(true); // the project is not closed
  const [mode, setMode] = useState<'' | 'cancel' | 'return'>('');
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [vehicle, setVehicle] = useState('');
  const [challan, setChallan] = useState('');
  const [stores, setStores] = useState<WarehouseChoice[]>([]);
  const [store, setStore] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useSubmitKey();

  const load = useCallback(() => materialApi.usage(projectId).then((rows) => {
    const found = rows.find((x) => x.id === usageId);
    if (found) setU(found); else setError('This entry was not found');
  }).catch((e) => setError(errorText(e))), [projectId, usageId]);
  useEffect(() => {
    void load();
    projectApi.get(projectId).then((p) => { setMemberIds(p.memberIds ?? []); setOpen(p.status !== 'closed'); }).catch(() => undefined);
  }, [load, projectId]);
  useEffect(() => { if (mode === 'return') materialApi.warehouses().then(setStores).catch(() => undefined); }, [mode]);

  const run = async (body: unknown, send: (k: string) => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await send(key.keyFor(body));
      key.done();
      setMode('');
      await load();
      onChanged();
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };

  const mayRecord = open && canRecordAtSite(user, memberIds);
  const mayReturn = open && (can(user, PERMS.PROJECT_MANAGE) || (user?.role === 'engineer' && mayRecord));
  const live = u && !u.cancelledAt;
  const pending = live && u.acceptance === 'pending';
  const mine = pending && u.recipientUserId === user?.id;
  const byName = pending && !u.recipientUserId && mayRecord;
  const left = live ? u.lines.filter((l) => (l.netQty ?? l.qty) > 0) : [];

  const accept = () => {
    if (!mine && name.trim().length < 2) return setError("Write the receiver's name");
    const body = mine ? {} : { receiverName: name.trim() };
    return void run(['accept', body], (k) => materialApi.accept(projectId, usageId, body, k));
  };
  const cancel = () => {
    if (reason.trim().length < 3) return setError('Write why it is cancelled');
    return void run(['cancel', reason.trim()], (k) => materialApi.cancelUsage(projectId, usageId, reason.trim(), k));
  };
  const giveBack = () => {
    const chosen = left.filter((l) => (qty[l.id] ?? '').trim() !== '').map((l) => ({ l, n: parseNumber(qty[l.id]) ?? -1 }));
    const bad = chosen.find(({ l, n }) => !(n > 0) || n > (l.netQty ?? l.qty) + 1e-9);
    if (bad) return setError(`${bad.l.description}: write 1 to ${formatNumber(bad.l.netQty ?? bad.l.qty)} ${bad.l.unit}`);
    if (!chosen.length) return setError('Write how much goes back');
    if (reason.trim().length < 3) return setError('Write why it is returned');
    const body = {
      reason: reason.trim(), ...(store ? { warehouseId: store } : {}), ...(vehicle.trim() ? { vehicleNo: vehicle.trim() } : {}), ...(challan.trim() ? { challanNo: challan.trim() } : {}),
      lines: chosen.map(({ l, n }) => ({ lineId: l.id, qty: n })),
    };
    return void run(['return', body], async (k) => onReturned((await materialApi.issueReturn(projectId, usageId, body, k)).id));
  };

  const content = (
    <>
      {error ? <ErrorBanner message={error} testID="issue-error" /> : null}
      {!u && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {u ? (
        <>
          <Lines testID="issue-facts" items={[
            { label: 'Date', value: formatDate(u.date) },
            { label: 'Given To', value: u.issuedToName || 'No receiver written' },
            ...(u.contractorName ? [{ label: 'Contractor', value: u.contractorName }] : []),
            ...(u.area ? [{ label: 'Area', value: u.area }] : []),
            ...(u.note ? [{ label: 'Note', value: u.note }] : []),
            ...(u.createdBy?.name ? [{ label: 'Written By', value: u.createdBy.name }] : []),
          ]} />
          {usageStatus(u) ? <Text style={styles.bold} testID="issue-status">{usageStatus(u)}{u.cancelReason ? `: ${u.cancelReason}` : ''}{u.acknowledgedBy && u.acceptance === 'accepted' ? `, received by ${u.acknowledgedBy}` : ''}</Text> : null}
          {u.lines.map((l) => <Text key={l.id} style={styles.text}>{l.serialNo} {l.description}: {formatNumber(l.qty)} {l.unit}{l.qtyReturned ? `, ${formatNumber(l.qtyReturned)} returned` : ''}</Text>)}

          {byName ? <TextField label="Receiver’s Name" value={name} onChangeText={setName} maxLength={120} testID="issue-receiver" /> : null}
          {mine || byName ? <Button title={mine ? 'I Received It' : 'Mark As Received'} icon="check" onPress={accept} loading={busy} testID="issue-accept" /> : null}
          {pending && !mine && !byName ? <Text style={styles.muted}>Waiting for {u.issuedToName || 'the receiver'} to accept it.</Text> : null}

          {mode === 'return' ? (
            <View style={styles.gap}>
              {left.map((l) => <TextField key={l.id} label={`${l.serialNo} ${l.description}, up to ${formatNumber(l.netQty ?? l.qty)} ${l.unit}`} value={qty[l.id] ?? ''} onChangeText={(v) => setQty((q) => ({ ...q, [l.id]: v }))} keyboardType="decimal-pad" testID={`issue-return-qty-${l.serialNo}`} />)}
              <TextField label="Why Is It Returned" value={reason} onChangeText={setReason} maxLength={300} testID="issue-reason" />
              {stores.length > 1 ? <SelectField label="Main Store" value={store || stores.find((w) => w.isCentral)?.id || ''} onChange={setStore} options={stores.map((w) => ({ value: w.id, label: w.name }))} testID="issue-store" /> : null}
              <TextField label="Vehicle Number" value={vehicle} onChangeText={setVehicle} placeholder="Optional" maxLength={20} testID="issue-vehicle" />
              <TextField label="Challan Number" value={challan} onChangeText={setChallan} placeholder="Optional" maxLength={60} testID="issue-challan" />
              <Text style={styles.muted}>Nothing changes until the Store Keeper confirms what arrived.</Text>
              <Button title="Make Return Challan" onPress={giveBack} loading={busy} testID="issue-return-save" />
            </View>
          ) : null}
          {mode === 'cancel' ? (
            <View style={styles.gap}>
              <TextField label="Why Cancel" value={reason} onChangeText={setReason} maxLength={300} testID="issue-reason" />
              <Button title="Cancel This Entry" variant="outline" onPress={cancel} loading={busy} testID="issue-cancel-save" />
            </View>
          ) : null}
          {live && mode === '' ? (
            <View style={styles.row}>
              {mayReturn && left.length ? <Button title="Return To Main Store" variant="outline" onPress={() => { setReason(''); setError(''); setMode('return'); }} testID="issue-return" /> : null}
              {mayRecord ? <Button title="Wrong Entry, Cancel It" variant="ghost" onPress={() => { setReason(''); setError(''); setMode('cancel'); }} testID="issue-cancel" /> : null}
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );
  if (page) return <AppScreen title="Material Given" onBack={onClose} testID="issue-window"><Panel>{content}</Panel></AppScreen>;
  return <Dialog title="Material Given" onClose={onClose} width={620} testID="issue-window" footer={<Button title="Close" variant="outline" onPress={onClose} testID="issue-close" />}>{content}</Dialog>;
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bold: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
