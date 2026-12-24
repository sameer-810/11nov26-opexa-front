import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { ApiError } from '../../shared/api/apiClient';
import { colors, radius, spacing } from '../../shared/designSystem';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { SelectField } from '../../shared/ui/SelectField';
import { importApi, toForm, XLSX_TYPE, type ImportDocType, type ImportMapping, type ImportPreview, type ImportRowBase, type Picked } from './importApi';

export type PreviewColumn<R> = { key: string; label: string; width: number; render: (row: R) => ReactNode };
type Props<R extends ImportRowBase, X> = {
  docType: ImportDocType;
  // Values sent with the file (project, supplier, the uploader's choices for names the system does not know...).
  fields?: Record<string, unknown>;
  columns: PreviewColumn<R>[];
  // Shown above the rows, e.g. the names that need a choice. `recheck` checks the file again with the current fields.
  extra?: (preview: ImportPreview<R, X>, recheck: () => void) => ReactNode;
  confirmLabel?: (preview: ImportPreview<R, X>) => string;
  onDone: (result: ImportPreview<R, X>) => void;
  disabled?: string; // a reason the file cannot be chosen yet
  // Always show the column mapping for the uploader to review and change before importing (not only when a column is missing).
  review?: boolean;
  // Lay the mapping fields out side by side (four in a row on a desktop, two on a tablet, one on a narrow phone), required fields first.
  mapGrid?: boolean;
};
// The width of the mapping box decides the columns, so a sidebar or a narrow card is taken into account.
const gridCols = (width: number) => (width >= 840 ? 4 : width >= 420 ? 2 : 1);
const TYPES = [XLSX_TYPE, 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', '.csv'];
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => `${d.field} ${d.message}`).join('; ')}` : e.message) : fallback);

// One upload flow for every Excel document: choose, check, map columns the system could not find, confirm.
export function ExcelImportPanel<R extends ImportRowBase, X = unknown>({ docType, fields = {}, columns, extra, confirmLabel, onDone, disabled, review, mapGrid = false }: Props<R, X>) {
  const [file, setFile] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportPreview<R, X> | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [sheet, setSheet] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'import'>('');
  // The mapping was changed after the last check: the rows shown are no longer what would be imported.
  const [dirty, setDirty] = useState(false);
  const [gridWidth, setGridWidth] = useState(0);

  const check = async (f: Picked, map: ImportMapping | null, sheetName = sheet) => {
    setError('');
    setBusy('check');
    try {
      setPreview(await importApi.run<R, X>(docType, toForm(f, { ...fields, mapping: map, sheet: sheetName }), true));
      setDirty(false);
    } catch (e) {
      setPreview(null);
      setError(message(e, 'Could not read the file'));
    } finally {
      setBusy('');
    }
  };
  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    setFile(res.assets[0]);
    setMapping(null);
    setSheet('');
    await check(res.assets[0], null, '');
  };
  const confirm = async () => {
    if (!file || !preview) return;
    setError('');
    setBusy('import');
    try {
      const done = await importApi.run<R, X>(docType, toForm(file, { ...fields, mapping, sheet, allowDuplicate: preview.duplicateOf ? 'true' : undefined }), false);
      setFile(null);
      setPreview(null);
      onDone(done);
    } catch (e) {
      setError(message(e, 'Import failed'));
    } finally {
      setBusy('');
    }
  };
  // The column chosen for one field; choosing a column for a field takes it away from any other field.
  const mapField = (field: string, col: string) => {
    if (!preview) return;
    const was = chosen(field);
    const cols = Object.fromEntries(Object.entries(mapping?.columns ?? {}).filter(([c, f]) => f !== field && c !== col));
    if (col) cols[col] = field;
    if (was && !col) cols[was] = ''; // "Don't import": the column it had is no longer read
    setMapping({ headerRow: preview.headerRow, columns: cols });
    setDirty(true);
  };
  // The uploader's own choice, else the column the system found (unless the uploader took that column away).
  const chosen = (field: string) => {
    const own = Object.entries(mapping?.columns ?? {});
    const mine = own.find(([, f]) => f === field)?.[0];
    if (mine !== undefined) return mine;
    const found = preview?.columns.find((c) => c.field === field)?.col;
    return found !== undefined && !own.some(([c]) => c === String(found)) ? String(found) : '';
  };
  const samplesOf = (field: string) => preview?.columns.find((c) => String(c.col) === chosen(field))?.samples ?? [];
  const mapFields = (preview?.fields ?? []).filter((f) => review || f.required || preview?.missingFields.includes(f.key) || chosen(f.key));
  const cols = gridCols(gridWidth);
  // A share of the row, so the fields follow the box as it is resized. Until the box has been measured they stand one under another.
  const cell = mapGrid ? [styles.gridCell, { width: `${100 / cols}%` as const }] : null;

  return (
    <View style={styles.gap} testID={`import-${docType}`}>
      <View style={styles.row}>
        <Button title={file ? 'Choose a different file' : 'Choose Excel file'} variant="outline" onPress={pick} loading={busy === 'check'} disabled={Boolean(disabled)} testID="import-choose" />
        {file ? <Text style={styles.muted} testID="import-file">File: {file.name}{preview ? ` · sheet "${preview.sheet}" · headings on row ${preview.headerRow}` : ''}</Text> : null}
      </View>
      {disabled ? <Text style={styles.muted}>{disabled}</Text> : null}
      {error ? <ErrorBanner message={error} testID="import-error" /> : null}
      {file && preview && preview.sheets.length > 1 ? (
        <ChoiceChips label="Sheet" options={preview.sheets.map((s) => ({ value: s, label: s }))} value={preview.sheet} testID="import-sheet"
          onChange={(s) => { setSheet(s); setMapping(null); void check(file, null, s); }} />
      ) : null}

      {preview && (preview.needsMapping || review) ? (
        <View style={styles.box} testID="import-mapping">
          {preview.needsMapping ? <Text style={styles.bad}>{preview.message}</Text> : <Text style={styles.muted}>Check which column of the file fills each field. Fields marked * are required; the others are optional.</Text>}
          <View style={mapGrid ? styles.mapGrid : styles.mapList} onLayout={mapGrid ? (e) => setGridWidth(e.nativeEvent.layout.width) : undefined} testID="import-map-fields">
          {(mapGrid ? [...mapFields.filter((f) => f.required), ...mapFields.filter((f) => !f.required)] : mapFields).map((f) => (
            <View key={f.key} style={[styles.mapRow, cell]} testID={`map-cell-${f.key}`}>
              <SelectField compact={mapGrid} label={`${f.label}${f.required ? ' *' : ' (optional)'}`} placeholder="Choose the column" value={chosen(f.key)} onChange={(v) => mapField(f.key, v)} testID={`map-${f.key}`}
                options={[...(f.required ? [] : [{ value: '', label: "Don't import" }]), ...preview.columns.map((c) => ({ value: String(c.col), label: c.header, hint: c.samples?.length ? `e.g. ${c.samples.join(', ')}` : undefined }))]} />
              {samplesOf(f.key).length ? <Text style={mapGrid ? styles.sample : styles.muted} numberOfLines={mapGrid ? 2 : undefined} testID={`map-sample-${f.key}`}>In the file: {samplesOf(f.key).join(' · ')}</Text> : null}
            </View>
          ))}
          </View>
          <Text style={styles.muted}>Your choice is remembered for the next file with these headings.</Text>
          <Button title="Check the file again" onPress={() => file && check(file, mapping)} loading={busy === 'check'} disabled={!mapping} testID="import-recheck" style={styles.self} />
        </View>
      ) : null}

      {preview && !preview.needsMapping ? (
        <View style={styles.gap}>
          {preview.duplicateOf ? <Text style={styles.warn} testID="import-duplicate">This file was already imported as {preview.duplicateOf.number}{preview.duplicateOf.uploadedBy ? ` by ${preview.duplicateOf.uploadedBy}` : ''}. Rows already on record are skipped.</Text> : null}
          {preview.unknownColumns.length ? <Text style={styles.muted} testID="import-unknown">Columns not used: {preview.unknownColumns.join(', ')}</Text> : null}
          {extra?.(preview, () => { if (file) void check(file, mapping); })}
          <Text style={[styles.summary, preview.errorCount ? styles.bad : styles.good]} testID="import-summary">
            {preview.rows.length === 0 ? 'No rows were found under the headings.' : preview.errorCount ? `${preview.errorCount} of ${preview.rows.length} rows have problems. Nothing is imported until they are fixed.` : `All ${preview.rows.length} rows are fine.`}
          </Text>
          <ScrollView horizontal>
            <View style={styles.table}>
              <View style={[styles.tr, styles.head]}>
                <Text style={[styles.th, { width: 50 }]}>Row</Text>
                {columns.map((c) => <Text key={c.key} style={[styles.th, { width: c.width }]}>{c.label}</Text>)}
                <Text style={[styles.th, { width: 300 }]}>Problem</Text>
              </View>
              {preview.rows.map((r) => (
                <View key={r.row} style={[styles.tr, r.errors.length ? styles.errRow : null]} testID={`import-row-${r.row}`}>
                  <Text style={[styles.td, { width: 50 }]}>{r.row}</Text>
                  {columns.map((c) => <Text key={c.key} style={[styles.td, { width: c.width }]} numberOfLines={2}>{c.render(r)}</Text>)}
                  <Text style={[styles.td, styles.bad, { width: 300 }]}>{r.errors.join('; ')}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          {dirty ? <Text style={styles.warn} testID="import-dirty">The mapping was changed. Check the file again before importing.</Text> : null}
          {preview.errorCount === 0 && preview.rows.length > 0 && !dirty ? <Button title={confirmLabel?.(preview) ?? `Import ${preview.rows.length} rows`} onPress={confirm} loading={busy === 'import'} testID="import-confirm" style={styles.self} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  mapRow: { gap: 2 },
  mapList: { gap: spacing.sm },
  mapGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', rowGap: spacing.sm, marginHorizontal: -spacing.xs },
  gridCell: { paddingHorizontal: spacing.xs },
  sample: { fontSize: 12, color: colors.textMuted },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  muted: { fontSize: 13, color: colors.textMuted },
  summary: { fontSize: 14, fontWeight: '700' },
  good: { color: '#15803D' },
  bad: { color: colors.danger },
  warn: { fontSize: 13, color: '#B45309' },
  self: { alignSelf: 'flex-start' },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { backgroundColor: colors.surfaceAlt },
  th: { padding: spacing.sm, fontSize: 12, fontWeight: '700', color: colors.textMuted },
  td: { padding: spacing.sm, fontSize: 13, color: colors.text },
  errRow: { backgroundColor: '#FEF2F2' },
});
