import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import type { User } from '../../auth/types';
import { colors, palette, radius } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Panel } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import type { SiteWorkflow as Workflow, WorkflowStep, WorkflowStepKey } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Action = { id: string; title: string; go: () => void; show: boolean };
type Props = { workflow: Workflow; navigation: Nav; user: User | null; onAssignEngineer: () => void };

const MARK: Record<WorkflowStep['status'], string> = { done: 'Done', active: 'Now', todo: 'Not Started', none: 'Not Needed' };
const LABEL: Record<WorkflowStepKey, string> = {
  site: 'Project Made', boq: 'BOQ Added', boqApproval: 'BOQ Approved', engineer: 'Site Engineer', request: 'Material Asked', approval: 'Requests Approved', procure: 'Material Ordered', receive: 'Material Received',
  issue: 'Sent From Main Store', execution: 'Work At Site', billing: 'Measurement And Bills', closure: 'Handover And Closing',
};
const BOQ_APPROVAL: Record<WorkflowStep['status'], string> = { done: 'BOQ is approved and locked', active: 'Waiting for approval', todo: 'Send the BOQ for approval', none: '' };
// The server writes "2 lots · 3 items"; the pages of the app use commas.
const summaryOf = (s: WorkflowStep, owner: boolean) => (s.key === 'boqApproval' ? (owner && s.status === 'todo' ? 'Approve the BOQ' : BOQ_APPROVAL[s.status]) : s.key === 'site' ? s.summary.replace(/^\S+ · /, '') : s.summary.replace(/ · /g, ', '));

