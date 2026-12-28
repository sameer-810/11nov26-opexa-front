import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, palette } from '../../../shared/designSystem';
import { lit } from '../../../shared/ui/Glass';
import { useWide } from '../../../shared/ui/page';

// The colours of the charts. Every bar also has its number or its name beside it, so colour is never the only sign.
export const CHART = { billed: palette.blue, spent: '#C76F2E', plan: '#C9D3E3', atSite: '#8EB0E2', onTheWay: '#E2A06E', left: '#E6EBF1' };

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((i) => <View key={i.label} style={styles.legendItem}><View style={[styles.square, { backgroundColor: i.color }]} /><Text style={styles.legendText}>{i.label}</Text></View>)}
    </View>
  );
}

export type BarRow = { key: string; label: string; bars: { name: string; value: number; color: string; text?: string }[]; right?: string; bad?: boolean; onPress?: () => void; testID?: string };

// One name with one or two bars that all start at the same line. On a phone the name is above its bars.
export function BarRows({ rows, testID }: { rows: BarRow[]; testID?: string }) {
  const wide = useWide(700);
  const max = Math.max(1, ...rows.flatMap((r) => r.bars.map((b) => b.value)));
  return (
    <View style={styles.rows} testID={testID}>
      {rows.map((r) => {
        const name = <Text style={[styles.text, wide ? styles.name : styles.flex]} numberOfLines={2}>{r.label}</Text>;
        const right = r.right ? <Text style={[styles.right, r.bad && styles.bad]}>{r.right}</Text> : null;
        // One bar: its number stands beside the name on a phone.
        const lone = !wide && !right && r.bars.length === 1 ? <Text style={styles.right}>{r.bars[0].text}</Text> : null;
        const bars = (
          <View style={wide ? styles.flex : styles.stretch}>
            {r.bars.map((b, n) => (
              <View key={b.name} style={styles.barLine}>
                <View style={styles.flex}><View style={[styles.bar, { width: `${(Math.max(0, b.value) / max) * 100}%`, backgroundColor: b.color }]} /></View>
                {b.text && !lone ? <Text style={[styles.barText, n > 0 && styles.muted]}>{b.text}</Text> : null}
              </View>
            ))}
          </View>
        );
        const body = wide ? <>{name}{bars}{right}</> : <><View style={styles.phoneHead}>{name}{right}{lone}</View>{bars}</>;
        const label = `${r.label}: ${r.bars.map((b) => `${b.name} ${b.text ?? b.value}`).join(', ')}${r.right ? `, ${r.right}` : ''}`;
        return r.onPress
          ? <Pressable key={r.key} onPress={r.onPress} accessibilityRole="link" accessibilityLabel={label} testID={r.testID} style={(s) => [wide ? styles.row : styles.phoneRow, lit(s) && styles.lit]}>{body}</Pressable>
          : <View key={r.key} accessible accessibilityLabel={label} testID={r.testID} style={wide ? styles.row : styles.phoneRow}>{body}</View>;
      })}
    </View>
  );
}

// Two bars for each month on one line, with the number above each bar.
export function MonthBars({ months, format, testID }: { months: { key: string; label: string; bars: { name: string; value: number; color: string }[] }[]; format: (n: number) => string; testID?: string }) {
  const max = Math.max(1, ...months.flatMap((m) => m.bars.map((b) => b.value)));
  return (
    <View style={styles.months} testID={testID}>
      {months.map((m) => (
        <View key={m.key} style={styles.month} accessible accessibilityLabel={`${m.label}: ${m.bars.map((b) => `${b.name} ${format(b.value)}`).join(', ')}`}>
          <View style={styles.monthBars}>
            {m.bars.map((b) => (
              <View key={b.name} style={styles.column}>
                <Text style={styles.columnText}>{format(b.value)}</Text>
                <View style={[styles.columnBar, { height: Math.max(b.value > 0 ? 2 : 0, (b.value / max) * 230), backgroundColor: b.color }]} />
              </View>
            ))}
          </View>
          <Text style={styles.monthName}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

// One quantity split into parts; what is not in a part stays grey.
export function PartsBar({ parts, total, label }: { parts: { value: number; color: string }[]; total: number; label: string }) {
  return (
    <View style={styles.parts} accessibilityRole="image" accessibilityLabel={label}>
      {parts.map((p, i) => (p.value > 0 ? <View key={i} style={[styles.part, { width: `${(p.value / Math.max(total, 0.0001)) * 100}%`, backgroundColor: p.color }]} /> : null))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stretch: { alignSelf: 'stretch' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  square: { width: 13, height: 13, borderRadius: 3 },
  legendText: { fontSize: 14.5, color: '#3C4A63' },
  rows: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44, borderRadius: 6 },
  phoneRow: { gap: 5, paddingVertical: 5, minHeight: 44 },
  phoneHead: { flexDirection: 'row', gap: 10 },
  lit: { backgroundColor: colors.primarySoft },
  text: { fontSize: 15.5, lineHeight: 21, color: colors.text },
  name: { width: 170 },
  right: { minWidth: 62, textAlign: 'right', fontSize: 15.5, fontWeight: '600', color: colors.text },
  bad: { color: colors.danger },
  barLine: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 14 },
  bar: { height: 12, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  barText: { width: 56, textAlign: 'right', fontSize: 15, lineHeight: 24, fontWeight: '600', color: colors.text },
  muted: { color: colors.textMuted, fontWeight: '400' },
  months: { flexDirection: 'row' },
  month: { flex: 1, gap: 8 },
  monthBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, height: 260, borderBottomWidth: 1, borderColor: '#B9C6DA' },
  column: { alignItems: 'center', width: '38%', maxWidth: 34 },
  columnText: { fontSize: 11.5, color: colors.textMuted, marginBottom: 3, marginHorizontal: -8 },
  columnBar: { alignSelf: 'stretch', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  monthName: { textAlign: 'center', fontSize: 15, color: colors.text },
  parts: { flexDirection: 'row', height: 16, borderRadius: 4, overflow: 'hidden', backgroundColor: CHART.left, gap: 2 },
  part: { height: 16 },
});
