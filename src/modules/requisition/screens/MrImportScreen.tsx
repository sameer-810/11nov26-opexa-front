import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { SelectField } from '../../../shared/ui/SelectField';
import { Panel } from '../../../shared/ui/page';
import { CheckedRows, type CheckedColumn } from '../../import/CheckedRows';
import { ExcelImportSheet } from '../../import/ExcelImportSheet';
import type { ImportRowBase } from '../../import/importApi';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import { isTaken, productOf, type Product } from '../components/mrLines';
import { requisitionApi } from '../api/requisitionApi';
import type { BalanceRow } from '../types';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'MrImport'>;
type Target = { type: 'boq' | 'material' | 'new_material' | 'skip'; id?: string; label?: string; unit?: string; boqNumber?: string; balance?: number } | null;
export type MrImportRow = ImportRowBase & {
  serial: string; description: string; make: string; unit: string; quantity: number | null; remark: string; boqRef: string; target: Target; matchedBy: 'description' | 'reference' | 'manual' | null;
  qty: number | null; suggestions: { type: 'boq' | 'material'; id: string; label: string; unit: string }[]; warnings: string[]; unitMismatch?: boolean; change?: string;
};
export type MrImportExtra = {
  scenario: 'A' | 'B' | 'C' | 'none'; boqs: { id: string; number: string }[]; lineCount: number; sheetInfo: { requestNo: string; date: string; project: string };
  options: { id: string; label: string; unit: string; balance: number }[];
  diff: { number: string; added: number; changed: number; unchanged: number; kept: { description: string; qty: number; unit: string }[] } | null;
  target?: { type: string; id: string; number: string };
};
type Choice = { workOrderItemId?: string; materialId?: string; createMaterial?: boolean; skip?: boolean; unitOk?: boolean };

const HOW = { A: 'Rows with exactly the name of a BOQ item are matched to it. Check them.', B: 'The sheet has BOQ item numbers: rows are matched by that number only.', C: 'This project has more than one approved BOQ and the sheet names none: choose the BOQ item for every row.', none: 'This project has no approved BOQ yet: choose the material for each row.' };
const LABELS = { serial: 'Serial No', description: 'Material Description', make: 'Make', unit: 'Unit', quantity: 'Quantity', remark: 'Remark', boqRef: 'BOQ Item No.', boqNumber: 'BOQ No.' };
const targetText = (r: MrImportRow) => (!r.target ? '' : r.target.type === 'skip' ? 'Skipped' : r.target.type === 'new_material' ? `New material: ${r.target.label}` : `${r.target.boqNumber ? `${r.target.boqNumber}, ` : ''}${r.target.label}`);
const COLS: CheckedColumn<MrImportRow>[] = [
  { key: 'description', label: 'In Your Sheet', width: 230, render: (r) => r.description },
  { key: 'qty', label: 'Quantity', width: 90, right: true, render: (r) => (r.quantity == null ? '' : `${formatNumber(r.quantity)} ${r.unit}`) },
  { key: 'target', label: 'Goes To', width: 250, render: targetText },
  { key: 'req', label: 'Asked', width: 100, right: true, render: (r) => (r.qty == null || !r.target || r.target.type === 'skip' ? '' : `${formatNumber(r.qty)} ${r.target.unit ?? ''}`) },
  { key: 'how', label: 'Matched', width: 130, check: true, render: (r) => (r.matchedBy === 'description' ? 'By description' : r.matchedBy === 'reference' ? 'By BOQ item no.' : r.matchedBy === 'manual' ? 'By you' : '') },
];
const noteOf = (r: MrImportRow) => ['Good', r.change && r.change !== 'same' ? (r.change === 'new' ? 'New line' : `Change: ${r.change}`) : '', ...r.warnings].filter(Boolean).join('. ');
const encode = (c: Choice | undefined) => (c?.skip ? 'skip' : c?.createMaterial ? 'new' : c?.workOrderItemId ? `boq:${c.workOrderItemId}` : c?.materialId ? `mat:${c.materialId}` : '');
const decode = (v: string): Choice => (v === 'skip' ? { skip: true } : v === 'new' ? { createMaterial: true } : v.startsWith('boq:') ? { workOrderItemId: v.slice(4) } : v.startsWith('mat:') ? { materialId: v.slice(4) } : {});

