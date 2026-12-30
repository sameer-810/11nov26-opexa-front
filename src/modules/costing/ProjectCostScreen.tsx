import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { ApiError } from '../../shared/api/apiClient';
import { brandFile } from '../../shared/brand';
import { saveBlob } from '../../shared/download';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, canSeeCosting, PERMS } from '../../shared/permissions';
import { brandName, formatDate, formatNumber, parseNumber, todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { DataTable } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { TextField } from '../../shared/ui/TextField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Row, Stat, Two, useWide, WideField, type Fact } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { colors } from '../../shared/designSystem';
import { BarRows, CHART, Legend } from '../dashboard/components/charts';
import { errText } from '../inventory/ui';
import { DateBox } from '../team/components/DateBox';
import { CATEGORY_LABEL, costingApi, ledgerApi, costSource, costTitle, type Cost, type CostItem, type Ledger, rupees, short } from './costingApi';
import { LocalPurchaseCost } from './LocalPurchaseCost';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectCost'>;
const lakh = (n: number) => (n / 1e5).toFixed(1);
const plus = (n: number) => `${n > 0 ? '+' : ''}${short(n)}`;
const blank = { date: todayLocal(), category: 'transport', amount: '', note: '', billNo: '' };

export function ProjectCostScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(700);
  const wide = useWide(1100);
  const mayAdd = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.INVOICE_EDIT);
  const [c, setC] = useState<Cost | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [voiding, setVoiding] = useState<{ id: string; reason: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setC(await costingApi.detail(id));
      if (canSeeCosting(user)) ledgerApi.statement(id).then(setLedger).catch(() => setLedger(null));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id, user]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const run = async (key: string, work: () => Promise<unknown>) => {
    setError('');
    setBusy(key);
    try { await work(); setForm(null); setVoiding(null); } catch (e) { setError(errText(e)); }
    setBusy('');
  };
  const add = () => {
    const amount = parseNumber(form!.amount);
    if (!amount || amount <= 0) return setError('Enter the amount');
    return void run('add', async () => { await costingApi.addExpense(id, { date: form!.date, category: form!.category, amount, note: form!.note.trim() || undefined, billNo: form!.billNo.trim() || undefined }); await load(); });
  };
  const voidExpense = () => {
    if (voiding!.reason.trim().length < 3) return setError('Write the reason');
    return void run('void', async () => { await costingApi.voidExpense(id, voiding!.id, voiding!.reason.trim()); await load(); });
  };
  const excel = () => void run('excel', async () => { if (!saveBlob(await ledgerApi.excel(id), brandFile(`cost-statement-${c!.project.code}.xlsx`))) throw new ApiError('Open this on a computer to download the Excel file.', 0, 'WEB_ONLY'); });

  if (!c) return <AppScreen title="Project Cost" onBack={() => navigation.goBack()}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;
  const b = ledger?.summary.breakdown;
  const plan = ledger?.summary.estimatedCost || null;
  // Without the right to the cost statement the parts come from the short cost record.
  const parts: [string, number][] = b ? [['Material', b.material], ['Contractors', b.subcontractor], ['Own Team', b.employee], ['Expenses', b.vouchers + b.other]] : [['Material', c.materialCost], ['Own Team', c.labourCost], ['Expenses', c.otherCost]];
  const diff = plan ? plan - c.totalCost : 0;
  const latest = (ledger?.rows ?? []).filter((r) => r.counted && r.date).sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, 5);
  const loss = (c.items ?? []).filter((i) => i.lossItem);
  const watch: Fact[] = [
    ...(plan && diff < 0 ? [{ label: 'Spent over the full plan', value: short(-diff), bad: true }] : []),
    ...loss.slice(0, 5).map((i) => ({ label: i.description, sub: 'Bought above the BOQ rate', value: `${rupees(-i.marginPerUnit)} each`, bad: true })),
    ...(c.peopleWithoutRate ? [{ label: 'People here without a pay rate', sub: 'Their work is counted as ₹0', value: c.peopleWithoutRate, bad: true }] : []),
  ];
  const statement = ledger ? <Button title="See Every Cost" variant="outline" onPress={() => navigation.navigate('ProjectCostLedger', { id })} testID="pc-ledger" /> : null;
  const addButton = mayAdd ? <Button title="Add Cost" variant="outline" onPress={() => { setError(''); setForm(blank); }} style={phone ? styles.grow : undefined} testID="pc-open-add" /> : null;
  const spent = (
    <Panel title={phone ? 'Spent, In Lakh' : 'Spent Against Plan, In Lakh'} style={wide ? styles.half : undefined} testID="pc-parts"
      right={phone ? undefined : <Legend items={[{ label: 'Spent', color: CHART.spent }, ...(plan ? [{ label: 'Full Plan', color: CHART.plan }] : [])]} />}>
      <BarRows rows={[
        ...parts.map(([label, value]) => ({ key: label, label, bars: [{ name: 'spent', value, color: CHART.spent, text: lakh(value) }] })),
        ...(plan ? [{ key: 'all', label: 'All Together', bars: [{ name: 'spent', value: c.totalCost, color: CHART.spent, text: lakh(c.totalCost) }, { name: 'plan', value: plan, color: CHART.plan, text: lakh(plan) }] }] : []),
      ]} />
      <Text style={styles.text}>{plan ? `Spent is ${short(Math.abs(diff))} ${diff < 0 ? 'more' : 'less'} than the plan of the full project.` : 'No planned cost is set for this project yet.'}</Text>
    </Panel>
  );
  return (
    <AppScreen title={phone ? 'Project Cost' : `Cost Of ${brandName(c.project.name)}`} onBack={() => navigation.goBack()} testID="project-cost-screen"
      right={phone ? undefined : <>{ledger ? <Button title="Download Excel" icon="download" variant="outline" onPress={excel} loading={busy === 'excel'} testID="pc-excel" /> : null}{addButton}</>} footer={phone ? addButton : undefined}>
      {error && !form && !voiding ? <ErrorBanner message={error} /> : null}
      {phone ? (
        <Panel testID="pc-margin">
          <View style={styles.big}><Text style={styles.b}>Billed Minus Spent</Text><Text style={[styles.bigText, c.marginOnBilled < 0 && styles.bad]}>{plus(c.marginOnBilled)}</Text></View>
          <Text style={styles.muted}>{short(c.billed)} billed, {short(c.totalCost)} spent</Text>
        </Panel>
      ) : (
        <Row>
          <Stat label="Order Value" value={short(c.contractValue)} sub="from the BOQ" />
          <Stat label="Billed" value={short(c.billed)} sub="before GST" testID="pc-billed" />
          <Stat label="Spent" value={short(c.totalCost)} sub="till today" testID="pc-cost" />
          <Stat label="Billed Minus Spent" value={plus(c.marginOnBilled)} sub={c.billed ? `${formatNumber(c.marginOnBilledPct, 0)} of every 100 billed` : 'nothing billed yet'} testID="pc-margin" />
        </Row>
      )}
      <View style={wide ? styles.pair : styles.stack}>
        {spent}
        {ledger ? (
          <View style={wide ? styles.half : styles.stack}>
            {phone && watch.length ? <Panel title="To Watch" testID="pc-watch"><Lines items={watch} /></Panel> : null}
            <DataTable testID="pc-latest" rows={latest} keyOf={(r) => r.id} empty="Costs of this project will appear here as money is spent." phoneRow={(r) => ({ title: costTitle(r), sub: `${costSource(r)}, ${formatDate(r.date)}`, right: <Text style={styles.b}>{rupees(r.amount)}</Text> })} columns={[
              { key: 'what', label: 'Latest Costs', width: 200, render: (r) => <Two title={costTitle(r)} sub={costSource(r)} /> },
              { key: 'date', label: 'Date', width: 100, render: (r) => formatDate(r.date) },
              { key: 'amount', label: 'Amount', width: 95, align: 'right', render: (r) => rupees(r.amount) },
            ]} />
            <View style={styles.self}>{statement}</View>
          </View>
        ) : null}
      </View>
      {(!phone || !ledger) && watch.length ? <Panel title="To Watch" testID="pc-watch"><Lines items={watch} /></Panel> : null}

      <Text style={styles.h2} accessibilityRole="header">Material By Item</Text>
      <DataTable testID="pc-items" rows={c.items ?? []} keyOf={(i) => i.workOrderItemId} rowTestID={(i) => `pc-item-${i.serialNo}`} empty="The material cost of each item will appear here once the BOQ is added." compactBelow={700}
        phoneRow={(i) => ({ title: i.description, sub: `BOQ rate ${rupees(i.boqRate)}, ${i.avgCost ? `bought at ${rupees(i.avgCost)}` : 'not bought yet'}`, right: <Text style={[styles.b, i.lossItem && styles.bad]}>{short(i.materialCost)}</Text> })}
        columns={[
          { key: 'item', label: 'Item', width: 260, render: (i) => <Two title={i.description} sub={i.serialNo} />, sort: (i) => i.description },
          { key: 'boq', label: 'BOQ Rate', width: 110, align: 'right', render: (i) => rupees(i.boqRate), sort: (i) => i.boqRate },
          { key: 'avg', label: 'Bought At', width: 110, align: 'right', render: (i) => (i.avgCost ? rupees(i.avgCost) : 'Not Yet'), sort: (i) => i.avgCost },
          { key: 'diff', label: 'Left On Each', width: 120, align: 'right', render: (i: CostItem) => (i.avgCost ? <Text style={[styles.text, styles.right, i.lossItem && styles.bad]}>{rupees(i.marginPerUnit)}</Text> : ''), sort: (i) => i.marginPerUnit },
          { key: 'qty', label: 'Quantity', width: 100, align: 'right', render: (i) => `${formatNumber(i.netQty)} ${i.unit}`, sort: (i) => i.netQty },
          { key: 'cost', label: 'Cost', width: 130, align: 'right', render: (i) => rupees(i.materialCost), sort: (i) => i.materialCost },
        ]} />

      <View style={wide ? styles.pair : styles.stack}>
        <Panel title="Own Team" note="From attendance and pay rates" style={wide ? styles.half : undefined}>
          {c.labour?.length ? <Lines items={c.labour.map((l) => ({ label: l.name, sub: `${formatNumber(l.hours, 1)} hours${l.hasRate ? '' : ', pay rate is not set'}`, value: rupees(l.cost), bad: !l.hasRate }))} /> : <Text style={styles.muted}>No attendance at this site yet.</Text>}
          <Text style={styles.muted}>Work done till today is {rupees(c.installedValue)} at BOQ rates.</Text>
        </Panel>
        <Panel title="Other Site Expenses" note="Vouchers count after they are paid" style={wide ? styles.half : undefined}>
          {c.expenseByCategory?.length ? <Text style={styles.muted} testID="pc-exp-by-category">{c.expenseByCategory.map((x) => `${CATEGORY_LABEL[x.category] ?? x.category} ${rupees(x.amount)}`).join(', ')}</Text> : null}
          {c.expenses?.length ? null : <Text style={styles.muted}>No other expense yet.</Text>}
          {c.expenses?.length ? <DataTable testID="pc-expenses" rows={c.expenses} keyOf={(e) => e.id} rowTestID={(e) => `pc-exp-${e.id}`} columns={[
            { key: 'what', label: 'Expense', width: 150, render: (e) => CATEGORY_LABEL[e.category] ?? e.category },
            { key: 'date', label: 'Date', width: 110, render: (e) => formatDate(e.date) },
            { key: 'note', label: 'Note', width: 220, render: (e) => [e.number, e.note, e.billNo ? `bill ${e.billNo}` : ''].filter(Boolean).join(', ') },
            { key: 'amount', label: 'Amount', width: 110, align: 'right', render: (e) => rupees(e.amount) },
            ...(mayAdd ? [{ key: 'act', label: '', width: 110, align: 'right' as const, noExport: true, render: (e: { id: string }) => <Button title="Remove" variant="outline" onPress={() => { setError(''); setVoiding({ id: e.id, reason: '' }); }} testID={`pc-void-${e.id}`} /> }] : []),
          ]} /> : null}
        </Panel>
      </View>
      {c.localPurchases ? <LocalPurchaseCost lp={c.localPurchases} onOpen={(lpId) => navigation.navigate('LocalPurchaseDetail', { id: lpId })} /> : null}

      {form ? (
        <Dialog title="Add Cost" help="A cost of this project that has no voucher or purchase in the app." onClose={() => setForm(null)} testID="pc-add-form"
          footer={<><Button title="Cancel" variant="outline" onPress={() => setForm(null)} /><Button title="Save Cost" onPress={add} loading={busy === 'add'} testID="pc-add" /></>}>
          {error ? <ErrorBanner message={error} /> : null}
          <FormGrid>
            <SelectField label="Type" value={form.category} onChange={(v) => setForm({ ...form, category: v })} testID="pc-cat" options={Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))} />
            <TextField label="Amount (₹)" value={form.amount} onChangeText={(v) => setForm({ ...form, amount: v })} inputMode="decimal" testID="pc-amount" />
            <DateBox label="Date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} testID="pc-date" />
            <TextField label="Bill Number" value={form.billNo} onChangeText={(v) => setForm({ ...form, billNo: v })} testID="pc-bill" />
            <WideField><TextField label="Note" value={form.note} onChangeText={(v) => setForm({ ...form, note: v })} testID="pc-note" /></WideField>
          </FormGrid>
        </Dialog>
      ) : null}
      {voiding ? (
        <Dialog title="Remove This Cost?" help="It is no longer counted. The record and the reason stay in the history." onClose={() => setVoiding(null)}
          footer={<><Button title="Cancel" variant="outline" onPress={() => setVoiding(null)} /><Button title="Remove" onPress={voidExpense} loading={busy === 'void'} testID="pc-void-confirm" /></>}>
          <TextField label="Reason" value={voiding.reason} onChangeText={(v) => setVoiding({ ...voiding, reason: v })} testID="pc-void-reason" />
          {error ? <ErrorBanner message={error} /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  right: { textAlign: 'right' },
  self: { alignSelf: 'flex-start' },
  pair: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  stack: { gap: 14 },
  half: { flex: 1, gap: 12 },
  big: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bigText: { fontSize: 25, lineHeight: 32, fontWeight: '600', color: colors.text },
  bad: { color: colors.danger },
  b: { fontSize: 15.5, fontWeight: '600', color: colors.text },
  text: { fontSize: 15.5, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  h2: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 6 },
});
