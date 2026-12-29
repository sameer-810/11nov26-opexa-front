import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { DateTimeFields } from '../../reminder/DateTimeFields';
import { localParts, toInstant } from '../../reminder/reminderApi';
import { formatTime12, parseTimeInput } from '../../reminder/timeInput';
import { materialApi } from '../api/materialApi';
import { useSubmitKey } from '../submitKey';
import type { ProjectStore, StoreItem, Usage } from '../types';
import { useMembers } from '../useMembers';

const OTHER = '__other';
const NO_REQUEST = '__none';
const NO_LOGIN = '__nologin';
type Props = { projectId: string; itemId?: string; requisitionId?: string; onClose: () => void; onGiven: (message: string) => void };

const Change = ({ label, from, to, unit }: { label: string; from: number; to: number; unit: string }) => (
  <View style={styles.change}><Text style={styles.changeLabel}>{label}</Text><Text style={[styles.changeValue, to < 0 && styles.bad]}>{formatNumber(from)} to {formatNumber(to)} {unit}</Text></View>
);

// Giving material from the project store to a contractor's person. It is saved as the next issue of the material
// request it came on, and the BOQ execution quantity goes up by the same amount.
export function GiveMaterial({ projectId, itemId, requisitionId, onClose, onGiven }: Props) {
  const { user } = useAuth();
  const width = useWindowDimensions().width;
  const phone = width < 600;
  const thumb = width < 800; // less and more buttons beside the quantity
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [item, setItem] = useState(itemId ?? '');
  const [request, setRequest] = useState(requisitionId ?? '');
  const [contractor, setContractor] = useState('Own Team');
  const [other, setOther] = useState('');
  const [person, setPerson] = useState('');
  const [login, setLogin] = useState(NO_LOGIN); // a receiver with a login accepts in the app
  const [seenBy, setSeenBy] = useState('');
  const members = useMembers(projectId);
  const member = members.find((m) => m.id === login);
  const [qty, setQty] = useState('');
  const now = localParts(new Date().toISOString());
  const [date, setDate] = useState(now.date);
  const [time, setTime] = useState(formatTime12(now.time));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [errors, setErrors] = useState<{ item?: string; person?: string; qty?: string; other?: string; seenBy?: string }>({});
  const submitKey = useSubmitKey(); // the same entry sent twice (a retry) is saved once

  useEffect(() => { materialApi.store(projectId).then(setStore).catch((e) => setProblem(errText(e))); }, [projectId]);

  // From a request page: only what that request still has to give.
  const choices = (store?.items ?? []).filter((i) => i.inStore > 0 && (!requisitionId || i.requests.some((r) => r.id === requisitionId)));
  const it: StoreItem | undefined = choices.find((i) => i.workOrderItemId === item);
  const mr = it?.requests.find((r) => r.id === request) ?? (request === NO_REQUEST ? undefined : it?.requests[0]);
  const most = it ? Math.min(it.inStore, mr?.left ?? it.inStore) : 0;
  const n = parseNumber(qty) ?? 0;
  const step = (by: number) => setQty(String(Math.max(0, Math.min(most, Number((n + by).toFixed(3))))));

  const save = async () => {
    if (!it) return setErrors({ item: 'Choose the material' });
    const who = contractor === OTHER ? other.trim() : contractor;
    const e: typeof errors = {};
    if (who.length < 2) e.other = 'Write the contractor name';
    const taker = member?.name ?? person.trim();
    if (taker.length < 2) e.person = 'Write who is taking it';
    if (!member && seenBy.trim().length < 2) e.seenBy = 'Write the name of the person who received it';
    if (!(n > 0)) e.qty = 'Write how much is given';
    else if (n > most + 1e-9) e.qty = `Only ${formatNumber(most)} ${it.unit} can be given`;
    setErrors(e);
    if (Object.keys(e).length) return undefined;
    const at = toInstant(date, parseTimeInput(time) ?? '');
    if (!at) return setProblem('Choose the date, and write the time like 04:30 PM.');
    if (new Date(at).getTime() > Date.now() + 60000) return setProblem('The date and time cannot be in the future.');
    setBusy(true);
    setProblem('');
    const body = { date: at, ...(mr ? { requisitionId: mr.id } : {}), contractorName: who, issuedToName: taker, ...(member ? { issuedToUserId: member.id } : { acknowledgedBy: seenBy.trim() }), lines: [{ workOrderItemId: it.workOrderItemId, qty: n }] };
    try {
      const r = await submitOrQueue<Usage>(`Give ${formatNumber(n)} ${it.unit} ${it.description}`, 'POST', `/projects/${projectId}/usage`, body, submitKey.keyFor(body));
      onGiven(r.queued ? 'No internet now. Saved on this phone, and sent when the internet is back.'
        : `${formatNumber(n)} ${it.unit} given to ${taker}, ${who}.${mr ? ` Saved as Issue ${mr.nextIssue} in ${mr.number}.` : ''}${member && member.id !== user?.id ? ` ${taker} must accept it in the app; it counts after that.` : ''}`);
    } catch (err) { setProblem(errText(err)); } finally { setBusy(false); }
    return undefined;
  };

  const people = [...(store?.contractors ?? ['Own Team']).map((c) => ({ value: c, label: c })), { value: OTHER, label: 'Other Contractor' }];
  const cell = phone ? styles.full : styles.half;
  return (
    <Dialog title={it ? `Give ${it.serialNo} ${it.description}` : 'Give Material'} help={it ? `${formatNumber(it.inStore)} ${it.unit} are in the project store. Fill the contractor and the person who takes it.` : 'Choose the material, then write who takes it.'} onClose={onClose} width={760} testID="give-window"
      footer={<><Button title="Cancel" variant="outline" onPress={onClose} style={phone ? styles.grow : undefined} testID="give-cancel" /><Button title={phone ? 'Give' : 'Give Material'} icon={phone ? undefined : 'check'} onPress={() => void save()} loading={busy} disabled={!store || !store.canGive || !choices.length} style={phone ? styles.grow : undefined} testID="give-save" /></>}>
      {problem ? <ErrorBanner message={problem} testID="give-problem" /> : null}
      {!store && !problem ? <ActivityIndicator color={colors.primary} /> : null}
      {store && !store.canGive ? <Text style={styles.text} testID="give-not-allowed">You can see this store, but giving material needs the store or project manager right.</Text> : null}
      {store?.canGive && !choices.length ? <Text style={styles.text} testID="give-empty">Nothing is left to give here.</Text> : null}
      {store?.canGive && choices.length ? (
        <>
          {!itemId || !it ? <SelectField label="Material" options={choices.map((i) => ({ value: i.workOrderItemId, label: `${i.serialNo} ${i.description}`, hint: `${formatNumber(i.inStore)} ${i.unit} in store` }))} value={item} onChange={(v) => { setItem(v); setErrors({}); }} placeholder="Choose the material" testID="give-item" /> : null}
          {errors.item ? <Text style={styles.bad}>{errors.item}</Text> : null}
          <View style={styles.grid}>
            <View style={cell}>
              <SelectField label="Contractor Name" options={people} value={contractor} onChange={setContractor} testID="give-contractor" />
              {contractor === OTHER ? <TextField label="Name Of The Contractor" value={other} onChangeText={setOther} error={errors.other} maxLength={120} testID="give-other" /> : null}
            </View>
            <View style={cell}>
              {members.length ? <SelectField label="Receiver’s App Login" options={[{ value: NO_LOGIN, label: 'No Login, Write The Name' }, ...members.map((m) => ({ value: m.id, label: m.name }))]} value={login} onChange={setLogin} testID="give-login" /> : null}
              {member ? <Text style={styles.text}>{member.name} accepts it in the app.</Text> : (
                <>
                  <TextField label="Given To, Person’s Name" value={person} onChangeText={setPerson} error={errors.person} maxLength={80} testID="give-person" />
                  <TextField label="Received By, Receiver’s Acknowledgement" value={seenBy} onChangeText={setSeenBy} error={errors.seenBy} placeholder="Name of the person who confirms" maxLength={120} testID="give-ack" />
                </>
              )}
            </View>
          </View>
          <View style={styles.grid}>
            <View style={[cell, styles.stepper]}>
              {thumb ? <Pressable onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel="One less" style={styles.stepBtn} testID="give-less"><Text style={styles.stepText}>−</Text></Pressable> : null}
              <View style={styles.grow}><TextField label={`Quantity To Give${it ? ` (${it.unit})` : ''}`} value={qty} onChangeText={setQty} error={errors.qty} keyboardType="decimal-pad" placeholder={it ? `Up to ${formatNumber(most)}` : ''} testID="give-qty" /></View>
              {thumb ? <Pressable onPress={() => step(1)} accessibilityRole="button" accessibilityLabel="One more" style={styles.stepBtn} testID="give-more"><Text style={styles.stepText}>+</Text></Pressable> : null}
            </View>
            <View style={cell}><DateTimeFields date={date} time={time} onDate={setDate} onTime={setTime} minDate={`${Number(todayLocal().slice(0, 4)) - 2}-01-01`} testID="give" /></View>
          </View>
          <View style={styles.grid}>
            {it && !requisitionId && it.requests.length ? <View style={cell}><SelectField label="Material Request" options={[...it.requests.map((r) => ({ value: r.id, label: `${r.number}, ${formatNumber(r.left)} ${it.unit} left to give` })), { value: NO_REQUEST, label: 'No Request' }]} value={mr?.id ?? NO_REQUEST} onChange={setRequest} testID="give-request" /></View> : null}
            <View style={cell}><TextField label="Given By" value={user?.name ?? ''} editable={false} testID="give-by" /></View>
          </View>
          {it ? (
            <View style={styles.note} testID="give-note">
              <Text style={styles.text}>{mr ? <><Text style={styles.bold}>This is saved as Issue {mr.nextIssue} in {mr.number}.</Text> The person, quantity, date and time show there by themselves.</> : 'This material did not come on an open request, so it is saved in the project store and the BOQ only.'}</Text>
            </View>
          ) : null}
          {it ? (
            <View style={styles.changes}>
              <Change label="Project Store" from={it.inStore} to={it.inStore - n} unit={it.unit} />
              <Change label="BOQ Execution Qty" from={it.executionQty} to={it.executionQty + n} unit={it.unit} />
              <Change label="Left In BOQ" from={it.leftInBoq} to={it.leftInBoq - n} unit={it.unit} />
            </View>
          ) : null}
        </>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  half: { flex: 1, minWidth: 200, gap: 10 },
  full: { width: '100%', gap: 10 },
  grow: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  stepBtn: { width: 46, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, lineHeight: 26, color: colors.text },
  note: { padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: '#8EB0E2', backgroundColor: colors.primarySoft },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bold: { fontWeight: '700' },
  bad: { color: colors.danger },
  changes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  change: { flex: 1, minWidth: 130, padding: 10, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  changeLabel: { fontSize: 13.5, color: colors.textMuted },
  changeValue: { fontSize: 15, fontWeight: '600', color: colors.text },
});
