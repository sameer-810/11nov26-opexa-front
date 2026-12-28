import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatDateTime, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, List, Panel, Row, Split, Steps, useWide, type Fact } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, rupees, StepStrip, type Act } from '../../inventory/blocks';
import { PhotoBox } from '../../documents/PhotoBox';
import { errText } from '../../inventory/ui';
import { openPrint } from '../../invoice/invoiceApi';
import { serviceApi, STATUS_LABEL, STATUS_TONE, type Coverage, type Ticket } from '../api/serviceApi';

type Props = NativeStackScreenProps<RootStackParamList, 'TicketDetail'>;
type VisitStatus = 'in-progress' | 'resolved';
const EMPTY = { note: '', parts: '', charge: '', rating: '', feedback: '', signOff: '' };
const STARS = ['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v }));
// Older calls have no coverage: read it from the warranty flag.
const coverageOf = (t: Ticket): Coverage | null => t.coverage ?? (t.asset ? (t.underWarranty ? 'warranty' : 'chargeable') : null);
const coverageText = (t: Ticket, c: Coverage) => (c === 'warranty' ? 'In warranty, no charge' : c === 'amc' ? (t.partsIncluded ? 'Yearly service, work and parts free' : 'Yearly service, work free, client pays for parts') : 'Warranty ended, client pays');
const first = (name: string) => name.split(' ')[0]!;
const dial = (phone: string) => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);
// The entry written when the call was given to someone is not a visit.
const isGiven = (v: Ticket['visits'][number]) => /^Assigned to /.test(v.note);

