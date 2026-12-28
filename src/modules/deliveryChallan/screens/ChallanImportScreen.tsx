import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber, parseNumber } from '../../../shared/format';
import { FromTo, Panel, Split } from '../../../shared/ui/page';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { b, DateBox } from '../../inventory/blocks';
import { useData } from '../../inventory/ui';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import { ExcelImportPanel, type PreviewColumn } from '../../import/ExcelImportPanel';
import type { ImportRowBase } from '../../import/importApi';
import { Section, styles } from '../../procurement/ui';
import { CHALLAN_TYPES } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ChallanImport'>;
export type ChallanImportRow = ImportRowBase & {
  serial: string; description: string; unit: string; quantity: number | null; target: { type: 'line' | 'skip'; id?: string; label?: string; unit?: string; pending?: number } | null;
  matchedBy: 'description' | 'manual' | null; qty: number | null; rejectedQty: number; rejectReason: string; suggestions: { id: string; label: string; unit: string }[]; warnings: string[]; unitMismatch?: boolean;
};
export type ChallanImportExtra = {
  requisition: { id: string; number: string }; sheetInfo: { challanNo: string; date: string }; lineCount: number; options: { id: string; label: string; unit: string; pending: number }[];
  target?: { type: string; id: string; number: string };
};
type Choice = { lineId?: string; skip?: boolean; unitOk?: boolean; rejectedQty?: number; rejectReason?: string };

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const COLS: PreviewColumn<ChallanImportRow>[] = [
  { key: 'description', label: 'On The Challan', width: 210, render: (r) => r.description },
  { key: 'qty', label: 'Qty', width: 90, render: (r) => (r.quantity == null ? '—' : `${formatNumber(r.quantity)} ${r.unit}`) },
  { key: 'target', label: 'Asked As', width: 210, render: (r) => (!r.target ? '' : r.target.type === 'skip' ? 'Skipped' : r.target.label ?? '') },
  { key: 'recv', label: 'Received', width: 100, render: (r) => (r.qty == null || r.target?.type !== 'line' ? '' : `${formatNumber(r.qty)} ${r.target.unit ?? ''}`) },
  { key: 'rej', label: 'Not Taken', width: 90, render: (r) => (r.rejectedQty ? formatNumber(r.rejectedQty) : '') },
  { key: 'pending', label: 'Still To Come', width: 110, render: (r) => (r.target?.type === 'line' ? formatNumber(r.target.pending ?? 0) : '') },
  { key: 'note', label: 'Note', width: 240, render: (r) => r.warnings.join('; ') },
];

