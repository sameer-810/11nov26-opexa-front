import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { FormGrid, Panel, Row, Split } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, DateBox, Note } from '../../inventory/blocks';
import { useAction } from '../../inventory/ui';
import type { BoqItem } from '../../project/types';
import { handoverApi, type ChecklistStatus, type Handover, type UnitInput } from '../api/handoverApi';
import { splitSerials } from '../api/serviceApi';

const CHOICES: { value: ChecklistStatus; label: string }[] = [{ value: 'pending', label: 'Not Yet' }, { value: 'done', label: 'Done' }, { value: 'na', label: 'Not Needed' }];
const EMPTY = { item: '', name: '', warranty: '12', installed: '', serials: '' };
const toInput = (h: Handover | null): UnitInput[] => (h?.equipment ?? []).map((e) => ({ workOrderItemId: e.workOrderItemId, name: e.name, serialNo: e.serialNo, location: e.location, warrantyMonths: e.warrantyMonths, pmEveryMonths: e.pmEveryMonths, installedOn: e.installedOn ?? undefined }));

// The project team fills this before the service team gets it: machines with their numbers, and each paper or check.
export function HandoverForm({ projectId, handover, boq, onBack, onSaved, onUploaded }: { projectId: string; handover: Handover | null; boq: BoqItem[]; onBack: () => void; onSaved: () => void; onUploaded: () => void }) {
  const list = handover?.checklist ?? [];
  const [units, setUnits] = useState(() => toInput(handover));
  const [checks, setChecks] = useState<Record<string, ChecklistStatus>>({});
  const [date, setDate] = useState(handover?.handoverDate ?? todayLocal());
  const [f, setF] = useState(EMPTY);
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  // A paper added on this page can change what the server says of its line; what was chosen here stays.
  useEffect(() => { setChecks((x) => ({ ...Object.fromEntries((handover?.checklist ?? []).map((c) => [c.key, c.status])), ...x })); }, [handover]);

  const pick = (item: string) => setF((x) => ({ ...x, item, name: x.name || (boq.find((i) => i.id === item)?.description ?? '') }));
  const add = () => {
    const serials = splitSerials(f.serials);
    if (!f.item || !f.name.trim() || !serials.length) return setProblem('Choose the BOQ work and write the machine name and numbers');
    setProblem('');
    setUnits((u) => [...u, ...serials.map((serialNo) => ({ workOrderItemId: f.item, name: f.name.trim(), serialNo, warrantyMonths: parseNumber(f.warranty) ?? 12, installedOn: f.installed || undefined }))]);
    setF(EMPTY);
  };
  const save = async () => {
    if (!units.length) return setProblem('Add at least one machine');
    if (await run('save', () => handoverApi.save(projectId, { handoverDate: date, equipment: units, checklist: Object.entries(checks).map(([key, status]) => ({ key, status })) }))) onSaved();
  };
  const upload = async (key: string) => {
    if (await run(`up-${key}`, async () => {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true });
      const a = res.canceled ? undefined : res.assets?.[0];
      if (a) await handoverApi.upload(projectId, { uri: a.uri, name: a.name, mimeType: a.mimeType, file: Platform.OS === 'web' ? a.file : undefined }, key);
    })) onUploaded();
  };
  return (
    <ActionPage title="Papers And Machines" onBack={onBack} testID="ho-form" actions={[{ title: 'Save', primary: true, onPress: save, loading: busy === 'save', testID: 'ho-save' }]}>
      {problem ? <ErrorBanner message={problem} testID="ho-problem" /> : null}
      <Split
        main={(
          <>
            <Panel title="Machines Handed Over">
              {units.length ? null : <Text style={b.small}>No machines added yet.</Text>}
              {units.map((u, i) => (
                <Row key={`${u.serialNo}-${i}`} style={b.center}>
                  <View style={b.half}><Text style={b.bold}>{u.name}</Text><Text style={b.small}>{u.serialNo}, {u.warrantyMonths} months warranty</Text></View>
                  <View style={b.half}><DateBox label="Fixed On" value={u.installedOn ?? ''} onChange={(v) => setUnits((x) => x.map((y, j) => (j === i ? { ...y, installedOn: v || undefined } : y)))} testID={`ho-inst-${u.serialNo}`} /></View>
                  <Button title="Remove" variant="outline" onPress={() => setUnits((x) => x.filter((_, j) => j !== i))} testID={`ho-remove-${u.serialNo}`} />
                </Row>
              ))}
            </Panel>
            <Panel title="Papers And Checks">
              {list.length ? list.map((i) => (
                <Row key={i.key} style={b.center}>
                  <View style={b.flex}><ChoiceChips label={i.required ? `${i.label}, Must Be Done` : i.label} options={i.required ? CHOICES.filter((o) => o.value !== 'na') : CHOICES} value={checks[i.key] ?? 'pending'} onChange={(v) => setChecks((x) => ({ ...x, [i.key]: v as ChecklistStatus }))} testID={`ho-ck-${i.key}`} /></View>
                  <Button title={i.documentId ? 'Change Paper' : 'Add Paper'} variant="outline" onPress={() => upload(i.key)} loading={busy === `up-${i.key}`} testID={`ho-up-${i.key}`} />
                </Row>
              )) : <Note>Add the machines and save once. The papers and checks of your company then show here.</Note>}
            </Panel>
          </>
        )}
        side={(
          <Panel title="Add Machines">
            <DateBox label="Handover Date" value={date} onChange={setDate} testID="ho-date" />
            <SelectField label="BOQ Work" options={boq.map((i) => ({ value: i.id, label: `${i.serialNo} ${i.description}` }))} value={f.item} onChange={pick} testID="ho-item" />
            <TextField label="Machine" value={f.name} onChangeText={set('name')} testID="ho-name" />
            <TextField label="Machine Numbers, One On Each Line" value={f.serials} onChangeText={set('serials')} multiline testID="ho-serials" />
            <FormGrid>
              <TextField label="Warranty, Months" value={f.warranty} onChangeText={set('warranty')} keyboardType="number-pad" testID="ho-warranty" />
              <DateBox label="Fixed On" value={f.installed} onChange={set('installed')} testID="ho-installed" />
            </FormGrid>
            <Button title="Add Machines" icon="plus" variant="outline" onPress={add} testID="ho-add" />
          </Panel>
        )}
      />
    </ActionPage>
  );
}
