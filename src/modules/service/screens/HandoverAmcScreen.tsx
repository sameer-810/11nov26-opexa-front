import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { apiBlob } from '../../../shared/api/apiClient';
import { saveBlob } from '../../../shared/download';
import { formatDate } from '../../../shared/format';
import { printGrid } from '../../../shared/tableExport';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Panel, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { commissioningApi } from '../../commissioning/commissioningApi';
import { ActionPage, b, Note, TickRow, type Act } from '../../inventory/blocks';
import { useAction, useData } from '../../inventory/ui';
import { projectApi } from '../../project/api/projectApi';
import { amcApi, COMPLETION_LABEL, COMPLETION_TONE, handoverApi, type ChecklistItem, type HandoverUnit } from '../api/handoverApi';
import { monthYear, serviceApi } from '../api/serviceApi';
import { HandoverForm } from '../components/HandoverForm';
import { YearlyService } from '../components/YearlyService';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'HandoverAmc'>;
type Check = { key: string; label: string; must?: boolean; chip: { label: string; tone: 'success' | 'danger' | 'warning' | 'neutral' }; paper?: string | null; action?: { title: string; onPress: () => void; testID: string } };
const CHIP = { pending: { label: 'Not Yet', tone: 'danger' }, done: { label: 'Done', tone: 'success' }, na: { label: 'Not Needed', tone: 'neutral' } } as const;

