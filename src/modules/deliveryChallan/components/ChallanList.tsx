import { formatDate, formatNumber } from '../../../shared/format';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { CHALLAN_STATUS, type DeliveryChallan } from '../types';

type Props = { items: DeliveryChallan[]; onOpen: (dc: DeliveryChallan) => void; showRequest?: boolean; testID?: string };

// Challan rows on the shared DataTable (P10): number, date, request, supplier and what came on it.
export function ChallanList({ items, onOpen, showRequest = false, testID = 'dc-list' }: Props) {
  const cols: Column<DeliveryChallan>[] = [
    { key: 'number', label: 'DC', width: 110, render: (dc) => dc.number, sort: (dc) => dc.number },
    { key: 'date', label: 'Date', width: 100, render: (dc) => formatDate(dc.date), sort: (dc) => dc.date },
    { key: 'request', label: 'Request', width: 220, hidden: !showRequest, render: (dc) => `${dc.requisitionNumber ?? ''} · ${dc.projectCode ?? ''} ${dc.projectName ?? ''}`, sort: (dc) => dc.requisitionNumber ?? '' },
    { key: 'supplier', label: 'Supplier', width: 180, render: (dc) => dc.supplierName || '—', sort: (dc) => dc.supplierName ?? '' },
    { key: 'vendorChallan', label: 'Supplier challan', width: 140, render: (dc) => dc.vendorChallanNo || '—' },
    { key: 'lines', label: 'Items', width: 260, render: (dc) => dc.lines.map((l) => `${l.serialNo} × ${formatNumber(l.qty)} ${l.unit}`).join(', ') },
    { key: 'status', label: 'Status', width: 190, render: (dc) => <StatusChip label={CHALLAN_STATUS[dc.status].label} tone={CHALLAN_STATUS[dc.status].tone} testID={`dc-status-${dc.number}`} />, sort: (dc) => dc.status },
  ];
  return <DataTable exportName="Delivery challans" columns={cols} rows={items} keyOf={(dc) => dc.id} testID={testID} serial rowTestID={(dc) => `dc-${dc.number}`} onRowPress={onOpen} />;
}