// One service call: where it is, who handles it, the visit report, and the client's sign at the end.
export function TicketDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const manager = can(user, PERMS.SERVICE_MANAGE);
  const wide = useWide(768);
  const [t, setT] = useState<Ticket | null>(null);
  const [techs, setTechs] = useState<{ id: string; name: string }[]>([]);
  const [person, setPerson] = useState<string | null>(null); // the person being chosen; null while the box is closed
  const [writing, setWriting] = useState(false);
  const [solved, setSolved] = useState<VisitStatus>('in-progress');
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setT(await serviceApi.ticket(id));
      if (manager) setTechs(await serviceApi.technicians());
    } catch (e) { setLoadError(errText(e)); }
  }, [id, manager]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const run = async (key: string, fn: () => Promise<Ticket | void>) => {
    setError('');
    setBusy(key);
    let done = false;
    try { const next = await fn(); if (next) setT(next); done = true; } catch (e) { setError(errText(e)); }
    setBusy('');
    return done;
  };

  const calls = () => navigation.navigate('Service');
  if (!t) return <AppScreen title="Service Call" onBack={calls}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;

  const open = !['resolved', 'closed'].includes(t.status);
  const coverage = coverageOf(t);
  const free = Boolean(t.noCharge) || t.underWarranty;
  const mayReport = open && (manager || t.assignedTo?.id === user?.id);
  const mayBill = (manager || can(user, PERMS.INVOICE_CREATE)) && !open && t.charge > 0 && !free && !t.serviceInvoiceId;
  const signs = manager && t.status === 'resolved';
  const text = (v: string) => v.trim() || undefined;
  const signed = () => ({ clientRating: f.rating ? Number(f.rating) : undefined, feedback: text(f.feedback), signOffName: text(f.signOff) });

  const saveVisit = async () => {
    const charge = f.charge.trim() ? parseNumber(f.charge) : undefined;
    if (f.note.trim().length < 3) return setError('Write what you found and did');
    if (charge === null) return setError('The charge must be a number');
    const signsNow = manager && !wide && solved === 'resolved' && Boolean(f.rating || f.signOff.trim());
    if (await run('visit', async () => {
      const next = await serviceApi.visit(id, { note: f.note.trim(), partsUsed: text(f.parts), status: solved, charge });
      setT(next);
      return signsNow ? serviceApi.close(id, signed()) : next;
    })) { setF(EMPTY); setSolved('in-progress'); setWriting(false); }
  };
  const print = () => run('print', async () => openPrint((await serviceApi.reportLink(id)).url));
  const place = t.project.location ? `${t.project.location.lat},${t.project.location.lng}` : t.project.address;
  const visits = t.visits.filter((v) => !isGiven(v));
  const given = t.visits.filter(isGiven).at(-1);
  const legs = [
    { done: true, label: 'Client Called', at: t.createdAt },
    { done: Boolean(t.assignedTo), label: t.assignedTo ? `Given To ${first(t.assignedTo.name)}` : 'Give To Someone', at: given?.at },
    { done: visits.length > 0 && !open, label: 'Visit', at: visits.at(-1)?.at },
    { done: !open, label: 'Solved', at: t.resolvedAt },
    { done: t.status === 'closed', label: 'Client Signs', at: t.closedAt },
  ];
  const now = legs.findIndex((x) => !x.done);
  const steps = legs.map(({ done, label, at }, i) => ({ label, state: done ? 'done' as const : i === now ? 'now' as const : 'later' as const, sub: at ? formatDateTime(at) : undefined }));

  const photos = <PhotoBox of={{ projectId: t.project.id, type: 'service_ticket', id: t.id, label: `Service call ${t.number}` }} canAdd={mayReport} testID="tk-photos" />;
  const report = (
    <Panel title={wide ? 'Visit Report' : undefined} testID="tk-report">
      <TextField label={wide ? 'What You Found And Did' : 'What You Did'} value={f.note} onChangeText={set('note')} multiline testID="tk-note" />
      <FormGrid>
        <TextField label="Parts Used" value={f.parts} onChangeText={set('parts')} testID="tk-parts" />
        {!free || manager ? <TextField label="Charge To Client" value={f.charge} onChangeText={set('charge')} keyboardType="decimal-pad" placeholder={free ? 'No charge' : undefined} testID="tk-charge" /> : <Lines items={[{ label: 'Charge to client', value: coverage === 'amc' ? '₹0, yearly service' : '₹0, under warranty' }]} />}
      </FormGrid>
      <ChoiceChips label="Is It Solved" options={[{ value: 'resolved', label: 'Yes' }, { value: 'in-progress', label: 'Still Working' }]} value={solved} onChange={(v) => setSolved(v as VisitStatus)} testID="tk-vstatus" />
      {photos}
      {manager && !wide && solved === 'resolved' ? <SignFields f={f} set={set} /> : null}
    </Panel>
  );
  const save: Act = { title: wide && solved === 'resolved' ? 'Problem Solved' : 'Save Visit', primary: true, onPress: saveVisit, loading: busy === 'visit', testID: 'tk-save-visit' };
  const problem = error && person === null ? <ErrorBanner message={error} testID="tk-error" /> : null;
  if (writing && !wide) return <ActionPage title={t.number} onBack={() => { setWriting(false); setError(''); }} testID="ticket-report" actions={[save]}>{problem}{report}</ActionPage>;

  const choose: Act = { title: t.assignedTo ? 'Change Person' : 'Give To Someone', onPress: () => setPerson(t.assignedTo?.id ?? ''), testID: 'tk-change' };
  const close: Act = { title: 'Client Has Signed', icon: 'check', primary: true, onPress: () => run('close', () => serviceApi.close(id, signed())), loading: busy === 'close', testID: 'tk-close' };
  const reopen: Act = { title: 'Open Again', onPress: () => run('reopen', () => serviceApi.reopen(id)), loading: busy === 'reopen', testID: 'tk-reopen' };
  const bill: Act[] = mayBill ? [{ title: 'Make Bill', onPress: () => run('invoice', async () => { await serviceApi.raiseInvoice(id); await load(); }), loading: busy === 'invoice', testID: 'tk-invoice' }]
    : t.serviceInvoiceId ? [{ title: 'Open Bill', onPress: () => navigation.navigate('InvoiceDetail', { id: t.serviceInvoiceId! }), testID: 'tk-open-invoice' }] : [];
  const later: Act[] = [...(manager && !open ? [reopen] : []), ...(signs ? [close] : [])];
  const actions: Act[] = wide
    ? [{ title: 'PDF', icon: 'download', onPress: print, loading: busy === 'print', testID: 'tk-print' }, ...bill, ...later, ...(mayReport ? [save] : [])]
    : [...(manager && open ? [choose] : []), ...(mayReport ? [{ title: 'Write Report', primary: Boolean(t.assignedTo), onPress: () => setWriting(true), testID: 'tk-write' }] : []), ...later];

  const phone = t.assignedTo?.phone;
  const about: Fact[] = [
    { label: 'Our engineer', value: t.assignedTo?.name ?? 'Not chosen', bad: !t.assignedTo },
    ...(phone && wide ? [{ label: 'Mobile', value: phone }] : []),
    { label: 'Status', value: <StatusChip label={STATUS_LABEL[t.status]} tone={STATUS_TONE[t.status]} testID="tk-status" /> },
    ...(t.priority === 'urgent' ? [{ label: 'How soon', value: 'Urgent', bad: true }] : []),
  ];
  const machine: Fact[] = [
    { label: 'Project', value: t.project.name ?? '' },
    ...(t.asset ? [{ label: 'Machine', value: t.asset.name, sub: t.asset.serialNo || undefined }, ...(t.asset.location ? [{ label: 'Place', value: t.asset.location }] : []), { label: 'Warranty till', value: formatDate(t.asset.warrantyEnd), bad: !t.asset.underWarranty }] : []),
    ...(coverage ? [{ label: 'Who pays', value: coverageText(t, coverage), testID: 'tk-warranty' }] : []),
    ...(t.charge ? [{ label: 'Charge to client', value: rupees(t.charge) }] : []),
  ];
  const client = [t.contactName, t.contactPhone].filter(Boolean).join(', ');
  const side = (
    <>
      <Panel title={wide ? 'Who Is Handling This Call' : 'Who Is Handling'} testID="tk-who">
        <Lines items={about} />
        {manager && open && wide ? <Button title={choose.title} variant={t.assignedTo ? 'outline' : 'primary'} onPress={choose.onPress} testID="tk-change" /> : null}
        {phone ? <Button title={`Call ${first(t.assignedTo!.name)}`} variant="outline" onPress={() => dial(phone)} testID="tk-call-engineer" /> : null}
      </Panel>
      {wide ? null : <Panel><Steps items={steps.map(({ sub, ...x }) => ({ ...x, right: sub }))} testID="tk-steps" /></Panel>}
      <Panel title={t.asset ? 'Machine' : 'Place'}>
        <Lines items={machine} />
        {t.contactPhone ? <Button title={wide ? 'Call Client' : `Call ${t.contactName || 'Client'}`} variant="outline" onPress={() => dial(t.contactPhone)} testID="tk-call" /> : null}
        {client ? <Text style={b.small} testID="tk-client">{client}</Text> : null}
        {place ? <Button title="Open Map" variant="outline" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`)} testID="tk-map" /> : null}
        {wide ? null : <Row>{[{ title: 'PDF', onPress: print, loading: busy === 'print', testID: 'tk-print' }, ...bill].map((a) => <Button key={a.testID} title={a.title} variant="outline" onPress={a.onPress} loading={a.loading} testID={a.testID} />)}</Row>}
      </Panel>
    </>
  );
  const main = (
    <>
      {wide ? <StepStrip steps={steps} testID="tk-steps" /> : <Panel title={t.title}><Text style={b.small}>{[t.asset?.location ?? t.project.name, formatDateTime(t.createdAt)].filter(Boolean).join(', ')}</Text></Panel>}
      {t.description ? <Panel title="What The Client Said"><Text style={b.text}>{t.description}</Text></Panel> : null}
      {wide && mayReport ? report : null}
      {mayReport ? null : photos}
      {signs ? <Panel title="Client Signs"><SignFields f={f} set={set} /></Panel> : null}
      {t.clientRating || t.feedback || t.signOffName ? <Panel title="What The Client Said After" testID="tk-feedback"><Lines items={[...(t.clientRating ? [{ label: 'Rating', value: `${t.clientRating} of 5` }] : []), ...(t.feedback ? [{ label: 'Words', value: t.feedback }] : []), ...(t.signOffName ? [{ label: 'Signed by', value: t.signOffName }] : [])]} /></Panel> : null}
    </>
  );
  const history = (
    <List title="History" testID="tk-history" items={[...t.visits].reverse().map((v, i) => ({ key: String(i), title: isGiven(v) ? v.note.replace('Assigned to', 'Given to') : v.note, sub: [formatDateTime(v.at), v.byName, v.partsUsed && `Parts: ${v.partsUsed}`, v.charge ? rupees(v.charge) : ''].filter(Boolean).join(', ') }))} empty="No visit yet." />
  );
  return (
    <ActionPage title={wide ? `${t.number}, ${t.title}` : t.number} onBack={calls} crumbs={[{ label: t.project.name ?? 'Service Calls', onPress: calls }, { label: t.number }]} testID="ticket-screen" actions={actions}>
      {problem}
      <Split width={300} main={wide ? <>{main}{history}</> : main} side={side} />
      {wide ? null : history}
      {person !== null ? (
        <Dialog title={choose.title} onClose={() => setPerson(null)} testID="tk-people" footer={<><Button title="Cancel" variant="outline" onPress={() => setPerson(null)} /><Button title="Save" disabled={!person || person === t.assignedTo?.id} loading={busy === 'assign'} onPress={async () => { if (await run('assign', () => serviceApi.assign(id, person))) setPerson(null); }} testID="tk-assign" /></>}>
          {error ? <ErrorBanner message={error} /> : null}
          <SelectField label="Our Engineer" options={techs.map((x) => ({ value: x.id, label: x.name }))} value={person} onChange={setPerson} testID="tk-assignee" />
        </Dialog>
      ) : null}
    </ActionPage>
  );
}

function SignFields({ f, set }: { f: typeof EMPTY; set: (k: keyof typeof EMPTY) => (v: string) => void }) {
  return (
    <>
      <TextField label="Client Signs Here (Name)" value={f.signOff} onChangeText={set('signOff')} testID="tk-signoff" />
      <ChoiceChips label="Client Rating" options={STARS} value={f.rating} onChange={set('rating')} testID="tk-rating" />
      <TextField label="What The Client Said (If Any)" value={f.feedback} onChangeText={set('feedback')} testID="tk-feedback-input" />
    </>
  );
}
