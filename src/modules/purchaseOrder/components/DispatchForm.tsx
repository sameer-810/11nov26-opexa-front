import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { FormGrid, List } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { NumberBox } from '../../procurement/components/NumberBox';
import { styles } from '../../procurement/ui';
import { purchaseOrderApi } from '../api/purchaseOrderApi';
import type { PurchaseOrder } from '../types';

// What the supplier has sent, as written on the supplier's challan. The site counts it when it arrives.
export function DispatchForm({ po, onSaved, onClose }: { po: PurchaseOrder; onSaved: (po: PurchaseOrder, lotNo: number) => void; onClose: () => void }) {
  const nav = useEnterNav();
  const pending = po.lines.filter((l) => l.pending > 0);
  const [challan, setChallan] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [vehicle, setVehicle] = useState('');
  const [qtys, setQtys] = useState<Record<string, string>>(Object.fromEntries(pending.map((l) => [l.id, String(l.pending)])));
  const [error, setError] = useState('');
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError('');
    setLineErrors({});
    if (!challan.trim()) return setError('Enter the number on the supplier challan');
    if (!isDate(date)) return setError('Choose the date it was sent');
    const lines = pending.map((l) => ({ poLineId: l.id, qty: parseNumber(qtys[l.id] ?? '') ?? 0 })).filter((x) => x.qty > 0);
    if (!lines.length) return setError('Enter the quantity sent for at least one item');
    setBusy(true);
    try {
      const res = await purchaseOrderApi.dispatch(po.id, { challanNo: challan.trim(), dispatchDate: date, vehicleNo: vehicle.trim() || undefined, lines });
      onSaved(res.purchaseOrder, res.lotNo);
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  return (
    <Dialog title="Supplier Has Sent Material" help="Write what is on the supplier's challan. The site will count what really comes." width={640} onClose={onClose} testID="dispatch-form"
      footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Save" onPress={save} loading={busy} testID="d-save" /></>}>
      {error ? <ErrorBanner message={error} testID="dispatch-error" /> : null}
      <FormGrid columns={3}>
        <TextField label="Challan Number" value={challan} onChangeText={setChallan} testID="d-challan" />
        <DateBox label="Date" value={date} onChange={setDate} testID="d-date" />
        <TextField label="Vehicle (Optional)" value={vehicle} onChangeText={setVehicle} autoCapitalize="characters" />
      </FormGrid>
      <List items={pending.map((l, i) => ({
        key: l.id, title: l.description, sub: `${formatNumber(l.pending)} ${l.unit} still to send`,
        right: <View style={st.box}><NumberBox {...nav.cell(i, 0)} value={qtys[l.id] ?? ''} onChangeText={(v) => setQtys((q) => ({ ...q, [l.id]: v }))} accessibilityLabel={`Quantity sent of ${l.description}, in ${l.unit}`} testID={`d-qty-${l.serialNo}`} /></View>,
        extra: lineErrors[l.id] ? <Text style={styles.danger}>{lineErrors[l.id]}</Text> : undefined,
      }))} />
    </Dialog>
  );
}

const st = StyleSheet.create({ box: { width: 100 } });
