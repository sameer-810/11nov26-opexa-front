import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { SelectField } from '../../../shared/ui/SelectField';
import { ExcelImportPanel, type PreviewColumn } from '../../import/ExcelImportPanel';
import type { ImportRowBase } from '../../import/importApi';
import { inventoryApi } from '../../inventory/api/inventoryApi';
import { Section, styles } from '../../procurement/ui';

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

const HOW = { A: 'This project has one approved BOQ: rows whose description is exactly a BOQ line are matched to it. Check them.', B: 'The sheet carries BOQ item numbers: rows are matched by that number only.', C: 'This project has several approved BOQs and the sheet names none: choose the BOQ line for every row.', none: 'This project has no approved BOQ yet: a row can only be a material outside the BOQ, chosen by you.' };
const targetText = (r: MrImportRow) => (!r.target ? '' : r.target.type === 'skip' ? 'Skipped' : r.target.type === 'new_material' ? `New material: ${r.target.label}` : `${r.target.boqNumber ? `${r.target.boqNumber} · ` : ''}${r.target.label}`);
const COLS: PreviewColumn<MrImportRow>[] = [
  { key: 'description', label: 'In the sheet', width: 230, render: (r) => r.description },
  { key: 'qty', label: 'Qty', width: 90, render: (r) => (r.quantity == null ? '—' : `${formatNumber(r.quantity)} ${r.unit}`) },
  { key: 'target', label: 'Goes to', width: 250, render: targetText },
  { key: 'req', label: 'Requested', width: 100, render: (r) => (r.qty == null || !r.target || r.target.type === 'skip' ? '' : `${formatNumber(r.qty)} ${r.target.unit ?? ''}`) },
  { key: 'how', label: 'Matched', width: 110, render: (r) => (r.matchedBy === 'description' ? 'By description' : r.matchedBy === 'reference' ? 'By BOQ item no.' : r.matchedBy === 'manual' ? 'By you' : '') },
  { key: 'note', label: 'Note', width: 260, render: (r) => [r.change && r.change !== 'same' ? (r.change === 'new' ? 'New line' : `Change: ${r.change}`) : '', ...r.warnings].filter(Boolean).join('; ') },
];
const encode = (c: Choice | undefined) => (c?.skip ? 'skip' : c?.createMaterial ? 'new' : c?.workOrderItemId ? `boq:${c.workOrderItemId}` : c?.materialId ? `mat:${c.materialId}` : '');
const decode = (v: string): Choice => (v === 'skip' ? { skip: true } : v === 'new' ? { createMaterial: true } : v.startsWith('boq:') ? { workOrderItemId: v.slice(4) } : v.startsWith('mat:') ? { materialId: v.slice(4) } : {});

// A site's MR sheet becomes a draft request. Where the BOQ line is not certain the uploader chooses it; nothing is guessed.
export function MrImportScreen({ navigation, route }: Props) {
  const { projectId, requisitionId } = route.params;
  const [lines, setLines] = useState<Record<string, Choice>>({});
  const [materials, setMaterials] = useState<{ value: string; label: string; hint: string }[]>([]);
  useEffect(() => {
    inventoryApi.materials().then((m) => setMaterials(m.filter((x) => x.isActive).map((x) => ({ value: `mat:${x.id}`, label: x.name, hint: `Material · ${x.code} · ${x.unit}` })))).catch(() => undefined);
  }, []);
  const back = () => (requisitionId ? navigation.navigate('RequisitionDetail', { id: requisitionId }) : navigation.navigate('Requisitions', { projectId }));
  const set = (row: number, c: Choice) => setLines((s) => ({ ...s, [row]: c }));

  return (
    <AppScreen title={requisitionId ? 'Update the draft from Excel' : 'Material request from Excel'} subtitle="The file becomes a draft. You check it and send it for approval yourself." onBack={back} testID="mr-import-screen">
      <Text style={styles.muted}>Columns: Sr. No., Material description, Make, Unit, Qty, Remark, and optionally BOQ item no. and BOQ number. A letterhead above the headings and a signature block below are fine.</Text>
      <ExcelImportPanel<MrImportRow, MrImportExtra>
        docType="mr" columns={COLS} fields={{ projectId, requisitionId, resolutions: { lines } }}
        confirmLabel={(p) => (p.diff ? `Update ${p.diff.number} (${p.lineCount} lines from the file)` : `Create a draft request with ${p.lineCount} line${p.lineCount === 1 ? '' : 's'}`)}
        onDone={(d) => { if (d.target) navigation.replace('RequisitionDetail', { id: d.target.id, draftSaved: true }); }}
        extra={(p, recheck) => {
          const open = p.rows.filter((r) => r.target?.type !== 'skip' && (!r.target || r.matchedBy === 'manual' || r.unitMismatch));
          return (
            <>
              <Text style={styles.muted} testID="mr-import-scenario">{HOW[p.scenario]}{p.sheetInfo.requestNo ? ` Sheet request no. ${p.sheetInfo.requestNo}.` : ''}</Text>
              {p.diff ? (
                <Section title={`Changes to ${p.diff.number}`} testID="mr-import-diff">
                  <Text style={styles.title}>{p.diff.added} new · {p.diff.changed} changed · {p.diff.unchanged} unchanged</Text>
                  {p.diff.kept.length ? <Text style={styles.muted}>Not in the file and kept as they are: {p.diff.kept.map((k) => `${k.description} (${formatNumber(k.qty)} ${k.unit})`).join(', ')}</Text> : null}
                </Section>
              ) : null}
              {open.length ? (
                <Section title="Rows that need your choice" testID="mr-import-choices">
                  {open.map((r) => (
                    <View key={r.row} style={styles.list}>
                      <SelectField label={`Row ${r.row}: ${r.description} (${r.quantity ?? '?'} ${r.unit})`} placeholder="Choose the BOQ line or material" value={encode(lines[r.row])} onChange={(v) => set(r.row, { ...decode(v), unitOk: lines[r.row]?.unitOk })} testID={`mr-row-${r.row}`}
                        options={[
                          ...r.suggestions.map((s) => ({ value: `${s.type === 'boq' ? 'boq' : 'mat'}:${s.id}`, label: s.label, hint: `Same name · ${s.unit}` })),
                          ...p.options.filter((o) => !r.suggestions.some((s) => s.id === o.id)).map((o) => ({ value: `boq:${o.id}`, label: o.label, hint: `BOQ balance ${formatNumber(o.balance)} ${o.unit}` })),
                          ...materials.filter((m) => !r.suggestions.some((s) => `mat:${s.id}` === m.value)),
                          { value: 'new', label: `Add "${r.description}" as a new material`, hint: 'Outside the BOQ' }, { value: 'skip', label: 'Skip this row' },
                        ]} />
                      {r.unitMismatch && r.target?.unit ? (
                        <Button title={lines[r.row]?.unitOk ? `Quantity confirmed as ${r.target.unit}` : `Confirm: ${r.quantity} is in ${r.target.unit} (sheet says ${r.unit})`} variant={lines[r.row]?.unitOk ? 'ghost' : 'outline'}
                          onPress={() => set(r.row, { ...lines[r.row], unitOk: !lines[r.row]?.unitOk })} testID={`mr-unit-${r.row}`} style={{ alignSelf: 'flex-start' }} />
                      ) : null}
                    </View>
                  ))}
                  <Button title="Check the file again" variant="outline" onPress={recheck} testID="mr-import-recheck" style={{ alignSelf: 'flex-start' }} />
                </Section>
              ) : null}
            </>
          );
        }}
      />
    </AppScreen>
  );
}
