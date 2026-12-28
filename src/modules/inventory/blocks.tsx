import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, palette, radius } from '../../shared/designSystem';
import { formatMoney, parseNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { Panel, useWide } from '../../shared/ui/page';

// Small parts used by the store, challan, return, site work, contractor and service pages.

// "P-001 Worli Tower" -> "Worli Tower": the pages show names, not project codes.
export const noCode = (name?: string | null) => (name ?? '').replace(/^[A-Z]{1,5}-\d+\s+/, '');

// "stock_return" -> "Stock return": the server's own word for a movement.
export const plain = (t: string) => t.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());

// Rupees without the empty paise: ₹38,400.
export const rupees = (n: number) => formatMoney(n).replace(/\.00$/, '');

// short: the words on a phone, where two buttons share the row.
export type Act = { title: string; short?: string; onPress: () => void; icon?: IconName; primary?: boolean; loading?: boolean; disabled?: boolean; testID?: string; phoneOnly?: boolean };

// A page whose main buttons sit beside the title on a computer and stay at the bottom on a phone.
export function ActionPage({ actions, right, ...page }: ComponentProps<typeof AppScreen> & { actions: Act[] }) {
  const wide = useWide(768);
  const buttons = actions.filter((a) => !(wide && a.phoneOnly)).map((a) => (
    <Button key={a.testID ?? a.title} title={wide ? a.title : a.short ?? a.title} icon={!wide && a.short ? undefined : a.icon} variant={a.primary ? 'primary' : 'outline'} onPress={a.onPress} loading={a.loading} disabled={a.disabled} testID={a.testID} style={wide ? undefined : b.flex} />
  ));
  return <AppScreen {...page} right={wide ? <>{right}{buttons}</> : right} footer={wide || !buttons.length ? page.footer : <>{buttons}</>} />;
}

// A form beside a list on a computer; on a phone it is a page of its own with its buttons at the bottom.
export function SideForm({ page, title, panelTitle, onBack, testID, formID, actions, children }: { page: boolean; title: string; panelTitle?: string; onBack: () => void; testID?: string; formID?: string; actions: Act[]; children: ReactNode }) {
  if (page) return <ActionPage title={title} onBack={onBack} testID={testID} actions={actions}><Panel title={panelTitle} testID={formID}>{children}</Panel></ActionPage>;
  return (
    <Panel title={panelTitle ?? title} testID={formID}>
      {children}
      {actions.map((a) => <Button key={a.title} title={a.title} icon={a.icon} variant={a.primary ? 'primary' : 'outline'} onPress={a.onPress} loading={a.loading} disabled={a.disabled} testID={a.testID} />)}
    </Panel>
  );
}

// The box in a table where a counted quantity is written.
export function QtyBox({ label, bad, ...input }: TextInputProps & { label: string; bad?: boolean; ref?: (node: unknown) => void }) {
  return <TextInput accessibilityLabel={label} keyboardType="decimal-pad" inputMode="decimal" selectTextOnFocus {...input} style={[b.box, bad && b.boxBad]} />;
}

// The count box with one less and one more on its sides, for a thumb.
export function Stepper({ label, value, from = 0, onChange, bad, testID }: { label: string; value: string; from?: number; onChange: (v: string) => void; bad?: boolean; testID?: string }) {
  const add = (n: number) => onChange(String(Math.max(0, (parseNumber(value) ?? from) + n)));
  return (
    <View style={b.stepper}>
      <Pressable onPress={() => add(-1)} accessibilityRole="button" accessibilityLabel={`One less, ${label}`} style={b.stepBtn} testID={testID ? `${testID}-less` : undefined}><Text style={b.big}>−</Text></Pressable>
      <QtyBox label={label} value={value} onChangeText={onChange} bad={bad} testID={testID} />
      <Pressable onPress={() => add(1)} accessibilityRole="button" accessibilityLabel={`One more, ${label}`} style={b.stepBtn} testID={testID ? `${testID}-more` : undefined}><Text style={b.big}>+</Text></Pressable>
    </View>
  );
}

// The same date box as on every other page.
export { DateField as DateBox } from '../../shared/ui/DateField';

