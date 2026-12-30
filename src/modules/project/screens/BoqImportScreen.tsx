import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatMoney, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import type { ImportResult, ImportRow } from '../types';
import { CheckedRows, type CheckedColumn } from '../../import/CheckedRows';
import { toForm, XLSX_TYPE } from '../../import/importApi';
import { projectFinanceApi, type BoqHeader } from '../../projectFinance/projectFinanceApi';
import { BoqExcelImport } from '../components/BoqExcelImport';
import { Strip } from '../components/BoqFrame';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'BoqImport'>;
type Picked = DocumentPicker.DocumentPickerAsset;

const TYPES = [XLSX_TYPE, 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', '.csv'];
const FIELD: Record<string, string> = { quantity: 'Quantity', rate: 'Unit Price', supplyRate: 'Supply Price', installationRate: 'Fixing Price', description: 'Description', unit: 'Unit', itemCode: 'BOQ No.', remarks: 'Remarks' };
const change = (r: ImportRow) => (r.action === 'new' ? 'New line' : r.action === 'same' ? 'No change' : (r.changes ?? []).map((c) => `${FIELD[c.field] ?? c.field}: ${c.old} to ${c.new}`).join('; '));
const money = (v?: number | null) => (v === null || v === undefined ? '' : formatMoney(v));

// Upload BOQ: any workbook, mapped column by column into one BOQ. Mode upsert is the tender BOQ's own round trip:
// the exported file, edited and brought back.
export function BoqImportScreen(props: Props) {
  return props.route.params.mode === 'upsert' ? <BoqUpdate {...props} /> : <BoqUpload {...props} />;
}

function BoqUpload({ navigation, route }: Props) {
  const { id } = route.params;
  const [boq, setBoq] = useState<BoqHeader | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    // Opened without a BOQ (an older link): the file is for the tender BOQ.
    projectFinanceApi.boqs(id).then((all) => setBoq(all.find((b) => (route.params.boqId ? b.id === route.params.boqId : b.type === 'tender')) ?? null)).catch((e) => setProblem(e instanceof ApiError ? e.message : 'Could not load the BOQ'));
  }, [id, route.params.boqId]);
  const back = () => navigation.navigate('ProjectDetail', { id });
  // A tender BOQ from before each BOQ had its own format has one price per line.
  const format = boq?.pricingFormat ?? (boq?.itemCount ? 'sitc' : null);
  if (boq && format) {
    return <BoqExcelImport projectId={id} boqId={boq.id} format={format} onDone={back} frame={({ onBack, ...p }) => <AppScreen title="Upload BOQ" onBack={onBack ?? back} testID="boq-import-screen" {...p} />} />;
  }
  return (
    <AppScreen title="Upload BOQ" onBack={back} testID="boq-import-screen">
      {problem ? <ErrorBanner message={problem} testID="import-error" /> : null}
      {boq ? <ErrorBanner message="Create this BOQ first and choose how it is priced." /> : null}
    </AppScreen>
  );
}

function BoqUpdate({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id } = route.params;
  // The columns follow the tender BOQ's format. Rows are matched by their Sr. No.
  const split = route.params.format === 'supply_installation';
  const wide = useWide(600);
  const [file, setFile] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'import'>('');

  const pick = async () => {
    setError('');
    const res = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    const f = res.assets[0];
    setFile(f);
    setPreview(null);
    setBusy('check');
    try {
      setPreview(await projectApi.importBoq(id, toForm(f), true, true));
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
      await projectApi.importBoq(id, toForm(file), false, true);
      navigation.navigate('ProjectDetail', { id });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the changes');
      setBusy('');
    }
  };

  const cols: CheckedColumn<ImportRow>[] = [
    { key: 'serialNo', label: 'Sr. No.', width: 60, render: (r) => r.serialNo },
    { key: 'description', label: 'Description', width: 280, render: (r) => r.description },
    { key: 'unit', label: 'Unit', width: 60, render: (r) => r.unit },
    { key: 'quantity', label: 'Quantity', width: 80, right: true, render: (r) => (r.quantity === null ? '' : formatNumber(r.quantity)) },
    ...(split ? [
      { key: 'supplyRate', label: 'Supply Price', width: 110, right: true, render: (r: ImportRow) => money(r.supplyRate) },
      { key: 'installationRate', label: 'Fixing Price', width: 110, right: true, render: (r: ImportRow) => money(r.installationRate) },
    ] : []),
    { key: 'rate', label: 'Unit Price', width: 110, right: true, render: (r) => money(r.rate) },
  ];
  const changes = (preview?.newCount ?? 0) + (preview?.updateCount ?? 0);
  const grow = wide ? undefined : { flex: 1 };
  const buttons = (
    <>
      <Button title={file ? 'Choose Another File' : 'Choose File'} icon={file ? undefined : 'upload'} variant={file ? 'outline' : 'primary'} onPress={pick} loading={busy === 'check'} style={grow} testID="choose-file" />
      {preview && !preview.errorCount && changes > 0 ? <Button title={preview.locked ? (owner ? 'Approve' : 'Send For Approval') : `Save ${changes} Change${changes === 1 ? '' : 's'}`} onPress={confirm} loading={busy === 'import'} style={grow} testID="confirm-import" /> : null}
    </>
  );
  return (
    <AppScreen title="Update BOQ From A File" help="Bring back the BOQ file you downloaded and changed. Check the changes, then save." onBack={() => navigation.navigate('ProjectDetail', { id })} right={wide ? buttons : undefined} footer={wide ? undefined : buttons} testID="boq-import-screen">
      {error ? <ErrorBanner message={error} testID="import-error" /> : null}
      {file ? <Text style={styles.b} testID="chosen-file">{file.name}</Text> : null}
      {preview ? (
        <>
          <Strip testID="import-summary" items={[
            { label: 'New Lines', value: String(preview.newCount ?? 0) }, { label: 'Changed', value: String(preview.updateCount ?? 0) }, { label: 'No Change', value: String(preview.sameCount ?? 0) },
            { label: 'Need A Fix', value: preview.errorCount ? `${preview.errorCount} of ${preview.rows.length}` : 'None', tone: preview.errorCount ? 'bad' : undefined },
          ]} />
          {preview.locked ? <Text style={styles.text}>{owner ? 'The BOQ is approved. These changes are approved together when you press Approve.' : 'The BOQ is approved, so these changes go for approval together. The BOQ stays as it is until then.'}</Text> : null}
          {preview.headingCount ? <Text style={styles.text} testID="import-headings">{`${preview.headingCount} heading, note and total rows are not lines: a heading is added to the items under it.`}</Text> : null}
          <CheckedRows rows={preview.rows} columns={cols} group="TENDERING" result={(r) => (r.errors.length ? { text: r.errors.join('; '), tone: 'bad' } : { text: change(r), tone: r.action === 'same' ? 'muted' : 'good' })} />
        </>
      ) : (
        <Panel testID="import-upsert-help">
          <View style={styles.gap}>
            <Text style={styles.text}>1. On the BOQ page press CSV File. Change the Tendering columns or add new rows.</Text>
            <Text style={styles.text}>2. Choose the changed file here. Lines are matched by Sr. No.: a new number is added, a changed line is updated.</Text>
            <Text style={styles.text}>3. The Variation and Execution columns are only for reading and are never changed by a file.</Text>
          </View>
        </Panel>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
});
