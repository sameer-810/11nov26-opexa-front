import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDateTime } from '../../../shared/format';
import { CreateNew } from '../../project/components/CreateNew';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { breakpoints, colors, spacing } from '../../../shared/designSystem';
import { statusSentence } from '../simple/RequestStatus';
import { requisitionApi } from '../api/requisitionApi';
import { REQ_STATUS_LABEL, type Requisition } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Requisitions'>;

const tone = (r: Requisition) => (r.status === 'open' ? 'info' : r.status === 'pending_approval' ? 'warning' : r.status === 'cancelled' || r.status === 'draft' ? 'neutral' : 'danger');
const overLines = (r: Requisition) => (
  <View>{r.lines.filter((l) => l.overBy > 0).map((l) => <Text key={l.id} style={styles.overLine}>S.No {l.serialNo} {l.description}: +{l.overBy} {l.unit}. {l.overrideReason}</Text>)}</View>
);
const COLS: Column<Requisition>[] = [
  { key: 'number', label: 'Request no.', width: 110, render: (r) => r.number, sort: (r) => r.number, search: (r) => r.number },
  { key: 'date', label: 'Date', width: 150, render: (r) => formatDateTime(r.createdAt), sort: (r) => r.createdAt },
  { key: 'project', label: 'Project', width: 200, render: (r) => `${r.projectCode} · ${r.projectName}`, sort: (r) => r.projectCode, search: (r) => `${r.projectCode} ${r.projectName}` },
  { key: 'by', label: 'Requested by', width: 140, render: (r) => r.raisedBy.name, sort: (r) => r.raisedBy.name, search: (r) => r.raisedBy.name },
  { key: 'items', label: 'Items', width: 70, align: 'right', render: (r) => String(r.lines.length), sort: (r) => r.lines.length },
  { key: 'flags', label: 'Flags', width: 170, render: (r) => <View style={styles.chips}>{r.parentId ? <StatusChip label="Additional" tone="info" /> : null}{r.overBoq ? <StatusChip label="Over BOQ" tone="danger" /> : null}</View> },
  { key: 'status', label: 'Status', width: 150, render: (r) => <StatusChip label={REQ_STATUS_LABEL[r.status] ?? r.status} tone={tone(r)} />, sort: (r) => r.status },
  // What happens next, in words: the same sentence the request's own page shows.
  { key: 'next', label: 'What happens next', width: 300, render: (r) => statusSentence(r).text, csv: (r) => statusSentence(r).text },
  { key: 'over', label: 'Over BOQ lines', width: 320, render: (r) => (r.overBoq ? overLines(r) : '') },
];

export function RequisitionsScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId;
  const overBoq = route.params?.overBoq === 'true' || (route.params?.overBoq as unknown) === true;
  const { user } = useAuth();
  const [rows, setRows] = useState<Requisition[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  // A phone gets the guided steps; a wider screen the full form. Both send the same request.
  const form = useWindowDimensions().width < breakpoints.tablet ? 'RequestMaterials' : 'NewRequisition';

  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await requisitionApi.list({ projectId, overBoq }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load requests');
    }
  }, [projectId, overBoq]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const title = overBoq ? 'Over BOQ (PO amendment needed)' : 'Material Requests';
  const subtitle = overBoq
    ? 'Requests that went beyond the client work order. Get the PO amended before billing.'
    : projectId && rows?.[0]
      ? `${rows[0].projectCode} · ${rows[0].projectName}`
      : projectId
        ? 'This project'
        : 'All projects you can see';

  return (
    <AppScreen
      title={title}
      subtitle={subtitle}
      onBack={() => (projectId ? navigation.navigate('ProjectDetail', { id: projectId }) : navigation.navigate('Dashboard'))}
      right={
        projectId && can(user, PERMS.REQUISITION_CREATE) ? (
          <Button title="Create Material Request" onPress={() => navigation.navigate(form, { projectId })} testID="new-requisition" />
        ) : can(user, PERMS.REQUISITION_CREATE) ? (
          <CreateNew title="Create Material Request" testID="create-mr" onGo={({ project }) => navigation.navigate(form, { projectId: project.id })} />
        ) : null
      }
      testID="requisitions-screen"
    >
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {!rows && !error ? <ActivityIndicator /> : null}
      {rows && rows.length === 0 ? <EmptyState title={overBoq ? 'Nothing over the BOQ' : 'No material requests yet'} body={overBoq || !can(user, PERMS.REQUISITION_CREATE) ? undefined : 'Create a Material Request to ask for material for the site.'} /> : null}
      {rows?.length ? <DataTable exportName="Material requests" columns={COLS} rows={rows} keyOf={(r) => r.id} testID="reqs" serial search={q} rowTestID={(r) => `req-${r.number}`} onRowPress={(r) => navigation.navigate('RequisitionDetail', { id: r.id })}
        cardExtra={overBoq ? overLines : undefined}
        toolbar={<TextField label="Search" value={q} onChangeText={setQ} placeholder="MR number, project, raised by" testID="reqs-search" />} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: spacing.sm },
  overLine: { fontSize: 13, color: colors.danger },
});
