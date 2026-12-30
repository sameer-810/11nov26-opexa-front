import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { brandFile } from '../../../shared/brand';
import { formatDate, todayLocal } from '../../../shared/format';
import { downloadCsv } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Bar, Board, BoardCard, FormGrid, Lines, List, Panel, SearchBox, Tabs, Two, useWide } from '../../../shared/ui/page';
import { useAction, useData } from '../../inventory/ui';
import { dayMonth, rupees, shortRupees } from '../../invoice/money';
import { salesApi, STAGE_LABEL, type Lead, type LeadStatus } from '../salesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Sales'>;
type ColumnKey = 'new' | 'sent' | 'price' | 'won';
const COLUMNS: { key: ColumnKey; title: string; none: string; statuses: LeadStatus[] }[] = [
  { key: 'new', title: 'New Enquiry', none: 'No new enquiry', statuses: ['new', 'contacted', 'survey'] },
  { key: 'sent', title: 'Quote Sent', none: 'No quotation waiting', statuses: ['quoted'] },
  { key: 'price', title: 'Talking Price', none: 'Nobody is talking price', statuses: ['negotiation'] },
  { key: 'won', title: 'Won', none: 'None won yet', statuses: ['won'] },
];
const WON_SHOWN = 6;
const value = (l: Lead) => l.quotedValue || l.estValue || 0;
const follow = (l: Lead) => (!l.followUpDue || !l.nextFollowUp ? '' : l.nextFollowUp < todayLocal() ? `Follow up (due ${dayMonth(l.nextFollowUp)})` : 'Call today');
const inColumn = (l: Lead, c: (typeof COLUMNS)[number]) => c.statuses.includes(l.status);
const sub = (l: Lead) => (l.status === 'won' ? (l.wonAt ? `Won in ${new Date(l.wonAt).toLocaleDateString('en-IN', { month: 'long' })}` : undefined)
  : l.status === 'quoted' && l.quoteSentAt ? `Quote sent ${dayMonth(l.quoteSentAt)}`
    : l.status === 'negotiation' && l.nextFollowUp && !l.followUpDue ? `Meeting ${dayMonth(l.nextFollowUp)}` : l.contactName || undefined);

