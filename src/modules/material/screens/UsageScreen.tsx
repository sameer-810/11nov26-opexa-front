import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate, formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { submitOrQueue } from '../../../shared/offline/outbox';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Split, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { ActionPage, b, DateBox, SideForm, Stepper, type Act } from '../../inventory/blocks';
import { useData } from '../../inventory/ui';
import { downloadCsv } from '../../../shared/tableExport';
import { PhotoPick, sendPhotos } from '../../documents/PhotoBox';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { projectApi } from '../../project/api/projectApi';
import { receivingApi } from '../../receiving/api/receivingApi';
import { canRecordAtSite } from '../../receiving/canRecord';
import { subcontractApi } from '../../subcontract/subcontractApi';
import { materialApi } from '../api/materialApi';
import { ExecutionSources } from '../components/ExecutionSources';
import { IssueActions, usageStatus } from '../components/IssueActions';
import { useSubmitKey } from '../submitKey';
import type { Usage } from '../types';
import { useMembers } from '../useMembers';

type Props = NativeStackScreenProps<RootStackParamList, 'Usage'>;
type Line = { itemId: string; qty: string };
type Item = { id: string; serialNo: string; description: string; unit: string; atSite: number };
type Row = Usage['lines'][number] & { entry: Usage; by: string };

// What was fixed at site, day by day: one row per item.
export function UsageScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const wide = useWide(1000);
  const fetcher = useCallback(async () => {
    const [entries, m, p, orders, teams] = await Promise.all([
      materialApi.usage(id), receivingApi.material(id), projectApi.get(id), subcontractApi.workOrders(id).catch(() => []), subcontractApi.subcontractors().catch(() => []),
    ]);
    const team = new Map(orders.map((o) => [o.id, teams.find((t) => t.id === o.subcontractorId)?.name ?? o.number]));
    return {
      rows: entries.flatMap((entry) => entry.lines.map((l): Row => ({ ...l, entry, by: (entry.workOrderId && team.get(entry.workOrderId)) || entry.issuedToName || 'Own Team' }))),
      items: m.items.filter((r) => r.atSite > 0).map((r): Item => ({ id: r.workOrderItemId, serialNo: r.serialNo, description: r.description, unit: r.unit, atSite: r.atSite })),
      mayAdd: p.status !== 'closed' && canRecordAtSite(user, p.memberIds),
      orders: orders.filter((o) => o.status === 'approved').map((o) => ({ value: o.id, label: team.get(o.id) ?? o.number, hint: o.number })),
    };
  }, [id, user]);
  const { data, error, reload } = useData(fetcher);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(''); // the entry being accepted, cancelled or returned
  const [uncounted, setUncounted] = useState(false);
  const [stamp, setStamp] = useState(0);

  const back = () => navigation.navigate('ProjectDetail', { id });
  if (!data) return <AppScreen title="Work Done" onBack={back} testID="usage-screen">{error ? <ErrorState message={error} onRetry={reload} /> : <ActivityIndicator />}</AppScreen>;

  const columns: Column<Row>[] = [
    { key: 'item', label: 'What Was Fixed', width: 230, render: (r) => `${r.serialNo} ${r.description}`, sort: (r) => r.serialNo },
    { key: 'area', label: 'Area', width: 140, render: (r) => r.entry.area || '-', sort: (r) => r.entry.area },
    { key: 'qty', label: 'Qty', width: 90, align: 'right', render: (r) => `${formatNumber(r.qty)} ${r.unit}`, sort: (r) => r.qty },
    { key: 'by', label: 'By', width: 130, render: (r) => r.by, sort: (r) => r.by },
    { key: 'status', label: 'Status', width: 170, render: (r) => usageStatus(r.entry) || '-', sort: (r) => usageStatus(r.entry) },
    { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.entry.date), sort: (r) => r.entry.date },
  ];
  const excel = () => { downloadCsv('work-done.csv', { title: 'Work Done', head: [...columns.map((c) => c.label), 'Note', 'Written By'], rows: data.rows.map((r) => [`${r.serialNo} ${r.description}`, r.entry.area, `${formatNumber(r.qty)} ${r.unit}`, r.by, usageStatus(r.entry), formatDate(r.entry.date), r.entry.note, r.entry.createdBy?.name ?? '']) }); };
  const add = () => { setAdding(true); setMessage(''); };
  const form = data.mayAdd && (wide || adding) ? <WorkForm projectId={id} items={data.items} orders={data.orders} userId={user?.id} page={!wide} onClose={() => setAdding(false)} canCancel={!wide || adding} onSaved={(m) => { setMessage(m); setAdding(false); void reload(); }} /> : null;
  if (form && !wide) return form;
  const actions: Act[] = [
    { title: 'Not Counted Yet', short: 'Not Counted', onPress: () => setUncounted(true), testID: 'usage-uncounted' },
    ...(data.rows.length ? [{ title: 'Download Excel', short: 'Excel', icon: 'download' as const, onPress: excel, testID: 'usage-excel' }] : []),
    ...(data.mayAdd ? [{ title: "Add Today's Work", short: 'Add Work', icon: 'plus' as const, primary: !wide, onPress: add, testID: 'usage-add' }] : []),
  ];
  return (
    <ActionPage title="Work Done" onBack={back} testID="usage-screen" actions={actions}>
      {message ? <Text style={b.good} accessibilityLiveRegion="polite" testID="usage-message">{message}</Text> : null}
      <Split side={form} main={(
        <DataTable testID="usage-table" columns={columns} rows={data.rows} keyOf={(r) => `${r.entry.id}${r.workOrderItemId}`} rowTestID={(r) => `usage-entry-${r.entry.id}`} onRowPress={(r) => setOpen(r.entry.id)} empty="Nothing is written yet."
          phoneRow={(r) => ({ title: r.description, sub: [r.entry.area, r.by, formatDate(r.entry.date), usageStatus(r.entry)].filter(Boolean).join(', '), right: `${formatNumber(r.qty)} ${r.unit}` })} />
      )} />
      {uncounted ? <ExecutionSources projectId={id} title="Not Counted Yet" stamp={stamp} onClose={() => setUncounted(false)} onOpen={(u) => { setUncounted(false); setOpen(u); }} /> : null}
      {open ? <IssueActions projectId={id} usageId={open} onClose={() => setOpen('')} onChanged={() => { setStamp((n) => n + 1); void reload(); }} onReturned={(returnId) => { setOpen(''); navigation.navigate('ReturnDetail', { id: returnId }); }} /> : null}
    </ActionPage>
  );
}

