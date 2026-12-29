import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, glass, palette, radius, touch } from '../designSystem';
import type { IconName } from './Icon';
import { Button } from './Button';
import { lit } from './Glass';
import { Icon } from './Icon';

// The building blocks of the approved design ("B, blue"): every page is made of these, so they all look the same.
export const useWide = (from = 1000) => useWindowDimensions().width >= from;

type Kids = { children: ReactNode; testID?: string; style?: StyleProp<ViewStyle> };

// Small blue links beside the page title: BOQ, MR, PO...
export function QuickLinks({ items, label = 'Quick links', testID }: { items: { label: string; onPress: () => void; testID?: string }[]; label?: string; testID?: string }) {
  if (!items.length) return null;
  const phone = !useWide(600);
  const row = (
    <View style={[s.links, phone && s.linksPhone]} testID={testID} accessibilityLabel={label}>
      {items.map((i) => (
        <Pressable key={i.label} onPress={i.onPress} accessibilityRole="link" testID={i.testID} hitSlop={{ top: 5, bottom: 5 }} style={(st) => [s.link, phone && s.finger, lit(st) && s.linkLit]}>
          <Text style={s.linkText}>{i.label}</Text>
        </Pressable>
      ))}
    </View>
  );
  // On a phone the links stay in one row that slides sideways.
  return phone ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{row}</ScrollView> : row;
}

