import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type DimensionValue } from 'react-native';
import { colors, palette, radius } from '../../../shared/designSystem';
import { formatNumber, parseNumber } from '../../../shared/format';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { useWide } from '../../../shared/ui/page';
import { dayMonth, lateBy } from '../stage';
import type { IssueSheet, Requisition, RequisitionLine } from '../types';

export type LotEntry = { qty: string; bad: string; reason: string }; // bad: came but was not taken, with the reason
export const emptyEntry: LotEntry = { qty: '', bad: '', reason: '' };
type Props = {
  req: Requisition; lines: RequisitionLine[]; lots: IssueSheet['lots']; lotNo: number; came: (lineId: string, lot: number) => number;
  most: (l: RequisitionLine) => number; value: Record<string, LotEntry>; onChange: (lineId: string, v: LotEntry) => void; errors: Record<string, string>;
};

// What came in each lot, with the boxes of today's lot. Enter moves from box to box, line after line.
export function LotSheet({ req, lines, lots, lotNo, came, most, value, onChange, errors }: Props) {
  const nav = useEnterNav();
  const phone = !useWide(700);
  const roomy = useWide(1600);
  const [at, setAt] = useState((lines.find((l) => most(l) > 0) ?? lines[0])?.id ?? '');
  const late = lateBy(req) > 0;
  const rows = lines.map((l) => {
    const v = value[l.id] ?? emptyEntry;
    const now = parseNumber(v.qty) ?? 0;
    const asked = l.qtyApproved ?? l.qtyRequested;
    const got = (l.received ?? 0) + now;
    const left = Math.max(0, (l.pending ?? 0) - now);
    const status: [string, 'good' | 'wait' | 'bad'] = left <= 0 ? ['All Received', 'good'] : got > 0 ? ['Part Received', 'wait'] : [late ? 'Not Come, Late' : 'Not Come', 'bad'];
    return { l, v, asked, got, left, status, able: most(l) > 0 };
  });
  const box = (r: typeof rows[number], i: number, style: object) => (
    <TextInput {...nav.cell(i, 0)} value={r.v.qty} onChangeText={(qty) => onChange(r.l.id, { ...r.v, qty })} onFocus={() => setAt(r.l.id)} inputMode="decimal" keyboardType="decimal-pad" editable={r.able} placeholder={phone ? '0' : ''} placeholderTextColor={colors.textMuted}
      style={[style, !r.able && s.off, at === r.l.id && r.able && s.boxOn, errors[r.l.id] ? s.boxBad : null]} accessibilityLabel={`${r.l.description}, received in lot ${lotNo}, ${r.l.unit}`} testID={`mr-recv-qty-${r.l.serialNo}`} />
  );
  const badBox = (r: typeof rows[number], i: number, style: object) => (
    <TextInput {...nav.cell(i, 1)} value={r.v.bad} onChangeText={(bad) => onChange(r.l.id, { ...r.v, bad })} onFocus={() => setAt(r.l.id)} inputMode="decimal" keyboardType="decimal-pad" editable={r.able} placeholder={phone ? '0' : ''} placeholderTextColor={colors.textMuted}
      style={[style, !r.able && s.off]} accessibilityLabel={`${r.l.description}, wrong or broken, sent back, ${r.l.unit}`} testID={`mr-recv-rej-${r.l.serialNo}`} />
  );
  const extra = (r: typeof rows[number], i: number) => (
    <>
      {(parseNumber(r.v.bad) ?? 0) > 0 ? <TextInput {...nav.cell(i, 2)} value={r.v.reason} onChangeText={(reason) => onChange(r.l.id, { ...r.v, reason })} placeholder="Why it was not taken" placeholderTextColor={colors.textMuted} maxLength={300} style={s.reason} accessibilityLabel={`Why ${r.l.description} was not taken`} testID={`mr-recv-rej-reason-${r.l.serialNo}`} /> : null}
      {(r.l.awaitingConfirmation ?? 0) > 0 ? <Text style={s.small} testID={`mr-recv-awaiting-${r.l.serialNo}`}>{formatNumber(r.l.awaitingConfirmation ?? 0)} waiting for confirmation</Text> : null}
      {(r.l.inTransit ?? 0) > 0 ? <Text style={s.small}>{formatNumber(r.l.inTransit ?? 0)} on a supplier lot: count it there</Text> : null}
      {errors[r.l.id] ? <Text style={s.bad}>{errors[r.l.id]}</Text> : null}
    </>
  );

  if (phone) {
    return (
      <View style={s.cards}>
        {rows.map((r, i) => {
          const fig = (label: string, v: string) => <View style={s.fig}><Text style={s.label}>{label}</Text><Text style={s.figure}>{v}</Text></View>;
          return (
            <View key={r.l.id} style={s.card} testID={`mr-recv-line-${r.l.serialNo}`}>
              <Text style={s.b}>{r.l.serialNo} {r.l.description}</Text>
              <View style={s.figs}>
                {fig('Ordered', formatNumber(r.asked))}
                {lots.length ? fig(lots.length === 1 ? 'Lot 1' : `Lot 1 to ${lots.length}`, formatNumber(r.l.received ?? 0)) : null}
                <View style={s.fig}><Text style={s.label}>Lot {lotNo}</Text>{box(r, i, s.phoneBox)}</View>
                {fig('Left', formatNumber(r.left))}
              </View>
              {r.able ? <View style={s.badRow}><Text style={[s.label, s.flex]}>Wrong or broken, sent back</Text>{badBox(r, i, s.phoneBad)}</View> : null}
              {extra(r, i)}
            </View>
          );
        })}
      </View>
    );
  }

  const on = rows.find((r) => r.l.id === at) ?? rows[0];
  const W: Record<string, { width: DimensionValue; flexGrow?: number }> = { no: { width: 40 }, item: { width: 230, flexGrow: 1 }, unit: { width: 54 }, num: { width: 78 }, lot: { width: 100 }, status: { width: 180 } };
  const shown = lots.slice(roomy ? -4 : -2); // the last lots; the earlier ones are in Received
  const request = 40 + 230 + 54 + 78;
  const lotWidth = (shown.length + 1) * 100 + 78 * 3;
  return (
    <View style={s.sheet}>
      <View style={s.bar} aria-live="polite">
        <Text style={s.label}>Lot {lotNo} · {on.l.description}</Text><Text style={[s.text, s.flex]}>{on.v.qty}</Text>
        <Text style={s.label}>Ordered {formatNumber(on.asked)}, came {formatNumber(on.l.received ?? 0)}, left {formatNumber(on.l.pending ?? 0)}</Text>
      </View>
      <ScrollView horizontal contentContainerStyle={s.full}>
        <View style={s.table}>
          <View style={s.tr}>
            <Text style={[s.band, { width: request, flexGrow: 1, backgroundColor: '#D5EEF7' }]}>REQUEST</Text><Text style={[s.band, { width: lotWidth, backgroundColor: '#FDF0C4' }]}>RECEIVED IN LOTS</Text><Text style={[s.band, { width: 180, backgroundColor: '#E9EBEF' }]}>STATUS</Text>
          </View>
          <View style={[s.tr, s.head]}>
            <Text style={[s.th, W.no]}>No.</Text><Text style={[s.th, W.item]}>Material</Text><Text style={[s.th, W.unit]}>Unit</Text><Text style={[s.th, s.right, W.num]}>Ordered</Text>
            {shown.map((x) => <Text key={x.no} style={[s.th, s.right, W.lot]}>Lot {x.no}{'\n'}{dayMonth(x.date)}</Text>)}
            <Text style={[s.th, s.right, W.lot]}>Lot {lotNo}{'\n'}Today</Text><Text style={[s.th, s.right, W.num]}>Not Good</Text><Text style={[s.th, s.right, W.num]}>Received</Text><Text style={[s.th, s.right, W.num]}>Left</Text><Text style={[s.th, W.status]}>Status</Text>
          </View>
          {rows.map((r, i) => (
            <View key={r.l.id} style={[s.tr, on === r && s.rowOn]} testID={`mr-recv-line-${r.l.serialNo}`}>
              <Text style={[s.td, W.no]}>{i + 1}</Text>
              <Pressable onPress={() => setAt(r.l.id)} style={W.item} accessibilityRole="button" accessibilityLabel={`Show ${r.l.description}`}><Text style={s.td}>{r.l.serialNo} {r.l.description}</Text></Pressable>
              <Text style={[s.td, W.unit]}>{r.l.unit}</Text><Text style={[s.td, s.right, W.num]}>{formatNumber(r.asked)}</Text>
              {shown.map((x) => <Text key={x.no} style={[s.td, s.calc, s.right, W.lot]}>{came(r.l.id, x.no) ? formatNumber(came(r.l.id, x.no)) : '—'}</Text>)}
              <View style={W.lot}>{box(r, i, s.box)}</View><View style={W.num}>{badBox(r, i, s.box)}</View>
              <Text style={[s.td, s.calc, s.right, W.num]}>{formatNumber(r.got)}</Text><Text style={[s.td, s.calc, s.right, W.num]}>{formatNumber(r.left)}</Text>
              <View style={[s.status, W.status]}><Text style={[s.b13, s[r.status[1]]]}>{r.status[0]}</Text>{extra(r, i)}</View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const edge = '#D5DCE6';
const s = StyleSheet.create({
  flex: { flex: 1 },
  cards: { gap: 10 },
  card: { gap: 10, padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  figs: { flexDirection: 'row', gap: 6 },
  fig: { flex: 1, alignItems: 'center', gap: 6 },
  figure: { fontSize: 16, lineHeight: 42, fontWeight: '600', color: colors.text },
  phoneBox: { width: '100%', maxWidth: 90, minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, textAlign: 'center', fontSize: 16, fontWeight: '600', color: colors.text, backgroundColor: colors.surface },
  phoneBad: { width: 84, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, textAlign: 'center', fontSize: 15, color: colors.text, backgroundColor: colors.surface },
  badRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheet: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 20, minHeight: 38, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: edge },
  full: { minWidth: '100%' },
  table: { flex: 1 },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: edge },
  rowOn: { backgroundColor: '#EEF8FB' },
  band: { paddingVertical: 7, textAlign: 'center', fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.primaryDark },
  head: { backgroundColor: '#F1F3F6', alignItems: 'stretch' },
  th: { paddingHorizontal: 7, paddingVertical: 7, fontSize: 12.5, lineHeight: 17, fontWeight: '600', color: colors.text },
  td: { paddingHorizontal: 7, paddingVertical: 11, fontSize: 13.5, lineHeight: 18, color: colors.text },
  calc: { backgroundColor: '#F6F8FB', color: colors.textMuted },
  right: { textAlign: 'right' },
  box: { width: '100%', height: '100%', minHeight: 40, paddingHorizontal: 7, borderWidth: 1, borderColor: '#B9D8E2', textAlign: 'right', fontSize: 13.5, color: colors.text, backgroundColor: colors.surface },
  boxOn: { borderWidth: 2, borderColor: palette.orange },
  boxBad: { borderWidth: 2, borderColor: colors.danger },
  off: { backgroundColor: '#F6F8FB', borderColor: edge },
  status: { paddingHorizontal: 7, paddingVertical: 10, gap: 3 },
  reason: { minHeight: 36, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 8, fontSize: 14, color: colors.text, backgroundColor: colors.surface },
  text: { fontSize: 14, color: colors.text },
  label: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  b13: { fontSize: 13.5, lineHeight: 18, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 17, color: colors.textMuted },
  good: { color: colors.success },
  wait: { color: '#8A3F0C' },
  bad: { fontSize: 13.5, lineHeight: 18, color: colors.danger },
});
