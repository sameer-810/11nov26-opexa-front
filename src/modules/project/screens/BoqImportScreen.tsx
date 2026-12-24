import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { saveBlob } from '../../../shared/download';
import { formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import type { ImportResult, ImportRow } from '../types';
import { brandFile } from '../../../shared/brand';
import { toForm, XLSX_TYPE as XLSX } from '../../import/importApi';
import { projectFinanceApi, type BoqHeader } from '../../projectFinance/projectFinanceApi';
import { BoqExcelImport } from '../components/BoqExcelImport';

type Props = NativeStackScreenProps<RootStackParamList, 'BoqImport'>;
type Picked = DocumentPicker.DocumentPickerAsset;

const TYPES = [XLSX, 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', '.csv'];
const FIELD: Record<string, string> = { quantity: 'Qty', rate: 'Rate', supplyRate: 'Supply rate', installationRate: 'Install. rate', description: 'Description', unit: 'Unit', itemCode: 'BOQ No.', remarks: 'Remarks' };
const change = (r: ImportRow) => (r.action === 'new' ? 'New line' : r.action === 'same' ? 'No change' : (r.changes ?? []).map((c) => `${FIELD[c.field] ?? c.field}: ${c.old} → ${c.new}`).join('; '));

// "Import BOQ from Excel": any workbook, mapped column by column into one BOQ. "Update from CSV" (mode upsert) is the
// tender BOQ's own round trip and stays as it was.
export function BoqImportScreen(props: Props) {
  return props.route.params.mode === 'upsert' ? <BoqCsvUpdate {...props} /> : <BoqMappedImport {...props} />;
}

function BoqMappedImport({ navigation, route }: Props) {
  const { id } = route.params;
  const [boq, setBoq] = useState<BoqHeader | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    // Opened without a BOQ (an older link): the file is for the tender BOQ.
    projectFinanceApi.boqs(id).then((all) => setBoq(all.find((b) => (route.params.boqId ? b.id === route.params.boqId : b.type === 'tender')) ?? null)).catch((e) => setProblem(e instanceof ApiError ? e.message : 'Could not load the BOQ'));
  }, [id, route.params.boqId]);
  const back = () => navigation.navigate('Boqs', { projectId: id });
  return (
    <AppScreen title="Import BOQ from Excel" subtitle={boq ? `${boq.number} · ${boq.name}` : undefined} onBack={back} testID="boq-import-screen">
      {problem ? <ErrorBanner message={problem} testID="import-error" /> : null}
      {boq && !boq.pricingFormat ? <ErrorBanner message="Create this BOQ and choose its pricing format first." /> : null}
      {boq?.pricingFormat ? <BoqExcelImport projectId={id} boqId={boq.id} format={boq.pricingFormat} onDone={back} /> : null}
    </AppScreen>
  );
}

