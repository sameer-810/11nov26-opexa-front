import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors } from '../../../shared/designSystem';
import { todayLocal } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ChoiceBoxes } from '../../../shared/ui/ChoiceBoxes';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Panel, Split, Two, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { DateBox } from '../../procurement/components/DateBox';
import { dayText } from '../../reminder/when';
import { approvalApi, type Delegation, type Person, type WorkPart } from '../api/approvalApi';
import { roleName } from '../components/ApprovalHistory';
import { typeName } from '../words';

type Props = NativeStackScreenProps<RootStackParamList, 'Delegations'>;
type Row = Delegation & { state: 'now' | 'coming' | 'over'; mine: boolean };
type Data = { rows: Row[]; people: Person[] };
const PARTS: { value: WorkPart; label: string }[] = [{ value: 'approvals', label: 'Approvals' }, { value: 'payments', label: 'Payments' }, { value: 'bills', label: 'Bills' }];
const ALL = PARTS.map((p) => p.value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const inDays = (n: number) => todayLocal(new Date(Date.now() + n * 86400000));
const until = (d: Delegation) => (d.revokedAt && d.revokedAt < d.endsAt ? d.revokedAt : d.endsAt);

// Give your approvals to a colleague while you are away, see who worked for whom, and end it early.
export function DelegationsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(600);
  const wide = useWide(1000);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [delegateId, setDelegateId] = useState('');
  const [from, setFrom] = useState(todayLocal());
  const [to, setTo] = useState(inDays(7));
  const [parts, setParts] = useState<WorkPart[]>(ALL);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [mine, people] = await Promise.all([approvalApi.delegations(), approvalApi.people()]);
      const live = (list: Delegation[], given: boolean) => list.map((d): Row => ({ ...d, state: d.active ? 'now' : 'coming', mine: given }));
      setData({ rows: [...live(mine.given, true), ...live(mine.received, false), ...(mine.past ?? []).map((d): Row => ({ ...d, state: 'over', mine: false }))], people });
    } catch (e) { setLoadError(e instanceof ApiError ? e.message : 'Could not load this page'); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setError(''); setBusy(key);
    try { await fn(); await load(); return true; } catch (e) { setError(e instanceof ApiError ? e.message : 'Try again'); return false; } finally { setBusy(''); }
  };
  const create = async () => {
    if (!delegateId) return setError('Choose who will work on your behalf');
    if (!DATE.test(from) || !DATE.test(to)) return setError('Choose both days');
    if (to < from) return setError('The last day must be on or after the first day');
    if (!parts.length) return setError('Choose what they can do');
    const startsAt = new Date(`${from}T00:00:00`).toISOString();
    const endsAt = new Date(`${to}T23:59:59`).toISOString();
    if (await run('create', () => approvalApi.delegate({ delegateId, startsAt, endsAt, ...(parts.length < ALL.length ? { parts } : {}), ...(reason.trim() ? { reason: reason.trim() } : {}) }))) { setDelegateId(''); setReason(''); }
  };

  const title = phone ? 'While I Am Away' : 'Who Works On My Behalf';
  const back = () => navigation.navigate('Approvals');
  if (loadError) return <AppScreen title={title} onBack={back}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!data) return <AppScreen title={title} onBack={back}><ActivityIndicator /></AppScreen>;
  const candidates = data.people.filter((p) => p.canApprove && p.id !== user?.id);

  const action = (d: Row) => (d.state === 'over' ? null : d.mine
    ? <Button title={d.state === 'now' ? 'End Now' : 'Cancel'} variant="outline" onPress={() => run(d.id, () => approvalApi.endDelegation(d.id))} loading={busy === d.id} testID={`end-delegation-${d.id}`} />
    : <StatusChip label={d.state === 'now' ? 'Now' : 'Coming'} tone={d.state === 'now' ? 'success' : 'info'} />);
  const only = (d: Row) => (d.parts?.length && d.parts.length < ALL.length ? PARTS.filter((p) => d.parts?.includes(p.value)).map((p) => p.label).join(' and ') : d.transactionType === 'all' ? '' : typeName(d.transactionType));
  const kind = (d: Row) => `${only(d) ? `, only ${only(d)}` : ''}${d.reason ? `, ${d.reason}` : ''}`;
  const columns: Column<Row>[] = [
    { key: 'name', label: 'Worked On Behalf Of', width: 190, render: (d) => <Two title={d.delegator.name ?? ''} sub={`By ${d.delegate.name}${kind(d)}`} /> },
    { key: 'from', label: 'From', width: 115, render: (d) => dayText(d.startsAt) },
    { key: 'to', label: 'To', width: 115, render: (d) => dayText(until(d)) },
    ...(data.rows.some((d) => d.state !== 'over') ? [{ key: 'do', label: '', width: 100, align: 'right' as const, render: action }] : []),
  ];
  const save = <Button title="Save" onPress={create} loading={busy === 'create'} style={phone ? styles.fill : undefined} testID="delegate-save" />;
  const problem = error ? <ErrorBanner message={error} testID="delegation-error" /> : null;
  const form = (
    <>
      {problem}
      {candidates.length ? (
        <SelectField label="Who Works On My Behalf" value={delegateId} onChange={setDelegateId} options={candidates.map((p) => ({ value: p.id, label: `${p.name}, ${roleName(p.role)}` }))} testID="delegate-to" />
      ) : <Text style={styles.text}>Nobody else in the company can approve yet.</Text>}
      <FormGrid columns={2}>
        <DateBox label="From" value={from} onChange={setFrom} testID="delegate-from" />
        <DateBox label="To" value={to} onChange={setTo} testID="delegate-to-date" />
      </FormGrid>
      <ChoiceBoxes label="What They Can Do" options={PARTS} value={parts} many onPick={(p) => setParts((now) => (now.includes(p) ? now.filter((x) => x !== p) : [...now, p]))} testID="delegate-part" />
      <TextField label="Reason" value={reason} onChangeText={setReason} placeholder="Optional" maxLength={200} testID="delegate-reason" />
      <Text style={styles.text}>They get your approvals, with the messages and mails, for these days. You can still use the app too.</Text>
      {phone ? null : save}
    </>
  );
  const list = data.rows.length ? (
    <DataTable columns={columns} rows={data.rows} keyOf={(d) => `${d.id}-${d.state}`} testID="delegations" rowTestID={(d) => `delegation-${d.id}`} compactBelow={600}
      phoneRow={(d) => ({ title: d.delegator.name ?? '', sub: `By ${d.delegate.name}${kind(d)}, ${dayText(d.startsAt)} to ${dayText(until(d))}`, right: action(d) })} />
  ) : <Panel testID="no-given"><Text style={styles.text}>Nobody has worked on your behalf yet, and you on nobody’s.</Text></Panel>;

  return (
    <AppScreen title={title} help={phone ? 'Choose who does your work on leave' : undefined} onBack={back} footer={phone ? save : undefined} testID="delegations-screen">
      {phone ? <>{form}<Text style={styles.h2} accessibilityRole="header">Worked On Behalf Of</Text>{list}</> : wide ? <Split width={600} main={<Panel title="While I Am Away">{form}</Panel>} side={list} /> : <><Panel title="While I Am Away">{form}</Panel>{list}</>}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  h2: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 6 },
});
