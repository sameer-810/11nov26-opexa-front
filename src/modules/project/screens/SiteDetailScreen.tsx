import { useCallback, useRef } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Platform, View, type ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Lines, Panel, Split, type Fact } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { useData } from '../../inventory/ui';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { Requisition } from '../../requisition/types';
import { projectApi } from '../api/projectApi';
import { SitePanel } from '../components/SitePanel';
import { SiteWorkflow } from '../components/SiteWorkflow';
import { SiteStockPanel } from '../components/SiteStockPanel';

type Props = NativeStackScreenProps<RootStackParamList, 'SiteDetail'>;
const REQUEST: Record<Requisition['status'], [label: string, tone: 'neutral' | 'success' | 'danger' | 'warning']> = {
  draft: ['Not Sent', 'neutral'], pending_approval: ['Waiting', 'warning'], open: ['Approved', 'success'], rejected: ['Rejected', 'danger'], sent_back: ['Sent Back', 'warning'], cancelled: ['Cancelled', 'neutral'],
};

// The project's site (one project = one site): where it is, its engineer, the steps of the work, its BOQ items, store
// and material requests.
export function SiteDetailScreen({ navigation, route }: Props) {
  const { projectId } = route.params;
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const fetcher = useCallback(async () => {
    const [project, engineer, boq, usage, requests, workflow] = await Promise.all([
      projectApi.get(projectId), projectApi.engineer(projectId), projectApi.boqView(projectId),
      projectApi.boqUsage(projectId), requisitionApi.list({ projectId }).catch(() => []), projectApi.workflow(projectId),
    ]);
    return { project, engineer, boq, usage: new Map(usage.map((u) => [u.workOrderItemId, u])), requests, workflow };
  }, [projectId]);
  const { data, error, reload } = useData(fetcher);
  // "Choose Engineer" in the steps scrolls down to the engineer panel on this page.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const teamY = useRef(0);
  const teamRef = useRef<ComponentRef<typeof View>>(null);
  const toTeam = () => {
    // On the web the page itself scrolls: bring the heading into view; on phones scroll the screen's list.
    const el = teamRef.current as unknown as { scrollIntoView?: (o: { behavior: string; block: string }) => void } | null;
    if (Platform.OS === 'web' && el?.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else scrollRef.current?.scrollTo({ y: teamY.current, animated: true });
  };
  const back = () => navigation.navigate('ProjectWorkspace', { id: projectId });
  if (error) return <AppScreen title="Site" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Site" onBack={back}><ActivityIndicator /></AppScreen>;
  const { project, engineer, boq, usage, requests, workflow } = data;
  const areas = (project.workAreas ?? []).filter((a) => a.isActive).map((a) => a.name);
  const openRequests = requests.filter((r) => r.status === 'pending_approval' || r.status === 'open').length;
  const facts: Fact[] = [
    { label: 'Address', value: project.siteAddress || 'Not set' },
    { label: 'Place On Map', value: project.location ? 'Set' : 'Not set', sub: project.location ? `${project.location.lat.toFixed(5)}, ${project.location.lng.toFixed(5)}` : undefined },
    { label: 'Attendance', value: project.geofenceRadiusM ? `Within ${project.geofenceRadiusM} m of the site` : 'Same as the company' },
    { label: 'Floors Or Areas', value: areas.length ? areas.join(', ') : 'Not set', testID: 'site-fact-areas' },
    { label: 'Site Engineer', value: engineer.engineer?.name ?? 'Not chosen', testID: 'site-fact-engineer' },
    { label: 'Open Material Requests', value: String(openRequests), testID: 'site-fact-requests' },
  ];
  const lines = boq.lines.map((l) => ({ ...l, used: usage.get(l.id) }));
  type Line = (typeof lines)[number];
  const n = (v: number | undefined) => formatNumber(v ?? 0);
  const columns: Column<Line>[] = [
    { key: 'no', label: 'No.', width: 60, render: (l) => l.serialNo },
    { key: 'description', label: 'Item', width: 330, render: (l) => l.description },
    { key: 'qty', label: 'BOQ Quantity', width: 130, align: 'right', render: (l) => `${n(l.quantity)} ${l.unit}` },
    { key: 'requested', label: 'Asked', width: 90, align: 'right', render: (l) => n(l.used?.requested) },
    { key: 'received', label: 'Received', width: 100, align: 'right', render: (l) => n(l.used?.received) },
    { key: 'installed', label: 'Fixed', width: 90, align: 'right', render: (l) => n(l.used?.installed) },
  ];

  return (
    <AppScreen title="Site" onBack={back} scrollRef={scrollRef} testID="site-detail-screen">
      <Split
        main={(
          <>
            <Panel title="About The Site" right={project.status === 'closed' ? <StatusChip label="Closed" tone="neutral" /> : undefined}><Lines items={facts} /></Panel>
            <SiteWorkflow workflow={workflow} navigation={navigation} user={user} onAssignEngineer={toTeam} />
          </>
        )}
        side={(
          <>
            <View ref={teamRef} onLayout={(e) => { teamY.current = e.nativeEvent.layout.y; }} testID="site-team-section">
              <SitePanel projectId={projectId} manage={manage} closed={project.status === 'closed'} onChanged={() => void reload()} />
            </View>
            <Panel title="Material Requests" note={requests.length ? undefined : 'No material requests yet.'}
              right={can(user, PERMS.REQUISITION_CREATE) ? <Button title="Ask" icon="plus" variant="outline" onPress={() => navigation.navigate('NewRequisition', { projectId })} testID="site-new-request" /> : undefined}>
              <Lines items={requests.map((r) => ({
                label: r.number, sub: `${r.raisedBy.name}, ${formatDate(r.createdAt)}, ${r.lines.length} ${r.lines.length === 1 ? 'item' : 'items'}`, onPress: () => navigation.navigate('RequisitionDetail', { id: r.id }), testID: `site-request-${r.number}`,
                value: <StatusChip label={REQUEST[r.status][0]} tone={REQUEST[r.status][1]} />,
              }))} />
            </Panel>
          </>
        )}
      />
      <Panel title="BOQ Items At Site" note={lines.length ? undefined : 'No BOQ items yet.'} flush={lines.length > 0} testID="site-boq">
        {lines.length ? (
          <DataTable columns={columns} rows={lines} keyOf={(l) => l.id} testID="site-boq-table" rowTestID={(l) => `site-boq-${l.serialNo}`} compactBelow={600}
            phoneRow={(l) => ({ title: `${l.serialNo}. ${l.description}`, sub: `Asked ${n(l.used?.requested)}, received ${n(l.used?.received)}, fixed ${n(l.used?.installed)}`, right: `${n(l.quantity)} ${l.unit}` })} />
        ) : null}
      </Panel>
      <SiteStockPanel projectId={projectId} />
    </AppScreen>
  );
}
