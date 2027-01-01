import { Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatMoney, formatNumber } from '../../../shared/format';
import { Panel } from '../../../shared/ui/page';
import { CheckedRows, type CheckedColumn } from '../../import/CheckedRows';
import { ExcelImportSheet, type ImportFrame } from '../../import/ExcelImportSheet';
import type { ImportRowBase } from '../../import/importApi';
import { BOQ_FORMAT_LABEL, type BoqFormat } from '../types';
import { plainFrame, Strip } from './BoqFrame';

// One checked row of the file. skipped: a heading or note row of the client's sheet, shown but not imported.
export type BoqImportRow = ImportRowBase & {
  serialNo: string; itemCode: string; description: string; specification: string; unit: string; quantity: number | null; remarks: string;
  rate?: number; supplyRate?: number; installationRate?: number; amount?: number; supplyAmount?: number | null; installationAmount?: number | null;
  skipped: boolean; warnings: string[]; issues: { field: string; column: string; value: string; message: string }[];
};
type Extra = { pricingFormat: BoqFormat; skippedCount: number; totals: { amount: number; supplyAmount: number | null; installationAmount: number | null } | null };
type Props = { projectId: string; boqId: string; format: BoqFormat; frame?: ImportFrame; onDone: () => void };

const LABELS = { rate: 'SITC Rate', supplyRate: 'Supply Price', installationRate: 'Fixing Price', itemCode: 'BOQ No.' };
const money = (v?: number | null) => (v === undefined || v === null ? '' : formatMoney(v));

// A client's or contractor's workbook into one BOQ: the columns are mapped to the fields of that BOQ's own pricing
// format, every row is checked and shown with its amounts, and nothing is saved before the confirmation.
export function BoqExcelImport({ projectId, boqId, format, frame = plainFrame, onDone }: Props) {
  const split = format === 'supply_installation';
  const price = (key: 'rate' | 'supplyRate' | 'installationRate' | 'amount' | 'supplyAmount' | 'installationAmount', label: string, soft = false): CheckedColumn<BoqImportRow> => ({ key, label, width: 118, right: true, soft, render: (r) => money(r[key]) });
  const columns: CheckedColumn<BoqImportRow>[] = [
    { key: 'serialNo', label: 'Sr. No.', width: 60, render: (r) => r.serialNo },
    { key: 'description', label: 'Description', width: 300, render: (r) => [r.description, r.specification].filter(Boolean).join(', ') },
    { key: 'unit', label: 'Unit', width: 60, render: (r) => r.unit },
    { key: 'quantity', label: 'Quantity', width: 80, right: true, render: (r) => (r.quantity === null ? '' : formatNumber(r.quantity)) },
    ...(split ? [price('supplyRate', 'Supply Price'), price('installationRate', 'Fixing Price'), price('supplyAmount', 'Supply Amount', true), price('installationAmount', 'Fixing Amount', true)] : [price('rate', 'Unit Price')]),
    { key: 'itemCode', label: 'BOQ No.', width: 80, render: (r) => r.itemCode },
    price('amount', 'Total Amount', true),
    { key: 'remarks', label: 'Remarks', width: 110, check: true, render: (r) => r.remarks },
  ];
  return (
    <ExcelImportSheet<BoqImportRow, Extra>
      docType="boq" steps frame={frame} fields={{ projectId, boqId }} labels={LABELS} onDone={onDone}
      help={{ columns: 'Tell the app which column of your Excel sheet is which. You do this only once for each file.', rows: 'Check the rows read from your file, then add them to the BOQ.' }}
      goes="Choose where each column of your sheet goes in the BOQ."
      foot="The app works out Total Amount itself. A Total Amount column is only compared with it. Your choice is remembered for the next file."
      about={<Panel><Text style={{ fontSize: 15, lineHeight: 21, color: colors.text }} testID="boq-import-format">This BOQ is priced as {BOQ_FORMAT_LABEL[format]}: {split ? 'the file needs a supply price and a fixing price column, or a SITC rate column.' : 'the file needs one SITC rate column.'} The headings can be on any of the first rows.</Text></Panel>}
      confirmLabel={(p) => `Add ${p.validCount} Item${p.validCount === 1 ? '' : 's'}`}
      rows={(p) => (
        <>
          {/* Lines priced by SITC rate have no supply or fixing price: their rate gets its own column. */}
          <CheckedRows rows={p.rows} columns={split && p.rows.some((r) => r.rate !== undefined && r.supplyRate === undefined) ? columns.flatMap((c) => (c.key === 'itemCode' ? [price('rate', 'SITC Rate'), c] : [c])) : columns} group="TENDERING" result={(r) => (r.errors.length ? { text: r.errors.join('; '), tone: 'bad' } : r.skipped ? { text: r.warnings.join('; ') || 'Heading, not added', tone: 'muted' } : { text: ['Good', ...r.warnings].join('. '), tone: 'good' })} />
          <Strip testID="import-summary" items={[
            { label: 'Rows Read', value: String(p.rows.length) }, { label: 'Good', value: String(p.validCount) },
            { label: 'Need A Fix', value: p.errorCount ? String(p.errorCount) : 'None', tone: p.errorCount ? 'bad' : undefined },
            ...(p.skippedCount ? [{ label: 'Headings, Not Added', value: String(p.skippedCount), testID: 'boq-import-skipped' }] : []),
            ...(p.totals && split ? [{ label: 'Supply Total', value: formatMoney(p.totals.supplyAmount ?? 0) }, { label: 'Fixing Total', value: formatMoney(p.totals.installationAmount ?? 0) }] : []),
            ...(p.totals ? [{ label: 'Tendering Total', value: formatMoney(p.totals.amount), testID: 'boq-import-totals' }] : []),
          ]} />
          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.textMuted }}>{p.errorCount ? 'Correct the red rows in your file and choose it again, or go back and change the columns. Nothing is saved.' : 'Nothing is saved until you press Add. After that the items open in the same BOQ sheet.'}</Text>
        </>
      )}
    />
  );
}
