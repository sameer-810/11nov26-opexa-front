import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Icon } from '../../../shared/ui/Icon';
import { FormGrid, Lines, Panel, Split, useWide, WideField } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import type { BoqViewLine } from '../../project/types';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { pickAttachment } from '../../requisition/components/Attachments';
import { WideStepper } from '../../requisition/components/WideStepper';
import type { VariationInput, VariationType } from '../types';

export type ChangeDraft = { lineId: string; type: VariationType; qty: string; rate: string; reason: string; name: string; remarks: string; photo: PickedFile | null };
export const emptyChange: ChangeDraft = { lineId: '', type: 'additional', qty: '', rate: '', reason: '', name: '', remarks: '', photo: null };

// What the server is sent, or null while something needed is missing.
export function changeInput(d: ChangeDraft): VariationInput | null {
  const qty = parseNumber(d.qty);
  const rate = parseNumber(d.rate);
  // A new total may be 0; the quantity of a price change may not.
  if (!d.lineId || qty === null || qty < 0 || (d.type === 'changed' && (!qty || rate === null)) || d.reason.trim().length < 5) return null;
  return {
    workOrderItemId: d.lineId, reason: d.reason.trim(),
    ...(d.type === 'changed' ? { type: d.type, changedQty: qty, revisedRate: rate ?? 0 } : { revisedQty: qty }),
    ...(d.name.trim() ? { name: d.name.trim() } : {}), ...(d.remarks.trim() ? { engineerRemarks: d.remarks.trim() } : {}),
  };
}

const n = (x: number | null | undefined) => (x == null ? '—' : formatNumber(x));

// Asking for a change of one BOQ item: more, less, or another price. Beside it: how much of the item there is now.
export function ChangeForm({ value: d, onChange, lines }: { value: ChangeDraft; onChange: (d: ChangeDraft) => void; lines: BoqViewLine[] }) {
  const wide = useWide(600);
  const [more, setMore] = useState(false);
  const set = (x: Partial<ChangeDraft>) => onChange({ ...d, ...x });
  const line = lines.find((l) => l.id === d.lineId);
  const total = parseNumber(d.qty);
  const now = line ? line.allowedQty ?? line.quantity : 0;
  const by = d.type !== 'changed' && line && total !== null ? total - now : null;
  const facts = line ? (
    <Panel title={line.description} testID={`vq-${line.serialNo}`}>
      <Lines items={[
        { label: 'In BOQ At First', value: `${n(line.originalQty)} ${line.unit}` },
        { label: 'Approved', value: `${n(line.boqApprovedQty ?? line.quantity)} ${line.unit}` },
        { label: 'Approved Changes', value: `${n(line.variationQty)} ${line.unit}` },
        ...(line.pendingVariationQty ? [{ label: 'Waiting For Approval', value: `${n(line.pendingVariationQty)} ${line.unit}` }] : []),
        { label: 'Most You Can Use', value: `${n(line.allowedQty ?? line.quantity)} ${line.unit}` },
        { label: 'Work Done', value: `${n(line.executedQty)} ${line.unit}` },
        ...(typeof line.executedAmount === 'number' ? [{ label: 'Work Done, Amount', value: formatMoney(line.executedAmount) }] : []),
        ...(line.overBoq ? [{ label: 'Over The BOQ', value: `${n(line.overBoqQty)} ${line.unit}`, bad: true }] : []),
      ]} />
    </Panel>
  ) : null;
  const form = (
    <FormGrid>
      <ChoiceChips label="What Kind Of Change" options={[{ value: 'additional', label: 'Quantity Changes' }, { value: 'changed', label: 'Other Price' }]} value={d.type} onChange={(type) => set({ type: type as VariationType })} testID="variation-type" />
      <SelectField label="BOQ Item" value={d.lineId} onChange={(lineId) => set({ lineId })} placeholder="Choose the item" options={lines.map((l) => ({ value: l.id, label: `${l.serialNo} ${l.description}`, hint: `${formatNumber(l.allowedQty ?? l.quantity)} ${l.unit} in BOQ` }))} testID="variation-line" />
      <View style={styles.gap}>
        <WideStepper label={d.type === 'changed' ? 'Quantity At The New Price' : 'New Total Quantity'} value={d.qty} onChange={(q) => set({ qty: q })} unit={line?.unit ?? ''} testID="variation-qty" />
        {by !== null && line ? <Text style={styles.small} testID="variation-total-note">Now {formatNumber(now)} {line.unit}, so {formatNumber(Math.abs(by))} {line.unit} {by < 0 ? 'less. It cannot go below what is already asked, measured or billed.' : 'more.'}</Text> : null}
      </View>
      {d.type === 'changed' ? <TextField label="New Unit Price" value={d.rate} onChangeText={(rate) => set({ rate })} keyboardType="decimal-pad" testID="variation-new-rate" /> : null}
      <WideField><TextField label="Why" value={d.reason} onChangeText={(reason) => set({ reason })} placeholder="e.g. A beam blocks the old route" multiline testID="variation-reason" /></WideField>
      <WideField>
        <Pressable onPress={async () => { const photo = await pickAttachment(); if (photo) set({ photo }); }} accessibilityRole="button" style={styles.photo} testID="variation-photo">
          <Icon name="camera" size={26} color={colors.text} />
          <Text style={styles.b}>{d.photo ? d.photo.name : 'Add A Photo'}</Text>
        </Pressable>
      </WideField>
      {more ? (
        <>
          <TextField label="Short Name" value={d.name} onChangeText={(name) => set({ name })} placeholder="e.g. Client added two rooms" testID="variation-name" />
          <TextField label="What The Site Found" value={d.remarks} onChangeText={(remarks) => set({ remarks })} testID="variation-remarks" />
        </>
      ) : <Button title="More Fields" variant="ghost" onPress={() => setMore(true)} style={styles.self} testID="variation-more" />}
    </FormGrid>
  );
  return <Split side={facts} main={wide ? <Panel testID="variation-form">{form}</Panel> : <View testID="variation-form">{form}</View>} />;
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  self: { alignSelf: 'flex-start' },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  photo: { alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 104, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface },
});