// A supplier's challan sheet, recorded on one approved request. It waits for confirmation: the upload moves no stock.
export function ChallanImportScreen({ navigation, route }: Props) {
  const { requisitionId } = route.params;
  const { data: request } = useData(useCallback(() => requisitionApi.get(requisitionId), [requisitionId]));
  const [lines, setLines] = useState<Record<string, Choice>>({});
  const [rejected, setRejected] = useState<Record<string, { qty: string; reason: string }>>({});
  const [supplierName, setSupplierName] = useState('');
  const [vendorChallanNo, setVendorChallanNo] = useState('');
  const [date, setDate] = useState('');
  const [challanType, setChallanType] = useState('normal');
  const [returnBy, setReturnBy] = useState('');
  const set = (row: number, c: Choice) => setLines((s) => ({ ...s, [row]: c }));
  const setRej = (row: number, k: 'qty' | 'reason', v: string) => setRejected((s) => ({ ...s, [row]: { ...(s[row] ?? { qty: '', reason: '' }), [k]: v } }));
  // The uploader's choices and the rejected quantities, per sheet row.
  const resolutions = { lines: Object.fromEntries([...new Set([...Object.keys(lines), ...Object.keys(rejected)])].map((row) => {
    const q = parseNumber(rejected[row]?.qty ?? '') ?? 0;
    return [row, { ...lines[row], ...(q > 0 ? { rejectedQty: q, rejectReason: rejected[row].reason.trim() } : {}) }];
  })) };

  const side = (
    <Panel title={supplierName.trim() || 'The Supplier'}>
      <TextField label="Supplier Name" value={supplierName} onChangeText={setSupplierName} maxLength={120} testID="dci-supplier" />
      <TextField label="Challan Number" value={vendorChallanNo} onChangeText={setVendorChallanNo} placeholder="Taken from the file when empty" maxLength={60} testID="dci-challan-no" />
      <DateBox label="Date" value={date} onChange={setDate} testID="dci-date" />
      <ChoiceChips label="Kind Of Challan" options={CHALLAN_TYPES} value={challanType} onChange={setChallanType} testID="dci-type" />
      {challanType === 'returnable' ? <DateBox label="Must Go Back By" value={returnBy} onChange={setReturnBy} testID="dci-return-by" /> : null}
      <Text style={b.small}>Stock goes up only after someone at site counts it.</Text>
    </Panel>
  );

  return (
    <AppScreen title="Upload Supplier Challan" onBack={() => navigation.navigate('RequisitionDetail', { id: requisitionId })} testID="challan-import-screen">
      <FromTo from={supplierName.trim() || 'Supplier'} to={request ? `${request.projectName ?? 'Project'} Project Store` : 'Project Store'} text="This is the supplier’s challan. Check that each name matches our item, then save." />
      <Split side={side} main={<Panel title={request?.number ? `Items For ${request.number}` : 'Items'}>
      <ExcelImportPanel<ChallanImportRow, ChallanImportExtra>
        docType="delivery_challan" columns={COLS}
        fields={{ requisitionId, supplierName: supplierName.trim(), vendorChallanNo: vendorChallanNo.trim(), date: isDate(date) ? date : '', challanType, returnBy: challanType === 'returnable' && isDate(returnBy) ? returnBy : '', resolutions }}
        confirmLabel={(p) => `Save Challan, ${p.lineCount} ${p.lineCount === 1 ? 'Item' : 'Items'}`}
        onDone={(d) => { if (d.target) navigation.replace('ChallanDetail', { id: d.target.id, justCreated: true }); }}
        extra={(p, recheck) => {
          const open = p.rows.filter((r) => r.target?.type !== 'skip' && (!r.target || r.matchedBy === 'manual' || r.unitMismatch));
          const matched = p.rows.filter((r) => r.target?.type === 'line');
          return (
            <>
              <Text style={styles.muted} testID="dci-info">For {p.requisition.number}.{p.sheetInfo.challanNo ? ` Sheet challan no. ${p.sheetInfo.challanNo}.` : ''}{p.sheetInfo.date ? ` Sheet date ${p.sheetInfo.date}.` : ''}</Text>
              {open.length ? (
                <Section title="Choose Our Item" testID="dci-choices">
                  {open.map((r) => (
                    <View key={r.row} style={styles.list}>
                      <SelectField label={`Row ${r.row}: ${r.description} (${r.quantity ?? '?'} ${r.unit})`} placeholder="Choose an item" value={lines[r.row]?.skip ? 'skip' : lines[r.row]?.lineId ?? ''} testID={`dci-row-${r.row}`}
                        onChange={(v) => set(r.row, { ...(v === 'skip' ? { skip: true } : v ? { lineId: v } : {}), unitOk: lines[r.row]?.unitOk })}
                        options={[...p.options.map((o) => ({ value: o.id, label: o.label, hint: `Pending ${formatNumber(o.pending)} ${o.unit}` })), { value: 'skip', label: 'Skip this row (not material of this request)' }]} />
                      {r.unitMismatch && r.target?.unit ? (
                        <Button title={lines[r.row]?.unitOk ? `Quantity confirmed as ${r.target.unit}` : `Confirm: ${r.quantity} is in ${r.target.unit} (sheet says ${r.unit})`} variant={lines[r.row]?.unitOk ? 'ghost' : 'outline'}
                          onPress={() => set(r.row, { ...lines[r.row], unitOk: !lines[r.row]?.unitOk })} testID={`dci-unit-${r.row}`} style={{ alignSelf: 'flex-start' }} />
                      ) : null}
                    </View>
                  ))}
                </Section>
              ) : null}
              {matched.length ? (
                <Section title="Not Taken At The Gate (Optional)" testID="dci-rejected">
                  <Text style={styles.muted}>Quantity you refused (damaged, wrong item). It is taken off the delivered quantity and stays pending on the request.</Text>
                  {matched.map((r) => (
                    <View key={r.row} style={styles.grid}>
                      <View style={styles.cell}><TextField label={`Not Taken, ${r.description} (${r.target?.unit ?? ''})`} value={rejected[r.row]?.qty ?? ''} onChangeText={(v) => setRej(r.row, 'qty', v)} keyboardType="decimal-pad" testID={`dci-rej-qty-${r.row}`} /></View>
                      <View style={styles.cell}><TextField label="Reason" value={rejected[r.row]?.reason ?? ''} onChangeText={(v) => setRej(r.row, 'reason', v)} maxLength={300} testID={`dci-rej-reason-${r.row}`} /></View>
                    </View>
                  ))}
                </Section>
              ) : null}
              {open.length || matched.length ? <Button title="Check The File Again" variant="outline" onPress={recheck} testID="dci-recheck" style={{ alignSelf: 'flex-start' }} /> : null}
            </>
          );
        }}
      />
      </Panel>} />
    </AppScreen>
  );
}
