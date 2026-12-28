import { useState } from 'react';
import { Text } from 'react-native';
import { formatDate, parseNumber, todayLocal } from '../../../shared/format';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Lines, List, Panel, QuickLinks } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { b, DateBox, rupees } from '../../inventory/blocks';
import { useAction } from '../../inventory/ui';
import { AMC_STATUS, amcApi, type Amc, type AmcHistory, type Handover } from '../api/handoverApi';
import { monthYear } from '../api/serviceApi';

type Person = { id: string; name: string };
type Kind = 'new' | 'renew' | 'change' | 'cost' | 'stop';
const PARTS = [{ value: 'no', label: 'Client Pays' }, { value: 'yes', label: 'Free' }];
const TITLE: Record<Kind, string> = { new: 'Make Yearly Service', renew: 'Make Again For Next Year', change: 'Change Engineer Or Parts', cost: 'Add Part Cost', stop: 'Stop Yearly Service' };
const SAVE: Record<Kind, string> = { new: 'Make Yearly Service', renew: 'Save', change: 'Save', cost: 'Save Cost', stop: 'Stop Service' };
const EMPTY = { start: '', end: '', value: '', visits: '4', tech: '', parts: 'no', reason: '' };

// A day later, or a year later less one day: the usual start and end of a yearly service.
function shift(day: string, days: number, years = 0) {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years, d.getUTCMonth(), d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const perYear = (c: Amc) => { const years = (Date.parse(c.endDate) - Date.parse(c.startDate)) / 31557600000; return years > 1.2 ? c.contractValue / Math.round(years) : c.contractValue; };

// The yearly service of the machines handed over: its price, visits and bills. Shown until one is made: when it can start.
export function YearlyService({ projectId, handover, warrantyEnd, rows, techs, service, canBill, onChange }: { projectId: string; handover: Handover | null; warrantyEnd: string | null; rows: Amc[]; techs: Person[]; service: boolean; canBill: boolean; onChange: () => void }) {
  const [form, setForm] = useState<{ kind: Kind; amc?: Amc } | null>(null);
  const [f, setF] = useState(EMPTY);
  const [history, setHistory] = useState<Record<string, AmcHistory>>({});
  const { busy, problem, run, setProblem } = useAction(onChange);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const mayMake = service && handover?.status === 'accepted';
  const engineer = (id: string | null) => techs.find((t) => t.id === id)?.name ?? (id ? 'Chosen' : 'Not chosen');

  const open = (kind: Kind, amc?: Amc) => {
    const start = warrantyEnd ? shift(warrantyEnd, 1) : todayLocal();
    setProblem('');
    setF({ ...EMPTY, ...(kind === 'new' ? { start, end: shift(start, -1, 1) } : {}), ...(kind === 'renew' && amc ? { end: shift(amc.endDate, 0, 1), value: String(amc.contractValue) } : {}), ...(kind === 'change' && amc ? { tech: amc.technicianId ?? '', parts: amc.partsIncluded ? 'yes' : 'no' } : {}), ...(kind === 'stop' ? { start: todayLocal() } : {}) });
    setForm({ kind, amc });
  };
  const close = () => { setForm(null); setProblem(''); };
  const save = async () => {
    const { kind, amc } = form!;
    const amount = parseNumber(f.value) ?? 0;
    if (kind !== 'change' && kind !== 'stop' && amount <= 0) return setProblem('Write the amount');
    if (kind === 'stop' && f.reason.trim().length < 3) return setProblem('Write the reason');
    const partsIncluded = f.parts === 'yes';
    if (await run('save', () => {
      if (kind === 'new') return amcApi.create({ projectId, assetIds: handover!.equipment.map((e) => e.assetId).filter((x): x is string => Boolean(x)), startDate: f.start, endDate: f.end, contractValue: amount, visitsPerYear: parseNumber(f.visits) ?? 4, technicianId: f.tech || undefined, partsIncluded });
      if (kind === 'renew') return amcApi.renew(amc!.id, { endDate: f.end, contractValue: amount });
      if (kind === 'change') return amcApi.update(amc!.id, { technicianId: f.tech || null, partsIncluded });
      if (kind === 'cost') return amcApi.expense(amc!.id, { date: todayLocal(), category: 'parts', amount });
      return amcApi.cancel(amc!.id, { reason: f.reason.trim(), effectiveDate: f.start });
    })) close();
  };
  const toggle = (c: Amc) => (history[c.id] ? setHistory(({ [c.id]: _, ...rest }) => rest) : void run(`h-${c.id}`, async () => { const h = await amcApi.history(c.id); setHistory((x) => ({ ...x, [c.id]: h })); }));

  const person = <SelectField label="Our Engineer" options={[{ value: '', label: 'Not Chosen' }, ...techs.map((t) => ({ value: t.id, label: t.name }))]} value={f.tech} onChange={set('tech')} testID="amc-tech" />;
  const parts = <ChoiceChips label="Parts" options={PARTS} value={f.parts} onChange={set('parts')} testID="amc-parts" />;
  return (
    <>
      {problem && !form ? <ErrorBanner message={problem} testID="amc-problem" /> : null}
      {rows.map((c) => {
        const live = c.status === 'active';
        const soon = live && c.daysToEnd <= 30;
        const h = history[c.id];
        const links = [
          { label: h ? 'Hide Visits' : 'Visits And History', onPress: () => toggle(c), testID: `amc-history-${c.number}` },
          ...(service && (live || c.status === 'expired') ? [{ label: 'Make Again', onPress: () => open('renew', c), testID: `amc-renew-open-${c.number}` }] : []),
          ...(service && live ? [{ label: 'Change', onPress: () => open('change', c), testID: `amc-change-${c.number}` }, { label: 'Add Part Cost', onPress: () => open('cost', c), testID: `amc-cost-${c.number}` }, { label: 'Stop', onPress: () => open('stop', c), testID: `amc-stop-${c.number}` }] : []),
        ];
        return (
          <Panel key={c.id} title={`Yearly Service ${c.number}`} right={<StatusChip label={soon ? `Ends In ${c.daysToEnd} Days` : AMC_STATUS[c.status] ?? c.status} tone={soon ? 'warning' : live ? 'success' : c.status === 'cancelled' ? 'danger' : 'neutral'} testID={`amc-status-${c.number}`} />} testID={`amc-${c.number}`}>
            <Lines items={[
              { label: 'From', value: `${formatDate(c.startDate)} to ${formatDate(c.endDate)}` },
              { label: 'Machines', value: String(c.assets) },
              { label: 'Visits each year', value: String(c.visitsPerYear), sub: c.nextVisitDate ? `Next ${formatDate(c.nextVisitDate)}` : undefined },
              { label: 'Price each year', value: rupees(perYear(c)) },
              { label: 'Our engineer', value: engineer(c.technicianId) },
              { label: 'Parts', value: c.partsIncluded ? 'Free' : 'Client pays' },
              { label: 'Profit so far', value: rupees(c.profit), sub: `${rupees(c.revenue)} billed, ${rupees(c.expenses)} spent`, bad: c.profit < 0 },
              ...(c.cancellation ? [{ label: 'Stopped from', value: formatDate(c.cancellation.effectiveDate), sub: c.cancellation.reason, bad: true }] : []),
            ]} />
            {c.schedule.length ? <List title="Bills" items={c.schedule.map((x) => ({ key: x.id, title: `${x.label}, ${rupees(x.amount)}`, sub: formatDate(x.dueDate), right: x.invoiceId ? <StatusChip label="Bill Made" tone="success" /> : x.cancelled ? <StatusChip label="Stopped" /> : canBill ? <Button title="Make Bill" variant="outline" onPress={() => run(`i-${x.id}`, () => amcApi.bill(c.id, x.id))} loading={busy === `i-${x.id}`} testID={`amc-bill-${c.number}-${x.dueDate}`} /> : <StatusChip label={x.due ? 'Due' : 'Later'} tone={x.due ? 'warning' : 'neutral'} /> }))} /> : null}
            <QuickLinks items={links} label={`More about ${c.number}`} />
            {h ? (
              <Lines testID={`amc-history-body-${c.number}`} items={[
                { label: 'Planned visits', value: h.plan.length ? h.plan.map((p) => formatDate(p.date)).join(', ') : 'None' },
                { label: 'Done so far', value: `${h.totals.visits} visits`, sub: `${h.totals.preventive} yearly visits, ${h.totals.complaints} complaints` },
                ...h.tickets.map((t) => ({ label: `${t.number}, ${t.title}`, value: t.charge ? rupees(t.charge) : 'Free', sub: [formatDate(t.createdAt), t.technician, ...t.visits.filter((v) => v.partsUsed).map((v) => `Parts: ${v.partsUsed}`)].filter(Boolean).join(', ') })),
              ]} />
            ) : null}
          </Panel>
        );
      })}
      {rows.some((c) => c.status === 'active') ? null : (
        <Panel title="Yearly Service" testID="amc-none">
          {warrantyEnd ? <Lines items={[{ label: 'Starts after warranty', value: monthYear(shift(warrantyEnd, 1)) }]} /> : null}
          {mayMake ? <Button title="Make Yearly Service" variant="outline" onPress={() => open('new')} testID="amc-new" /> : <Text style={b.small}>It can be made after the service team accepts the handover.</Text>}
        </Panel>
      )}
      {form ? (
        <Dialog title={TITLE[form.kind]} onClose={close} testID="amc-form" footer={<><Button title="Cancel" variant="outline" onPress={close} /><Button title={SAVE[form.kind]} onPress={save} loading={busy === 'save'} testID="amc-save" /></>}>
          {problem ? <ErrorBanner message={problem} testID="amc-form-problem" /> : null}
          {form.kind === 'new' ? (
            <>
              <FormGrid>
                <DateBox label="Starts" value={f.start} onChange={set('start')} testID="amc-start" />
                <DateBox label="Ends" value={f.end} onChange={set('end')} testID="amc-end" />
                <TextField label="Visits Each Year" value={f.visits} onChangeText={set('visits')} keyboardType="number-pad" testID="amc-visits" />
                <TextField label="Price" value={f.value} onChangeText={set('value')} keyboardType="decimal-pad" testID="amc-value" />
              </FormGrid>
              {person}
              {parts}
              <Text style={b.small}>A bill is planned every three months.</Text>
            </>
          ) : null}
          {form.kind === 'renew' ? <FormGrid><DateBox label="New End Date" value={f.end} onChange={set('end')} testID="amc-renew-end" /><TextField label="New Price" value={f.value} onChangeText={set('value')} keyboardType="decimal-pad" testID="amc-renew-value" /></FormGrid> : null}
          {form.kind === 'change' ? <>{person}{parts}</> : null}
          {form.kind === 'cost' ? <TextField label="Cost Of Parts" value={f.value} onChangeText={set('value')} keyboardType="decimal-pad" testID="amc-cost" /> : null}
          {form.kind === 'stop' ? <><TextField label="Reason" value={f.reason} onChangeText={set('reason')} testID="amc-stop-reason" /><DateBox label="Stop From" value={f.start} onChange={set('start')} testID="amc-stop-date" /><Text style={b.small}>Bills already made for a later time are marked for a credit note.</Text></> : null}
        </Dialog>
      ) : null}
    </>
  );
}
