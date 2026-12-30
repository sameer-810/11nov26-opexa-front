import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Board, BoardCard, List, Panel, QuickLinks, SearchBox, Two, useWide } from '../../../shared/ui/page';
import { Skeleton } from '../../../shared/ui/Skeleton';
import { materialApi } from '../../material/api/materialApi';
import type { MaterialReturn } from '../../material/types';
import { projectApi } from '../../project/api/projectApi';
import { inventoryApi } from '../api/inventoryApi';
import { ActionPage, b } from '../blocks';
import type { StockRow } from '../types';
import { useData } from '../ui';
import { ReceiptSettings } from './ReceiptSettings';

type Item = { id: string; code: string; name: string; unit: string; inStore: number; free: number };
type Card = { key: string; title: string; line: string; items: string[]; action: string; open: () => void };
type Props = { go: (tab?: string) => void; more: { label: string; onPress: () => void; testID: string }[] };

const qty = (n: number, unit: string) => `${formatNumber(n)} ${unit}`;
// On its way to the main store: sent with a return challan, or an older return that waits to be confirmed.
const comingBack = (r: MaterialReturn) => r.type === 'store' && (r.status === 'dispatched' || (r.status === 'pending' && r.flow !== 'routed'));

function byMaterial(rows: StockRow[]): Item[] {
  const all = new Map<string, Item>();
  for (const r of rows) {
    const i = all.get(r.materialId) ?? { id: r.materialId, code: r.code, name: r.name, unit: r.unit, inStore: 0, free: 0 };
    all.set(r.materialId, { ...i, inStore: i.inStore + r.onHand, free: i.free + r.available });
  }
  return [...all.values()].filter((i) => i.inStore > 0);
}

