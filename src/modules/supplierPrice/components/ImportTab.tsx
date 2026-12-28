import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { saveBlob } from '../../../shared/download';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { FormGrid, Panel, Tabs } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { ExcelImportPanel, type PreviewColumn } from '../../import/ExcelImportPanel';
import { importApi, type ImportHistory } from '../../import/importApi';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { errorText, Loading, Section, styles, useLoad } from '../../procurement/ui';
import { KIND_OPTIONS, type PriceImportExtra, type PriceImportRow, type Resolutions } from '../supplierPriceApi';
import { useMasters } from './PricesTab';

const COLS: PreviewColumn<PriceImportRow>[] = [
  { key: 'vendor', label: 'Supplier', width: 170, render: (r) => r.vendor ?? '' },
  { key: 'material', label: 'Item', width: 220, render: (r) => r.material },
  { key: 'qty', label: 'Qty', width: 80, render: (r) => (r.quantity == null ? '' : formatNumber(r.quantity)) },
  { key: 'unit', label: 'Unit', width: 60, render: (r) => r.unit },
  { key: 'price', label: 'Price', width: 100, render: (r) => (r.unitPrice == null ? '' : formatMoney(r.unitPrice)) },
  { key: 'tax', label: 'GST %', width: 60, render: (r) => (r.taxPercent == null ? '' : String(r.taxPercent)) },
  { key: 'ref', label: 'Order Or Bill', width: 110, render: (r) => r.reference },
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
      <Panel note="An Excel file with these columns: Supplier, Material, Unit, Qty, Rate, GST %, Bill number, Date. If a heading has another name, you are asked once what it means.">
        <FormGrid>
          <SelectField label="Supplier, If Not In The File" placeholder="From the file" options={[{ value: '', label: 'From the file' }, ...vendorOptions]} value={vendorId} onChange={setVendorId} testID="imp-vendor" />
          <DateBox label="Date, If Not In The File" value={priceDate} onChange={setPriceDate} placeholder="From the file" testID="imp-date" />
        </FormGrid>
        <Tabs label="These prices are" options={KIND_OPTIONS} value={kind} onChange={setKind} testID="imp-kind" />
      </Panel>
      <ExcelImportPanel<PriceImportRow, PriceImportExtra>
        docType="supplier_price" columns={COLS}
        fields={{ vendorId, priceDate: isDate(priceDate) ? priceDate : '', kind, resolutions: res }}
        confirmLabel={(p) => `Import ${p.rows.length - p.duplicateCount} prices`}
        onDone={(d) => { setRes(NONE); onDone(`${d.imported} prices added${d.skipped ? `, ${d.skipped} already on record` : ''}${d.import ? ` (${d.import.number})` : ''}.`); }}
        extra={(p, recheck) => (p.unresolved.vendors.length || p.unresolved.materials.length ? (
          <Section title="New Names In The File" testID="imp-unresolved">
            <Text style={styles.muted}>Choose which supplier or item each name means, or add it as new.</Text>
            {p.unresolved.vendors.map((v) => (
              <SelectField key={v.key} label={`Supplier "${v.name}"`} placeholder="Choose" value={valueOf('vendors', v.key)} onChange={choose('vendors', v.key)} testID={`res-vendor-${v.key}`}
                options={[{ value: CREATE, label: `Add "${v.name}" as a new supplier` }, ...v.suggestions.map((s) => ({ value: s.id, label: s.name, hint: 'Similar name' })), ...vendorOptions.filter((o) => !v.suggestions.some((s) => s.id === o.value))]} />
            ))}
            {p.unresolved.materials.map((m) => (
              <SelectField key={m.key} label={`Item "${m.name}"${m.unit ? ` (${m.unit})` : ''}`} placeholder="Choose" value={valueOf('materials', m.key)} onChange={choose('materials', m.key)} testID={`res-material-${m.key}`}
                options={[{ value: CREATE, label: `Add "${m.name}" as a new item` }, ...m.suggestions.map((s) => ({ value: s.id, label: s.name, hint: ['Similar name', s.unit].filter(Boolean).join(', ') })), ...materialOptions.filter((o) => !m.suggestions.some((s) => s.id === o.value))]} />
            ))}
            <Button title="Check The File Again" variant="outline" onPress={recheck} testID="imp-recheck" style={{ alignSelf: 'flex-start' }} />
          </Section>
        ) : null)}
      />
    </View>
  );
}

const HISTORY_COLS: Column<ImportHistory>[] = [
  { key: 'number', label: 'Number', width: 100, render: (r) => r.number, sort: (r) => r.number },
  { key: 'when', label: 'Uploaded', width: 110, render: (r) => formatDate(r.uploadedAt), sort: (r) => r.uploadedAt },
  { key: 'file', label: 'File', width: 220, render: (r) => r.filename, search: (r) => r.filename },
  { key: 'by', label: 'By', width: 130, render: (r) => r.uploadedBy ?? '' },
  { key: 'in', label: 'Added', width: 90, align: 'right', render: (r) => r.importedCount },
  { key: 'skip', label: 'Skipped', width: 80, align: 'right', render: (r) => r.skippedCount },
  { key: 'fail', label: 'Wrong', width: 80, align: 'right', render: (r) => r.failedCount },
  { key: 'status', label: 'Status', width: 220, render: (r) => (r.status === 'completed' ? 'Done' : `Not added: ${r.errors[0] ?? ''}`) },
];

export function ImportHistoryTab() {
  const fetcher = useCallback(() => importApi.history('supplier_price'), []);
  const { data, error, reload } = useLoad(fetcher);
  const [note, setNote] = useState('');
  const download = async (r: ImportHistory) => {
    if (!r.hasFile) return;
    try {
      if (!saveBlob(await importApi.file(r.id), r.filename)) setNote('Open this on a computer to download the file.');
    } catch (e) { setNote(errorText(e, 'Download failed')); }
  };
  return (
    <View style={styles.list} testID="history-tab">
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {note ? <Text style={styles.warn}>{note}</Text> : null}
      {data ? <DataTable columns={HISTORY_COLS} rows={data} keyOf={(r) => r.id} testID="import-history" empty="No files imported yet." onRowPress={download} phoneRow={(r) => ({ title: r.filename, sub: `${formatDate(r.uploadedAt)}, ${r.importedCount} added, ${r.skippedCount} skipped`, right: r.status === 'completed' ? 'Done' : 'Not added' })} /> : null}
      {data?.length ? <Text style={styles.muted}>Press a row to download the file.</Text> : null}
    </View>
  );
}
