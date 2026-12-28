import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../../shared/api/apiClient';
import { colors, palette, radius } from '../../../shared/designSystem';
import { formatNumber } from '../../../shared/format';
import { useWide, type Step } from '../../../shared/ui/page';
import type { BoqViewLine } from '../types';

type Quantity = { workOrderItemId: string | null; requested: number; ordered: number; received: number; billed: number | null };
export type ItemFigures = { unit: string; base: number; variation: number; boq: number; requested: number; ordered: number; atSite: number; fixed: number; billed: number };

// How much of each BOQ line is asked, ordered, received and billed. Read on its own: without it the BOQ still shows.
export function useQuantities(projectId: string) {
  const [byItem, setByItem] = useState<Map<string, Quantity> | null>(null);
  const load = useCallback(() => {
    api<{ lines?: Quantity[] }>(`/projects/${projectId}/quantities`)
      .then((d) => setByItem(d?.lines ? new Map(d.lines.flatMap((l) => (l.workOrderItemId ? [[l.workOrderItemId, l] as const] : []))) : null))
      .catch(() => setByItem(null));
  }, [projectId]);
  useEffect(() => { setByItem(null); load(); }, [load]);
  const figuresOf = useCallback((line: BoqViewLine): ItemFigures | null => {
    const q = byItem?.get(line.id);
    return q ? { unit: line.unit, base: line.quantity, variation: line.variationQty ?? 0, boq: line.revisedQty ?? line.quantity, requested: q.requested, ordered: q.ordered, atSite: q.received, fixed: line.executionQty ?? 0, billed: q.billed ?? 0 } : null;
  }, [byItem]);
  return { figuresOf, reload: load };
}

export const leftToAsk = (f: ItemFigures) => Math.max(0, Math.round((f.boq - f.requested) * 1000) / 1000);

// The way of one BOQ item. A step is done when everything of the step before it has reached it.
export function itemSteps(f: ItemFigures): Step[] {
  const qty = (n: number) => `${formatNumber(n)} ${f.unit}`;
  const at = [f.boq, f.requested, f.ordered, f.atSite, f.fixed, f.billed];
  const done = at.map((n, i) => (i < 2 ? n > 0 : n > 0 && n >= at[i - 1]));
  const now = done.indexOf(false);
  const onWay = Math.max(0, f.ordered - f.atSite);
  const subs = [f.variation ? `${formatNumber(f.base)} ${f.variation > 0 ? '+' : '−'} ${formatNumber(Math.abs(f.variation))} variation` : '', '', '', onWay > 0 ? `${qty(onWay)} on the way` : '', '', ''];
  return ['In BOQ', 'Requested', 'Ordered', 'At Site', 'Fixed', 'Billed'].map((label, i) => ({ label, right: qty(at[i]), sub: subs[i], state: now < 0 || i < now ? 'done' : i === now ? 'now' : 'later' }));
}

const TONE = { Fixed: palette.blue, 'At Site': palette.sky, Coming: '#E2A06E' };

// One bar for the whole BOQ quantity: what is fixed, what lies at the site, what is asked and still to come.
export function ItemBar({ f, legend = false }: { f: ItemFigures; legend?: boolean }) {
  const parts: [keyof typeof TONE, number][] = [['Fixed', f.fixed], ['At Site', Math.max(0, f.atSite - f.fixed)], ['Coming', Math.max(0, f.requested - Math.max(f.atSite, f.fixed))]];
  const left = Math.max(0, f.boq - parts.reduce((t, [, n]) => t + n, 0));
  return (
    <View style={styles.gap}>
      <View style={styles.bar} accessibilityRole="image" accessibilityLabel={parts.map(([label, n]) => `${label} ${formatNumber(n)} ${f.unit}`).join(', ')}>
        {parts.map(([label, n]) => (n > 0 ? <View key={label} style={[styles.part, { flexGrow: n, backgroundColor: TONE[label] }]} /> : null))}
        {left > 0 ? <View style={[styles.part, { flexGrow: left }]} /> : null}
      </View>
      {legend ? <View style={styles.legend}>{parts.map(([label]) => <View key={label} style={styles.key}><View style={[styles.dot, { backgroundColor: TONE[label] }]} /><Text style={styles.small}>{label}</Text></View>)}</View> : null}
    </View>
  );
}

// Under the sheet: where the chosen item has reached, from left to right.
export function ItemCard({ line, f }: { line: BoqViewLine; f: ItemFigures }) {
  const wide = useWide(900);
  const steps = itemSteps(f);
  return (
    <View style={[styles.card, wide && styles.cardWide]} testID="boq-item-progress">
      <View style={[styles.gap, wide && styles.name]}>
        <View style={styles.head}>
          <Text style={[styles.b, styles.shrink]} numberOfLines={2}>{line.serialNo} {line.description}</Text>
          <Text style={styles.b}>{formatNumber(leftToAsk(f))} Left To Ask</Text>
        </View>
        <ItemBar f={f} legend />
      </View>
      <View style={styles.steps}>
        {steps.map((s, i) => (
          <View key={s.label} role="group" style={i < steps.length - 1 ? styles.step : undefined} accessibilityLabel={`${s.label} ${s.right}, ${s.state === 'done' ? 'done' : s.state === 'now' ? 'now' : 'still to come'}`}>
            <View style={styles.rail}>
              {i < steps.length - 1 ? <View style={[styles.line, s.state === 'done' && styles.lineDone]} /> : null}
              <View style={[styles.ring, s.state === 'done' && styles.ringDone, s.state === 'now' && styles.ringNow]} />
            </View>
            <Text style={styles.b}>{s.label}</Text>
            <Text style={styles.small}>{s.right}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  card: { gap: 18, paddingHorizontal: 20, paddingVertical: 13, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  cardWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 34 },
  name: { width: 270 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  shrink: { flexShrink: 1 },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  bar: { flexDirection: 'row', height: 16, gap: 2, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surface },
  part: { flexBasis: 0, backgroundColor: '#E6EBF1' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 3 },
  steps: { flex: 1, flexDirection: 'row' },
  step: { flex: 1 },
  rail: { height: 28, justifyContent: 'center' },
  line: { position: 'absolute', left: 9, right: -9, height: 5, backgroundColor: '#DFE5EE' },
  lineDone: { backgroundColor: palette.blue },
  ring: { width: 18, height: 18, borderRadius: 9, borderWidth: 5, borderColor: '#DFE5EE', backgroundColor: colors.surface },
  ringDone: { backgroundColor: palette.blue, borderColor: palette.blue },
  ringNow: { borderColor: palette.orange },
});
