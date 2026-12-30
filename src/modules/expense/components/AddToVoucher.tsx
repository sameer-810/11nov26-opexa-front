import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../../../shared/designSystem';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { CellPicker } from '../../../shared/ui/CellPicker';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { FormGrid, List, Panel, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { errText } from '../../inventory/ui';
import { DateField } from '../../invoice/components/DateField';
import { dayMonth, rupees } from '../../invoice/money';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import type { PickedFile } from '../../requisition/api/requisitionApi';
import { dateIn } from '../../requisition/simple/simpleLines';
import { expenseApi, type ExpenseCategory } from '../expenseApi';
import { monthName, thisMonth } from '../months';
import { pickReceiptPhoto, ReceiptError } from '../receipts';
import { BillPhoto } from './BillPhoto';
import { DebitCredit } from './DebitCredit';
import { useIsOwner } from '../../../shared/useIsOwner';

// savedId: this line is already on the server (a later line failed), so trying again changes it, never adds it twice.
type Row = { date: string; text: string; typeId: string; projectId: string; amount: string; photos: PickedFile[]; savedId?: string };
type Props = { projectId?: string; onClose: () => void; onDone: () => void };
const GENERAL = 'general';
const used = (r: Row) => Boolean(r.text.trim() || r.amount.trim() || r.photos.length);
const days = Array.from({ length: 31 }, (_, i) => dateIn(-i)).map((d) => ({ id: d, label: dayMonth(d, true) }));

