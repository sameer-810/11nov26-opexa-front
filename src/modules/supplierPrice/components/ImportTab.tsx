import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ExcelImportPanel, type PreviewColumn } from '../../import/ExcelImportPanel';
import { importApi, type ImportHistory } from '../../import/importApi';
import { errorText, Loading, Section, styles, useLoad } from '../../procurement/ui';
import { KIND_OPTIONS, type PriceImportExtra, type PriceImportRow, type Resolutions } from '../supplierPriceApi';
import { isDate, useMasters } from './PricesTab';

const COLS: PreviewColumn<PriceImportRow>[] = [
  { key: 'vendor', label: 'Supplier', width: 170, render: (r) => r.vendor ?? '' },
  { key: 'material', label: 'Material', width: 220, render: (r) => r.material },
  { key: 'qty', label: 'Qty', width: 80, render: (r) => (r.quantity == null ? '—' : formatNumber(r.quantity)) },
  { key: 'unit', label: 'Unit', width: 60, render: (r) => r.unit },
  { key: 'price', label: 'Unit price', width: 100, render: (r) => (r.unitPrice == null ? '—' : formatMoney(r.unitPrice)) },
  { key: 'tax', label: 'Tax %', width: 60, render: (r) => (r.taxPercent == null ? '—' : String(r.taxPercent)) },
  { key: 'ref', label: 'PO / invoice', width: 110, render: (r) => r.reference },
  { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.priceDate) },
  { key: 'state', label: 'Status', width: 130, render: (r) => (r.errors.length ? '' : r.duplicate ? 'Already on record' : 'New') },
];
const CREATE = '__create__';
const NONE: Resolutions = { vendors: {}, materials: {} };

// Excel upload of the purchase register. A name the system does not know is settled by the uploader, never guessed.
export function ImportTab({ onDone }: { onDone: (message: string) => void }) {
  const { vendorOptions, materialOptions } = useMasters();
  const [vendorId, setVendorId] = useState('');
  const [priceDate, setPriceDate] = useState('');
  const [kind, setKind] = useState('purchase');
  const [res, setRes] = useState<Resolutions>(NONE);
  const choose = (group: keyof Resolutions, key: string) => (v: string) => setRes((r) => ({ ...r, [group]: { ...r[group], [key]: v === CREATE ? { create: true } : v ? { id: v } : {} } }));
  const valueOf = (group: keyof Resolutions, key: string) => (res[group][key]?.create ? CREATE : res[group][key]?.id ?? '');

  return (
    <View style={styles.list} testID="import-tab">
      <Text style={styles.muted}>Columns: Supplier, Material, Unit, Qty, Rate, GST %, PO / invoice no., Date. The headings can sit below a letterhead; headings the system does not know are matched by you, once.</Text>
      <View style={styles.grid}>
        <View style={styles.cell}><SelectField label="Supplier, when the file has no supplier column" placeholder="From the file" options={[{ value: '', label: 'From the file' }, ...vendorOptions]} value={vendorId} onChange={setVendorId} testID="imp-vendor" /></View>
        <View style={styles.cell}><TextField label="Date, when a row has none (YYYY-MM-DD)" value={priceDate} onChangeText={setPriceDate} maxLength={10} error={priceDate && !isDate(priceDate) ? 'Use YYYY-MM-DD' : undefined} testID="imp-date" /></View>
      </View>
      <ChoiceChips label="These prices are" options={KIND_OPTIONS} value={kind} onChange={setKind} testID="imp-kind" />
      <ExcelImportPanel<PriceImportRow, PriceImportExtra>
        docType="supplier_price" columns={COLS}
        fields={{ vendorId, priceDate: isDate(priceDate) ? priceDate : '', kind, resolutions: res }}
        confirmLabel={(p) => `Import ${p.rows.length - p.duplicateCount} prices`}
        onDone={(d) => { setRes(NONE); onDone(`${d.imported} price(s) imported${d.skipped ? `, ${d.skipped} already on record` : ''}${d.import ? ` (${d.import.number})` : ''}.`); }}
        extra={(p, recheck) => (p.unresolved.vendors.length || p.unresolved.materials.length ? (
          <Section title="Names not in your lists" testID="imp-unresolved">
            <Text style={styles.muted}>Choose the existing record each name means, or add it as new. Nothing is matched by guessing.</Text>
            {p.unresolved.vendors.map((v) => (
              <SelectField key={v.key} label={`Supplier "${v.name}"`} placeholder="Choose" value={valueOf('vendors', v.key)} onChange={choose('vendors', v.key)} testID={`res-vendor-${v.key}`}
                options={[{ value: CREATE, label: `Add "${v.name}" as a new supplier` }, ...v.suggestions.map((s) => ({ value: s.id, label: s.name, hint: 'Similar name' })), ...vendorOptions.filter((o) => !v.suggestions.some((s) => s.id === o.value))]} />
            ))}
            {p.unresolved.materials.map((m) => (
              <SelectField key={m.key} label={`Material "${m.name}"${m.unit ? ` (${m.unit})` : ''}`} placeholder="Choose" value={valueOf('materials', m.key)} onChange={choose('materials', m.key)} testID={`res-material-${m.key}`}
                options={[{ value: CREATE, label: `Add "${m.name}" as a new material` }, ...m.suggestions.map((s) => ({ value: s.id, label: s.name, hint: `Similar name · ${s.unit ?? ''}` })), ...materialOptions.filter((o) => !m.suggestions.some((s) => s.id === o.value))]} />
            ))}
            <Button title="Check the file again" variant="outline" onPress={recheck} testID="imp-recheck" style={{ alignSelf: 'flex-start' }} />
          </Section>
        ) : null)}
      />
    </View>
  );
}

const HISTORY_COLS: Column<ImportHistory>[] = [
  { key: 'number', label: 'Import', width: 100, render: (r) => r.number, sort: (r) => r.number },
  { key: 'when', label: 'Uploaded', width: 110, render: (r) => formatDate(r.uploadedAt), sort: (r) => r.uploadedAt },
  { key: 'file', label: 'File', width: 220, render: (r) => r.filename, search: (r) => r.filename },
  { key: 'by', label: 'By', width: 130, render: (r) => r.uploadedBy ?? '—' },
  { key: 'in', label: 'Imported', width: 90, align: 'right', render: (r) => r.importedCount },
  { key: 'skip', label: 'Skipped', width: 80, align: 'right', render: (r) => r.skippedCount },
  { key: 'fail', label: 'Failed', width: 80, align: 'right', render: (r) => r.failedCount },
  { key: 'status', label: 'Status', width: 220, render: (r) => (r.status === 'completed' ? 'Completed' : `Failed: ${r.errors[0] ?? ''}`) },
];

export function ImportHistoryTab() {
  const fetcher = useCallback(() => importApi.history('supplier_price'), []);
  const { data, error, reload } = useLoad(fetcher);
  const [note, setNote] = useState('');
  const download = async (r: ImportHistory) => {
    if (!r.hasFile) return;
    try {
      if (!saveBlob(await importApi.file(r.id), r.filename)) setNote('Download the file from the web app on a computer.');
    } catch (e) { setNote(errorText(e, 'Download failed')); }
  };
  return (
    <View style={styles.list} testID="history-tab">
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {note ? <Text style={styles.warn}>{note}</Text> : null}
      {data ? <DataTable columns={HISTORY_COLS} rows={data} keyOf={(r) => r.id} testID="import-history" empty="No files imported yet." onRowPress={download} /> : null}
      {data?.length ? <Text style={styles.muted}>Tap a row to download the file that was uploaded.</Text> : null}
    </View>
  );
}