// The end of a warranty counted from the day the machine was fixed.
function warrantyTill(u: HandoverUnit, from: string) {
  const day = new Date(`${(u.installedOn ?? from).slice(0, 10)}T00:00:00`);
  day.setMonth(day.getMonth() + u.warrantyMonths);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

// The finished work given to the client: papers and checks, machines with their warranty, then the yearly service.
export function HandoverAmcScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(1000);
  const pm = can(user, PERMS.PROJECT_MANAGE);
  const service = can(user, PERMS.SERVICE_MANAGE);
  const canBill = can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT);
  const { data, error, reload } = useData(useCallback(async () => {
    const [completion, handover, settings, tests, amcs, techs, boq] = await Promise.all([
      handoverApi.completion(id).catch(() => null), handoverApi.get(id), handoverApi.settings().catch(() => null), commissioningApi.list(id).catch(() => null),
      amcApi.list().catch(() => ({ rows: [] })), service ? serviceApi.technicians().catch(() => []) : [], pm ? projectApi.boq(id) : [],
    ]);
    return { completion, handover, settings, tests, amcs: amcs.rows.filter((a) => a.projectId === id), techs, boq };
  }, [id, pm, service]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [preparing, setPreparing] = useState(false);
  const [ask, setAsk] = useState<'' | 'complete' | 'return'>('');
  const [note, setNote] = useState('');
  const [seen, setSeen] = useState<string[]>([]);
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (error) return <AppScreen title="Handover" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Handover" onBack={back}><ActivityIndicator /></AppScreen>;

  const { handover: h, completion } = data;
  const editable = pm && (!h || ['draft', 'returned'].includes(h.status));
  if (preparing && editable) return <HandoverForm projectId={id} handover={h} boq={data.boq} onBack={() => setPreparing(false)} onSaved={() => { setPreparing(false); void reload(); }} onUploaded={reload} />;

  const status = completion?.status ?? 'not_requested';
  const list: Pick<ChecklistItem, 'key' | 'label' | 'required' | 'status' | 'documentId'>[] = h?.checklist?.length ? h.checklist : (data.settings?.handoverChecklist ?? []).map((i) => ({ ...i, status: 'pending' as const, documentId: null }));
  const tests = data.tests?.summary;
  const checks: Check[] = [
    { key: 'complete', label: 'All work finished', must: true, chip: { label: COMPLETION_LABEL[status], tone: COMPLETION_TONE[status] }, action: pm && completion && ['not_requested', 'rejected', 'sent_back'].includes(status) ? { title: 'Work Is Finished', onPress: () => setAsk('complete'), testID: 'ho-complete' } : undefined },
    ...(tests?.count ? [{ key: 'tests', label: 'Testing passed', chip: tests.passed === tests.count ? CHIP.done : { label: `${tests.passed} of ${tests.count}`, tone: 'danger' as const } }] : []),
    ...list.map((i) => ({ key: i.key, label: i.label, must: i.required, chip: CHIP[i.status], paper: i.documentId })),
  ];
  const open = (docId: string) => { const file = h?.files.find((x) => x.id === docId); return run(`dl-${docId}`, async () => { if (!saveBlob(await apiBlob(handoverApi.fileUrl(id, docId)), file?.name ?? 'paper')) throw new Error('Open this on the web to see the paper.'); }); };
  const checkColumns: Column<Check>[] = [
    { key: 'what', label: 'Papers And Checks', width: 240, render: (c) => <Two title={c.label} sub={c.must ? 'Must be done' : undefined} /> },
    { key: 'state', label: 'Status', width: 150, render: (c) => <StatusChip {...c.chip} testID={c.key === 'complete' ? 'ho-completion' : `ho-check-${c.key}`} /> },
    { key: 'open', label: '', width: 180, align: 'right', render: (c) => (c.action ? <Button title={c.action.title} variant="outline" onPress={c.action.onPress} testID={c.action.testID} /> : c.paper ? <Button title="Open" variant="outline" onPress={() => open(c.paper!)} testID={`ho-file-${c.paper}`} /> : null) },
  ];

  const checking = service && h?.status === 'submitted';
  const machines = h?.equipment ?? [];
  const till = (u: HandoverUnit) => warrantyTill(u, h!.handoverDate);
  const machineColumns: Column<HandoverUnit>[] = [
    { key: 'machine', label: 'Machines Handed Over', width: 260, render: (u) => <Two title={u.name} sub={[u.serialNo, u.location].filter(Boolean).join(', ')} /> },
    { key: 'till', label: 'Warranty Till', width: 150, render: (u) => monthYear(till(u)) },
  ];
  const has = (u: HandoverUnit) => u.verified || seen.includes(u.serialNo);
  const count = machines.filter(has).length;
  const warrantyEnd = machines.map(till).sort().at(-1) ?? null;

  const print = () => { if (!printGrid({ title: 'Handover', head: ['Papers And Checks', 'Status'], rows: [...checks.map((c) => [c.label, c.chip.label]), ...machines.map((u) => [`${u.name}, ${u.serialNo}`, `Warranty till ${monthYear(till(u))}`])] })) setProblem('Open this on a computer to print it.'); };
  const actions: Act[] = [
    ...(wide ? [{ title: 'PDF', icon: 'download' as const, onPress: print, testID: 'ho-print' }] : []),
    ...(editable ? [{ title: h ? 'Change Papers And Machines' : 'Add Papers And Machines', short: h ? 'Change' : 'Add Papers', onPress: () => setPreparing(true), primary: !h, testID: 'ho-edit' }] : []),
    ...(editable && h ? [{ title: 'Send To Service Team', short: 'Send To Service', primary: true, disabled: status !== 'approved', onPress: () => run('submit', () => handoverApi.submit(id)), loading: busy === 'submit', testID: 'ho-submit' }] : []),
    ...(checking ? [{ title: 'Send Back', onPress: () => setAsk('return'), testID: 'ho-return' }, { title: `Accept, ${count} Of ${machines.length} Checked`, primary: true, onPress: () => run('accept', () => handoverApi.decide(id, { action: 'accept', verifiedSerials: seen })), loading: busy === 'accept', testID: 'ho-accept' }] : []),
  ];
  const close = () => { setAsk(''); setNote(''); setProblem(''); };
  const send = async () => {
    if (ask === 'return' && note.trim().length < 3) return setProblem('Write what is wrong');
    if (await run('ask', () => (ask === 'complete' ? handoverApi.markComplete(id, note.trim()) : handoverApi.decide(id, { action: 'return', reason: note.trim() })))) close();
  };
  return (
    <ActionPage title="Handover" onBack={back} testID="handover-screen" actions={actions}>
      {problem && !ask ? <ErrorBanner message={problem} testID="ho-problem" /> : null}
      {h?.status === 'returned' ? <ErrorBanner message={`The service team sent this back: ${h.returnReason ?? ''}`} testID="ho-returned" /> : null}
      {h?.status === 'submitted' && !service ? <Note bold="Sent to the service team.">They check each machine number and accept.</Note> : null}
      {h?.status === 'accepted' ? <Note bold="Handed over." testID="ho-accepted">The service team accepted it. Handover date {formatDate(h.handoverDate)}.</Note> : null}
      {editable && h && status !== 'approved' ? <Note>Send To Service Team opens after the finished work is approved.</Note> : null}
      <View style={[b.stack, wide && st.two]}>
        <View style={wide && b.flex}><DataTable columns={checkColumns} rows={checks} keyOf={(c) => c.key} rowTestID={(c) => `ho-row-${c.key}`} compactBelow={0} testID="ho-checks" /></View>
        <View style={[b.stack, wide && b.flex]}>
          {checking ? (
            <Panel title="Machines Handed Over" note="Mark each machine whose number is right at site.">
              {machines.map((u) => <TickRow key={u.id} label={u.name} sub={[u.serialNo, u.location, `Warranty till ${monthYear(till(u))}`].filter(Boolean).join(', ')} on={has(u)} onPress={() => setSeen(has(u) ? seen.filter((x) => x !== u.serialNo) : [...seen, u.serialNo])} testID={`ho-unit-${u.serialNo}`} />)}
            </Panel>
          ) : machines.length ? <DataTable columns={machineColumns} rows={machines} keyOf={(u) => u.id} compactBelow={0} testID="ho-machines" /> : <Panel title="Machines Handed Over"><Text style={b.small}>No machines added yet.</Text></Panel>}
          <YearlyService projectId={id} handover={h} warrantyEnd={warrantyEnd} rows={data.amcs} techs={data.techs} service={service} canBill={canBill} onChange={reload} />
        </View>
      </View>
      {ask ? (
        <Dialog title={ask === 'complete' ? 'All Work Is Finished' : 'Send Back To The Project Team'} help={ask === 'complete' && !owner ? 'All levels above get the message, one of them approves.' : undefined} onClose={close} testID="ho-ask" footer={<><Button title="Cancel" variant="outline" onPress={close} /><Button title={ask === 'complete' ? (owner ? 'Approve' : 'Send For Approval') : 'Send Back'} onPress={send} loading={busy === 'ask'} testID="ho-ask-save" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <TextField label={ask === 'complete' ? 'Note (If Any)' : 'What Is Wrong'} value={note} onChangeText={setNote} multiline testID="ho-ask-note" />
        </Dialog>
      ) : null}
    </ActionPage>
  );
}

const st = StyleSheet.create({ two: { flexDirection: 'row', alignItems: 'flex-start' } });
