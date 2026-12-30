import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, glass, radius } from '../../../shared/designSystem';
import { formatDateTime, formatNumber } from '../../../shared/format';
import type { Grid } from '../../../shared/tableExport';
import { dayMonth } from '../stage';
import type { IssueLine, IssueSheet as Sheet, RequestIssue } from '../types';
import { nonBoqLast } from './mrLines';

const n = (v: number | null) => (v === null ? '—' : formatNumber(v));
const zero = (v: number) => (v ? formatNumber(v) : '—');
// What happened to an issue after it was given.
const after = (x: RequestIssue) => (x.cancelled ? 'Cancelled' : [x.acceptance === 'pending' ? 'Not accepted yet' : '', x.qtyReturned ? `${formatNumber(x.qtyReturned)} returned` : ''].filter(Boolean).join(', '));
const giving = (l: IssueLine) => l.canGive && l.leftInStore > 0;
const ordered = (s: Sheet) => nonBoqLast(s.lines, (l) => !l.workOrderItemId);

// The sheet as plain rows, for Excel and PDF.
export function issueGrid(s: Sheet): Grid {
  const issues = Array.from({ length: s.issueCount }, (_, i) => i);
  return {
    title: `${s.number}, received and given`,
    head: ['No.', 'Material', 'Unit', 'Ordered', ...s.lots.map((l) => `Delivery ${l.no}`), 'Total Received', ...issues.flatMap((i) => [`Issue ${i + 1} Qty`, `Issue ${i + 1} Given To`, `Issue ${i + 1} Date`]), 'Total Given', 'Left In Store', 'BOQ Qty', 'Execution Qty', 'Left In BOQ'],
    rows: ordered(s).map((l, i) => [i + 1, `${l.serialNo} ${l.description}${l.workOrderItemId ? '' : ' (Non-BOQ)'}`, l.unit, l.ordered, ...l.lots, l.received,
      ...issues.flatMap((k) => { const x = l.issues[k]; return x ? [x.qty, `${x.person}, ${x.contractor}`, formatDateTime(x.at)] : ['', '', '']; }), l.given, l.leftInStore, l.boqQty ?? '', l.executionQty ?? '', l.leftInBoq ?? '']),
  };
}

type Props = { sheet: Sheet; onGive: (itemId: string) => void };

