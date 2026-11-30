import { useState } from 'react';
import { Text, View } from 'react-native';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { TextField } from '../../../shared/ui/TextField';
import type { MaterialHistory } from '../types';
import { s } from '../ui';

type Row = MaterialHistory['ledger'][number];
const label = (t: string) => t.replace(/_/g, ' ');

// The dated stock ledger of one product, filtered by movement type, location or reference.
export function HistoryLedger({ rows, unit }: { rows: Row[]; unit: string }) {
  const [type, setType] = useState('');
  const [where, setWhere] = useState('');
  const [q, setQ] = useState('');
  const types = [...new Set(rows.map((r) => r.type))];
  const places = [...new Set(rows.map((r) => r.location.name))];
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (!type || r.type === type) && (!where || r.location.name === where) && (!needle || `${r.txnNo} ${r.refNo} ${r.note}`.toLowerCase().includes(needle)));
  return (
    <View style={s.list} testID="mh-ledger">
      <Text style={s.title}>Stock ledger ({shown.length} of {rows.length})</Text>
      <ChoiceChips label="Movement" options={[{ value: '', label: 'All' }, ...types.map((t) => ({ value: t, label: label(t) }))]} value={type} onChange={setType} testID="mh-ledger-type" />
      {places.length > 1 ? <ChoiceChips label="Location" options={[{ value: '', label: 'All' }, ...places.map((p) => ({ value: p, label: p }))]} value={where} onChange={setWhere} testID="mh-ledger-where" /> : null}
      <TextField label="Reference" value={q} onChangeText={setQ} placeholder="PO, lot, return, transfer number" testID="mh-ledger-search" />
      {shown.map((r) => (
        <View key={r.id} style={s.card} testID={`mh-entry-${r.id}`}>
          <View style={s.row}>
            <Text style={s.title}>{formatDate(r.date)} · {label(r.type)}</Text>
            <Text style={r.qty < 0 ? s.danger : s.number}>{r.qty > 0 ? '+' : ''}{formatNumber(r.qty)} {unit}</Text>
          </View>
          <Text style={s.muted}>{r.location.name}{r.refNo ? ` · ${r.refNo}` : ''}{r.txnNo ? ` · ${r.txnNo}` : ''}{typeof r.value === 'number' ? ` · ${formatMoney(r.value)}` : ''}{r.note ? ` · ${r.note}` : ''}</Text>
        </View>
      ))}
    </View>
  );
}
