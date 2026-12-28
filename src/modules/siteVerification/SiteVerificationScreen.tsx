import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { formatDate, formatNumber, parseNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Lines, Panel, Split, Two, useWide } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { UnitField } from '../../shared/ui/UnitField';
import { ActionPage, b, SideForm, type Act } from '../inventory/blocks';
import { errText, useAction, useData } from '../inventory/ui';
import { projectApi } from '../project/api/projectApi';
import type { BoqItem } from '../project/types';
import type { PickedFile } from '../requisition/api/requisitionApi';
import { AttachmentList, AttachmentPicker, pickAttachment } from '../requisition/components/Attachments';
import { OUTCOME_LABEL, siteVerificationApi, type SiteVerification, type VerificationInput } from './siteVerificationApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SiteVerification'>;
type Kind = 'same' | 'quantity' | 'changed' | 'extra';
const KINDS = [{ value: 'quantity', label: 'Quantity' }, { value: 'changed', label: 'Work Or Rate' }, { value: 'extra', label: 'New Material' }, { value: 'same', label: 'Nothing' }];

const nameOf = (v: SiteVerification) => (v.extraMaterial ? v.extraMaterial.description : `${v.serialNo} ${v.description}`);
const found = (v: SiteVerification) => v.reason || v.siteRemarks || v.specDifference || OUTCOME_LABEL[v.outcome];
// What follows from a check: the BOQ stays, waits for its change, or was changed.
const next = (v: SiteVerification) => (!v.variation ? { label: v.outcome === 'extra_material' ? 'New Material' : 'No Change', tone: v.outcome === 'extra_material' ? 'warning' as const : 'success' as const }
  : v.variation.status === 'approved' ? { label: 'BOQ Changed', tone: 'success' as const } : v.variation.status === 'rejected' ? { label: 'Change Rejected', tone: 'danger' as const } : { label: `Change ${v.variation.number}`, tone: 'warning' as const });

// The site compared with the BOQ. Nothing here changes the BOQ: a difference is sent as a change to approve.
export function SiteVerificationScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const wide = useWide(1000);
  const { data, error, reload } = useData(useCallback(async () => {
    const [items, rows] = await Promise.all([projectApi.boq(id), siteVerificationApi.list(id)]);
    return { items, rows };
  }, [id]));
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState('');
  const [message, setMessage] = useState('');
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (!data) return <AppScreen title="Site Check" onBack={back}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const chosen = data.rows.find((v) => v.id === openId) ?? (wide ? data.rows[0] : undefined);
  const done = (m: string) => { setMessage(m); setAdding(false); void reload(); };
  const close = () => { setAdding(false); setOpenId(''); };
  const form = adding ? <CheckForm page={!wide} projectId={id} items={data.items} rows={data.rows} onSaved={done} onCancel={close} /> : null;
  if (form && !wide) return form;
  const side = form ?? (chosen ? <CheckDetail projectId={id} v={chosen} onDone={done} onChange={() => navigation.navigate('ProjectVariations', { id })} /> : null);
  const sideOnly = !wide && Boolean(side);
  const columns: Column<SiteVerification>[] = [
    { key: 'found', label: 'What Was Found', width: 300, render: (v) => <Two title={found(v)} sub={nameOf(v)} />, sort: found, csv: (v) => `${found(v)}, ${nameOf(v)}` },
    { key: 'by', label: 'By', width: 130, render: (v) => v.inspectedBy?.name ?? '-', sort: (v) => v.inspectedBy?.name ?? '' },
    { key: 'date', label: 'Date', width: 110, render: (v) => formatDate(v.inspectedAt), sort: (v) => v.inspectedAt },
    { key: 'next', label: 'Next', width: 150, render: (v) => <StatusChip {...next(v)} />, sort: (v) => next(v).label, csv: (v) => next(v).label },
  ];
  const actions: Act[] = adding || sideOnly ? [] : [{ title: 'Add Check', icon: 'plus', primary: true, onPress: () => { setAdding(true); setMessage(''); }, testID: 'sv-add' }];
  return (
    <ActionPage title="Site Check" onBack={sideOnly ? close : back} testID="site-verification-screen" actions={actions}>
      {message ? <Text style={b.good} accessibilityLiveRegion="polite" testID="sv-message">{message}</Text> : null}
      {sideOnly ? side : (
        <Split side={side} main={(
          <DataTable testID="sv-table" columns={columns} rows={data.rows} keyOf={(v) => v.id} rowTestID={(v) => `sv-${v.number}`} onRowPress={(v) => { setOpenId(v.id); setAdding(false); }} rowStyle={(v) => (wide && !adding && v.id === chosen?.id ? b.on : undefined)}
            empty="Nothing is written yet. Add a check when the site is different from the BOQ." phoneRow={(v) => ({ title: found(v), sub: `${nameOf(v)}, ${formatDate(v.inspectedAt)}`, right: <StatusChip {...next(v)} /> })} />
        )} />
      )}
    </ActionPage>
  );
}

