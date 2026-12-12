import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canEditBoq, canSeeCosting, PERMS } from '../../../shared/permissions';
import { formatMoney } from '../../../shared/format';
import { saveBlob } from '../../../shared/download';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';
import { openPrint } from '../../invoice/invoiceApi';
import { BoqTable } from '../components/BoqTable';
import { BoqGroupedTable } from '../components/BoqGroupedTable';
import { BoqItemForm } from '../components/BoqItemForm';
import { BoqColumnsSheet } from '../components/BoqColumnsSheet';
import { ProjectSitesPanel } from '../components/ProjectSitesPanel';
import { ProjectQuickLinks } from '../components/ProjectQuickLinks';
import { FinanceSummary } from '../components/FinanceSummary';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ProjectCostingTab } from '../../costing/ProjectCostingTab';
import { BOQ_FORMAT_LABEL, DEFAULT_BOQ_COLUMNS, STATUS_LABEL, type BoqItem, type BoqView, type Project } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectDetail'>;

const nextSerial = (items: BoqItem[]) => {
  const nums = items.map((i) => Number(i.serialNo)).filter((n) => Number.isInteger(n));
  return nums.length ? String(Math.max(...nums) + 1) : String(items.length + 1);
};

export function ProjectDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [tab, setTab] = useState(route.params.tab === 'costing' ? 'costing' : 'overview');
  useEffect(() => { if (route.params.tab) setTab(route.params.tab); }, [route.params.tab]);
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const editBoq = canEditBoq(user);
  const [project, setProject] = useState<Project | null>(null);
  const [items, setItems] = useState<BoqItem[]>([]);
  // 3B: the BOQ joined with execution / approved qty. Loaded on its own so the BOQ still shows if it fails.
  const [view, setView] = useState<BoqView | null>(null);
  const [viewError, setViewError] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<BoqItem | 'new' | null>(null);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [exporting, setExporting] = useState<'' | 'xlsx' | 'csv' | 'print'>('');
  // The client's sheet (Tendering | Variation | Execution) or the project's own column set.
  const [layout, setLayout] = useState<'grouped' | 'columns'>('grouped');
  const [submitting, setSubmitting] = useState(false);
  const [siteCount, setSiteCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError('');
    setViewError('');
    projectApi.sites(id).then((list) => setSiteCount(list.length)).catch(() => setSiteCount(null));
    projectApi.boqView(id).then(setView).catch(() => {
      setView(null);
      setViewError('Execution and approved quantities could not be loaded.');
    });
    try {
      const [p, boq] = await Promise.all([projectApi.get(id), projectApi.boq(id)]);
      setProject(p);
      setItems(boq);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the project');
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const back = () => navigation.navigate('Projects');
  if (error) return <AppScreen title="Project" onBack={back}><ErrorState message={error} onRetry={load} /></AppScreen>;
  if (!project) return <AppScreen title="Project" onBack={back}><ActivityIndicator /></AppScreen>;

  const afterChange = async () => {
    setEditing(null);
    await load();
  };
  const format = project.boqFormat ?? 'sitc';
  // Workflow Phase B: the PM submits the BOQ for MD approval (the MD's own submission locks it at once).
  const boqStatus = view?.boqStatus ?? (project.boqLocked ? 'approved' : 'draft');
  const openBoq = boqStatus === 'draft' && !project.boqLocked;
  const isMd = user?.role === 'owner';
  const submitBoq = async () => {
    setViewError('');
    setSubmitting(true);
    try {
      await projectFinanceApi.lock(id);
      await load();
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not submit the BOQ');
    } finally {
      setSubmitting(false);
    }
  };
  const columns = view?.columns ?? project.boqColumns ?? DEFAULT_BOQ_COLUMNS;
  const exportBoq = async (kind: 'xlsx' | 'csv') => {
    setViewError('');
    setExporting(kind);
    try {
      if (!saveBlob(await projectApi.exportBoq(id, kind), `${project.code}-boq.${kind}`)) setViewError('Export the BOQ from the web app on a computer.');
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Export failed');
    } finally {
      setExporting('');
    }
  };
  const printBoq = async () => {
    setViewError('');
    setExporting('print');
    try {
      await openPrint((await projectApi.boqPrintLink(id)).url);
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not open the BOQ print');
    } finally {
      setExporting('');
    }
  };

  return (
    <AppScreen
      title={project.name}
      subtitle={`${project.code} · ${project.clientName}`}
      onBack={back}
      crumbs={[{ label: 'Projects', onPress: back }, { label: project.name }]}
      right={
        <View style={styles.row}>
          <StatusChip label={STATUS_LABEL[project.status]} tone={project.status === 'active' ? 'success' : 'warning'} />
          {manage ? <Button title="Edit" variant="outline" onPress={() => navigation.navigate('EditProject', { id })} testID="edit-project" /> : null}
        </View>
      }
      testID="project-detail-screen"
    >
      {canSeeCosting(user) ? <ChoiceChips label="Project" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview & BOQ' }, { value: 'costing', label: 'Project Costing' }]} testID="project-tab" /> : null}
      {tab === 'costing' && canSeeCosting(user) ? <ProjectCostingTab projectId={id} onOpenStatement={() => navigation.navigate('ProjectCostLedger', { id })} /> : (<>
      <View style={styles.facts}>
        <Fact label="Site" value={project.siteAddress || '—'} />
        <Fact label="Client PO" value={project.clientPoNumber || '—'} />
        <Fact label="Site location" value={project.location ? `${project.location.lat.toFixed(5)}, ${project.location.lng.toFixed(5)} (${project.geofenceRadiusM} m)` : 'Not set'} testID="fact-location" />
        <Fact label="Project manager" value={project.projectManager?.name ?? 'Not set'} testID="fact-pm" />
        <Fact label="Sites" value={siteCount == null ? '—' : `${siteCount} site${siteCount === 1 ? '' : 's'} · open`} onPress={() => navigation.navigate('ProjectSites', { id })} testID="fact-sites" />
        <Fact label="Team" value={`${project.memberIds.length} member${project.memberIds.length === 1 ? '' : 's'}`} />
        <Fact label="Schedule" value={project.milestones?.total ? `${project.milestones.progressPct}% (${project.milestones.done} of ${project.milestones.total} milestones)${project.milestones.delayed ? `, ${project.milestones.delayed} delayed` : ''}` : 'No milestones'} testID="fact-schedule" />
        {project.boqValue !== undefined ? <Fact label="BOQ value" value={formatMoney(project.boqValue)} testID="fact-boq-value" /> : null}
        <Fact label="BOQ format" value={`${BOQ_FORMAT_LABEL[format]}${project.boqLocked ? ' · locked' : ''}`} testID="fact-boq-format" />
        {format === 'supply_installation' && project.boqSupplyValue !== undefined ? (
          <Fact label="Supply / Installation" value={`${formatMoney(project.boqSupplyValue ?? 0)} / ${formatMoney(project.boqInstallationValue ?? 0)}`} testID="fact-boq-split" />
        ) : null}
      </View>
      <ProjectSitesPanel projectId={id} canCreate={manage && project.status !== 'closed'} onCreate={() => navigation.navigate('ProjectSites', { id })} onOpen={(siteId) => navigation.navigate('SiteDetail', { projectId: id, siteId })} />
      <FinanceSummary navigation={navigation} user={user} projectId={id} />
      <ProjectQuickLinks navigation={navigation} user={user} projectId={id} canRequest={can(user, PERMS.REQUISITION_CREATE) && project.status !== 'closed' && items.length > 0} />

      <View style={styles.sectionHead}>
        <View style={styles.row}>
          <Text style={styles.section} testID="project-boq-section">Work order (BOQ)</Text>
          <StatusChip label={{ draft: 'Draft', submitted: 'Awaiting MD approval', approved: 'Approved by MD' }[boqStatus]} tone={{ draft: 'neutral', submitted: 'warning', approved: 'success' }[boqStatus] as 'neutral' | 'warning' | 'success'} testID="boq-status" />
        </View>
        <View style={styles.row}>
          {manage && openBoq && items.length ? <Button title={isMd ? 'Approve & lock BOQ' : 'Submit BOQ for MD approval'} variant="outline" onPress={submitBoq} loading={submitting} testID="boq-submit" /> : null}
          {items.length ? <Button title="Export to Excel" variant="ghost" onPress={() => exportBoq('xlsx')} loading={exporting === 'xlsx'} testID="export-boq" /> : null}
          {items.length ? <Button title="Export CSV" variant="ghost" onPress={() => exportBoq('csv')} loading={exporting === 'csv'} testID="export-boq-csv" /> : null}
          {items.length ? <Button title="Print / PDF" variant="ghost" onPress={printBoq} loading={exporting === 'print'} testID="print-boq" /> : null}
          {editBoq && items.length && boqStatus !== 'submitted' ? <Button title="Update from CSV" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, format, mode: 'upsert' })} testID="update-boq-csv" /> : null}
          {manage && layout === 'columns' ? <Button title="Columns" variant="outline" onPress={() => setColumnsOpen(true)} testID="boq-columns" /> : null}
          {editBoq && openBoq ? <Button title="Import from Excel" variant="outline" onPress={() => navigation.navigate('BoqImport', { id, format })} testID="import-boq" /> : null}
          {editBoq && openBoq ? <Button title="Add item" onPress={() => setEditing('new')} testID="add-boq-item" /> : null}
        </View>
      </View>
      {viewError ? <ErrorBanner message={viewError} testID="boq-view-error" /> : null}
      {columnsOpen ? (
        <BoqColumnsSheet
          columns={columns}
          onCancel={() => setColumnsOpen(false)}
          onSave={async (cols) => {
            const saved = await projectApi.saveColumns(id, cols);
            setView((v) => (v ? { ...v, columns: saved } : v));
            setProject((p) => (p ? { ...p, boqColumns: saved } : p));
            setColumnsOpen(false);
          }}
        />
      ) : null}

      {editing ? (
        <BoqItemForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? undefined : editing}
          format={format}
          suggestedSerial={nextSerial(items)}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await projectApi.addItem(id, input);
            else await projectApi.updateItem(id, editing.id, input);
            await afterChange();
          }}
          onDelete={editing === 'new' ? undefined : async () => {
            await projectApi.deleteItem(id, editing.id);
            await afterChange();
          }}
        />
      ) : null}

      {items.length === 0 ? (
        <EmptyState title="No BOQ items yet" body={editBoq ? 'Import the client work order from Excel, or add items one by one.' : 'The office has not loaded the work order yet.'} />
      ) : (
        <>
          <View style={styles.row}>
            {view ? <Button title="Tendering | Variation | Execution" variant={layout === 'grouped' ? 'primary' : 'ghost'} onPress={() => setLayout('grouped')} testID="boq-layout-grouped" /> : null}
            <Button title="Custom columns" variant={layout === 'columns' || !view ? 'primary' : 'ghost'} onPress={() => setLayout('columns')} testID="boq-layout-columns" />
            {editBoq ? <Text style={styles.muted}>Tap a row to edit it.</Text> : null}
          </View>
          {view && layout === 'grouped'
            ? <BoqGroupedTable lines={view.lines} summary={view.summary} onPressItem={editBoq ? (i) => setEditing(i) : undefined} />
            : <BoqTable columns={columns} lines={view?.lines ?? items} onPressItem={editBoq ? (i) => setEditing(i) : undefined} />}
        </>
      )}
      </>)}
    </AppScreen>
  );
}

function Fact({ label, value, testID, onPress }: { label: string; value: string; testID?: string; onPress?: () => void }) {
  const body = (
    <>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, onPress && { color: colors.primary }]} testID={testID}>{value}</Text>
    </>
  );
  return onPress ? <Pressable style={styles.fact} onPress={onPress} accessibilityRole="link">{body}</Pressable> : <View style={styles.fact}>{body}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  fact: { flexGrow: 1, flexBasis: 180, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  factLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  factValue: { fontSize: 15, color: colors.text, fontWeight: '600' },
  self: { alignSelf: 'flex-start' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  section: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