// The company's own store: what is coming back, what is lying here, and what has to go out.
export function StoreBoard({ go, more }: Props) {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const wide = useWide(900);
  const [q, setQ] = useState('');
  const [list, setList] = useState(true); // coming and going as one sheet; false shows the board
  const fetcher = useCallback(async () => {
    const [stock, returns, transfers, tools, projects] = await Promise.all([
      inventoryApi.stock({ kind: 'warehouse' }), materialApi.returns().catch(() => []), inventoryApi.transfers({ status: 'approved' }).catch(() => []), inventoryApi.tools().catch(() => []), projectApi.list().catch(() => []),
    ]);
    return { items: byMaterial(stock), returns, transfers: transfers.filter((t) => t.status === 'approved'), tools, projects };
  }, []);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));

  const project = (id?: string | null) => data?.projects.find((p) => p.id === id)?.name ?? '';
  const coming: Card[] = [
    ...(data?.returns ?? []).filter(comingBack).map((r) => ({ key: r.number, title: `Return Challan ${r.challanNo || r.number}`, line: r.projectName ?? '', items: r.lines.map((l) => `${qty(l.qtyDispatched ?? l.qty, l.unit)} ${l.description}`), action: 'Count', open: () => navigation.navigate('ReturnDetail', { id: r.id }) })),
    ...(data?.tools ?? []).filter((t) => t.holder?.returningAt).map((t) => ({ key: t.code, title: t.name, line: project(t.holder?.projectId), items: [`Tool ${t.code}, with ${t.holder?.name}`], action: 'Count', open: () => go('tools') })),
  ];
  const going: Card[] = (data?.transfers ?? []).map((t) => ({
    key: t.number, title: t.lines.length === 1 ? t.lines[0].name : `${t.lines.length} Items`, line: project(t.to.id) || 'Another store',
    items: t.lines.map((l) => (t.lines.length === 1 ? qty(l.qty, l.unit) : `${qty(l.qty, l.unit)} ${l.name}`)), action: 'Send', open: () => go(`send-${t.id}`),
  }));
  const mayWork = can(user, PERMS.STORE_MANAGE) || can(user, PERMS.SETTINGS_MANAGE);
  const items = (data?.items ?? []).filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  const history = (i: Item) => navigation.navigate('MaterialHistory', { id: i.id });
  const columns: Column<Item>[] = [
    { key: 'name', label: 'Item', width: 220, render: (i) => i.name, sort: (i) => i.name },
    { key: 'in', label: 'In Store', width: 100, align: 'right', render: (i) => qty(i.inStore, i.unit), sort: (i) => i.inStore },
    { key: 'free', label: 'Free', width: 80, align: 'right', render: (i) => (i.free > 0 ? formatNumber(i.free) : 'None'), sort: (i) => i.free, textStyle: () => ({ fontWeight: '600' }) },
  ];
  const cards = (list: Card[], id: string) => list.map((c, n) => <BoardCard key={c.key} title={c.title} line={c.line} sub={c.items.join(', ')} action={mayWork ? c.action : 'Open'} primary={mayWork && n === 0} onAction={c.open} testID={`${id}-${c.key}`} />);
  const rows = (list: Card[], id: string, primary: boolean) => list.map((c) => ({ key: c.key, title: c.title, sub: [c.items.join(', '), c.line].filter(Boolean).join(', '), testID: `${id}-${c.key}`, right: <Button title={mayWork ? c.action : 'Open'} variant={primary && mayWork ? 'primary' : 'outline'} onPress={c.open} testID={`${id}-${c.key}-action`} /> }));
  const search = (data?.items.length ?? 0) > 8 ? <SearchBox label="Search an item" value={q} onChange={setQ} testID="main-search" /> : null;
  const itemSheet = <DataTable columns={columns} rows={items} keyOf={(i) => i.id} onRowPress={history} rowTestID={(i) => `main-item-${i.code}`} testID="main-items" empty="Nothing in the main store." toolbar={search} />;
  type Move = Card & { side: string };
  const moves: Move[] = [...coming.map((c) => ({ ...c, side: 'Coming Back' })), ...going.map((c) => ({ ...c, side: 'Going Out' }))];
  const moveCols: Column<Move>[] = [
    { key: 'side', label: 'Where It Is', width: 130, render: (c) => c.side, sort: (c) => c.side },
    { key: 'title', label: 'What', width: 220, render: (c) => <Two title={c.title} sub={c.line} />, csv: (c) => [c.title, c.line].filter(Boolean).join(', '), sort: (c) => c.title },
    { key: 'items', label: 'Material', width: 300, render: (c) => c.items.join(', ') },
    { key: 'act', label: '', width: 110, align: 'right', noExport: true, render: (c) => <Button title={mayWork ? c.action : 'Open'} variant="outline" onPress={c.open} testID={`${c.side === 'Going Out' ? 'going' : 'coming'}-${c.key}-action`} /> },
  ];

  return (
    <ActionPage title="Main Store" onBack={() => navigation.navigate('Dashboard')} testID="store-screen" actions={[
      { title: 'Count Stock', icon: 'clipboard', onPress: () => go('counts'), testID: 'store-tab-counts' },
      { title: 'Return Challans', icon: 'undo', onPress: () => navigation.navigate('Returns'), testID: 'store-return' },
    ]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <Skeleton kind="board" /> : null}
      {data && list ? (
        <>
          <Button title="Show As Board" variant="outline" onPress={() => setList(false)} style={b.self} testID="store-board-back" />
          <DataTable columns={moveCols} rows={moves} keyOf={(c) => c.key} testID="store-moves" onRowPress={(c) => c.open()} empty="Nothing is coming back or going out now." exportName="Coming and going" />
          {itemSheet}
        </>
      ) : null}
      {data && !list && wide ? (
        <Board testID="store-board" columns={[
          { key: 'coming', title: 'Coming Back', note: 'Returned by project stores', count: coming.length, children: cards(coming, 'coming') },
          { key: 'in', title: 'In Main Store', note: 'What we have. Press an item to see its history', count: data.items.length, flex: 1.55, children: itemSheet },
          { key: 'going', title: 'Going Out', note: 'Asked by projects, to be sent', count: going.length, children: cards(going, 'going') },
        ]} />
      ) : null}
      {data && !list && !wide ? (
        <>
          <List title="Coming Back" items={rows(coming, 'coming', false)} empty="Nothing is coming back now." />
          <List title="Going Out" items={rows(going, 'going', true)} empty="Nothing to send now." />
          {itemSheet}
        </>
      ) : null}
      {data && !list ? <Button title="Show As Sheet" variant="ghost" onPress={() => setList(true)} style={b.self} testID="store-list" /> : null}
      {data || error ? <Panel title="More" testID="store-more">
        <QuickLinks items={[{ label: 'Tools', onPress: () => go('tools'), testID: 'store-tab-tools' }, ...more, { label: 'Challans', onPress: () => navigation.navigate('Challans'), testID: 'store-receive' }]} label="More about the store" />
        {can(user, PERMS.SETTINGS_MANAGE) ? <ReceiptSettings /> : null}
      </Panel> : null}
    </ActionPage>
  );
}