function CheckDetail({ projectId, v, onDone, onChange }: { projectId: string; v: SiteVerification; onDone: (message: string) => void; onChange: () => void }) {
  const { busy, problem, run, setProblem } = useAction(() => undefined);
  const needs = v.extraMaterial?.qty ?? v.actualQty;
  const mayAsk = v.outcome !== 'reduced' && v.outcome !== 'extra_material' && !v.requisitionId;
  const photo = async () => { const f = await pickAttachment(); if (f) await run('photo', async () => { await siteVerificationApi.attach(projectId, v.id, f); onDone('Photo added.'); }); };
  return (
    <Panel title={found(v)} testID="sv-detail">
      <Lines items={[
        ...(v.extraMaterial ? [{ label: 'Material', value: v.extraMaterial.description }] : [{ label: 'BOQ item', value: v.serialNo }, { label: 'In BOQ', value: `${formatNumber(v.approvedQty)} ${v.unit}` }]),
        ...(needs == null ? [] : [{ label: 'Site needs', value: `${formatNumber(needs)} ${v.extraMaterial?.unit ?? v.unit}` }]),
        { label: 'Photos', value: String(v.attachments.length) },
      ]} />
      {[v.specDifference, v.siteRemarks].filter((x) => x && x !== found(v)).map((x) => <Text key={x} style={b.text}>{x}</Text>)}
      <AttachmentList items={v.attachments.map((a) => ({ ...a, contentType: '', size: 0, uploadedAt: v.inspectedAt }))} onError={setProblem} fetchFile={(a) => siteVerificationApi.download(projectId, v.id, a.id)} />
      {problem ? <ErrorBanner message={problem} testID="sv-error" /> : null}
      <Button title="Add Photo" icon="camera" variant="outline" onPress={() => void photo()} loading={busy === 'photo'} testID={`sv-attach-${v.number}`} />
      {mayAsk ? <Button title="Ask For Material" variant="outline" loading={busy === 'mr'} onPress={() => void run('mr', async () => { const mr = await siteVerificationApi.raiseRequisition(projectId, v.id, {}); onDone(`Material request ${mr.number} is made.`); })} testID={`sv-mr-${v.number}`} /> : null}
      {v.variation ? <Button title={`Open Change ${v.variation.number}`} variant="outline" onPress={onChange} testID={`sv-change-${v.number}`} /> : null}
    </Panel>
  );
}

