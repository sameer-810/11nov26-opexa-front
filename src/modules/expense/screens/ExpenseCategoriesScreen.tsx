import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Two, useWide } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { useAction, useData } from '../../inventory/ui';
import { expenseApi, type ExpenseCategory } from '../expenseApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ExpenseCategories'>;
type Draft = Pick<ExpenseCategory, 'name' | 'receiptRequired' | 'tallyLedger' | 'isActive'> & { id?: string };
const blank: Draft = { name: '', receiptRequired: true, tallyLedger: '', isActive: true };
const yesNo = (yes: string, no: string) => [{ value: 'yes', label: yes }, { value: 'no', label: no }];
const On = ({ c }: { c: ExpenseCategory }) => <StatusChip label={c.isActive ? 'In Use' : 'Off'} tone={c.isActive ? 'success' : 'neutral'} />;

// Types of expense: is a bill photo needed, its name in Tally, in use or off. A type is never deleted.
export function ExpenseCategoriesScreen({ navigation }: Props) {
  const phone = !useWide(600);
  const { data, error, reload } = useData(useCallback(() => expenseApi.categories(true), []));
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [draft, setDraft] = useState<Draft | null>(null);
  const back = () => navigation.navigate('MyExpenses');
  const open = (d: Draft) => { setProblem(''); setDraft(d); };
  const save = async () => {
    if (!draft) return;
    if (draft.name.trim().length < 2) return setProblem('Write the name');
    const { id, name, receiptRequired, tallyLedger, isActive } = draft;
    if (await run('save', () => (id ? expenseApi.updateCategory(id, { receiptRequired, tallyLedger: tallyLedger.trim(), isActive }) : expenseApi.addCategory({ name: name.trim(), receiptRequired, tallyLedger: tallyLedger.trim() || undefined })))) setDraft(null);
  };
  if (error) return <AppScreen title="Expense Types" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  const change = (c: ExpenseCategory) => <Button title="Change" variant="outline" onPress={() => open(c)} testID={`cat-open-${c.name}`} />;
  const cols: Column<ExpenseCategory>[] = [
    { key: 'name', label: 'Type', width: 220, render: (c) => <Two title={c.name} />, sort: (c) => c.name },
    { key: 'bill', label: 'Bill Photo', width: 150, render: (c) => (c.receiptRequired ? 'Needed' : 'Not needed') },
    { key: 'tally', label: 'Name In Tally', width: 220, render: (c) => c.tallyLedger || 'Same' },
    { key: 'on', label: 'Status', width: 120, render: (c) => <On c={c} /> },
    { key: 'act', label: '', width: 120, render: change },
  ];
  const add = <Button title="Add Type" icon="plus" onPress={() => open(blank)} testID="cat-add" style={phone ? { flex: 1 } : undefined} />;
  return (
    <AppScreen title="Expense Types" onBack={back} right={phone ? undefined : add} footer={phone ? add : undefined} testID="expense-categories-screen">
      {data ? <DataTable columns={cols} rows={data} keyOf={(c) => c.id} testID="cat-table" rowTestID={(c) => `cat-${c.name}`} empty="Expense types will show here. Press Add Type to make one."
        phoneRow={(c) => ({ title: c.name, sub: `Bill photo ${c.receiptRequired ? 'needed' : 'not needed'}${c.isActive ? '' : ', off'}`, right: change(c) })} /> : <ActivityIndicator />}
      {draft ? (
        <Dialog title={draft.id ? draft.name : 'Add Type'} help="Every expense gets one of these types." onClose={() => setDraft(null)} testID="cat-dialog"
          footer={<><Button title="Close" variant="outline" onPress={() => setDraft(null)} /><Button title="Save" onPress={() => void save()} loading={busy === 'save'} testID="cat-save" /></>}>
          <FormGrid columns={1}>
            {draft.id ? null : <TextField label="Name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={80} testID="cat-name" />}
            <TextField label="Name in Tally" value={draft.tallyLedger} onChangeText={(tallyLedger) => setDraft({ ...draft, tallyLedger })} maxLength={120} testID="cat-ledger" />
            <ChoiceChips label="Bill photo" value={draft.receiptRequired ? 'yes' : 'no'} onChange={(v) => setDraft({ ...draft, receiptRequired: v === 'yes' })} options={yesNo('Needed', 'Not Needed')} testID="cat-receipt" />
            {draft.id ? <ChoiceChips label="Status" value={draft.isActive ? 'yes' : 'no'} onChange={(v) => setDraft({ ...draft, isActive: v === 'yes' })} options={yesNo('In Use', 'Off')} testID="cat-active" /> : null}
          </FormGrid>
          {problem ? <ErrorBanner message={problem} testID="cat-problem" /> : null}
        </Dialog>
      ) : null}
    </AppScreen>
  );
}
