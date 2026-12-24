import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatMoney, parseNumber } from '../../../shared/format';
import { findUnit, useUnits } from '../../../shared/units';
import { Button } from '../../../shared/ui/Button';
import { CellPicker } from '../../../shared/ui/CellPicker';
import { useEnterNav } from '../../../shared/ui/enterNav';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { validateItemForm, type ItemErrors, type ItemForm } from '../project.validation';
import type { BoqFormat, BoqItemInput } from '../types';

type Field = 'itemCode' | 'description' | 'specification' | 'quantity' | 'unit' | 'rate' | 'supplyRate' | 'installationRate';
type Row = { key: number; form: ItemForm; errors: ItemErrors };
type Props = {
  format: BoqFormat;
  // The serial number of the n-th new row (0-based), continuing the BOQ's own numbering.
  serialFor: (n: number) => string;
  // `key` stays the same while the rows are unchanged, so a repeated Save is answered once by the server.
  onSave: (rows: BoqItemInput[], key: string) => Promise<void>;
};

const blank: ItemForm = { serialNo: '', itemCode: '', description: '', unit: '', quantity: '', rate: '', supplyRate: '', installationRate: '', remarks: '', specification: '' };
const FILLED: Field[] = ['itemCode', 'description', 'specification', 'quantity', 'unit', 'rate', 'supplyRate', 'installationRate'];
const isBlank = (f: ItemForm) => FILLED.every((k) => !f[k].trim());
const newKey = () => `boq-rows-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const LABEL: Record<string, string> = { itemCode: 'Item code', description: 'Description', specification: 'Specification', quantity: 'Qty', unit: 'Unit', rate: 'SITC rate', supplyRate: 'Supply rate', installationRate: 'Installation rate', serialNo: 'S.No' };

// The first entry of a new BOQ: as many rows as the BOQ needs, typed one after another and saved together.
// (The tender BOQ's own editable table and the single-line form are separate and unchanged.)
export function BoqItemsEntry({ format, serialFor, onSave }: Props) {
  const split = format === 'supply_installation';
  const units = useUnits();
  const next = useRef(1);
  const key = useRef(newKey());
  const [rows, setRows] = useState<Row[]>([{ key: 0, form: blank, errors: {} }]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (fn: (all: Row[]) => Row[]) => { key.current = newKey(); setRows(fn); };
  const set = (rowKey: number, k: Field) => (v: string) => change((all) => all.map((r) => (r.key === rowKey ? { ...r, form: { ...r.form, [k]: v }, errors: { ...r.errors, [k]: undefined } } : r)));
  const addRow = () => change((all) => [...all, { key: next.current++, form: blank, errors: {} }]);
  // Enter moves cell to cell and row to row; past the last row it adds one, exactly as "+ Add Row" does.
  const nav = useEnterNav(addRow);
  const unitOptions = units.map((u) => ({ id: u.code, label: u.code, hint: u.name }));
  const remove = (rowKey: number) => change((all) => (all.length === 1 ? [{ key: next.current++, form: blank, errors: {} }] : all.filter((r) => r.key !== rowKey)));

  const num = (v: string) => parseNumber(v) ?? 0;
  const amounts = (f: ItemForm) => {
    const q = num(f.quantity);
    return split ? { supply: q * num(f.supplyRate), install: q * num(f.installationRate), total: q * (num(f.supplyRate) + num(f.installationRate)) } : { supply: 0, install: 0, total: q * num(f.rate) };
  };
  const sum = rows.reduce((s, r) => { const a = amounts(r.form); return { supply: s.supply + a.supply, install: s.install + a.install, total: s.total + a.total }; }, { supply: 0, install: 0, total: 0 });

  const save = async () => {
    if (busy) return;
    setProblem('');
    const filled = rows.filter((r) => !isBlank(r.form));
    if (!filled.length) { setProblem('Enter at least one item.'); return; }
    // Every row is checked before anything is sent; a half-filled row is an error, never dropped.
    const errorsOf = new Map<number, ItemErrors>();
    filled.forEach((r, n) => {
      const e = validateItemForm({ ...r.form, serialNo: serialFor(n) });
      if (r.form.unit.trim() && !findUnit(units, r.form.unit) && units.length) e.unit = 'Not in the unit list';
      for (const k of split ? (['supplyRate', 'installationRate'] as const) : (['rate'] as const)) if (!r.form[k].trim()) e[k] = 'Required';
      if (Object.keys(e).length) errorsOf.set(r.key, e);
    });
    if (errorsOf.size) { setRows((all) => all.map((r) => ({ ...r, errors: errorsOf.get(r.key) ?? {} }))); setProblem('Some rows have problems. Nothing was saved.'); return; }
    setBusy(true);
    try {
      await onSave(filled.map((r, n) => ({
        serialNo: serialFor(n), itemCode: r.form.itemCode.trim(), description: r.form.description.trim(), specification: r.form.specification.trim(),
        unit: findUnit(units, r.form.unit)?.code ?? r.form.unit.trim(), quantity: num(r.form.quantity),
        ...(split ? { supplyRate: num(r.form.supplyRate), installationRate: num(r.form.installationRate) } : { rate: num(r.form.rate) }),
      })), key.current);
    } catch (e) {
      if (e instanceof ApiError) {
        // The server names a row as items.<n>.<field>.
        const byRow = new Map<number, ItemErrors>();
        e.details.forEach((d) => { const m = /^items\.(\d+)\.(\w+)/.exec(d.field); const r = m && filled[Number(m[1])]; if (r && m) byRow.set(r.key, { ...byRow.get(r.key), [m[2]]: d.message }); });
        if (byRow.size) setRows((all) => all.map((r) => ({ ...r, errors: byRow.get(r.key) ?? {} })));
        setProblem(e.message);
      } else setProblem('Could not save the items');
    } finally { setBusy(false); }
  };

  const cols: { k: Field; width: number; num?: boolean }[] = [
    { k: 'itemCode', width: 100 }, { k: 'description', width: 260 }, { k: 'specification', width: 220 }, { k: 'quantity', width: 90, num: true }, { k: 'unit', width: 80 },
    ...(split ? [{ k: 'supplyRate' as const, width: 120, num: true }, { k: 'installationRate' as const, width: 130, num: true }] : [{ k: 'rate' as const, width: 120, num: true }]),
  ];
  const totals = split ? [['Supply amount', 125], ['Installation amount', 140], ['Grand total', 130]] as const : [['Total', 130]] as const;
  // The number a row has (or would get when filled): empty rows are not counted, they are never saved.
  const serialOf = (n: number) => serialFor(rows.slice(0, n).filter((x) => !isBlank(x.form)).length);

  return (
    <View style={styles.box} testID="boq-items-entry">
      <Text style={styles.title}>Add BOQ items</Text>
      <Text style={styles.muted}>Enter every item of this BOQ, one row each, then save them together. {split ? 'Supply + Installation: a supply rate and an installation rate per line.' : 'SITC: one rate per line.'}</Text>
      {problem ? <ErrorBanner message={problem} testID="bie-problem" /> : null}
      <ScrollView horizontal>
        <View style={styles.table}>
          <View style={[styles.tr, styles.head]}>
            <Text style={[styles.th, { width: 70 }]}>S.No</Text>
            {cols.map((c) => <Text key={c.k} style={[styles.th, { width: c.width }]}>{LABEL[c.k]}{c.k === 'itemCode' || c.k === 'specification' ? '' : ' *'}</Text>)}
            {totals.map(([t, w]) => <Text key={t} style={[styles.th, styles.right, { width: w }]}>{t}</Text>)}
            <Text style={[styles.th, { width: 90 }]} />
          </View>
          {rows.map((r, n) => {
            const a = amounts(r.form);
            return (
              <View key={r.key} style={styles.tr} testID={`bie-row-${n}`}>
                <Text style={[styles.td, { width: 70 }]} testID={`bie-serial-${n}`}>{serialOf(n)}</Text>
                {cols.map((c, ci) => (c.k === 'unit' ? (
                  // The company's unit list, opened by arriving in the cell; typing still works and is checked on save.
                  <CellPicker key={c.k} testID={`bie-${c.k}-${n}`} accessibilityLabel={`Row ${n + 1} ${LABEL[c.k]}`} value={r.form.unit} options={unitOptions} placeholder="Nos"
                    onPick={set(r.key, 'unit')} onText={set(r.key, 'unit')} onNext={() => { nav.move(n, ci); }} inputRef={nav.ref(n, ci)}
                    style={{ width: c.width }} inputStyle={[styles.input, styles.pick, { width: c.width }, r.errors.unit ? styles.inputError : null]} />
                ) : (
                  <TextInput key={c.k} {...nav.cell(n, ci)} testID={`bie-${c.k}-${n}`} accessibilityLabel={`Row ${n + 1} ${LABEL[c.k]}`} value={r.form[c.k]} onChangeText={set(r.key, c.k)} keyboardType={c.num ? 'decimal-pad' : 'default'}
                    style={[styles.input, { width: c.width }, c.num && styles.right, r.errors[c.k] ? styles.inputError : null]} />
                )))}
                {(split ? [a.supply, a.install, a.total] : [a.total]).map((v, i) => <Text key={totals[i][0]} style={[styles.td, styles.right, { width: totals[i][1] }]} testID={`bie-${split ? ['supply', 'install', 'total'][i] : 'total'}-${n}`}>{formatMoney(v)}</Text>)}
                <View style={{ width: 90 }}><Button title="Remove" variant="ghost" onPress={() => remove(r.key)} testID={`bie-remove-${n}`} /></View>
              </View>
            );
          })}
          <View style={[styles.tr, styles.head]}>
            <Text style={[styles.th, { width: 70 + cols.reduce((s, c) => s + c.width, 0) }]}>{rows.filter((r) => !isBlank(r.form)).length} item(s)</Text>
            {(split ? [sum.supply, sum.install, sum.total] : [sum.total]).map((v, i) => <Text key={totals[i][0]} style={[styles.th, styles.right, { width: totals[i][1] }]} testID={`bie-sum-${i}`}>{formatMoney(v)}</Text>)}
            <Text style={[styles.th, { width: 90 }]} />
          </View>
        </View>
      </ScrollView>
      {rows.flatMap((r, n) => Object.entries(r.errors).filter(([, m]) => m).map(([k, m]) => <Text key={`${r.key}-${k}`} style={styles.error} testID={`bie-error-${n}-${k}`}>Row {n + 1} · {LABEL[k] ?? k}: {m}</Text>))}
      <View style={styles.actions}>
        <Button title="+ Add Row" variant="outline" onPress={addRow} testID="bie-add-row" />
        <Button title="Save all items" onPress={save} loading={busy} disabled={busy} testID="bie-save" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, backgroundColor: '#F8FAFC' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface },
  tr: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { backgroundColor: colors.surfaceAlt },
  th: { fontSize: 13, fontWeight: '700', color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 8 },
  td: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 10, backgroundColor: colors.surfaceAlt },
  input: { fontSize: 14, color: colors.text, paddingHorizontal: spacing.sm, paddingVertical: 10, borderRightWidth: 1, borderRightColor: colors.border },
  pick: { minHeight: 0, borderWidth: 0, borderRightWidth: 1, borderRadius: 0, backgroundColor: 'transparent' },
  inputError: { backgroundColor: '#FEF2F2', borderColor: colors.danger, borderWidth: 1 },
  right: { textAlign: 'right' },
  error: { fontSize: 13, color: colors.danger },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