function CheckForm({ page, projectId, items, rows, onSaved, onCancel }: { page: boolean; projectId: string; items: BoqItem[]; rows: SiteVerification[]; onSaved: (message: string) => void; onCancel: () => void }) {
  const [itemId, setItemId] = useState('');
  const [kind, setKind] = useState<Kind>('quantity');
  const [f, setF] = useState({ reason: '', needs: '', qty: '', rate: '', spec: '', remarks: '', material: '', unit: '' });
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const item = items.find((i) => i.id === itemId);
  // The newest check of the item knows the quantity with its approved changes.
  const inBoq = rows.find((r) => r.workOrderItemId === itemId)?.approvedQty ?? item?.quantity ?? 0;
  const over = Number(((parseNumber(f.needs) ?? inBoq) - inBoq).toFixed(3));

  const body = (): VerificationInput | string => {
    const text = { reason: f.reason.trim(), specDifference: f.spec.trim(), siteRemarks: f.remarks.trim() };
    if (kind === 'extra') return f.material.trim().length > 1 && f.unit.trim() && parseNumber(f.qty) ? { ...text, outcome: 'extra_material', extraMaterial: { description: f.material.trim(), unit: f.unit.trim(), qty: parseNumber(f.qty) ?? 0 } } : 'Write the material, its unit and how much is needed';
    if (!item) return 'Choose the BOQ item';
    if (kind === 'changed') return parseNumber(f.qty) && parseNumber(f.rate) !== null ? { ...text, workOrderItemId: itemId, outcome: 'changed', changedQty: parseNumber(f.qty) ?? 0, revisedRate: parseNumber(f.rate) ?? 0 } : 'Write how much changes and the new rate';
    if (kind === 'quantity' && parseNumber(f.needs) === null) return 'Write how much the site needs';
    if (kind === 'same' || over === 0) return { ...text, workOrderItemId: itemId, outcome: 'matches' };
    return { ...text, workOrderItemId: itemId, outcome: over > 0 ? 'additional' : 'reduced', actualQty: parseNumber(f.needs) ?? 0 };
  };
  const save = async () => {
    const input = body();
    if (typeof input === 'string') return setProblem(input);
    setBusy(true);
    setProblem('');
    try {
      const v = await siteVerificationApi.create(projectId, input);
      let failed = 0;
      for (const p of picked) await siteVerificationApi.attach(projectId, v.id, p).catch(() => { failed += 1; });
      onSaved(`Check saved.${v.variation ? ` BOQ change ${v.variation.number} is sent. All levels above get the message, one of them approves.` : ''}${failed ? ' Some photos could not be uploaded.' : ''}`);
    } catch (e) {
      setProblem(errText(e));
      setBusy(false);
    }
  };
  const asks = kind === 'changed' || (kind === 'quantity' && over !== 0);
  return (
    <SideForm page={page} title={page ? 'Site Check' : 'Add Check'} onBack={onCancel} testID="site-verification-screen" formID="sv-form" actions={[
      { title: 'Cancel', onPress: onCancel, testID: 'sv-cancel' }, { title: asks ? 'Ask For Change' : 'Save', primary: true, onPress: () => void save(), loading: busy, testID: 'sv-save' },
    ]}>
      {kind === 'extra' ? null : <SelectField label="BOQ Item" value={itemId} onChange={setItemId} placeholder="Choose the item" testID="sv-item" options={items.map((i) => ({ value: i.id, label: `${i.serialNo} ${i.description}`, hint: `${formatNumber(i.quantity)} ${i.unit}` }))} />}
      <TextField label="What Did You Find" value={f.reason} onChangeText={set('reason')} multiline placeholder="Example: a beam blocks the old route" testID="sv-reason" />
      <ChoiceChips label="What Is Different" options={KINDS} value={kind} onChange={(v) => setKind(v as Kind)} testID="sv-kind" />
      {kind === 'quantity' && item ? <><Lines items={[{ label: 'In BOQ', value: `${formatNumber(inBoq)} ${item.unit}`, testID: 'sv-in-boq' }]} /><TextField label={`Site Needs, ${item.unit}`} value={f.needs} onChangeText={set('needs')} keyboardType="decimal-pad" testID="sv-needs" /></> : null}
      {kind === 'extra' ? <><TextField label="Material" value={f.material} onChangeText={set('material')} testID="sv-mat-desc" /><UnitField label="Unit" value={f.unit} onChangeText={set('unit')} testID="sv-mat-unit" /><TextField label="How Much Is Needed" value={f.qty} onChangeText={set('qty')} keyboardType="decimal-pad" testID="sv-mat-qty" /></> : null}
      {kind === 'changed' ? <><TextField label="How Much Changes" value={f.qty} onChangeText={set('qty')} keyboardType="decimal-pad" testID="sv-changed-qty" /><TextField label="New Rate" value={f.rate} onChangeText={set('rate')} keyboardType="decimal-pad" testID="sv-new-rate" /></> : null}
      <TextField label="Difference In Make Or Size" value={f.spec} onChangeText={set('spec')} placeholder="Optional" testID="sv-diff" />
      <TextField label="Note" value={f.remarks} onChangeText={set('remarks')} placeholder="Optional" testID="sv-remarks" />
      <AttachmentPicker picked={picked} onPick={setPicked} />
      {asks && item ? <Text style={b.text} testID="sv-result">{kind === 'changed' ? 'This' : `This is ${formatNumber(Math.abs(over))} ${item.unit} ${over > 0 ? 'over' : 'under'} the BOQ, so it`} needs a BOQ change.</Text> : null}
      {problem ? <ErrorBanner message={problem} testID="sv-error" /> : null}
    </SideForm>
  );
}
