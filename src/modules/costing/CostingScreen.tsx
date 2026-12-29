import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { ApiError } from '../../shared/api/apiClient';
import { brandName } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { SelectField } from '../../shared/ui/SelectField';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Bar, SearchBox, Two, useWide } from '../../shared/ui/page';
import { colors } from '../../shared/designSystem';
import { costingApi, type Cost, short } from './costingApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Costing'>;
const left = (r: Cost) => <Text style={[styles.b, styles.right, r.marginOnBilled < 0 && styles.bad]}>{r.marginOnBilled > 0 ? '+' : ''}{short(r.marginOnBilled)}</Text>;
const money = (key: 'contractValue' | 'billed' | 'materialCost' | 'labourCost' | 'totalCost', label: string): Column<Cost> => ({ key, label, width: 100, align: 'right', render: (r) => short(r[key]), csv: (r) => r[key], sort: (r) => r[key] });

// Every project with what it billed and what it cost. One row opens the cost of that project.
export function CostingScreen({ navigation }: Props) {
  const phone = !useWide(700);
  const [rows, setRows] = useState<Cost[] | null>(null);
  const [q, setQ] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await costingApi.summary());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));
  const open = (r: Cost) => navigation.navigate('ProjectCost', { id: r.project.id });
  const add = <Button title="Add Cost" variant="outline" onPress={() => setAsking(true)} disabled={!rows} style={phone ? styles.grow : undefined} testID="create-cost" />;

  return (
    <AppScreen title="Project Cost" onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : add} footer={phone ? add : undefined} testID="costing-screen">
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {(rows?.length ?? 0) > 8 ? <Bar><SearchBox label="Search A Project" value={q} onChange={setQ} testID="costing-search" /></Bar> : null}
      {rows ? (
        <DataTable rows={rows} keyOf={(r) => r.project.id} testID="costing" rowTestID={(r) => `cost-row-${r.project.code}`} onRowPress={open} search={q} exportName="Project Cost" empty="The cost of each project will appear here once a project is added."
          columns={[
            { key: 'name', label: 'Project', width: 190, render: (r) => <Two title={brandName(r.project.name)} sub={r.lossItems ? `${r.lossItems} item${r.lossItems === 1 ? '' : 's'} bought above the BOQ rate` : undefined} />, csv: (r) => brandName(r.project.name), sort: (r) => r.project.name, search: (r) => `${r.project.name} ${r.project.clientName}` },
            money('contractValue', 'Order Value'), money('billed', 'Billed'), money('materialCost', 'Material'), money('labourCost', 'Own Team'), money('totalCost', 'Spent'),
            { key: 'left', label: 'Billed Minus Spent', width: 145, align: 'right', render: left, csv: (r) => r.marginOnBilled, sort: (r) => r.marginOnBilled },
            { key: 'act', label: '', width: 95, align: 'right', noExport: true, render: (r) => <Button title="Open" variant="outline" onPress={() => open(r)} /> },
          ]}
          phoneRow={(r) => ({ title: brandName(r.project.name), sub: `${short(r.billed)} billed, ${short(r.totalCost)} spent`, right: left(r) })} />
      ) : null}
      <Text style={styles.muted}>Billed is before GST. The cost of the own team is worked out from attendance and pay rates.</Text>
      {asking ? (
        <Dialog title="Add Cost" help="Choose the project the cost is for." onClose={() => setAsking(false)} footer={<Button title="Cancel" variant="outline" onPress={() => setAsking(false)} />}>
          <SelectField label="Project" value="" startOpen onChange={(id) => { setAsking(false); navigation.navigate('ProjectCost', { id }); }} options={(rows ?? []).filter((r) => r.project.status !== 'closed').map((r) => ({ value: r.project.id, label: brandName(r.project.name) }))} testID="create-cost-project" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  b: { fontSize: 15.5, fontWeight: '600', color: colors.text },
  grow: { flex: 1 },
  right: { textAlign: 'right' },
  bad: { color: colors.danger },
  muted: { fontSize: 14, color: colors.textMuted },
});
