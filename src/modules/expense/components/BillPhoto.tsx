import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { pickAttachment } from '../../requisition/components/Attachments';
import type { Attachment } from '../../requisition/types';
import { pickReceiptPhoto, ReceiptError } from '../receipts';

type Props = { title: string; tall?: boolean; picked: PickedFile[]; onPick: (files: PickedFile[]) => void; saved?: Attachment[]; onRemoveSaved?: (id: string) => void; onProblem: (message: string) => void };

// The photo of the bill: press the box for the camera, or take one from the gallery or a file (PDF).
export function BillPhoto({ title, tall, picked, onPick, saved = [], onRemoveSaved, onProblem }: Props) {
  const add = async (get: () => Promise<PickedFile | null>) => {
    try { const f = await get(); if (f) onPick([...picked, f]); } catch (e) { onProblem(e instanceof ReceiptError ? e.message : 'Could not add the photo'); }
  };
  const file = (key: string, name: string, remove?: () => void) => (
    <View key={key} style={styles.file}><Icon name="check" size={18} color={colors.success} /><Text style={styles.name} numberOfLines={1}>{name}</Text>{remove ? <Button title="Remove" variant="ghost" onPress={remove} /> : null}</View>
  );
  return (
    <View style={styles.gap}>
      <Pressable onPress={() => void add(() => pickReceiptPhoto('camera'))} style={[styles.box, tall && styles.tall]} accessibilityRole="button" accessibilityLabel={title} testID="exp-camera">
        <Icon name="camera" size={28} color={colors.text} /><Text style={styles.title}>{title}</Text>
      </Pressable>
      {saved.map((a) => file(a.id, a.name, onRemoveSaved && (() => onRemoveSaved(a.id))))}
      {picked.map((p, i) => file(`${p.name}-${i}`, `${p.name} (to upload)`, () => onPick(picked.filter((_, j) => j !== i))))}
      <View style={styles.row}>
        <Button title="From Gallery" variant="ghost" onPress={() => void add(() => pickReceiptPhoto('gallery'))} testID="exp-gallery" />
        <Button title="PDF Or File" variant="ghost" onPress={() => void add(pickAttachment)} testID="exp-file" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  box: { minHeight: 110, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
  tall: { minHeight: 230 },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  name: { flex: 1, fontSize: 15, color: colors.text },
});
