import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { brandName, formatNumber } from '../../../shared/format';
import { colors } from '../../../shared/designSystem';
import { Lines, Panel, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { receivingApi } from '../../receiving/api/receivingApi';
import type { MaterialRow } from '../../receiving/types';
import { CHART, Legend, PartsBar } from './charts';

const left = (r: MaterialRow) => r.boqQty - r.requested;
const SHOWN = 5;
// Items asked over the BOQ come first, then the ones of which the biggest part is still to ask.
export const toWatch = (rows: MaterialRow[]) => rows.filter((r) => r.boqQty > 0 && left(r) !== 0).sort((a, b) => Number(left(b) < 0) - Number(left(a) < 0) || left(b) / b.boqQty - left(a) / a.boqQty).slice(0, SHOWN);
const ask = (r: MaterialRow) => `${formatNumber(Math.abs(left(r)))} ${left(r) < 0 ? 'Over' : 'Left'}`;

export function ItemsToWatch({ projects, start }: { projects: { id: string; name: string }[]; start: string }) {
  const wide = useWide(900);
  const [id, setId] = useState(start);
  const [rows, setRows] = useState<MaterialRow[] | null>(null);
  useEffect(() => {
    let live = true;
    setRows(null);
    receivingApi.material(id).then((m) => { if (live) setRows(toWatch(m.items)); }).catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [id]);
  const name = brandName(projects.find((p) => p.id === id)?.name);
  const choose = projects.length > 1 ? <View style={styles.choose}><SelectField compact label="Another Project" value={id} onChange={setId} options={projects.map((p) => ({ value: p.id, label: brandName(p.name) }))} testID="watch-project" /></View> : null;
  const none = rows && !rows.length ? <Text style={styles.muted}>Every item of this project is asked, and nothing is over the BOQ.</Text> : null;
  if (!wide) return <Panel title="Items To Watch" note={name} testID="items-to-watch">{none ?? <Lines items={(rows ?? []).map((r) => ({ label: r.description, value: ask(r), bad: left(r) < 0 }))} />}{choose}</Panel>;
  return (
    <Panel footer={choose} testID="items-to-watch">
      <View style={[styles.row, styles.head]}>
        <Text style={[styles.item, styles.title]} accessibilityRole="header">{name}, Items To Watch</Text>
        <View style={styles.flex}><Legend items={[{ label: 'Fixed', color: CHART.billed }, { label: 'At Site', color: CHART.atSite }, { label: 'On The Way', color: CHART.onTheWay }, { label: 'Left To Ask', color: CHART.left }]} /></View>
        <Text style={[styles.qty, styles.th]}>BOQ</Text><Text style={[styles.qty, styles.th]}>To Ask</Text>
      </View>
      {none}
      {(rows ?? []).map((r) => (
        <View key={r.workOrderItemId} style={styles.row} testID={`watch-${r.serialNo}`}>
          <View style={[styles.item, styles.itemRow]}><Text style={styles.no}>{r.serialNo}</Text><Text style={[styles.text, styles.flex]} numberOfLines={2}>{r.description}</Text></View>
          <View style={styles.flex}>
            <PartsBar total={Math.max(r.boqQty, r.installed + Math.max(0, r.atSite) + r.inTransit)} parts={[{ value: r.installed, color: CHART.billed }, { value: r.atSite, color: CHART.atSite }, { value: r.inTransit, color: CHART.onTheWay }]}
              label={`${formatNumber(r.installed)} fixed, ${formatNumber(r.atSite)} at site, ${formatNumber(r.inTransit)} on the way, of ${formatNumber(r.boqQty)} ${r.unit}`} />
          </View>
          <Text style={[styles.qty, styles.text]}>{formatNumber(r.boqQty)} {r.unit}</Text>
          <Text style={[styles.qty, styles.no, left(r) < 0 && styles.bad]}>{ask(r)}</Text>
        </View>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  choose: { minWidth: 240 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 18, minHeight: 60, borderTopWidth: 1, borderColor: CHART.left },
  head: { minHeight: 40, borderTopWidth: 0 },
  item: { width: 270 },
  itemRow: { flexDirection: 'row', gap: 12 },
  title: { fontSize: 15.5, fontWeight: '600', color: '#3C4A63' },
  no: { minWidth: 34, fontSize: 15.5, fontWeight: '600', color: colors.text },
  text: { fontSize: 15.5, color: colors.text },
  th: { fontSize: 15, color: '#3C4A63' },
  qty: { width: 100, textAlign: 'right' },
  bad: { color: colors.danger },
  muted: { fontSize: 14, color: colors.textMuted },
});
