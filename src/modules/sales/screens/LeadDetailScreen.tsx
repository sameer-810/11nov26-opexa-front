import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatDateTime } from '../../../shared/format';
import { can, PERMS } from '../../../shared/permissions';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, List, Panel, Split, Steps, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { openPrint } from '../../invoice/invoiceApi';
import { rupees } from '../../invoice/money';
import { leadSteps } from '../components/leadSteps';
import { QUOTE_LABEL, salesApi, SOURCES, STAGE_LABEL, STAGE_TONE, STAGES, type Lead, type Quote } from '../salesApi';

type Props = NativeStackScreenProps<RootStackParamList, 'LeadDetail'>;
const QUOTE_TONE = { draft: 'warning', sent: 'info', accepted: 'success', rejected: 'neutral', superseded: 'neutral' } as const;

// One enquiry: who asked, what was quoted, what was said, and where it stands.
export function LeadDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const [note, setNote] = useState('');
  const [follow, setFollow] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [askLost, setAskLost] = useState(false);
  const [winQuote, setWinQuote] = useState<Quote | null>(null);
  const [projectName, setProjectName] = useState('');
  const { data: lead, error, reload } = useData(useCallback(() => salesApi.lead(id), [id]));
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const back = () => navigation.navigate('Sales');
  if (!lead) return <AppScreen title="Enquiry" onBack={back}>{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const closed = lead.status === 'won' || lead.status === 'lost';
  const quotes = lead.quotes ?? [];
  const hasDraft = quotes.some((q) => q.status === 'draft');
  const canCreateProject = can(user, PERMS.PROJECT_MANAGE);
  const projectId = lead.projectId;
  const changeStage = (s: string) => {
    if (s === lead.status) return;
    if (s === 'lost') { setProblem(''); return setAskLost(true); }
    void run('stage', () => salesApi.update(id, { status: s as Lead['status'] }));
  };
  const saveNote = async () => { if (await run('note', () => salesApi.note(id, note.trim(), follow.trim() || undefined))) { setNote(''); setFollow(''); } };
  const markLost = async () => { if (await run('lost', () => salesApi.update(id, { status: 'lost', lostReason: lostReason.trim() }))) setAskLost(false); };
  const convert = () => winQuote && run('won', async () => { const r = await salesApi.convert(id, winQuote.id, projectName.trim() || undefined); setWinQuote(null); navigation.navigate('ProjectDetail', { id: r.projectId }); });

  const flex = phone ? styles.flex : undefined;
  const call = lead.phone ? <Button title="Call" icon="phone" variant="outline" onPress={() => void Linking.openURL(`tel:${lead.phone.replace(/\s/g, '')}`)} testID="ld-call" style={flex} /> : null;
  const main = !closed && !hasDraft ? <Button title={quotes.length ? 'New Quotation' : 'Make Quotation'} icon="plus" onPress={() => navigation.navigate('QuoteForm', { leadId: id })} testID="ld-new-quote" style={flex} />
    : projectId ? <Button title="Open Project" onPress={() => navigation.navigate('ProjectDetail', { id: projectId })} testID="ld-project" style={flex} />
      : lead.status === 'lost' ? <Button title="Open Again" variant="outline" onPress={() => void run('reopen', () => salesApi.update(id, { status: 'contacted' }))} loading={busy === 'reopen'} testID="ld-reopen" style={flex} /> : null;
  const actions = (q: Quote) => (
    <View style={styles.actions}>
      <Button title="PDF" icon="download" variant="outline" onPress={() => void run(`print-${q.id}`, async () => openPrint((await salesApi.printLink(q.id)).url))} loading={busy === `print-${q.id}`} testID={`ld-print-${q.label}`} />
      {q.status === 'draft' ? <Button title="Change" variant="outline" onPress={() => navigation.navigate('QuoteForm', { leadId: id, quoteId: q.id })} testID={`ld-edit-${q.label}`} /> : null}
      {q.status === 'draft' ? <Button title="Send To Client" onPress={() => void run(`send-${q.id}`, () => salesApi.send(q.id))} loading={busy === `send-${q.id}`} testID={`ld-send-${q.label}`} /> : null}
      {q.status === 'sent' && !closed ? <Button title="Change Price" variant="outline" onPress={() => void run(`rev-${q.id}`, async () => { const r = await salesApi.revise(q.id); navigation.navigate('QuoteForm', { leadId: id, quoteId: r.id }); })} loading={busy === `rev-${q.id}`} disabled={hasDraft} testID={`ld-revise-${q.label}`} /> : null}
      {q.status === 'sent' && !closed && canCreateProject ? <Button title="Won" icon="check" variant="outline" onPress={() => { setProblem(''); setWinQuote(q); setProjectName(`${lead.clientName}${q.subject ? ` - ${q.subject}` : ''}`.slice(0, 120)); }} testID={`ld-won-${q.label}`} /> : null}
    </View>
  );

  return (
    <AppScreen title={lead.clientName} onBack={back} right={phone ? undefined : <>{call}{main}</>} footer={phone && (call || main) ? <>{call}{main}</> : undefined} testID="lead-screen">
      {problem && !askLost && !winQuote ? <ErrorBanner message={problem} testID="ld-error" /> : null}
      <Split width={300} side={(
        <Panel title={lead.number} right={<StatusChip label={STAGE_LABEL[lead.status]} tone={STAGE_TONE[lead.status]} testID="ld-status" />}>
          {lead.nextFollowUp && !closed ? <Text style={[styles.text, lead.followUpDue && styles.bad]} testID={lead.followUpDue ? 'ld-due' : undefined}>{lead.followUpDue ? 'Follow up now, it was for' : 'Follow up on'} {formatDate(lead.nextFollowUp)}</Text> : null}
          <Steps items={leadSteps(lead)} testID="ld-steps" />
          {closed ? null : <SelectField label="Change stage" options={STAGES.filter((s) => s.value !== 'won')} value={lead.status} onChange={changeStage} testID="ld-stage" />}
        </Panel>
      )} main={(
        <>
          <Panel>
            <Lines items={[
              ...(lead.requirement ? [{ label: 'They need', value: lead.requirement }] : []), ...(lead.contactName ? [{ label: 'Contact', value: lead.contactName }] : []), ...(lead.phone ? [{ label: 'Phone', value: lead.phone }] : []),
              ...(lead.email ? [{ label: 'Email', value: lead.email, onPress: () => void Linking.openURL(`mailto:${lead.email}`) }] : []), ...(lead.siteAddress ? [{ label: 'Site', value: lead.siteAddress }] : []),
              ...(lead.estValue ? [{ label: 'Value, about', value: rupees(lead.estValue) }] : []), { label: 'How it came', value: SOURCES.find((x) => x.value === lead.source)?.label ?? lead.source }, ...(lead.owner ? [{ label: 'Handled by', value: lead.owner.name }] : []),
            ]} />
          </Panel>
          <List title="Quotations" empty="No quotation yet." items={quotes.map((q) => ({ key: q.id, title: `${q.label}, ${rupees(q.total)}`, sub: `${formatDate(q.quoteDate)}, ${q.lines.length} ${q.lines.length === 1 ? 'item' : 'items'}`, right: <StatusChip label={QUOTE_LABEL[q.status]} tone={QUOTE_TONE[q.status]} />, extra: q.status === 'superseded' ? undefined : actions(q), testID: `ld-quote-${q.label}` }))} />
          {closed ? null : (
            <Panel title="Follow Up">
              <FormGrid>
                <TextField label="What was said" value={note} onChangeText={setNote} multiline placeholder="Called Mr Rao, wants a lower rate for indoor units" testID="ld-note" />
                <DateField label="Call again on" value={follow} onChange={setFollow} testID="ld-follow" />
              </FormGrid>
              <Button title="Save" variant="outline" onPress={() => void saveNote()} loading={busy === 'note'} testID="ld-save-note" style={styles.self} />
            </Panel>
          )}
          <Panel title="What Happened" testID="ld-history">
            <Lines items={(lead.notes ?? []).map((n) => ({ label: n.text, value: '', sub: `${n.byName}, ${formatDateTime(n.at)}` }))} />
          </Panel>
        </>
      )} />
      {askLost ? (
        <Dialog title="Mark As Lost" onClose={() => setAskLost(false)} footer={<><Button title="Close" variant="outline" onPress={() => setAskLost(false)} /><Button title="Mark Lost" onPress={() => void markLost()} loading={busy === 'lost'} testID="ld-lost-save" /></>}>
          <TextField label="Why was it lost" value={lostReason} onChangeText={setLostReason} placeholder="Price, or went to another contractor" testID="ld-lost-reason" />
          {problem ? <ErrorBanner message={problem} testID="ld-error" /> : null}
        </Dialog>
      ) : null}
      {winQuote ? (
        <Dialog title="Won, Make The Project" help={`The ${winQuote.lines.length} items of ${winQuote.label}, ${rupees(winQuote.total)}, become the BOQ of a new project.`} onClose={() => setWinQuote(null)} testID="ld-win-box"
          footer={<><Button title="Close" variant="outline" onPress={() => setWinQuote(null)} /><Button title="Make Project" onPress={() => void convert()} loading={busy === 'won'} testID="ld-convert" /></>}>
          <TextField label="Project name" value={projectName} onChangeText={setProjectName} testID="ld-project-name" />
          {problem ? <ErrorBanner message={problem} testID="ld-error" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  self: { alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bad: { color: colors.danger, fontWeight: '600' },
});
