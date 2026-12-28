import type { ReactElement, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { brandName } from '../../../shared/format';
import { QuickLinks, Tabs, useWide } from '../../../shared/ui/page';

// The BOQ panels decide what the page shows (name, help line, buttons beside the name); the screen around them gives
// a frame that puts those parts in their places. alone: a page of its own (one item, a new row), without what follows the BOQ. Without a frame they come one below the other.
export type BoqParts = { title?: string; help?: string; links?: ReactNode; right?: ReactNode; footer?: ReactNode; onBack?: () => void; alone?: boolean; children: ReactNode };
export type BoqFrame = (p: BoqParts) => ReactElement;
export const plainFrame: BoqFrame = ({ links, right, footer, children }) => (
  <View style={styles.gap}>{links}{right ? <View style={styles.row}>{right}</View> : null}{children}{footer ? <View style={styles.row}>{footer}</View> : null}</View>
);

export type BoqTab = 'items' | 'changes' | 'quantities';
type Go = { navigate: (route: 'ProjectDetail' | 'ProjectVariations' | 'ProjectQuantities' | 'ProjectWorkspace', params: { id: string }) => void };
const TAB_ROUTE = { items: 'ProjectDetail', changes: 'ProjectVariations', quantities: 'ProjectQuantities' } as const;

// Beside the page name on a computer: the project, then the three parts of its BOQ.
export function BoqLinks({ project, active, navigation }: { project: { id: string; name: string }; active: BoqTab; navigation: Go }) {
  if (!useWide(600)) return null; // on a phone the header names the project and the menu leads to the other parts
  return (
    <>
      <QuickLinks label="Project" items={[{ label: brandName(project.name), onPress: () => navigation.navigate('ProjectWorkspace', { id: project.id }), testID: 'boq-project-link' }]} />
      <Tabs label="Part of the BOQ" value={active} onChange={(v) => { if (v !== active) navigation.navigate(TAB_ROUTE[v as BoqTab], { id: project.id }); }} testID="boq-tab"
        options={[{ value: 'items', label: 'Items' }, { value: 'changes', label: 'Changes' }, { value: 'quantities', label: 'Quantities' }]} />
    </>
  );
}

// Figures side by side in one white card with thin lines between them.
export type StripItem = { label: string; value: string; sub?: string; tone?: 'good' | 'bad'; testID?: string; valueTestID?: string };
export function Strip({ items, testID }: { items: StripItem[]; testID?: string }) {
  const phone = !useWide(600);
  return (
    <View style={[styles.strip, phone && styles.stripPhone]} testID={testID}>
      {items.map((i, n) => (
        <View key={i.label} style={[styles.figure, phone ? n > 0 && styles.top : n > 0 && styles.side, phone && styles.figurePhone]} testID={i.testID}>
          <Text style={styles.label}>{i.label}</Text>
          <View>
            <Text style={[styles.value, i.tone === 'good' && styles.good, i.tone === 'bad' && styles.bad]} testID={i.valueTestID} accessibilityLiveRegion={i.valueTestID ? 'polite' : undefined}>{i.value}</Text>
            {i.sub ? <Text style={styles.label}>{i.sub}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface },
  stripPhone: { flexDirection: 'column', flexWrap: 'nowrap' },
  figure: { flexGrow: 1, flexBasis: 150, paddingHorizontal: 18, paddingVertical: 10 },
  figurePhone: { flexBasis: 'auto', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 46 },
  side: { borderLeftWidth: 1, borderColor: colors.border },
  top: { borderTopWidth: 1, borderColor: colors.border },
  label: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  value: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.text },
  good: { color: colors.success },
  bad: { color: colors.danger },
});