// Enquiries as a board: new, quotation sent, talking price, won. Lost ones are listed below.
export function SalesScreen({ navigation }: Props) {
  const phone = !useWide(600);
  const [q, setQ] = useState('');
  const [column, setColumn] = useState<ColumnKey>('new');
  const [list, setList] = useState(false);
  const [allWon, setAllWon] = useState(false);
  const { data, error, reload } = useData(useCallback(async () => { const [leads, sum] = await Promise.all([salesApi.leads(), salesApi.summary()]); return { leads, sum }; }, []));
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const { problem, run } = useAction(() => undefined);
  const back = () => navigation.navigate('Dashboard');
  if (error) return <AppScreen title="Sales" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const text = q.trim().toLowerCase();
  const leads = (data?.leads ?? []).filter((l) => !text || [l.number, l.clientName, l.contactName, l.phone, l.requirement].join(' ').toLowerCase().includes(text));
  const lost = leads.filter((l) => l.status === 'lost');
  const open = (l: Lead) => navigation.navigate('LeadDetail', { id: l.id });
  const action = (l: Lead) => {
    if (l.status === 'won') return {};
    if (l.status === 'negotiation') return { action: 'New Quote', primary: true, onAction: () => navigation.navigate('QuoteForm', { leadId: l.id }) };
    if (l.status === 'quoted') return { action: 'Follow Up', onAction: () => open(l) };
    return l.phone ? { action: 'Call', onAction: () => void Linking.openURL(`tel:${l.phone.replace(/\s/g, '')}`) } : { action: 'Open', onAction: () => open(l) };
  };
  const cards = (c: (typeof COLUMNS)[number]) => {
    const rows = leads.filter((l) => inColumn(l, c));
    const shown = c.key === 'won' && !allWon ? rows.slice(0, WON_SHOWN) : rows;
    return (
      <>
        {shown.map((l) => (
          <BoardCard key={l.id} testID={`sl-row-${l.number}`} title={l.number} line={[l.clientName, value(l) ? shortRupees(value(l)) : ''].filter(Boolean).join(', ')} sub={sub(l)}
            detail={l.status !== 'won' && l.requirement ? [l.requirement] : undefined} bad={follow(l) || undefined} onPress={() => open(l)} {...action(l)} />
        ))}
        {rows.length > shown.length ? <Button title={`Show All ${rows.length}`} variant="ghost" onPress={() => setAllWon(true)} /> : null}
      </>
    );
  };
  const excel = () => run('excel', async () => {
    const ok = downloadCsv(brandFile('sales.csv'), { title: 'Sales', head: ['Enquiry', 'Client', 'Contact', 'Phone', 'What they need', 'Stage', 'Next follow up', 'Value', 'Handled by'], rows: leads.map((l) => [l.number, l.clientName, l.contactName, l.phone, l.requirement, STAGE_LABEL[l.status], l.nextFollowUp ? formatDate(l.nextFollowUp) : '', value(l) || '', l.owner?.name ?? '']) });
    if (!ok) throw new Error('Open this on the web to download the Excel file.');
  });
  const add = <Button title="New Enquiry" icon="plus" onPress={() => navigation.navigate('NewLead')} testID="sl-new" style={phone ? { flex: 1 } : undefined} />;
  const chosen = COLUMNS.find((c) => c.key === column) ?? COLUMNS[0];
  const columns: Column<Lead>[] = [
    { key: 'number', label: 'Enquiry', width: 130, render: (l) => l.number, sort: (l) => l.number },
    { key: 'client', label: 'Client', width: 200, render: (l) => <Two title={l.clientName} sub={l.contactName} />, csv: (l) => l.clientName, sort: (l) => l.clientName },
    { key: 'need', label: 'What They Need', width: 260, render: (l) => l.requirement },
    { key: 'stage', label: 'Stage', width: 130, render: (l) => STAGE_LABEL[l.status], sort: (l) => STAGE_LABEL[l.status] },
    { key: 'next', label: 'Next Follow Up', width: 140, render: (l) => (l.nextFollowUp ? formatDate(l.nextFollowUp) : ''), sort: (l) => l.nextFollowUp ?? '' },
    { key: 'value', label: 'Value', width: 120, align: 'right', render: (l) => (value(l) ? rupees(value(l)) : ''), sort: value },
  ];
  const count = (c: (typeof COLUMNS)[number]) => leads.filter((l) => inColumn(l, c)).length;

  return (
    <AppScreen title="Sales" onBack={list ? () => setList(false) : back} right={phone ? undefined : add} footer={phone ? add : undefined} testID="sales-screen">
      <HubTabs hub="finance" />
      {problem ? <ErrorBanner message={problem} /> : null}
      {(data?.leads.length ?? 0) > 8 ? <Bar><SearchBox value={q} onChange={setQ} placeholder="Client, contact or phone" testID="sl-search" /></Bar> : null}
      {!data ? <ActivityIndicator /> : list ? (
        <>
          <Button title="Back To The Board" variant="outline" onPress={() => setList(false)} testID="sl-board-back" />
          <DataTable exportName="Sales" columns={columns} rows={leads} keyOf={(l) => l.id} onRowPress={open} rowTestID={(l) => `sl-list-${l.number}`} empty="No enquiry here." testID="sl-list" />
        </>
      ) : phone ? (
        <>
          <Tabs label="Stage" value={column} onChange={(v) => setColumn(v as ColumnKey)} options={COLUMNS.map((c) => ({ value: c.key, label: `${c.key === 'new' ? 'New' : c.key === 'sent' ? 'Sent' : c.key === 'price' ? 'Price' : 'Won'} ${count(c)}` }))} testID="sl-stage" />
          {count(chosen) ? cards(chosen) : <List items={[]} empty={chosen.none} />}
        </>
      ) : <Board testID="sl-board" columns={COLUMNS.map((c) => ({ key: c.key, title: c.title, count: count(c), children: cards(c) }))} />}
      {data && !list ? <Button title="See All As A List" variant="ghost" onPress={() => setList(true)} style={{ alignSelf: 'flex-start' }} testID="sl-all" /> : null}
      {lost.length && !list ? <DataTable testID="sl-lost" rows={lost} keyOf={(l) => l.id} rowTestID={(l) => `sl-row-${l.number}`} onRowPress={open} columns={[
        { key: 'client', label: 'Lost', width: 220, render: (l) => l.clientName },
        { key: 'number', label: 'Enquiry', width: 140, render: (l) => l.number },
        { key: 'why', label: 'Why', width: 300, render: (l) => l.lostReason ?? '' },
      ]} /> : null}
      {data ? (
        <Panel title="In Numbers" right={phone ? undefined : <Button title="Download Excel" icon="download" variant="outline" onPress={excel} testID="sl-excel" />}>
          <FormGrid>
            <Lines items={[{ label: 'Open enquiries', value: `${data.sum.openCount}, ${rupees(data.sum.openValue)}`, testID: 'sl-open' }, { label: 'To follow up today', value: String(data.sum.followUpsDue), bad: data.sum.followUpsDue > 0, testID: 'sl-due' }]} />
            <Lines items={[{ label: 'Won this month', value: rupees(data.sum.wonThisMonth), testID: 'sl-won' }, { label: 'Won out of all decided', value: data.sum.winRatePct === null ? 'None yet' : `${data.sum.winRatePct}%`, testID: 'sl-rate' }]} />
          </FormGrid>
        </Panel>
      ) : null}
    </AppScreen>
  );
}