// Several expenses written at once, each on its own line, for the general voucher or a project voucher.
export function AddToVoucher({ projectId, onClose, onDone }: Props) {
  const owner = useIsOwner();
  const { user } = useAuth();
  const phone = !useWide(900);
  const [kind, setKind] = useState(projectId ? 'project' : GENERAL);
  const blank = (last?: Row): Row => ({ date: last?.date ?? todayLocal(), text: '', typeId: last?.typeId ?? '', projectId: last?.projectId ?? projectId ?? '', amount: '', photos: [] });
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: phone ? 1 : 5 }, () => blank()));
  const [at, setAt] = useState({ row: 0, box: 'Particulars' });
  const [cats, setCats] = useState<ExpenseCategory[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const nav = useEnterNav(() => setRows((x) => [...x, blank(x.at(-1))]));
  useEffect(() => {
    Promise.all([expenseApi.categories(), projectApi.list()]).then(([c, p]) => { setCats(c); setProjects(p.filter((x) => x.status !== 'closed' && (!projectId || x.id === projectId))); }, (e: unknown) => setProblem(errText(e)));
  }, [projectId]);

  const project = kind === 'project';
  const set = (i: number, patch: Partial<Row>) => setRows((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const wrong = (r: Row, send: boolean) => {
    const type = cats.find((c) => c.id === r.typeId);
    if (r.text.trim().length < 3) return 'write the particulars';
    if (project && !r.projectId) return 'choose the project';
    if (!type) return 'choose the type';
    if (!((parseNumber(r.amount) ?? 0) > 0)) return 'enter the amount';
    return send && type.receiptRequired && !r.photos.length ? 'add the photo of the bill' : '';
  };
  const save = async (send: boolean) => {
    const filled = rows.map((r, i) => ({ r, i })).filter(({ r }) => used(r));
    if (!filled.length) return setProblem('Write at least one line');
    for (const { r, i } of filled) { const w = wrong(r, send); if (w) return setProblem(`Line ${i + 1}: ${w}`); }
    setProblem(''); setBusy(send ? 'send' : 'later');
    let left = rows.map((r, i) => ({ r, i }));
    try {
      for (const { r, i } of filled) {
        const body = { categoryId: r.typeId, amount: parseNumber(r.amount) as number, date: r.date, projectId: project ? r.projectId : null, note: r.text.trim() };
        const e = r.savedId ? await expenseApi.update(r.savedId, body) : await expenseApi.create(body);
        left = left.map((x) => (x.i === i ? { ...x, r: { ...x.r, savedId: e.id } } : x));
        for (const f of r.photos) {
          await expenseApi.addAttachment(e.id, f);
          left = left.map((x) => (x.i === i ? { ...x, r: { ...x.r, photos: x.r.photos.filter((p) => p !== f) } } : x));
        }
        if (send) await expenseApi.submit(e.id);
        left = left.filter((x) => x.i !== i);
      }
      onDone();
    } catch (e) {
      const sent = rows.length - left.length;
      setRows(left.map((x) => x.r)); setAt({ row: 0, box: 'Particulars' });
      setProblem(`${sent ? `${sent} ${sent === 1 ? 'line is' : 'lines are'} saved. ` : ''}${errText(e)}`);
    } finally { setBusy(''); }
  };
  const photo = async (i: number) => {
    try { const f = await pickReceiptPhoto('gallery'); if (f) set(i, { photos: [...rows[i].photos, f] }); } catch (e) { setProblem(e instanceof ReceiptError ? e.message : 'Could not add the photo'); }
  };

  const flex = phone ? styles.flex : undefined;
  const send = <Button title={owner ? 'Approve' : phone ? 'Send' : 'Send For Approval'} onPress={() => void save(true)} loading={busy === 'send'} disabled={Boolean(busy)} testID="av-send" style={flex} />;
  const later = <Button title="Save For Later" variant="outline" onPress={() => void save(false)} loading={busy === 'later'} disabled={Boolean(busy)} testID="av-later" />;
  const which = <ChoiceChips label="Which voucher" value={kind} onChange={setKind} options={phone ? [{ value: GENERAL, label: 'General' }, { value: 'project', label: 'Project' }] : [{ value: GENERAL, label: 'General Voucher' }, { value: 'project', label: 'Project Voucher' }]} testID="av-kind" />;
  const projectOptions = projects.map((p) => ({ value: p.id, label: p.name, hint: [p.clientName, p.siteAddress].filter(Boolean).join(', ') }));
  const alert = problem ? <ErrorBanner message={problem} testID="av-problem" /> : null;

  if (phone) {
    const i = rows.length - 1;
    const r = rows[i];
    const another = () => { const w = wrong(r, true); if (w) return setProblem(`Line ${i + 1}: ${w}`); setProblem(''); setRows([...rows, blank(r)]); };
    return (
      <AppScreen title="Add To Voucher" help="Paid goes in debit, received in credit" onBack={onClose} footer={<><Button title="Add Another" variant="outline" onPress={another} testID="av-another" style={flex} />{send}</>} testID="add-to-voucher">
        {alert}
        {i > 0 ? <List title={owner ? 'Lines Ready To Approve' : 'Lines Ready To Send'} items={rows.slice(0, i).map((x, n) => ({ key: String(n), title: `${n + 1}. ${x.text}`, sub: dayMonth(x.date), right: rupees(parseNumber(x.amount) ?? 0), extra: <Button title="Remove" variant="ghost" onPress={() => setRows(rows.filter((_, j) => j !== n))} /> }))} /> : null}
        {projectId ? null : which}
        {project ? <SelectField label="Project" value={r.projectId} onChange={(v) => set(i, { projectId: v })} options={projectOptions} placeholder="Choose the project" testID="av-project" /> : null}
        <DateField label="Date" value={r.date} onChange={(date) => set(i, { date })} testID="av-date" />
        <TextField label="Particulars" value={r.text} onChangeText={(text) => set(i, { text })} testID="av-text-0" />
        <SelectField label="Type" value={r.typeId} onChange={(typeId) => set(i, { typeId })} options={cats.map((c) => ({ value: c.id, label: c.name }))} placeholder="Choose the type" testID="av-type" />
        <TextField label="Amount I paid (debit)" value={r.amount} onChangeText={(amount) => set(i, { amount })} keyboardType="decimal-pad" inputMode="decimal" testID="av-amount-0" />
        <BillPhoto title="Photo Of The Bill" picked={r.photos} onPick={(photos) => set(i, { photos })} onProblem={setProblem} />
        <Text style={styles.muted}>The credit line comes by itself when the office pays you back.</Text>
        <Button title="Save For Later" variant="ghost" onPress={() => void save(false)} loading={busy === 'later'} disabled={Boolean(busy)} testID="av-later" />
      </AppScreen>
    );
  }

  const now = rows[at.row] ?? rows[0];
  const reading: Record<string, string> = { Date: formatDate(now.date), Particulars: now.text, Project: projects.find((p) => p.id === now.projectId)?.name ?? '', Type: cats.find((c) => c.id === now.typeId)?.name ?? '', Debit: now.amount };
  const w = project ? W : { ...W, text: W.text + W.project, project: 0 };
  const bands: [string, number, string][] = [['VOUCHER', w.no + w.date + w.text + w.type + w.project, '#D6EEF5'], ['AMOUNT', w.debit + w.credit, '#DDF5E4'], ['BILL', w.photo, '#ECEEF2']];
  const head: [string, number, boolean?][] = [['Sr. No.', w.no], ['Date', w.date], ['Particulars', w.text], ['Type', w.type], ...(project ? [['Project', w.project] as [string, number]] : []), ['Debit, I Paid', w.debit, true], ['Credit, I Received', w.credit, true], ['Photo Of Bill', w.photo]];
  const pick = (i: number, col: number, box: string, value: string, options: { id: string; label: string }[], onPick: (id: string) => void, width: number) => (
    <View role="cell" style={[styles.cell, { width }, at.row === i && at.box === box && styles.cellOn]} onFocus={() => setAt({ row: i, box })}>
      <CellPicker value={value} options={options} onPick={onPick} onNext={() => nav.move(i, col)} inputRef={nav.ref(i, col)} accessibilityLabel={`${box}, line ${i + 1}`} testID={`av-${box.toLowerCase()}-${i}`} style={styles.fill} inputStyle={styles.input} />
    </View>
  );
  const type = (i: number, col: number, box: string, value: string, onChangeText: (v: string) => void, width: number, id: string, money = false) => (
    <View role="cell" style={[styles.cell, { width }, at.row === i && at.box === box && styles.cellOn]}>
      <TextInput {...nav.cell(i, col)} value={value} onChangeText={onChangeText} onFocus={() => setAt({ row: i, box })} inputMode={money ? 'decimal' : 'text'} style={[styles.input, money && styles.right]} accessibilityLabel={`${box}, line ${i + 1}`} testID={`av-${id}-${i}`} />
    </View>
  );
  return (
    <AppScreen title="Add To My Voucher" help="Write each expense on its own line. Money you paid goes in debit. Money you received goes in credit." onBack={onClose} right={<>{later}{send}</>} testID="add-to-voucher">
      {alert}
      <Panel><FormGrid>{projectId ? null : which}<TextField label="Voucher of" value={`${user?.name ?? ''}, ${monthName(thisMonth(), true)}`} editable={false} /></FormGrid></Panel>
      <View style={styles.sheet}>
        <View style={styles.bar} accessibilityLiveRegion="polite"><Text style={styles.muted}>{at.box} · Line {at.row + 1}</Text><Text style={[styles.text, styles.flex]} numberOfLines={1}>{reading[at.box]}</Text><Text style={styles.muted}>Press Enter for the next box, then the next line</Text></View>
        <ScrollView horizontal contentContainerStyle={styles.grow} accessibilityLabel="Lines of the voucher">
          <View role="table">
            <View style={styles.tr}>{bands.map(([t, width, bg]) => <Text key={t} style={[styles.band, { width, backgroundColor: bg }]}>{t}</Text>)}</View>
            <View style={styles.tr} role="row">{head.map(([t, width, right]) => <Text key={t} role="columnheader" style={[styles.th, { width }, right && styles.right]}>{t}</Text>)}</View>
            {rows.map((r, i) => (
              <View key={i} style={[styles.tr, at.row === i && styles.rowOn]} role="row" testID={`av-row-${i}`}>
                <View role="cell" style={[styles.cell, { width: w.no }]}><Text style={[styles.text, styles.pad]}>{i + 1}</Text></View>
                {pick(i, 0, 'Date', dayMonth(r.date, true), days, (date) => set(i, { date }), w.date)}
                {type(i, 1, 'Particulars', r.text, (text) => set(i, { text }), w.text, 'text')}
                {pick(i, 2, 'Type', cats.find((c) => c.id === r.typeId)?.name ?? '', cats.map((c) => ({ id: c.id, label: c.name })), (typeId) => set(i, { typeId }), w.type)}
                {project ? pick(i, 3, 'Project', projects.find((p) => p.id === r.projectId)?.name ?? '', projects.map((p) => ({ id: p.id, label: p.name })), (id) => set(i, { projectId: id }), w.project) : null}
                {type(i, 4, 'Debit', r.amount, (amount) => set(i, { amount }), w.debit, 'amount', true)}
                <View role="cell" style={[styles.cell, styles.locked, { width: w.credit }]}><Text style={[styles.muted, styles.pad, styles.right]}>By office</Text></View>
                <View role="cell" style={[styles.cell, { width: w.photo }]}><Text style={[styles.photo, r.photos.length > 0 && styles.added]} accessibilityRole="button" accessibilityLabel={`Photo of bill, line ${i + 1}`} onPress={() => void photo(i)} testID={`av-photo-${i}`}>{r.photos.length ? 'Added' : '+ Photo'}</Text></View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      <Button title="Add Line" icon="plus" variant="ghost" onPress={() => setRows((x) => [...x, blank(x.at(-1))])} style={styles.self} testID="av-add" />
      <DebitCredit />
      <Panel title="Two Kinds Of Voucher">
        <FormGrid>
          <Text style={styles.text}><Text style={styles.b}>General voucher.</Text> Office expense, a visit before there is a project, or anything that belongs to no project.</Text>
          <Text style={styles.text}><Text style={styles.b}>Project voucher.</Text> Travel to a project, food, transport and small buying for that project. It is shown inside the project.</Text>
        </FormGrid>
      </Panel>
    </AppScreen>
  );
}

const W = { no: 60, date: 100, text: 260, type: 150, project: 190, debit: 120, credit: 140, photo: 120 };
const edge = '#D5DCE6';
const styles = StyleSheet.create({
  flex: { flex: 1 },
  fill: { width: '100%' },
  grow: { flexGrow: 1 },
  self: { alignSelf: 'flex-start' },
  sheet: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 38, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: edge },
  tr: { flexDirection: 'row' },
  band: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textAlign: 'center', paddingVertical: 7, color: colors.primaryDark, borderRightWidth: 1, borderColor: edge },
  th: { fontSize: 13, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 8, color: colors.text, backgroundColor: colors.surfaceAlt, borderRightWidth: 1, borderBottomWidth: 1, borderColor: edge },
  cell: { minHeight: 44, justifyContent: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: edge },
  cellOn: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: '#007FA3', outlineOffset: -2 },
  rowOn: { backgroundColor: '#F2FAFC' },
  locked: { backgroundColor: '#F7F8FA' },
  input: { width: '100%', minHeight: 44, borderWidth: 0, paddingHorizontal: 8, fontSize: 15, color: colors.text, backgroundColor: 'transparent', outlineWidth: 0 },
  pad: { paddingHorizontal: 8 },
  right: { textAlign: 'right' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  b: { fontWeight: '600' },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  photo: { fontSize: 15, lineHeight: 28, paddingVertical: 8, paddingHorizontal: 8, fontWeight: '600', color: colors.primary },
  added: { color: colors.success },
});