export function WorkForm({ projectId, items, orders, userId, page = false, canCancel = false, onClose, onSaved }: { projectId: string; items: Item[]; orders: { value: string; label: string; hint: string }[]; userId?: string; page?: boolean; canCancel?: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  // Enter moves from one quantity to the next (it only moves the cursor).
  const nav = useEnterNav();
  const [lines, setLines] = useState<Line[]>([{ itemId: '', qty: '' }]);
  const [date, setDate] = useState(todayLocal());
  const [area, setArea] = useState('');
  const [by, setBy] = useState('own');
  const [workOrderId, setWorkOrderId] = useState('');
  const [person, setPerson] = useState('');
  const [seenBy, setSeenBy] = useState('');
  const [login, setLogin] = useState('');
  const members = useMembers(projectId);
  const member = members.find((m) => m.id === login);
  const submitKey = useSubmitKey();
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<PickedFile[]>([]);
  const [more, setMore] = useState(false);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const phone = !useWide(600);
  const itemOf = (l: Line) => items.find((i) => i.id === l.itemId);
  const change = (n: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, i) => (i === n ? { ...l, ...patch } : l)));

  const save = async () => {
    setError('');
    const errs: Record<string, string> = {};
    const body = lines.filter((l) => l.itemId).map((l) => {
      const q = parseNumber(l.qty);
      const i = itemOf(l);
      if (!q || q <= 0) errs[l.itemId] = 'Write how much was fixed';
      else if (i && q > i.atSite) errs[l.itemId] = `Only ${formatNumber(i.atSite)} ${i.unit} at site`;
      return { workOrderItemId: l.itemId, qty: q ?? 0 };
    });
    setLineErrors(errs);
    if (!body.length) return setError('Choose what was fixed');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Choose the date');
    if (by === 'contractor' && !workOrderId) return setError('Choose the contractor');
    if (Object.keys(errs).length) return setError('Check the quantities');
    if (!member && person.trim().length < 2) return setError('Write who received the material');
    if (!member && seenBy.trim().length < 2) return setError("Write the receiver's acknowledgement");
    setBusy(true);
    try {
      const entry = {
        date, ...(by === 'contractor' ? { workOrderId } : {}), area: area.trim() || undefined, note: note.trim() || undefined,
        issuedToName: member?.name ?? person.trim(), issuedToType: 'employee', ...(member ? { issuedToUserId: member.id } : { acknowledgedBy: seenBy.trim() }), lines: body,
      };
      const r = await submitOrQueue<Usage>(`Work done ${date}${area.trim() ? ` (${area.trim()})` : ''}`, 'POST', `/projects/${projectId}/usage`, entry, submitKey.keyFor(entry));
      submitKey.done();
      const lost = !photos.length ? 0 : r.queued ? photos.length : await sendPhotos({ projectId, type: 'usage', id: r.data.id, label: `Work done${area.trim() ? `, ${area.trim()}` : ''}` }, photos);
      const sorry = lost ? ' The photo could not be sent: add it in Documents, Site Photos.' : '';
      setPhotos([]);
      setLines([{ itemId: '', qty: '' }]);
      setArea('');
      setNote('');
      setPerson('');
      setSeenBy('');
      onSaved(`${r.queued ? 'No network. Saved on this phone - it will be sent when you are back online.' : 'Work saved.'}${member && member.id !== userId ? ` It counts after ${member.name} accepts it.` : ''}${sorry}`);
    } catch (e) {
      if (e instanceof ApiError) {
        setLineErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
        setError(e.message);
      } else setError('Something went wrong');
    }
    setBusy(false);
  };

  return (
    <SideForm page={page} title={page ? "Today's Work" : "Add Today's Work"} onBack={onClose} testID="usage-screen" formID="usage-form" actions={[
      ...(canCancel ? [{ title: 'Cancel', onPress: onClose, testID: 'usage-cancel' }] : []), { title: 'Save', primary: true, onPress: () => void save(), loading: busy, testID: 'usage-save' },
    ]}>
      {lines.map((l, n) => {
        const i = itemOf(l);
        const label = i ? `How Much, ${formatNumber(i.atSite)} ${i.unit} At Site` : 'How Much';
        const free = items.filter((x) => x.id === l.itemId || !lines.some((o) => o.itemId === x.id));
        return (
          <View key={n} style={b.list} testID={`usage-line-${n + 1}`}>
            <SelectField label={phone ? 'What Was Fixed' : 'Item'} value={l.itemId} onChange={(v) => change(n, { itemId: v })} options={free.map((x) => ({ value: x.id, label: `${x.serialNo} ${x.description}`, hint: `${formatNumber(x.atSite)} ${x.unit} at site` }))} placeholder={items.length ? 'Choose the item' : 'Nothing is lying at site'} testID={`usage-item-${n + 1}`} />
            {i && phone ? <View style={b.list}><Text style={b.bold}>{label}</Text><Stepper label={label} value={l.qty} onChange={(v) => change(n, { qty: v })} bad={Boolean(lineErrors[i.id])} testID={`usage-qty-${i.serialNo}`} /></View> : null}
            {i && !phone ? <TextField {...nav.cell(n, 0)} label={label} value={l.qty} onChangeText={(v) => change(n, { qty: v })} keyboardType="decimal-pad" testID={`usage-qty-${i.serialNo}`} /> : null}
            {i && lineErrors[i.id] ? <Text style={b.bad}>{lineErrors[i.id]}</Text> : null}
            {lines.length > 1 ? <Button title="Remove" variant="ghost" onPress={() => setLines((ls) => ls.filter((_, x) => x !== n))} style={b.self} testID={`usage-remove-${n + 1}`} /> : null}
          </View>
        );
      })}
      {lines[lines.length - 1].itemId && lines.length < items.length ? <Button title="Add Another Item" variant="ghost" onPress={() => setLines((ls) => [...ls, { itemId: '', qty: '' }])} style={b.self} testID="usage-more-item" /> : null}
      <TextField label="Area" value={area} onChangeText={setArea} placeholder="Example: First Floor" testID="usage-area" />
      <ChoiceChips label="Done By" options={[{ value: 'own', label: 'Own Team' }, { value: 'contractor', label: 'Contractor' }]} value={by} onChange={setBy} testID="usage-by" />
      {by === 'contractor' ? <SelectField label="Contractor" value={workOrderId} onChange={setWorkOrderId} options={orders} placeholder={orders.length ? 'Choose the contractor' : 'No approved work order here'} testID="usage-wo" /> : null}
      <DateBox label="Date" value={date} onChange={setDate} testID="usage-date" />
      {members.length ? <SelectField label="Receiver’s App Login" value={login} onChange={setLogin} options={[{ value: '', label: 'No Login, Write The Name' }, ...members.map((m) => ({ value: m.id, label: m.name }))]} testID="usage-login" /> : null}
      {member ? null : (
        <>
          <TextField label="Person Who Received And Fixed It" value={person} onChangeText={setPerson} maxLength={120} testID="usage-issued-to" />
          <TextField label="Received By, Receiver’s Acknowledgement" value={seenBy} onChangeText={setSeenBy} maxLength={120} testID="usage-ack-by" />
        </>
      )}
      <PhotoPick files={photos} onChange={setPhotos} testID="usage-photo" />
      {more ? (
        <>
          <TextField label="Note" value={note} onChangeText={setNote} placeholder="Optional" testID="usage-note" />
        </>
      ) : <Button title="Add A Note" variant="ghost" onPress={() => setMore(true)} style={b.self} testID="usage-more" />}
      {error ? <ErrorBanner message={error} testID="usage-error" /> : null}
    </SideForm>
  );
}
