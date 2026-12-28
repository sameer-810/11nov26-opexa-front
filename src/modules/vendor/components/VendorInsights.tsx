import { useState } from 'react';
import { formatDate, formatNumber } from '../../../shared/format';
import { Lines, Panel, Tabs, type Fact } from '../../../shared/ui/page';
import { label } from '../../procurement/types';
import { rupees } from '../../purchaseOrder/where';
import type { VendorHistory, VendorPerformanceDetail } from '../types';

const SHOW = 10;
const pct = (n: number | null) => (n === null ? 'Not known' : `${n}%`);

// Everything we have done with this supplier: deliveries, bills, payments and quotes.
export function VendorHistorySection({ h }: { h: VendorHistory }) {
  const [tab, setTab] = useState('deliveries');
  const rows: Record<string, Fact[]> = {
    deliveries: h.deliveries.slice(0, SHOW).map((d) => ({
      label: `Challan ${d.challanNo}`, sub: [d.purchaseOrderNumber, `lot ${d.lotNo}`, d.receivedAt ? `came ${formatDate(d.receivedAt)}` : 'on the way'].filter(Boolean).join(', '),
      value: d.onTime === null ? '' : d.onTime ? 'On time' : 'Late', bad: d.onTime === false, testID: `hist-lot-${d.lotNo}`,
    })),
    bills: h.invoices.slice(0, SHOW).map((i) => ({ label: i.number, sub: `${formatDate(i.invoiceDate)}, ${label(i.status).toLowerCase()}`, value: rupees(i.total), testID: `hist-inv-${i.number}` })),
    payments: h.payments.slice(0, SHOW).map((p) => ({ label: p.number, sub: `${formatDate(p.date)}, ${label(p.status).toLowerCase()}${p.tds ? `, TDS ${rupees(p.tds)}` : ''}`, value: rupees(p.amount), testID: `hist-pay-${p.number}` })),
    quotes: h.rfqs.slice(0, SHOW).map((r) => ({ label: r.number, sub: `${formatDate(r.date)}, ${label(r.supplierStatus ?? r.status).toLowerCase()}`, value: r.quoteTotal !== null ? rupees(r.quoteTotal) : '' })),
  };
  return (
    <Panel title="Past Work" note={`Ordered ${rupees(h.totals.purchaseOrderValue)}, billed ${rupees(h.totals.invoiced)}, paid ${rupees(h.totals.paid)}`} testID="vendor-history">
      <Tabs label="Show" options={[{ value: 'deliveries', label: `Deliveries ${h.deliveries.length}` }, { value: 'bills', label: `Bills ${h.invoices.length}` }, { value: 'payments', label: `Payments ${h.payments.length}` }, { value: 'quotes', label: `Quotes ${h.rfqs.length}` }]} value={tab} onChange={setTab} testID="hist-tab" />
      <Lines items={rows[tab].length ? rows[tab] : [{ label: 'Nothing yet', value: '' }]} />
    </Panel>
  );
}

// Deliveries and bills of the last year, and how the price of the main items moved.
export function VendorPerformanceSection({ p }: { p: VendorPerformanceDetail }) {
  return (
    <Panel title="How Good Is This Supplier" note={`${formatDate(p.from)} to ${formatDate(p.to)}`} testID="vendor-performance">
      <Lines items={[
        ...(p.score !== null ? [{ label: 'Marks', value: `${p.score} of 100` }] : []),
        { label: 'On time', value: pct(p.onTimePct), sub: `${p.onTimeChecked} deliveries checked`, testID: 'perf-summary' },
        { label: 'Days from order to delivery', value: p.avgLeadDays === null ? 'Not known' : p.avgLeadDays },
        { label: 'Came short', value: pct(p.shortPct), sub: `${formatNumber(p.shortQty)} of ${formatNumber(p.orderedQty)}` },
        { label: 'Came damaged', value: pct(p.damagedPct), sub: `${formatNumber(p.damagedQty)} of ${formatNumber(p.orderedQty)}` },
        { label: 'Bills that did not match', value: `${p.invoiceMismatches} of ${p.invoices}` },
        ...p.priceTrend.map((t) => ({ label: t.material, sub: `${rupees(t.firstRate)} before, ${rupees(t.lastRate)} now, for 1 ${t.unit}`, value: t.changePct ? `${t.changePct > 0 ? '+' : ''}${t.changePct}%` : 'Same', bad: (t.changePct ?? 0) > 0 })),
      ]} />
    </Panel>
  );
}