// Figures side by side in one card. On a phone the main one is large and the others are one line.
export function FigureStrip({ items, testID }: { items: { label: string; value: string; main?: boolean }[]; testID?: string }) {
  const main = items.find((i) => i.main);
  if (!useWide(600) && main) {
    return (
      <View style={b.strip} testID={testID}>
        <View style={b.between}><Text style={b.bold}>{main.label}</Text><Text style={b.big}>{main.value}</Text></View>
        <Text style={b.small}>{items.filter((i) => i !== main).map((i) => `${i.label} ${i.value}`).join(', ')}</Text>
      </View>
    );
  }
  return <View style={b.figures} testID={testID}>{items.map((i) => <View key={i.label} style={b.figure}><Text style={b.small}>{i.label}</Text><Text style={b.bold}>{i.value}</Text></View>)}</View>;
}

// One line that can be marked.
export function TickRow({ label, sub, on, onPress, testID }: { label: string; sub?: string; on: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={b.tickRow} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} testID={testID}>
      <View style={[b.tick, on && b.tickOn]}>{on ? <Icon name="check" size={16} color="#FFFFFF" /> : null}</View>
      <View style={b.flex}><Text style={b.text}>{label}</Text>{sub ? <Text style={b.small}>{sub}</Text> : null}</View>
    </Pressable>
  );
}

export type StripStep = { state: 'done' | 'now' | 'later'; label: string; sub?: string };
// Steps from left to right in one card; on a phone only the step now is written out.
export function StepStrip({ steps, testID }: { steps: StripStep[]; testID?: string }) {
  const wide = useWide(768);
  const now = steps.find((s) => s.state === 'now');
  return (
    <View style={b.strip} testID={testID}>
      <View style={b.stripRow}>
        {steps.map((s, i) => (
          <View key={s.label} style={b.leg} accessibilityLabel={`${s.label}, ${s.state === 'done' ? 'done' : s.state === 'now' ? 'now' : 'still to come'}`}>
            <View style={b.legRow}>
              <View style={[b.dot, s.state === 'done' && b.dotDone, s.state === 'now' && b.dotNow]} />
              {i < steps.length - 1 ? <View style={[b.bar, s.state === 'done' && b.barDone]} /> : null}
            </View>
            {wide ? <View style={b.legText}><Text style={b.bold}>{s.label}</Text>{s.sub ? <Text style={b.small}>{s.sub}</Text> : null}</View> : null}
          </View>
        ))}
      </View>
      {!wide && now ? <Text style={b.bold}>Now: {now.label}</Text> : null}
    </View>
  );
}

// A blue line of explanation: bold first words, then the rest.
export const Note = ({ bold, children, testID }: { bold?: string; children?: ReactNode; testID?: string }) => (
  <View style={b.note} testID={testID}><Text style={b.text}>{bold ? <Text style={b.bold}>{bold} </Text> : null}{children}</Text></View>
);

// Long words in a table cell: they wrap inside the column instead of making the table wider than the page.
export const Fit = ({ children }: { children: ReactNode }) => <View style={b.fit}>{children}</View>;

export const b = StyleSheet.create({
  fit: { width: 0, minWidth: '100%' },
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  right: { textAlign: 'right' },
  shrink: { flexShrink: 1 },
  on: { backgroundColor: colors.primarySoft }, // the row that is open
  box: { width: 78, alignSelf: 'flex-end', minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 11, fontSize: 15, fontWeight: '600', color: colors.text, backgroundColor: colors.surface },
  boxBad: { borderColor: colors.action, boxShadow: `inset 0 0 0 1px ${colors.action}` },
  stepBtn: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bold: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  good: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.success },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.border, overflow: 'hidden' },
  figure: { flexGrow: 1, flexBasis: 150, gap: 3, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.surface },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  tick: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: palette.blue, borderColor: palette.blue },
  bad: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.danger },
  list: { gap: 10 },
  big: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.text },
  end: { alignItems: 'flex-end' },
  center: { alignItems: 'center' },
  stack: { gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  half: { flexGrow: 1, flexBasis: 130 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  strip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 14, gap: 8 },
  stripRow: { flexDirection: 'row' },
  leg: { flex: 1, minWidth: 0 },
  legRow: { flexDirection: 'row', alignItems: 'center', height: 18 },
  legText: { paddingTop: 5, paddingRight: 10 },
  bar: { flex: 1, height: 4, backgroundColor: '#DFE5EE' },
  barDone: { backgroundColor: palette.blue },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 5, borderColor: '#DFE5EE', backgroundColor: colors.surface },
  dotDone: { backgroundColor: palette.blue, borderColor: palette.blue },
  dotNow: { borderColor: palette.orange },
  note: { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: '#C6D6EF', borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11 },
});
