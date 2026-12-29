import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useMorePages } from '../../../shared/api/pages';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Board, BoardCard, useWide, type BoardColumn } from '../../../shared/ui/page';
import { OlderRows } from '../../../shared/ui/OlderRows';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { purchaseOrderApi } from '../../purchaseOrder/api/purchaseOrderApi';
import { dayMonth, plural, rupees } from '../../purchaseOrder/where';
import { canPaySuppliers, canSeePayables, supplierPaymentApi } from '../../supplierPayment/supplierPaymentApi';
import { procurementApi } from '../api/procurementApi';
import { PickFirst } from '../components/PickFirst';
import { SupplierInvoiceForm } from '../components/SupplierInvoiceForm';
import { BILL_LABEL, INVOICE_TONE, type ProcurementPo, type SupplierInvoice } from '../types';
import { callSupplier, errorText, Loading, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SupplierInvoices'>;
const SHOW = 6;
type Money = { due: Record<string, string>; paidOn: Record<string, string> };

// Which approved bills are still open (with their due date), and when the others were paid.
async function moneyOf(bills: SupplierInvoice[], pages: number): Promise<Money> {
  const vendors = [...new Set(bills.filter((b) => b.status === 'approved' && b.vendor).map((b) => b.vendor?.id ?? ''))];
  const [open, payments] = await Promise.all([Promise.all(vendors.map((v) => supplierPaymentApi.openInvoices(v))), supplierPaymentApi.pages({ status: 'paid' }, pages)]);
  return {
    due: Object.fromEntries(open.flat().map((b) => [b.id, b.dueDate])),
    paidOn: Object.fromEntries(payments.items.flatMap((p) => p.allocations.map((a) => [a.supplierInvoiceId, p.paidAt ?? p.date]))),
  };
}
const ordersToBill = async () => (await purchaseOrderApi.list()).filter((o) => o.status !== 'cancelled').map((o) => ({ id: o.id, title: `${o.number}, ${o.vendor?.name ?? ''}`, sub: [o.projectName, rupees(o.total)].filter(Boolean).join(', ') }));

export function SupplierInvoicesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const wide = useWide(900);
  const [po, setPo] = useState<ProcurementPo | null>(null);
  const [all, setAll] = useState<string[]>([]); // columns shown in full
  const [problem, setProblem] = useState('');
  const [list, setList] = useState(false);
  const seesMoney = canSeePayables(user);
  const [pages, more] = useMorePages();
  const fetcher = useCallback(async () => {
    const [bills, orders] = await Promise.all([procurementApi.invoicePages(pages), purchaseOrderApi.list().catch(() => [])]);
    const money = seesMoney ? await moneyOf(bills.items, pages).catch(() => null) : null;
    return { bills, money, phones: Object.fromEntries(orders.map((o) => [o.vendor?.id ?? '', o.vendor?.phone ?? ''])) };
  }, [pages, seesMoney]);
  const { data, error, reload } = useLoad(fetcher);

  const open = (b: SupplierInvoice) => () => navigation.navigate('SupplierInvoiceDetail', { id: b.id });
  const items = (b: SupplierInvoice) => `${b.purchaseOrderNumber ?? ''}, ${plural(b.lines.length, 'item')}`;
  const challans = (b: SupplierInvoice) => (b.lots.length ? [`Challan ${b.lots.map((l) => l.challanNo).join(', ')}`] : []);
  const card = (b: SupplierInvoice) => ({ title: b.number, line: b.vendor?.name, sub: rupees(b.total), onPress: open(b), testID: `sinv-${b.number}` });
  const bills = data?.bills.items ?? [];
  const paid = (b: SupplierInvoice) => b.status === 'approved' && Boolean(data?.money && !data.money.due[b.id]);

  const checkCard = (b: SupplierInvoice, i: number) => <BoardCard key={b.id} {...card(b)} detail={[items(b), ...challans(b), ...(b.status === 'draft' ? ['Not sent yet'] : [])]} action="Check" primary={i === 0} onAction={open(b)} />;
  const wrongCard = (b: SupplierInvoice) => {
    const phone = data?.phones[b.vendor?.id ?? ''];
    return <BoardCard key={b.id} {...card(b)} bad={b.mismatches[0]?.message} detail={[items(b)]} action={phone ? 'Call Supplier' : 'Open'} icon={phone ? 'phone' : undefined} onAction={phone ? () => callSupplier(phone) : open(b)} />;
  };
  const payCard = (b: SupplierInvoice, i: number) => {
    const due = data?.money?.due[b.id];
    const pays = canPaySuppliers(user);
    return <BoardCard key={b.id} {...card(b)} detail={[b.purchaseOrderNumber ?? '', due ? `Due ${dayMonth(due)}` : ''].filter(Boolean)} action={pays ? 'Pay' : 'Open'} primary={pays && i === 0} onAction={pays && b.vendor ? () => navigation.navigate('SupplierPaymentForm', { vendorId: b.vendor?.id }) : open(b)} />;
  };
  const paidCard = (b: SupplierInvoice) => <BoardCard key={b.id} {...card(b)} detail={[b.purchaseOrderNumber ?? '', data?.money?.paidOn[b.id] ? dayMonth(data.money.paidOn[b.id]) : ''].filter(Boolean)} />;

  const column = (key: string, title: string, rows: SupplierInvoice[], one: (b: SupplierInvoice, i: number) => React.JSX.Element, none: string): BoardColumn => ({
    key, title, count: rows.length,
    children: <>{rows.length ? (all.includes(key) ? rows : rows.slice(0, SHOW)).map(one) : <Text style={styles.muted}>{none}</Text>}{rows.length > SHOW && !all.includes(key) ? <Button title={`See All ${rows.length}`} variant="outline" onPress={() => setAll([...all, key])} testID={`all-${key}`} /> : null}</>,
  });
  const byDue = (a: SupplierInvoice, b: SupplierInvoice) => (data?.money?.due[a.id] ?? '9').localeCompare(data?.money?.due[b.id] ?? '9');
  const stopped = bills.filter((b) => b.status === 'rejected' || b.status === 'cancelled');

  const grow = wide ? undefined : { flex: 1 };
  const cols: Column<SupplierInvoice>[] = [
    { key: 'no', label: 'Bill', width: 150, render: (b) => b.number, sort: (b) => b.number, search: (b) => b.number },
    { key: 'vendor', label: 'Supplier', width: 180, render: (b) => b.vendor?.name ?? '', sort: (b) => b.vendor?.name, search: (b) => b.vendor?.name },
    { key: 'order', label: 'Order', width: 170, render: items, sort: (b) => b.purchaseOrderNumber },
    { key: 'total', label: 'Total', width: 130, align: 'right', render: (b) => rupees(b.total), csv: (b) => b.total, sort: (b) => b.total },
    { key: 'status', label: 'Status', width: 160, csv: (b) => (paid(b) ? 'Paid' : BILL_LABEL[b.status]), render: (b) => <StatusChip label={paid(b) ? 'Paid' : BILL_LABEL[b.status]} tone={paid(b) ? 'success' : INVOICE_TONE[b.status]} /> },
  ];
  const sheet = (rows: SupplierInvoice[], testID: string) => <DataTable columns={cols} rows={rows} keyOf={(b) => b.id} testID={testID} rowTestID={(b) => `sinv-${b.number}`} onRowPress={(b) => open(b)()} empty="No bills yet." exportName="Supplier bills" />;
  const buttons = (
    <>
      {seesMoney ? <Button title="Pay Suppliers" variant="outline" onPress={() => navigation.navigate('Payables')} style={grow} testID="sinv-pay" /> : null}
      <PickFirst title="Add Bill" icon="plus" style={grow} ask="This Bill Is For Which Order?" empty="No orders yet." load={ordersToBill} onPick={(id) => { setProblem(''); procurementApi.po(id).then(setPo).catch((e: unknown) => setProblem(errorText(e))); }} testID="sinv-add" />
    </>
  );

  return (
    <AppScreen title="Supplier Bills" onBack={() => navigation.navigate(navigation.getState().routeNames.includes('Procurement') ? 'Procurement' : 'Dashboard')} right={wide ? buttons : null} footer={wide ? null : buttons} testID="sinv-screen">
      <HubTabs hub="finance" />
      {problem ? <ErrorBanner message={problem} /> : null}
      <Loading kind="board" error={error} onRetry={reload} loaded={Boolean(data)} />
      {data && list ? (
        <>
          <Button title="Back To The Board" variant="outline" onPress={() => setList(false)} testID="bills-board-back" />
          {sheet(bills, 'bills-list')}
        </>
      ) : null}
      {data && !list ? (
        <Board part={data?.bills.more} testID="bills-board" columns={[
          column('check', 'Bill To Check', bills.filter((b) => ['draft', 'submitted', 'under_verification', 'matched'].includes(b.status)), checkCard, 'No bill to check.'),
          column('wrong', 'Does Not Match', bills.filter((b) => b.status === 'mismatch'), wrongCard, 'Every bill matches.'),
          column('pay', 'Ready To Pay', bills.filter((b) => b.status === 'approved' && !paid(b)).sort(byDue), payCard, 'Nothing to pay.'),
          column('paid', 'Paid', bills.filter(paid), paidCard, 'No bill paid yet.'),
        ]} />
      ) : null}
      {data && !list ? <Button title="See All As A List" variant="ghost" onPress={() => setList(true)} testID="bills-list-open" /> : null}
      {!list && stopped.length ? <><Text style={styles.sectionTitle} accessibilityRole="header">Rejected And Cancelled</Text>{sheet(stopped, 'bills-stopped')}</> : null}
      {data ? <OlderRows of={data.bills} pages={pages} onMore={more} testID="sinv-older" /> : null}
      {po ? <Dialog title={`Supplier Bill For ${po.number}`} width={860} onClose={() => setPo(null)}><SupplierInvoiceForm po={po} onSaved={(b) => { setPo(null); navigation.navigate('SupplierInvoiceDetail', { id: b.id }); }} onCancel={() => setPo(null)} /></Dialog> : null}
    </AppScreen>
  );
}
