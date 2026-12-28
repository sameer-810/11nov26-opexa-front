import { useEffect, useState } from 'react';
import { formatNumber as n } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Panel, Two } from '../../../shared/ui/page';
import { projectApi } from '../api/projectApi';
import type { SiteStockRow } from '../types';

const other = (r: SiteStockRow) => ([['Bought nearby', r.purchased], ['Moved in', r.transferredIn], ['Moved out', r.transferredOut], ['Corrected', r.adjusted]] as [string, number][])
  .filter(([, v]) => v).map(([label, v]) => `${label} ${n(v)}`).join(', ');

// The project's own store: what came, what was used and what is there now.
export function SiteStockPanel({ projectId }: { projectId: string }) {
  const [rows, setRows] = useState<SiteStockRow[] | null>(null);
  useEffect(() => { projectApi.stock(projectId).then(setRows).catch(() => setRows([])); }, [projectId]);
  const name = (r: SiteStockRow) => `${r.serialNo ? `${r.serialNo}. ` : ''}${r.name}`;
  const columns: Column<SiteStockRow>[] = [
    { key: 'item', label: 'Material', width: 300, render: (r) => <Two title={name(r)} sub={other(r)} />, csv: name },
    { key: 'received', label: 'Received', width: 100, align: 'right', render: (r) => n(r.received) },
    { key: 'issued', label: 'Given Out', width: 100, align: 'right', render: (r) => n(r.issued) },
    { key: 'consumed', label: 'Fixed', width: 90, align: 'right', render: (r) => n(r.consumed) },
    { key: 'returned', label: 'Sent Back', width: 105, align: 'right', render: (r) => n(r.returned) },
    { key: 'onHand', label: 'In Store Now', width: 130, align: 'right', render: (r) => `${n(r.onHand)} ${r.unit}` },
  ];
  return (
    <Panel title="Project Store" note={rows && !rows.length ? 'Nothing in the project store yet.' : undefined} flush={Boolean(rows?.length)} testID="site-stock">
      {rows?.length ? (
        <DataTable columns={columns} rows={rows} keyOf={(r) => r.materialId} testID="site-stock-table" rowTestID={(r) => `site-stock-${r.serialNo ?? r.code}`} compactBelow={600}
          phoneRow={(r) => ({ title: name(r), sub: [`Received ${n(r.received)}, fixed ${n(r.consumed)}, sent back ${n(r.returned)}`, other(r)].filter(Boolean).join(', '), right: `${n(r.onHand)} ${r.unit}` })} />
      ) : null}
    </Panel>
  );
}