// A site's MR sheet becomes a draft request. Where the BOQ line is not certain the uploader chooses it; nothing is guessed.
export function MrImportScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { projectId, requisitionId } = route.params;
  const [lines, setLines] = useState<Record<string, Choice>>({});
  const [materials, setMaterials] = useState<{ value: string; label: string; hint: string; unit: string }[]>([]);
  const [boqRows, setBoqRows] = useState<BalanceRow[]>([]); // for the material each BOQ item is stocked as
  useEffect(() => {
    inventoryApi.materials().then((m) => setMaterials(m.filter((x) => x.isActive).map((x) => ({ value: `mat:${x.id}`, label: x.name, hint: `Material, ${x.unit}`, unit: x.unit })))).catch(() => undefined);
    requisitionApi.balance(projectId).then(setBoqRows).catch(() => undefined);
  }, [projectId]);
  const back = () => (requisitionId ? navigation.navigate('RequisitionDetail', { id: requisitionId }) : navigation.navigate('Requisitions', { projectId }));
  // What the other rows of the sheet go to (your choice, else the app's match) is not offered again.
  const productFor = (value: string, unit: string): Product => (value.startsWith('boq:') ? productOf('boq', value.slice(4), null, unit, boqRows) : productOf('extra', undefined, value.slice(4), unit));
  const takenElsewhere = (all: MrImportRow[], row: number) => all.filter((x) => x.row !== row).flatMap((x) => {
    const value = encode(lines[x.row]) || (x.target?.id ? `${x.target.type === 'boq' ? 'boq' : 'mat'}:${x.target.id}` : '');
    return value.includes(':') ? [productFor(value, materials.find((m) => m.value === value)?.unit ?? x.target?.unit ?? '')] : [];
  });
  const set = (row: number, c: Choice) => setLines((s) => ({ ...s, [row]: c }));

  return (
    <ExcelImportSheet<MrImportRow, MrImportExtra>
      docType="mr" fields={{ projectId, requisitionId, resolutions: { lines } }} labels={LABELS}
      frame={(p) => <AppScreen title={requisitionId ? 'Update The Draft From Excel' : 'Material Request From Excel'} onBack={back} testID="mr-import-screen" {...p} />}
      help={{ columns: 'Tell the app which column of your Excel sheet is which. It then makes a draft request.', rows: '' }}
      goes="Choose where each column of your sheet goes in the request."
      foot={`The file opens as a draft in the same request sheet. Check it, then ${owner ? 'approve it' : 'send it for approval'}.`}
      about={<Panel><Text style={styles.text}>The sheet needs a Material Description and a Quantity. Sr. No., Make, Unit, Remark and BOQ Item No. are read too. A letterhead above and a signature below are fine.</Text></Panel>}
      confirmLabel={(p) => (p.diff ? `Update ${p.diff.number}, ${p.lineCount} Line${p.lineCount === 1 ? '' : 's'}` : `Create Draft, ${p.lineCount} Line${p.lineCount === 1 ? '' : 's'}`)}
      onDone={(d) => { if (d.target) navigation.replace('RequisitionDetail', { id: d.target.id, draftSaved: true }); }}
      rows={(p, recheck) => {
        const open = p.rows.filter((r) => r.target?.type !== 'skip' && (!r.target || r.matchedBy === 'manual' || r.unitMismatch));
        return (
          <>
            <Text style={styles.muted} testID="mr-import-scenario">{HOW[p.scenario]}{p.sheetInfo.requestNo ? ` Sheet request no. ${p.sheetInfo.requestNo}.` : ''}</Text>
            {p.diff ? (
              <Panel title={`Changes To ${p.diff.number}`} testID="mr-import-diff">
                <Text style={styles.text}>{p.diff.added} new, {p.diff.changed} changed, {p.diff.unchanged} not changed</Text>
                {p.diff.kept.length ? <Text style={styles.muted}>Not in the file and kept as they are: {p.diff.kept.map((k) => `${k.description} (${formatNumber(k.qty)} ${k.unit})`).join(', ')}</Text> : null}
              </Panel>
            ) : null}
            {open.length ? (
              <Panel title="Rows That Need Your Choice" testID="mr-import-choices">
                <View style={styles.gap}>
                {open.map((r) => {
                  const taken = takenElsewhere(p.rows, r.row);
                  return (
                  <View key={r.row} style={styles.gapSm}>
                    <SelectField label={`Row ${r.row}: ${r.description} (${r.quantity ?? '?'} ${r.unit})`} placeholder="Choose the BOQ item or material" value={encode(lines[r.row])} onChange={(v) => set(r.row, { ...decode(v), unitOk: lines[r.row]?.unitOk })} testID={`mr-row-${r.row}`}
                      options={[
                        ...[...r.suggestions.map((s) => ({ value: `${s.type === 'boq' ? 'boq' : 'mat'}:${s.id}`, label: s.label, hint: `Same name, ${s.unit}`, unit: s.unit })),
                        ...p.options.filter((o) => !r.suggestions.some((s) => s.id === o.id)).map((o) => ({ value: `boq:${o.id}`, label: o.label, hint: `${formatNumber(o.balance)} ${o.unit} left in BOQ`, unit: o.unit })),
                        ...materials.filter((m) => !r.suggestions.some((s) => `mat:${s.id}` === m.value))].filter((o) => !isTaken(taken, productFor(o.value, o.unit))).map(({ value, label, hint }) => ({ value, label, hint })),
                        { value: 'new', label: `Add "${r.description}" as a new material`, hint: 'Not in BOQ' }, { value: 'skip', label: 'Skip this row' },
                      ]} />
                    {r.unitMismatch && r.target?.unit ? (
                      <Button title={lines[r.row]?.unitOk ? `Quantity confirmed as ${r.target.unit}` : `Confirm: ${r.quantity} is in ${r.target.unit} (sheet says ${r.unit})`} variant={lines[r.row]?.unitOk ? 'ghost' : 'outline'}
                        onPress={() => set(r.row, { ...lines[r.row], unitOk: !lines[r.row]?.unitOk })} testID={`mr-unit-${r.row}`} style={{ alignSelf: 'flex-start' }} />
                    ) : null}
                  </View>
                  );
                })}
                <Button title="Check The Rows Again" variant="outline" onPress={recheck} testID="mr-import-recheck" style={{ alignSelf: 'flex-start' }} />
                </View>
              </Panel>
            ) : null}
            <Text style={[styles.b, p.errorCount ? styles.bad : styles.good]} testID="import-summary">
              {!p.rows.length ? 'No rows are found under the headings.' : p.errorCount ? `${p.errorCount} of ${p.rows.length} rows need a fix. No draft is made until then.` : `All ${p.rows.length} rows are good.`}
            </Text>
            <CheckedRows rows={p.rows} columns={COLS} group="REQUEST" result={(r) => (r.errors.length ? { text: r.errors.join('; '), tone: 'bad' } : { text: noteOf(r), tone: 'good' })} />
          </>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  gapSm: { gap: 8 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  good: { color: colors.success },
  bad: { color: colors.danger },
});
