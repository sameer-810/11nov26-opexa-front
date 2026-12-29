import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type DimensionValue } from 'react-native';
import { breakpoints, colors, glass, radius } from '../designSystem';
import { motion } from '../motion';

const WAIT = 200; // a faster answer shows no grey shapes at all
type Kind = 'list' | 'cards' | 'board' | 'record';

const Bone = ({ w, h = 13 }: { w: DimensionValue; h?: number }) => <View style={[styles.bone, { width: w, height: h }]} />;
const WIDTHS: DimensionValue[] = ['58%', '44%', '66%', '50%'];
const Two = ({ i }: { i: number }) => <View style={styles.two}><Bone w={WIDTHS[i % 4]} /><Bone w={WIDTHS[(i + 2) % 4]} h={11} /></View>;
const some = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * The shape of a page whose first answer is still on its way: rows of a list, cards, the columns of a board, or one
 * record. The room is kept from the first moment, the shapes come after a short wait, and a screen reader hears
 * `label` once. Not needed where a saved copy is shown at once.
 */
export function Skeleton({ kind = 'list', rows = 6, label = 'Loading', testID = 'skeleton' }: { kind?: Kind; rows?: number; label?: string; testID?: string }) {
  const { width } = useWindowDimensions();
  const [seen, setSeen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSeen(true), WAIT); return () => clearTimeout(t); }, []);
  const board = kind === 'board' && width >= 900;
  const card = (i: number) => <View key={i} style={[styles.card, styles.pad]}><Two i={i} /><Bone w="100%" h={width < breakpoints.tablet ? 44 : 42} /></View>;
  return (
    <View role="status" testID={testID}>
      {seen ? <Text style={styles.said}>{label}</Text> : null}
      <View aria-hidden style={[motion.pulse, !seen && styles.unseen]}>
        {board ? <View style={styles.board}>{some(4).map((c) => <View key={c} style={styles.col}><Bone w="50%" h={17} />{some(c % 2 ? 1 : 2).map(card)}</View>)}</View> : null}
        {kind === 'cards' || (kind === 'board' && !board) ? <View style={styles.stack}>{some(Math.min(rows, 4)).map(card)}</View> : null}
        {kind === 'list' ? (
          <View style={styles.card}>
            {some(rows).map((i) => <View key={i} style={[styles.row, i > 0 && styles.line]}><Two i={i} /><Bone w={72} h={24} /></View>)}
          </View>
        ) : null}
        {kind === 'record' ? (
          <View style={styles.stack}>
            <View style={[styles.card, styles.pad]}><Bone w="40%" h={17} /><Two i={0} /><Two i={1} /></View>
            <View style={[styles.card, styles.pad]}><Bone w="30%" h={17} />{some(rows).map((i) => <View key={i} style={[styles.fact, i > 0 && styles.line]}><Bone w="34%" /><Bone w="22%" /></View>)}</View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { opacity: 0 },
  said: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }, // for screen readers only
  bone: { borderRadius: radius.sm, backgroundColor: '#E1E8F2' },
  two: { flex: 1, minWidth: 0, gap: 8 },
  stack: { gap: 14 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  pad: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14 },
  line: { borderTopWidth: 1, borderColor: glass.line },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  board: { flexDirection: 'row', gap: 12, minHeight: 520 },
  col: { flex: 1, padding: 14, gap: 12, borderRadius: radius.lg, backgroundColor: '#E7EDF7' },
});