// One request from order to site: what each lot brought, then Issue 1, Issue 2 ... with who took it, how much and when,
// what is left in the project store, and what is left in the BOQ.
export function IssueSheet({ sheet, onGive }: Props) {
  const [sel, setSel] = useState<{ line: string; issue: number } | null>(null);
  const line = sheet.lines.find((l) => l.lineId === sel?.line) ?? sheet.lines.find((l) => l.issues.length) ?? sheet.lines[0];
  if (!line) return null;
  const picked = sel ? line.issues[sel.issue] : undefined;
  const columns = Math.max(1, ...sheet.lines.map((l) => l.issues.length + (giving(l) ? 1 : 0)));
  const lotW = Math.max(1, sheet.lots.length) * W.lot + W.num;
  const bands: [string, number, string][] = [['REQUEST', W.no + W.item + W.unit + W.num, '#D6EEF5'], ['RECEIVED', lotW, '#FDF0C4'], ['GIVEN TO CONTRACTOR', columns * W.issue + W.num, '#DDF5E4'], ['STORE', W.num, '#ECEEF2'], ['BOQ', W.num * 2 + W.exec, '#DFE8F6']];
  const head: [string, number, boolean?][] = [['No.', W.no], ['Material', W.item], ['Unit', W.unit], ['Ordered', W.num, true],
    ...(sheet.lots.length ? sheet.lots.map((l): [string, number, boolean] => [`Delivery ${l.no}\n${dayMonth(l.date)}`, W.lot, true]) : [['Delivery 1', W.lot, true] as [string, number, boolean]]), ['Total', W.num, true],
    ...Array.from({ length: columns }, (_, i): [string, number] => [`Issue ${i + 1}`, W.issue]), ['Total Given', W.num, true], ['Left In Store', W.num, true], ['BOQ Qty', W.num, true], ['Execution Qty', W.exec, true], ['Left In BOQ', W.num, true]];
  const num = (v: string, w: number, bold = false) => <View role="cell" style={[styles.cell, styles.calc, { width: w }]}><Text style={[styles.text, styles.right, bold && styles.bold]}>{v}</Text></View>;
  return (
    <View style={styles.gap} testID="issue-sheet">
      <View style={styles.wrap}>
        <View style={styles.bar} accessibilityLiveRegion="polite" testID="issue-bar">
          <Text style={styles.small}>{picked && sel ? `Issue ${sel.issue + 1} · ${line.description}` : 'Press an issue to read it here'}</Text>
          {picked ? <Text style={[styles.text, styles.flex]}>{formatNumber(picked.qty)} {line.unit}, {picked.person}, {picked.contractor}{picked.mobile ? `, ${picked.mobile}` : ''}</Text> : <View style={styles.flex} />}
          {picked ? <Text style={styles.small}>{formatDateTime(picked.at)}, given by {picked.givenBy || 'the project store'}</Text> : null}
        </View>
        <ScrollView horizontal accessibilityLabel={`${sheet.number}: received and given`}>
          <View role="table">
            <View style={styles.tr}>{bands.map(([t, w, bg]) => <Text key={t} style={[styles.band, { width: w, backgroundColor: bg }]} numberOfLines={1}>{t}</Text>)}</View>
            <View style={styles.tr} role="row">{head.map(([t, w, right], i) => <Text key={i} role="columnheader" style={[styles.th, { width: w }, right && styles.right]}>{t}</Text>)}</View>
            {ordered(sheet).map((l, i) => (
              <View key={l.lineId} style={[styles.tr, l.lineId === line.lineId && sel && styles.rowOn]} role="row" testID={`issue-row-${l.serialNo || i + 1}`}>
                <View role="cell" style={[styles.cell, { width: W.no }]}><Text style={styles.text}>{i + 1}</Text></View>
                <View role="cell"><Pressable style={[styles.cell, styles.flex, { width: W.item }]} onPress={() => setSel({ line: l.lineId, issue: 0 })} accessibilityRole="button" accessibilityLabel={`${l.serialNo} ${l.description}, show its issues`}><Text style={styles.text}>{l.serialNo} {l.description}</Text>{l.workOrderItemId ? null : <Text style={[styles.small, styles.semi]}>Non-BOQ</Text>}</Pressable></View>
                <View role="cell" style={[styles.cell, { width: W.unit }]}><Text style={styles.text}>{l.unit}</Text></View>
                <View role="cell" style={[styles.cell, { width: W.num }]}><Text style={[styles.text, styles.right]}>{formatNumber(l.ordered)}</Text></View>
                {(l.lots.length ? l.lots : [0]).map((q, k) => <View key={k}>{num(zero(q), W.lot)}</View>)}
                {num(formatNumber(l.received), W.num, true)}
                {Array.from({ length: columns }, (_, k) => {
                  const x = l.issues[k];
                  const on = sel?.line === l.lineId && sel.issue === k && Boolean(x);
                  if (x) return (
                    <View key={k} role="cell"><Pressable onPress={() => setSel({ line: l.lineId, issue: k })} style={[styles.cell, { width: W.issue }, on && styles.cellOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityHint={`Issue ${k + 1}, ${formatNumber(x.qty)} ${l.unit}, ${x.person}, ${x.contractor}, ${formatDateTime(x.at)}`} testID={`issue-${l.serialNo}-${k + 1}`}>
                      <Text style={[styles.text, styles.bold]}>{formatNumber(x.qty)} {l.unit}</Text>
                      <Text style={[styles.text, styles.semi]} numberOfLines={1}>{x.person}</Text>
                      <Text style={styles.text} numberOfLines={1}>{x.contractor}</Text>
                      <Text style={styles.small} numberOfLines={1}>{formatDateTime(x.at)}</Text>
                      {after(x) ? <Text style={styles.small} numberOfLines={1}>{after(x)}</Text> : null}
                    </Pressable></View>
                  );
                  if (k === l.issues.length && giving(l)) return (
                    <View key={k} role="cell"><Pressable onPress={() => onGive(l.workOrderItemId ?? '')} style={[styles.cell, { width: W.issue }]} accessibilityRole="button" accessibilityLabel={`+ Give ${l.description}, Issue ${k + 1}`} testID={`issue-give-${l.serialNo}`}><Text style={styles.give}>+ Give</Text></Pressable></View>
                  );
                  return <View key={k} role="cell" style={[styles.cell, { width: W.issue }]}><Text style={styles.small}>—</Text></View>;
                })}
                {num(formatNumber(l.given), W.num, true)}{num(formatNumber(l.leftInStore), W.num)}{num(n(l.boqQty), W.num)}{num(n(l.executionQty), W.exec)}
                <View role="cell" style={[styles.cell, { width: W.num }]}><Text style={[styles.text, styles.right, styles.bold]}>{n(l.leftInBoq)}</Text></View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <View style={styles.below}>
        <ScrollView horizontal style={styles.history} contentContainerStyle={styles.fill}><View style={[styles.wrap, styles.list]} testID="issue-list">
          <View style={styles.lr}>{[line.description, 'Who Took It', 'Date And Time', 'Given', 'Left In Store', 'Left In BOQ'].map((t, i) => <Text key={i} style={[styles.lth, i > 2 ? styles.lnum : styles.lcol]} numberOfLines={1}>{t}</Text>)}</View>
          {line.issues.map((x, i) => (
            <View key={x.id + i} style={[styles.lr, styles.lrow]}>
              <Text style={[styles.ltd, styles.lcol]}>Issue {i + 1}{after(x) ? `, ${after(x)}` : ''}</Text><Text style={[styles.ltd, styles.lcol]}>{x.person}, {x.contractor}</Text><Text style={[styles.ltd, styles.lcol]}>{formatDateTime(x.at)}</Text>
              <Text style={[styles.ltd, styles.lnum]}>{formatNumber(x.qty)} {line.unit}</Text><Text style={[styles.ltd, styles.lnum]}>{formatNumber(x.leftInStore)} {line.unit}</Text><Text style={[styles.ltd, styles.lnum, styles.bold]}>{n(x.leftInBoq)} {x.leftInBoq === null ? '' : line.unit}</Text>
            </View>
          ))}
          {!line.issues.length ? <Text style={[styles.ltd, styles.pad]}>Nothing given yet.</Text> : null}
        </View></ScrollView>
        <View style={[styles.wrap, styles.joined]}><Text style={styles.ltd}><Text style={styles.bold}>Project Store and this page are joined.</Text> Give from either page. It shows here as the next issue.</Text></View>
      </View>
    </View>
  );
}

const W = { no: 40, item: 170, unit: 50, num: 72, exec: 84, lot: 56, issue: 134 };
const edge = '#D5DCE6';
const styles = StyleSheet.create({
  gap: { gap: 12 },
  flex: { flex: 1 },
  wrap: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, minHeight: 38, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: edge },
  tr: { flexDirection: 'row' },
  band: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textAlign: 'center', paddingVertical: 7, color: colors.primaryDark, borderRightWidth: 1, borderColor: edge },
  th: { fontSize: 13, fontWeight: '600', paddingHorizontal: 7, paddingVertical: 8, color: colors.text, backgroundColor: colors.surfaceAlt, borderRightWidth: 1, borderBottomWidth: 1, borderColor: edge },
  cell: { minHeight: 78, height: '100%', justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 5, borderRightWidth: 1, borderBottomWidth: 1, borderColor: edge },
  calc: { backgroundColor: '#F7F8FA' },
  rowOn: { backgroundColor: '#F2FAFC' },
  cellOn: { borderWidth: 2, borderColor: '#007FA3', backgroundColor: colors.surface },
  text: { fontSize: 13.5, lineHeight: 18, color: colors.text },
  small: { fontSize: 13, lineHeight: 17, color: colors.textMuted },
  semi: { fontWeight: '600' },
  bold: { fontWeight: '700' },
  right: { textAlign: 'right' },
  give: { fontSize: 14.5, fontWeight: '700', color: colors.primary },
  below: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' },
  history: { flexGrow: 1, flexShrink: 1, flexBasis: 560, maxWidth: '100%' },
  fill: { minWidth: '100%' },
  list: { flex: 1, minWidth: 560 },
  joined: { width: 260, padding: 14 },
  lr: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  lrow: { borderTopWidth: 1, borderColor: glass.line },
  lth: { fontSize: 14, color: colors.textMuted },
  ltd: { fontSize: 14.5, lineHeight: 20, color: colors.text },
  lcol: { flex: 1 },
  lnum: { width: 96, textAlign: 'right' },
  pad: { padding: 14 },
});
