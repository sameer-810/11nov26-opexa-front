import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { formatNumber, parseNumber } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { FromTo, Panel, Row, Split, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, QtyBox, type Act } from '../blocks';

export type CountRow = { id: string; code: string; name: string; type?: string; unit: string; sent: number; good: string; broken: string; remark: string; error?: string };
export type CountPatch = Partial<Pick<CountRow, 'good' | 'broken' | 'remark'>>;
type Props = {
  title: string; subtitle?: string; onBack: () => void; testID: string; actions: Act[]; right?: ReactNode;
  from: string; to: string; text: string; words: { sent: string; good: string };
  rows: CountRow[]; editing: boolean; onChange: (id: string, patch: CountPatch) => void; withBroken: boolean;
  // testIDs: `${ids.good}-${code}`, `${ids.broken}-${code}`, `${ids.remark}-${code}`, `${ids.row}-${code}`, `${ids.result}-${code}`.
  // remark left out: what is short is not written line by line.
  ids: { good: string; broken: string; remark?: string; row: string; result: string };
  // brokenInside: the broken ones are part of what came. check: the heading of the result column, '' hides it.
  brokenInside?: boolean; check?: string; okWord?: string;
  problem?: string; problemID?: string; top?: ReactNode; side: ReactNode; children?: ReactNode;
};
const num = (v: string) => parseNumber(v) ?? 0;

// Short, extra and broken in words. Before anything is written the line is still to be counted.
export function countResult(r: CountRow, brokenInside = false): { label: string; ok: boolean } | null {
  if (parseNumber(r.good) === null) return null;
  const gap = Number((r.sent - num(r.good) - (brokenInside ? 0 : num(r.broken))).toFixed(3));
  const parts = [gap > 0 ? `${formatNumber(gap)} Short` : '', gap < 0 ? `${formatNumber(-gap)} Extra` : '', num(r.broken) ? `${formatNumber(num(r.broken))} Broken` : ''].filter(Boolean);
  return { label: parts.join(', ') || 'Good', ok: !parts.length };
}

// Counting what came against a challan: the items on the left, where the material is on the right.
export function CountPage({ title, subtitle, onBack, testID, actions, right, from, to, text, words, rows, editing, onChange, withBroken, ids, problem, problemID, top, side, children, brokenInside = false, check = 'Check', okWord = 'Good' }: Props) {
  const nav = useEnterNav();
  const table = useWide(700);
  const look = (r: CountRow) => (check ? countResult(r, brokenInside) : null);
  const at = (r: CountRow) => rows.indexOf(r);
  const result = (r: CountRow) => {
    const x = look(r);
    return <StatusChip label={!x ? 'Not Yet' : x.ok ? okWord : x.label} tone={!x ? 'neutral' : x.ok ? 'success' : 'danger'} testID={`${ids.result}-${r.code}`} />;
  };
  const good = (r: CountRow) => (editing
    ? <QtyBox {...nav.cell(at(r), 0)} label={`Good quantity received for ${r.code}. ${r.name}, in ${r.unit}`} value={r.good} onChangeText={(v) => onChange(r.id, { good: v })} bad={look(r)?.ok === false} testID={`${ids.good}-${r.code}`} />
    : <Text style={[b.bold, b.right]}>{r.good === '' ? '-' : formatNumber(num(r.good))}</Text>);
  const broken = (r: CountRow) => <QtyBox {...nav.cell(at(r), 1)} label={`Damaged quantity for ${r.code}. ${r.name}`} value={r.broken} placeholder="0" onChangeText={(v) => onChange(r.id, { broken: v })} testID={`${ids.broken}-${r.code}`} />;
  const columns: Column<CountRow>[] = [
    { key: 'item', label: 'Item', width: 240, render: (r) => <View><Text style={b.text}>{r.name}</Text>{r.error ? <Text style={b.bad}>{r.error}</Text> : null}</View> },
    { key: 'type', label: 'Type', width: 90, hidden: !rows.some((r) => r.type), render: (r) => r.type ?? '' },
    { key: 'sent', label: words.sent, width: 110, align: 'right', render: (r) => `${formatNumber(r.sent)} ${r.unit}` },
    { key: 'good', label: words.good, width: 100, align: 'right', render: good },
    { key: 'broken', label: brokenInside ? 'Of These, Broken' : 'Broken', width: 100, align: 'right', hidden: !withBroken, render: (r) => (editing ? broken(r) : formatNumber(num(r.broken))) },
    { key: 'check', label: check, width: 110, hidden: !check, render: result },
  ];
  const wrong = rows.filter((r) => look(r)?.ok === false);

  return (
    <ActionPage title={title} subtitle={subtitle} onBack={onBack} testID={testID} actions={actions} right={right}>
      {top}
      {problem ? <ErrorBanner message={problem} testID={problemID} /> : null}
      <FromTo from={table ? from : from.replace('Project Store', 'Store')} to={table ? to : to.replace('Project Store', 'Store')} text={text} />
      <Split
        main={(
          <>
            <DataTable testID="count-items" columns={columns} rows={rows} keyOf={(r) => r.id} rowTestID={(r) => `${ids.row}-${r.code}`}
              phoneRow={(r) => ({ title: r.name, sub: `${formatNumber(r.sent)} ${r.unit} on challan`, right: editing ? good(r) : check ? result(r) : `${formatNumber(num(r.good))} ${r.unit}`, extra: <>{r.error ? <Text style={b.bad}>{r.error}</Text> : null}{editing && withBroken && brokenInside ? <View style={b.between}><Text style={b.small}>Of these, broken</Text>{broken(r)}</View> : null}</> })} />
            {ids.remark ? wrong.map((r) => (
              <Panel key={r.id} testID={`${ids.remark}-line-${r.code}`}>
                <View style={b.between}><Text style={b.bad}>{look(r)?.label}</Text><Text style={[b.text, b.shrink]}>{r.name}</Text></View>
                {editing ? (
                  <Row>
                    {withBroken && !table ? <View style={b.half}><TextField label="How Many Are Broken" value={r.broken} onChangeText={(v) => onChange(r.id, { broken: v })} keyboardType="decimal-pad" placeholder="0" testID={`${ids.broken}-${r.code}`} /></View> : null}
                    <View style={b.half}><TextField {...nav.cell(at(r), 2)} label="What Is Wrong" value={r.remark} onChangeText={(v) => onChange(r.id, { remark: v })} placeholder="Example: box crushed" maxLength={200} testID={`${ids.remark}-${r.code}`} /></View>
                  </Row>
                ) : r.remark ? <Text style={b.small}>{r.remark}</Text> : null}
              </Panel>
            )) : null}
            {children}
          </>
        )}
        side={side}
      />
    </ActionPage>
  );
}