function BoqCsvUpdate({ navigation, route }: Props) {
  const { id } = route.params;
  // The expected columns and the preview follow the tender BOQ's format.
  const split = route.params.format === 'supply_installation';
  // Update mode: the BOQ exported as CSV (or Excel), edited and brought back; rows are matched by S.No.
  const upsert = route.params.mode === 'upsert';
  const [file, setFile] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'import' | 'template'>('');

  const pick = async () => {
    setError('');
    const res = await DocumentPicker.getDocumentAsync({ type: upsert ? TYPES : [XLSX], copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    setFile(f);
    setPreview(null);
    setBusy('check');
    try {
      setPreview(await projectApi.importBoq(id, toForm(f), true, upsert));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not read the file');
    } finally {
      setBusy('');
    }
  };

  const confirm = async () => {
    if (!file) return;
    setError('');
    setBusy('import');
    try {
      await projectApi.importBoq(id, toForm(file), false, upsert);
      navigation.navigate('ProjectDetail', { id });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Import failed');
      setBusy('');
    }
  };

  const downloadTemplate = async () => {
    setError('');
    setBusy('template');
    try {
      const blob = await projectApi.template(split ? 'supply_installation' : 'sitc');
      if (!saveBlob(blob, split ? brandFile('boq-template-supply-installation.xlsx') : brandFile('boq-template.xlsx'))) setError('Download the template from the web app on a computer.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Download failed');
    } finally {
      setBusy('');
    }
  };

  const total = preview?.rows.reduce((s, r) => s + (r.quantity ?? 0) * (r.rate ?? 0), 0) ?? 0;

  return (
    <AppScreen title={upsert ? 'Update BOQ from a file' : 'Import BOQ from Excel'} subtitle="Rows are checked first. Nothing is saved until you confirm." onBack={() => navigation.navigate('ProjectDetail', { id })} testID="boq-import-screen">
      {upsert ? (
        <View style={styles.steps} testID="import-upsert-help">
          <Text style={styles.step}>1. Export the BOQ to CSV, change the Tendering columns (Description, Unit, Quantity, Unit Price, BOQ No., Remarks) or add new rows.</Text>
          <Text style={styles.step}>2. Choose the edited .csv or .xlsx file. Rows are matched by Sr. No.: a new Sr. No. is added, a changed one updated.</Text>
          <Text style={styles.step}>3. Variation and Execution columns are only for reading: they are never imported, so their history stays as it is.</Text>
          <Text style={styles.step}>4. After the MD has approved the BOQ, the changes go as one BOQ revision for approval.</Text>
        </View>
      ) : (
      <View style={styles.steps}>
        <Text style={styles.step} testID="import-columns">
          1. The first sheet needs columns: S.No, Description, Unit, Qty, {split ? 'Supply rate, Installation rate' : 'SITC rate'} and optionally Remarks (headings can be in any of the first 15 rows).
        </Text>
        <Text style={styles.step}>2. Choose the .xlsx file. Each row is checked and problems are shown below.</Text>
        <Text style={styles.step}>3. If every row is fine, confirm the import.</Text>
      </View>
      )}
      <View style={styles.row}>
        {upsert ? null : <Button title="Download template" variant="ghost" onPress={downloadTemplate} loading={busy === 'template'} testID="download-template" />}
        <Button title={file ? 'Choose a different file' : upsert ? 'Choose CSV or Excel file' : 'Choose Excel file'} variant="outline" onPress={pick} loading={busy === 'check'} testID="choose-file" />
      </View>
      {file ? <Text style={styles.muted} testID="chosen-file">File: {file.name}</Text> : null}
      {error ? <ErrorBanner message={error} testID="import-error" /> : null}

      {preview ? (
        <View style={styles.gap}>
          <Text style={[styles.summary, preview.errorCount ? styles.bad : styles.good]} testID="import-summary">
            {preview.errorCount
              ? `${preview.errorCount} of ${preview.rows.length} rows have problems. Fix them and choose the file again.`
              : upsert ? `${preview.newCount ?? 0} new, ${preview.updateCount ?? 0} changed, ${preview.sameCount ?? 0} unchanged${preview.locked ? ' · will go as a BOQ revision for approval' : ''}`
                : `All ${preview.rows.length} rows are fine · Total ${formatMoney(total)}`}
          </Text>
          {preview.headingCount ? <Text style={styles.summary} testID="import-headings">{`${preview.headingCount} heading, text and total rows were read as context: a heading is added to the items numbered under it, and its text becomes their specification.`}</Text> : null}
          <ScrollView horizontal>
            <View style={styles.table}>
              <View style={[styles.tr, styles.head]}>
                {[['Row', 50], ['S.No', 60], ['Description', 260], ['Unit', 60], ['Qty', 80], ...(split ? [['Supply', 100], ['Installation', 100]] : []), ['Rate', 100], ...(upsert ? [['Change', 260]] : []), ['Remark', 260]].map(([h, w]) => (
                  <Text key={h} style={[styles.th, { width: Number(w) }]}>{h}</Text>
                ))}
              </View>
              {preview.rows.map((r) => (
                <View key={r.row} style={[styles.tr, r.errors.length ? styles.errRow : null]} testID={`import-row-${r.row}`}>
                  <Text style={[styles.td, { width: 50 }]}>{r.row}</Text>
                  <Text style={[styles.td, { width: 60 }]}>{r.serialNo}</Text>
                  <Text style={[styles.td, { width: 260 }]} numberOfLines={2}>{r.description}</Text>
                  <Text style={[styles.td, { width: 60 }]}>{r.unit}</Text>
                  <Text style={[styles.td, { width: 80 }]}>{r.quantity === null ? '—' : formatNumber(r.quantity)}</Text>
                  {split ? <Text style={[styles.td, { width: 100 }]}>{r.supplyRate === null || r.supplyRate === undefined ? '—' : formatMoney(r.supplyRate)}</Text> : null}
                  {split ? <Text style={[styles.td, { width: 100 }]}>{r.installationRate === null || r.installationRate === undefined ? '—' : formatMoney(r.installationRate)}</Text> : null}
                  <Text style={[styles.td, { width: 100 }]}>{r.rate === null ? '—' : formatMoney(r.rate)}</Text>
                  {upsert ? <Text style={[styles.td, { width: 260 }]} testID={`import-change-${r.row}`}>{r.errors.length ? '' : change(r)}</Text> : null}
                  <Text style={[styles.td, styles.problem, { width: 260 }]}>{r.errors.join('; ')}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
          {preview.errorCount === 0 && upsert && (preview.newCount ?? 0) + (preview.updateCount ?? 0) > 0 ? (
            <Button title={preview.locked ? 'Send changes for approval' : `Apply ${(preview.newCount ?? 0) + (preview.updateCount ?? 0)} changes`} onPress={confirm} loading={busy === 'import'} testID="confirm-import" style={styles.self} />
          ) : null}
          {preview.errorCount === 0 && !upsert ? (
            <Button title={`Import ${preview.rows.length} items`} onPress={confirm} loading={busy === 'import'} testID="confirm-import" style={styles.self} />
          ) : null}
        </View>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  steps: { gap: 4, backgroundColor: colors.surfaceAlt, padding: spacing.md, borderRadius: radius.md },
  step: { fontSize: 14, color: colors.text },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  muted: { fontSize: 14, color: colors.textMuted },
  gap: { gap: spacing.md },
  summary: { fontSize: 15, fontWeight: '700', padding: spacing.md, borderRadius: radius.md },
  good: { backgroundColor: '#ECFDF5', color: '#065F46' },
  bad: { backgroundColor: '#FEF2F2', color: colors.danger },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { backgroundColor: colors.surfaceAlt },
  errRow: { backgroundColor: '#FEF2F2' },
  th: { fontSize: 13, fontWeight: '700', padding: 8, color: colors.text },
  td: { fontSize: 13, padding: 8, color: colors.text },
  problem: { color: colors.danger },
  self: { alignSelf: 'flex-start' },
});