// The choices above a list; the chosen one is navy, or on a phone one of the outlined boxes that share the row. Same props as ChoiceChips, without the label on the page.
export function Tabs({ label, options, value, onChange, testID }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; testID?: string }) {
  const phone = !useWide(600);
  return (
    <View style={[s.tabs, phone && s.segs]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} aria-checked={on} testID={testID ? `${testID}-${o.value}` : undefined} style={(st) => (phone ? [s.seg, on && s.segOn] : [s.tab, on ? s.tabOn : lit(st) && s.tabLit])}>
            <Text style={[s.tabText, on && (phone ? s.segTextOn : s.tabTextOn)]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A one-line search box without a label above it (the label is read out).
export function SearchBox({ label = 'Search', value, onChange, placeholder, testID }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; testID?: string }) {
  const phone = !useWide(600);
  return (
    <View style={s.search}>
      <Icon name="search" size={17} color={colors.textMuted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder ?? label} placeholderTextColor={colors.textMuted} accessibilityLabel={label} style={[s.searchInput, phone && s.finger]} testID={testID} />
    </View>
  );
}
// Tabs on the left and the search box or a filter on the right, in one row.
export const Bar = ({ children, style }: Kids) => <View style={[s.toolbar, style]}>{children}</View>;

// A white card. title: its heading; right: something small beside it. flush: no padding, for rows that reach the edge.
export function Panel({ title, note, right, children, footer, flush, testID, style }: { title?: string; note?: string; right?: ReactNode; children?: ReactNode; footer?: ReactNode; flush?: boolean; testID?: string; style?: StyleProp<ViewStyle> }) {
  const phone = !useWide(600);
  return (
    <View style={[s.card, !flush && s.pad, style]} testID={testID}>
      {title || right ? (
        <View style={[s.head, phone && s.headPhone, flush && s.headFlush]}>
          <View style={[s.flex, phone && s.headText]}>
            {title ? <Text style={s.h2} accessibilityRole="header">{title}</Text> : null}
            {note ? <Text style={s.small}>{note}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
      {footer ? <View style={[s.foot, flush && s.footFlush]}>{footer}</View> : null}
    </View>
  );
}

// The main part on the left and a narrow side part on the right; one below the other on a phone.
// sideFirst: the side part is on the left (folders, contact). from: the width at which they sit side by side.
export function Split({ main, side, width = 340, sideFirst, from = 1000 }: { main: ReactNode; side: ReactNode; width?: number; sideFirst?: boolean; from?: number }) {
  const wide = useWide(from);
  if (!side) return <View style={s.stack}>{main}</View>;
  const a = <View key="m" style={wide ? s.flex : undefined}><View style={s.stack}>{main}</View></View>;
  const b = <View key="s" style={wide ? { width } : undefined}><View style={s.stack}>{side}</View></View>;
  return <View style={[s.split, wide && s.splitWide]}>{sideFirst ? [b, a] : [a, b]}</View>;
}
// Equal cards in one row that wrap when there is no room.
export const Row = ({ children, style, testID }: Kids) => <View style={[s.row, style]} testID={testID}>{children}</View>;

// One figure in a card: what it is, the figure, one small line.
export function Stat({ label, value, sub, onPress, testID }: { label: string; value: string; sub?: string; onPress?: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'link' : undefined} testID={testID} style={(st) => [s.card, s.stat, onPress && lit(st) ? s.lit : null]}>
      <Text style={s.b}>{label}</Text>
      <Text style={s.big}>{value}</Text>
      {sub ? <Text style={s.small}>{sub}</Text> : null}
    </Pressable>
  );
}

// "Name ... value" lines with a thin line between them.
export type Fact = { label: string; value: ReactNode; sub?: string; bad?: boolean; onPress?: () => void; testID?: string };
export function Lines({ items, testID }: { items: Fact[]; testID?: string }) {
  const phone = !useWide(600);
  return (
    <View testID={testID}>
      {items.map((i, n) => {
        const body = (
          <>
            <View style={s.flex}><Text style={s.text}>{i.label}</Text>{i.sub ? <Text style={s.small}>{i.sub}</Text> : null}</View>
            {typeof i.value === 'string' || typeof i.value === 'number' ? <Text style={[s.b, i.bad && s.bad, s.lineValue]}>{i.value}</Text> : i.value}
          </>
        );
        return i.onPress
          ? <Pressable key={`${i.label}${n}`} onPress={i.onPress} accessibilityRole="link" testID={i.testID} style={(st) => [s.line, phone && s.finger, n > 0 && s.lineTop, lit(st) && s.lit]}>{body}</Pressable>
          : <View key={`${i.label}${n}`} testID={i.testID} style={[s.line, n > 0 && s.lineTop]}>{body}</View>;
      })}
    </View>
  );
}

// A bold first line with a small grey line under it, as in the first column of a table.
export const Two = ({ title, sub, testID }: { title: string; sub?: string | null; testID?: string }) => (
  <View testID={testID}><Text style={s.b} numberOfLines={2}>{title}</Text>{sub ? <Text style={s.small} numberOfLines={2}>{sub}</Text> : null}</View>
);

// Rows in one white card: a name with a small line under it, and a button, a chip or a figure on the right.
export type ListItem = { key: string; title: string; sub?: string | null; right?: ReactNode; extra?: ReactNode; onPress?: () => void; testID?: string; on?: boolean };
export function List({ title, items, empty, testID }: { title?: string; items: ListItem[]; empty?: string; testID?: string }) {
  return (
    <View style={s.stackSm} testID={testID}>
      {title ? <Text style={s.h2} accessibilityRole="header">{title}</Text> : null}
      <View style={s.card}>
        {!items.length && empty ? <View style={s.item}><Text style={s.small}>{empty}</Text></View> : null}
        {items.map((i, n) => {
          const body = (
            <>
              <View style={s.itemRow}><View style={s.flex}><Text style={s.b}>{i.title}</Text>{i.sub ? <Text style={s.small}>{i.sub}</Text> : null}</View>{typeof i.right === 'string' ? <Text style={s.text}>{i.right}</Text> : i.right}</View>
              {i.extra}
            </>
          );
          return i.onPress
            ? <Pressable key={i.key} onPress={i.onPress} accessibilityRole="link" testID={i.testID} style={(st) => [s.item, n > 0 && s.lineTop, (i.on || lit(st)) && s.lit]}>{body}</Pressable>
            : <View key={i.key} testID={i.testID} style={[s.item, n > 0 && s.lineTop, i.on && s.lit]}>{body}</View>;
        })}
      </View>
    </View>
  );
}

// How far something is: a blue bar on a grey one. label: the words under it.
export function Progress({ value, label, tone = 'blue' }: { value: number; label?: string; tone?: 'blue' | 'orange' }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? 'Progress'} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} style={s.flexShrink}>
      <View style={s.track}><View style={[s.fill, { width: `${pct}%` }, tone === 'orange' && { backgroundColor: glass.amber }]} /></View>
      {label ? <Text style={s.small}>{label}</Text> : null}
    </View>
  );
}

// Steps one below the other: done is blue, the step now has an orange ring, later ones are grey.
export type Step = { state: 'done' | 'now' | 'later'; label: string; sub?: string; right?: string; testID?: string };
export function Steps({ items, testID }: { items: Step[]; testID?: string }) {
  return (
    <View testID={testID}>
      {items.map((i, n) => (
        <View key={`${i.label}${n}`} style={[s.step, n < items.length - 1 && s.stepGap]} testID={i.testID} accessibilityLabel={`${i.label}${i.sub ? `, ${i.sub}` : ''}, ${i.state === 'done' ? 'done' : i.state === 'now' ? 'now' : 'still to come'}`}>
          {n < items.length - 1 ? <View style={[s.rail, i.state === 'done' && s.railDone]} /> : null}
          <View style={[s.dot, i.state === 'done' && s.dotDone, i.state === 'now' && s.dotNow]} />
          <View style={s.flex}><Text style={s.b}>{i.label}</Text>{i.sub ? <Text style={s.small}>{i.sub}</Text> : null}</View>
          {i.right ? <Text style={s.b}>{i.right}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// Columns a record moves through from left to right (Asked, To Buy, On The Way, At Site); one below the other on a phone.
export type BoardColumn = { key: string; title: string; note?: string; count?: number; children: ReactNode; flex?: number };
// part: older records are not loaded yet, so each count is "at least" (12+).
export function Board({ columns, testID, part }: { columns: BoardColumn[]; testID?: string; part?: boolean }) {
  const wide = useWide(900);
  return (
    <View style={[s.board, wide && s.boardWide]} testID={testID}>
      {columns.map((c) => (
        <View key={c.key} style={[s.col, wide && { flex: c.flex ?? 1 }]} testID={testID ? `${testID}-${c.key}` : undefined}>
          <View style={s.colHead}><Text style={s.h2} accessibilityRole="header">{c.title}</Text>{c.count === undefined ? null : <Text style={s.colCount}>{c.count}{part ? '+' : ''}</Text>}</View>
          {c.note ? <Text style={[s.small, s.colNote]}>{c.note}</Text> : null}
          {c.children}
        </View>
      ))}
    </View>
  );
}
// One record in a column: number, project, a small line, what is in it, and one button.
export function BoardCard({ title, line, sub, detail, bad, action, icon, onAction, primary, onPress, testID }: { title: string; line?: string; sub?: string; detail?: string[]; bad?: string; action?: string; icon?: IconName; onAction?: () => void; primary?: boolean; onPress?: () => void; testID?: string }) {
  return (
    <View style={[s.card, s.boardCard]} testID={testID}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'link' : undefined} accessibilityLabel={[title, line].filter(Boolean).join(', ')} testID={testID ? `${testID}-open` : undefined}>
        <Text style={s.b}>{title}</Text>
        {line ? <Text style={s.text} numberOfLines={2}>{line}</Text> : null}
        {sub ? <Text style={s.small}>{sub}</Text> : null}
        {detail?.length || bad ? <View style={s.detail}>{detail?.map((d) => <Text key={d} style={s.text} numberOfLines={2}>{d}</Text>)}{bad ? <Text style={s.bad}>{bad}</Text> : null}</View> : null}
      </Pressable>
      {action && onAction ? <Button title={action} icon={icon} variant={primary ? 'primary' : 'outline'} onPress={onAction} testID={testID ? `${testID}-action` : undefined} /> : null}
    </View>
  );
}

// Fields side by side: two in a row on a computer, one below the other on a phone. Wide fields take the whole row.
export function FormGrid({ children, columns = 2 }: { children: ReactNode; columns?: number }) {
  const wide = useWide(760);
  return <View style={[s.form, wide && ({ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } as unknown as ViewStyle)]}>{children}</View>;
}
export const WideField = ({ children }: { children: ReactNode }) => <View style={{ gridColumn: '1 / -1' } as unknown as ViewStyle}>{children}</View>;

// Where material goes: Coming From -> Going To, with one line of explanation.
export function FromTo({ from, to, text }: { from: string; to: string; text?: string }) {
  return (
    <View style={[s.card, s.fromTo]}>
      <View style={s.place}><Text style={s.small}>Coming From</Text><Text style={s.b}>{from}</Text></View>
      <Text style={s.arrow} accessibilityLabel="to">→</Text>
      <View style={s.place}><Text style={s.small}>Going To</Text><Text style={s.b}>{to}</Text></View>
      {text ? <Text style={[s.text, s.fromText]}>{text}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  finger: { minHeight: touch }, // on a phone, anything tapped
  flexShrink: { minWidth: 60 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  bad: { color: colors.danger, fontWeight: '600' },
  h2: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: colors.text, textTransform: 'capitalize' },
  big: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.text, marginTop: 6, marginBottom: 1 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  linksPhone: { flexWrap: 'nowrap' },
  link: { minHeight: 36, paddingHorizontal: 11, borderRadius: radius.md, backgroundColor: '#E7EDF7', justifyContent: 'center' },
  linkLit: { backgroundColor: '#D5E0F2' },
  linkText: { fontSize: 15, fontWeight: '600', color: palette.navy },
  tabs: { maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tab: { minHeight: 40, paddingHorizontal: 15, borderRadius: radius.md, justifyContent: 'center' },
  tabOn: { backgroundColor: palette.navy },
  tabLit: { backgroundColor: '#E7EDF7' },
  tabText: { fontSize: 15, fontWeight: '500', color: '#3C4A63', textTransform: 'capitalize' },
  tabTextOn: { color: '#FFFFFF', fontWeight: '600' },
  segs: { gap: 7 },
  seg: { flexGrow: 1, minHeight: 46, paddingHorizontal: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  segOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft, boxShadow: `inset 0 0 0 1px ${colors.primary}` },
  segTextOn: { color: colors.text, fontWeight: '600' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, backgroundColor: colors.surface, flexGrow: 1, flexShrink: 1, flexBasis: 220, maxWidth: 360 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 40, fontSize: 15, color: colors.text },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  pad: { padding: 18, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headPhone: { flexWrap: 'wrap' }, // buttons that do not fit beside the heading go under it
  headText: { minWidth: 130 },
  headFlush: { paddingHorizontal: 18, paddingVertical: 14 },
  foot: { gap: 10, marginTop: 6 },
  footFlush: { padding: 18, marginTop: 0, borderTopWidth: 1, borderColor: glass.line },
  split: { gap: 14 },
  splitWide: { flexDirection: 'row', alignItems: 'flex-start' },
  stack: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stackSm: { gap: 10 },
  item: { minHeight: 58, paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'center', gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stat: { flexGrow: 1, flexBasis: 200, paddingHorizontal: 18, paddingVertical: 16 },
  lit: { backgroundColor: colors.primarySoft },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40, paddingVertical: 8 },
  lineTop: { borderTopWidth: 1, borderColor: glass.line },
  lineValue: { flexShrink: 1, textAlign: 'right' },
  track: { height: 14, borderRadius: 4, overflow: 'hidden', backgroundColor: '#E6EBF1' },
  fill: { height: 14, backgroundColor: palette.blue },
  step: { flexDirection: 'row', gap: 10, paddingLeft: 32 },
  stepGap: { minHeight: 54, paddingBottom: 14 },
  rail: { position: 'absolute', left: 7, top: 10, bottom: -10, width: 4, backgroundColor: '#DFE5EE' },
  railDone: { backgroundColor: palette.blue },
  dot: { position: 'absolute', left: 0, top: 1, width: 18, height: 18, borderRadius: 9, borderWidth: 5, borderColor: '#DFE5EE', backgroundColor: colors.surface },
  dotDone: { backgroundColor: palette.blue, borderColor: palette.blue },
  dotNow: { borderColor: palette.orange },
  board: { gap: 12 },
  boardWide: { flexDirection: 'row', alignItems: 'stretch', minHeight: 520 },
  col: { backgroundColor: '#E7EDF7', borderRadius: radius.lg, padding: 12, gap: 11, minWidth: 0 },
  colHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingTop: 2 },
  colCount: { fontSize: 17, color: colors.text },
  colNote: { paddingHorizontal: 4, marginTop: -8 },
  boardCard: { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, gap: 12 },
  detail: { borderTopWidth: 1, borderColor: glass.line, marginTop: 10, paddingTop: 10 },
  form: { gap: 15, columnGap: 18 },
  fromTo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 13 },
  place: { backgroundColor: colors.primarySoft, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 7 },
  arrow: { fontSize: 22, color: colors.text },
  fromText: { flex: 1, minWidth: 220 },
});
