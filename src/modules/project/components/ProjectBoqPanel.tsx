import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import { saveBlob } from '../../../shared/download';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, spacing } from '../../../shared/designSystem';
import { projectApi } from '../api/projectApi';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';
import { openPrint } from '../../invoice/invoiceApi';
import { BoqTable } from './BoqTable';
import { BOQ_WIDE_MIN, BoqGroupedTable } from './BoqGroupedTable';
import { BoqItemForm } from './BoqItemForm';
import { BoqColumnsSheet } from './BoqColumnsSheet';
import { DEFAULT_BOQ_COLUMNS, type BoqItem, type BoqItemInput, type BoqView, type BoqViewLine, type Project } from '../types';

const nextSerial = (items: BoqItem[]) => {
  const nums = items.map((i) => Number(i.serialNo)).filter((n) => Number.isInteger(n));
  return nums.length ? String(Math.max(...nums) + 1) : String(items.length + 1);
};

type Props = { project: Project; navigation: NativeStackNavigationProp<RootStackParamList>; onChanged: () => void };

// A project's BOQ with every BOQ action (approval, Excel / CSV / print, import, columns, add and edit items with
// their history); shown on the project page and on the BOQ page once a project is chosen.
export function ProjectBoqPanel({ project, navigation, onChanged }: Props) {
  const id = project.id;
  const { user } = useAuth();
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const editBoq = canEditBoq(user);
  const [items, setItems] = useState<BoqItem[]>([]);
  // 3B: the BOQ joined with execution / approved qty. Loaded on its own so the BOQ still shows if it fails.
  const [view, setView] = useState<BoqView | null>(null);
  const [viewError, setViewError] = useState('');
  const [editing, setEditing] = useState<BoqItem | 'new' | null>(null);
  // The row being edited in place on the wide sheet (see BoqInlineRow); other layouts keep the form above the table.
  const [inlineId, setInlineId] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [exporting, setExporting] = useState<'' | 'xlsx' | 'csv' | 'print'>('');
  // The client's sheet (Tendering | Variation | Execution) or the project's own column set.
  const [layout, setLayout] = useState<'grouped' | 'columns'>('grouped');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setViewError('');
    projectApi.boqView(id).then(setView).catch(() => {
      setView(null);
      setViewError('Execution and approved quantities could not be loaded.');
    });
    try {
      setItems(await projectApi.boq(id));
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not load the BOQ');
    }
  }, [id]);
  useEffect(() => { setEditing(null); setInlineId(null); setColumnsOpen(false); void load(); }, [load]);

  const afterChange = async () => {
    setEditing(null);
    setInlineId(null);
    await load();
    onChanged();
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
      onChanged();
    } catch (e) {
      setViewError(e instanceof ApiError ? e.message : 'Could not submit the BOQ');
    } finally {
      setSubmitting(false);
    }
  };
  const columns = view?.columns ?? project.boqColumns ?? DEFAULT_BOQ_COLUMNS;
  // Edit in place on the wide Tendering | Variation | Execution sheet for the usual (SITC) format; split-rate projects and
  // phones keep the form, which handles their extra fields.
  const inlineOn = editBoq && width >= BOQ_WIDE_MIN && format === 'sitc' && layout === 'grouped' && !!view && openBoq;
  const inline = {
    editingId: inlineId,
    onStart: (l: BoqViewLine) => setInlineId(l.id),
    onCancel: () => setInlineId(null),
    onSave: async (l: BoqViewLine, input: BoqItemInput) => {
      await projectApi.updateItem(id, l.id, input);
      await afterChange();
    },
    onDelete: async (l: BoqViewLine) => {
      await projectApi.deleteItem(id, l.id);
      await afterChange();
    },
  };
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
    <View style={styles.wrap} testID="project-boq-panel">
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
              onChanged();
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
            onDuplicate={editing === 'new' ? undefined : async () => { await projectApi.duplicateItem(id, editing.id); await afterChange(); }}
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
              ? <BoqGroupedTable lines={view.lines} summary={view.summary} onPressItem={editBoq && !inlineOn ? (i) => setEditing(i) : undefined} inline={inlineOn ? inline : undefined} />
              : <BoqTable columns={columns} lines={view?.lines ?? items} onPressItem={editBoq ? (i) => setEditing(i) : undefined} />}
          </>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  section: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
});