// The 12 steps of the project: what is done, what is going on, and the next actions this person
// may take (only actions relevant to the step's status and the person's permissions; the server checks them again).
export function SiteWorkflow({ workflow: wf, navigation, user, onAssignEngineer }: Props) {
  const { projectId: id } = wf;
  const open = wf.projectStatus !== 'closed';
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const actions = (s: WorkflowStep): Action[] => {
    const todo = s.status !== 'done';
    const byStep: Record<WorkflowStepKey, Action[]> = {
      site: [{ id: 'edit-project', title: 'Edit Project', go: () => navigation.navigate('EditProject', { id }), show: manage && open }],
      boq: [
        { id: 'add-boq-items', title: 'Add BOQ Items', go: () => navigation.navigate('ProjectDetail', { id }), show: todo && canEditBoq(user) && open },
        { id: 'view-boq', title: 'See BOQ', go: () => navigation.navigate('ProjectDetail', { id }), show: !todo },
      ],
      boqApproval: [
        { id: 'submit-boq-for-approval', title: user?.role === 'owner' ? 'Approve BOQ' : 'Send BOQ For Approval', go: () => navigation.navigate('ProjectDetail', { id }), show: s.status === 'todo' && manage },
        { id: 'open-approvals', title: 'Open Approvals', go: () => navigation.navigate('Approvals'), show: s.status === 'active' && can(user, PERMS.APPROVAL_ACT) },
      ],
      engineer: [{ id: s.status === 'done' ? 'change-engineer' : 'assign-engineer', title: s.status === 'done' ? 'Change Engineer' : 'Choose Engineer', go: onAssignEngineer, show: manage && open }],
      request: [
        { id: 'new-material-request', title: 'Ask For Material', go: () => navigation.navigate('NewRequisition', { projectId: id }), show: can(user, PERMS.REQUISITION_CREATE) && open },
        { id: 'view-requests', title: 'See Requests', go: () => navigation.navigate('Requisitions', { projectId: id }), show: s.status === 'done' },
      ],
      approval: [{ id: 'open-approvals', title: 'Open Approvals', go: () => navigation.navigate('Approvals'), show: s.status === 'active' && can(user, PERMS.APPROVAL_ACT) }],
      procure: [
        { id: 'items-to-order', title: 'Items To Order', go: () => navigation.navigate('PendingQuantities'), show: s.status === 'active' && can(user, PERMS.PURCHASE_MANAGE) },
        { id: 'local-purchase', title: 'Buy Nearby', go: () => navigation.navigate('LocalPurchases', { id }), show: s.status === 'active' && (can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.PURCHASE_MANAGE)) },
        { id: 'issue-from-store', title: 'Send From Store', go: () => navigation.navigate('Store'), show: s.status === 'active' && can(user, PERMS.STORE_MANAGE) },
      ],
      receive: [
        { id: 'check-in-deliveries', title: 'Receive Material', go: () => navigation.navigate('ProjectLots', { id }), show: s.status === 'active' && can(user, PERMS.RECEIVING_RECORD) },
        { id: 'delivery-challans', title: 'Challans', go: () => navigation.navigate('Challans', { projectId: id }), show: s.status !== 'todo' && (can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.STORE_MANAGE)) },
      ],
      issue: [{ id: 'store-issues', title: 'Deliveries', go: () => navigation.navigate('ProjectLots', { id }), show: s.status === 'active' }],
      execution: [
        { id: 'record-installation', title: 'Add Work Done', go: () => navigation.navigate('Usage', { id }), show: open && can(user, PERMS.RECEIVING_RECORD) },
        { id: 'stock-count', title: 'Count The Store', go: () => navigation.navigate('StockCount', { id }), show: open && s.status === 'active' && can(user, PERMS.RECEIVING_RECORD) },
      ],
      billing: [{ id: 'client-billing', title: 'Bills', go: () => navigation.navigate('ProjectBilling', { id }), show: [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) }],
      closure: [
        { id: 'closing-check', title: 'Close Project', go: () => navigation.navigate('ProjectClosing', { id }), show: manage || can(user, PERMS.RECEIVING_RECORD) },
        { id: 'handover-amc', title: 'Handover', go: () => navigation.navigate('HandoverAmc', { id }), show: manage || can(user, PERMS.SERVICE_MANAGE) },
      ],
    };
    return byStep[s.key].filter((a) => a.show);
  };
  const current = wf.steps.find((s) => s.key === wf.current);
  const buttons = (all: Action[], at: string, first: boolean) => (all.length ? (
    <View style={styles.actions}>
      {all.map((a, i) => <Button key={a.id} title={a.title} variant={first && i === 0 ? 'primary' : 'outline'} onPress={a.go} testID={`wf-${at}-${a.id}`} />)}
    </View>
  ) : null);
  const done = wf.steps.filter((s) => s.status === 'done').length;

  return (
    <Panel title={`${done} Of ${wf.steps.filter((s) => s.status !== 'none').length} Steps Done`} testID="site-workflow">
      {current ? (
        <View style={styles.next} testID="site-workflow-next">
          <Text style={styles.b}>Next: {LABEL[current.key]}</Text>
          <Text style={styles.text}>{summaryOf(current, user?.role === 'owner')}</Text>
          {buttons(actions(current), 'next', true) ?? (current.owner === 'MD' || current.owner === 'Approvers' ? null : <Text style={styles.text}>Waiting for: {current.owner}</Text>)}
        </View>
      ) : null}
      {/* Buttons only where work is going on; the next step has its own above. */}
      {wf.steps.map((s, i) => (
        <View key={s.key} style={[styles.step, i > 0 && styles.line]} testID={`wf-${s.key}`}>
          <View style={[styles.dot, s.status === 'done' && styles.dotDone, s.key === wf.current && styles.dotNow]} />
          <View style={styles.body}>
            <Text style={styles.b}>{LABEL[s.key]}</Text>
            <Text style={styles.small}>{summaryOf(s, user?.role === 'owner')}</Text>
            {s.key !== wf.current && s.status === 'active' ? buttons(actions(s), s.key, false) : null}
          </View>
          <StatusChip label={MARK[s.status]} tone={s.status === 'done' ? 'success' : s.status === 'active' ? 'warning' : 'neutral'} testID={`wf-${s.key}-status`} />
        </View>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  next: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 14, gap: 4 },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  small: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  step: { flexDirection: 'row', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderColor: colors.border },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 4, borderColor: '#D3DAE6', marginTop: 3 },
  dotDone: { borderColor: palette.blue, backgroundColor: palette.blue },
  dotNow: { borderColor: palette.orange },
  body: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
});
