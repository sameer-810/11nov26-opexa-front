import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { ExcelImportPanel, type PreviewColumn } from '../../import/ExcelImportPanel';
import type { ImportRowBase } from '../../import/importApi';
import { BOQ_FORMAT_LABEL, type BoqFormat } from '../types';

// One checked row of the file. skipped: a heading or note row of the client's sheet, shown but not imported.
export type BoqImportRow = ImportRowBase & {
  serialNo: string; itemCode: string; description: string; specification: string; unit: string; quantity: number | null; remarks: string;
  rate?: number; supplyRate?: number; installationRate?: number; amount?: number; supplyAmount?: number | null; installationAmount?: number | null;
  skipped: boolean; warnings: string[]; issues: { field: string; column: string; value: string; message: string }[];
};
type Extra = { pricingFormat: BoqFormat; skippedCount: number; totals: { amount: number; supplyAmount: number | null; installationAmount: number | null } | null };
type Props = { projectId: string; boqId: string; format: BoqFormat; onDone: () => void };

const money = (v?: number | null) => (v === undefined || v === null ? '—' : formatMoney(v));

// A client's or contractor's workbook into one BOQ: the columns are mapped to the fields of that BOQ's own pricing
// format, every row is checked and shown with its amounts, and nothing is saved before the confirmation.
export function BoqExcelImport({ projectId, boqId, format, onDone }: Props) {
  const split = format === 'supply_installation';
  const columns: PreviewColumn<BoqImportRow>[] = [
    { key: 'serialNo', label: 'S.No', width: 70, render: (r) => r.serialNo },
    { key: 'itemCode', label: 'Item code', width: 90, render: (r) => r.itemCode },
    { key: 'description', label: 'Description', width: 260, render: (r) => r.description },
    { key: 'specification', label: 'Specification', width: 200, render: (r) => r.specification },
    { key: 'unit', label: 'Unit', width: 70, render: (r) => r.unit },
    { key: 'quantity', label: 'Qty', width: 80, render: (r) => (r.quantity === null ? '—' : formatNumber(r.quantity)) },
    ...(split
      ? [
          { key: 'supplyRate', label: 'Supply rate', width: 110, render: (r: BoqImportRow) => money(r.supplyRate) },
          { key: 'installationRate', label: 'Install. rate', width: 110, render: (r: BoqImportRow) => money(r.installationRate) },
          { key: 'supplyAmount', label: 'Supply amount', width: 120, render: (r: BoqImportRow) => money(r.supplyAmount) },
          { key: 'installationAmount', label: 'Install. amount', width: 120, render: (r: BoqImportRow) => money(r.installationAmount) },
        ]
      : [{ key: 'rate', label: 'SITC rate', width: 110, render: (r: BoqImportRow) => money(r.rate) }]),
    { key: 'amount', label: split ? 'Grand total' : 'Total', width: 130, render: (r) => money(r.amount) },
    { key: 'note', label: 'Note', width: 240, render: (r) => r.warnings.join('; ') },
  ];
  return (
    <View style={styles.gap}>
      <View style={styles.steps}>
        <Text style={styles.step} testID="boq-import-format">This BOQ is priced as {BOQ_FORMAT_LABEL[format]}: {split ? 'the file needs a supply rate and an installation rate column.' : 'the file needs one rate column.'}</Text>
        <Text style={styles.step}>1. Choose the .xlsx file as you received it. No template is needed; headings can be anywhere near the top.</Text>
        <Text style={styles.step}>2. Check which column fills each field, and change any that is wrong.</Text>
        <Text style={styles.step}>3. Review the rows and totals. Nothing is saved until you confirm.</Text>
      </View>
      <ExcelImportPanel<BoqImportRow, Extra>
        docType="boq"
        review
        mapGrid
        fields={{ projectId, boqId }}
        columns={columns}
        extra={(p) => (
          <View style={styles.gap} testID="boq-import-totals">
            {p.totals ? <Text style={styles.total}>{split ? `Supply ${formatMoney(p.totals.supplyAmount ?? 0)} · Installation ${formatMoney(p.totals.installationAmount ?? 0)} · ` : ''}Total {formatMoney(p.totals.amount)} (worked out here; totals in the file are not read)</Text> : null}
            {p.skippedCount ? <Text style={styles.muted} testID="boq-import-skipped">{p.skippedCount} heading or note row(s) are shown below and will not be imported.</Text> : null}
          </View>
        )}
        confirmLabel={(p) => `Import ${p.validCount} BOQ line${p.validCount === 1 ? '' : 's'}`}
        onDone={onDone}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  steps: { gap: 4, backgroundColor: colors.surfaceAlt, padding: spacing.md, borderRadius: radius.md },
  step: { fontSize: 14, color: colors.text },
  total: { fontSize: 14, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
