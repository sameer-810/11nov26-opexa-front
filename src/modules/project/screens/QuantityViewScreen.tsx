import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { api, apiBlob } from '../../../shared/api/apiClient';
import { saveBlob } from '../../../shared/download';
import { colors } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, useWide } from '../../../shared/ui/page';
import { useAction, useData } from '../../inventory/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectQuantities'>;
export const QTY_FIELDS = ['requested', 'approved', 'ordered', 'received', 'available', 'supplierInvoiced', 'issued', 'consumed', 'returned', 'remaining', 'executed', 'billed'] as const;
type QtyField = (typeof QTY_FIELDS)[number];
export type QuantityLine = { key: string; workOrderItemId: string | null; materialId: string | null; boq: boolean; serialNo: string; description: string; unit: string; boqQty: number | null }
  & Record<Exclude<QtyField, 'executed' | 'billed' | 'remaining'>, number> & Record<'executed' | 'billed' | 'remaining', number | null>;
export type QuantityView = { projectId: string; code: string; name: string; lines: QuantityLine[] };

const LABEL: Record<QtyField, string> = { requested: 'Asked', approved: 'Approved', ordered: 'Ordered', received: 'Received', available: 'In Project Store Now', remaining: 'Still To Fix', supplierInvoiced: 'Billed By Supplier', issued: 'Given To Contractor', consumed: 'Used', returned: 'Returned', executed: 'Execution', billed: 'Billed' };
// The columns of the page; the others open with the row.
const SHOWN: [QtyField, string][] = [['requested', 'Asked'], ['ordered', 'Ordered'], ['received', 'At Site'], ['executed', 'Execution'], ['billed', 'Billed']];
const num = (n: number | null) => (n === null ? '—' : formatNumber(n));
const over = (l: QuantityLine, f: QtyField) => l.boqQty !== null && ['requested', 'ordered', 'received', 'executed', 'billed'].includes(f) && (l[f] ?? 0) > l.boqQty;
const name = (l: QuantityLine) => `${l.boq ? l.serialNo : 'Not In BOQ,'} ${l.description}${l.unit && l.unit !== 'Nos' ? `, ${l.unit}` : ''}`;

// Every quantity of a BOQ item side by side; a figure over the BOQ is red. Press a row for the full set.
export function QuantityViewScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(600);
  const fetcher = useCallback(() => api<QuantityView>(`/projects/${id}/quantities`), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => undefined);
  const [open, setOpen] = useState<QuantityLine | null>(null);
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (error) return <AppScreen title="Quantities" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const excel = () => run('x', async () => { saveBlob(await apiBlob(`/projects/${id}/quantities/excel`), `${data?.code ?? 'project'}-quantities.xlsx`); });
  const download = <Button title="Download Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'x'} style={wide ? undefined : { flex: 1 }} testID="qty-excel" />;
  const cols: Column<QuantityLine>[] = [
    { key: 'item', label: 'Item', width: 380, render: name },
    { key: 'boqQty', label: 'BOQ', width: 100, align: 'right', render: (l) => num(l.boqQty) },
    ...SHOWN.map(([f, label]): Column<QuantityLine> => ({
      key: f, label, width: 105, align: 'right', csv: (l) => num(l[f]),
      render: (l) => <Text style={{ fontSize: 15, lineHeight: 21, textAlign: 'right', color: over(l, f) ? colors.danger : colors.text, fontWeight: over(l, f) ? '700' : '400' }} accessibilityLabel={over(l, f) ? `${num(l[f])}, over the BOQ` : undefined} testID={`qty-cell-${l.key}-${f}`}>{num(l[f])}</Text>,
    })),
  ];
  return (
    <AppScreen title="Quantities" onBack={back} testID="quantities-screen" right={wide ? download : undefined} footer={wide ? undefined : download}>
      {problem ? <ErrorBanner message={problem} /> : null}
      {data ? (
        <DataTable
          columns={cols} rows={data.lines} keyOf={(l) => l.key} testID="qty-table" cardTestID="qty-cards" rowTestID={(l) => `${wide ? 'qty-row' : 'qty-card'}-${l.key}`} empty="No BOQ items yet." onRowPress={setOpen}
          phoneRow={(l) => ({ title: name(l), sub: `${l.boqQty === null ? '' : `BOQ ${num(l.boqQty)}, `}asked ${num(l.requested)}, ordered ${num(l.ordered)}, at site ${num(l.received)}, done ${num(l.executed)}, billed ${num(l.billed)}` })}
        />
      ) : null}
      {open ? (
        <Dialog title={name(open)} help={open.unit ? `All quantities in ${open.unit}` : undefined} onClose={() => setOpen(null)} footer={<Button title="Close" variant="outline" onPress={() => setOpen(null)} testID="qty-close" />} testID="qty-all">
          <Lines items={[{ label: 'BOQ', value: num(open.boqQty) }, ...QTY_FIELDS.map((f) => ({ label: LABEL[f], value: num(open[f]), sub: over(open, f) ? 'Over the BOQ' : undefined, bad: over(open, f), testID: `qty-${open.key}-${f}` }))]} />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}
