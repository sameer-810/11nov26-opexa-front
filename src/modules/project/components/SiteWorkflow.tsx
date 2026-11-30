import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { can, canEditBoq, PERMS } from '../../../shared/permissions';
import type { User } from '../../auth/types';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import type { SiteWorkflow as Workflow, WorkflowStep, WorkflowStepKey } from '../types';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Action = { title: string; go: () => void; show: boolean };
type Props = { workflow: Workflow; navigation: Nav; user: User | null; onAssignEngineer: () => void };

const MARK: Record<WorkflowStep['status'], { text: string; color: string; bg: string }> = {
  done: { text: 'Done', color: '#166534', bg: '#DCFCE7' },
  active: { text: 'In progress', color: '#92400E', bg: '#FEF3C7' },
  todo: { text: 'Not started', color: '#334155', bg: '#F1F5F9' },
  none: { text: 'Not needed', color: '#334155', bg: '#F8FAFC' },
};

// The site's 12 workflow steps: what is done, what is being worked on, who acts, and the next actions this person
// may take (only actions relevant to the step's status and the person's permissions; the server checks them again).
export function SiteWorkflow({ workflow: wf, navigation, user, onAssignEngineer }: Props) {
  const { projectId: id, siteId } = wf;
  const open = wf.projectStatus !== 'closed';
  const manage = can(user, PERMS.PROJECT_MANAGE);
  const actions = (s: WorkflowStep): Action[] => {
    const todo = s.status !== 'done';
    const byStep: Record<WorkflowStepKey, Action[]> = {
      site: [{ title: 'Edit site', go: () => navigation.navigate('ProjectSites', { id }), show: manage && open }],
      boq: [
        { title: 'Add BOQ items', go: () => navigation.navigate('ProjectDetail', { id }), show: todo && canEditBoq(user) && open },
        { title: 'View BOQ', go: () => navigation.navigate('ProjectDetail', { id }), show: !todo },
      ],
      boqApproval: [
        { title: 'Submit BOQ for approval', go: () => navigation.navigate('ProjectDetail', { id }), show: s.status === 'todo' && manage },
        { title: 'Open approvals', go: () => navigation.navigate('Approvals'), show: s.status === 'active' && can(user, PERMS.APPROVAL_ACT) },
      ],
      engineer: [{ title: s.status === 'done' ? 'Change engineer' : 'Assign engineer', go: onAssignEngineer, show: manage && open }],
      request: [
        { title: 'New material request', go: () => navigation.navigate('NewRequisition', { projectId: id, siteId }), show: can(user, PERMS.REQUISITION_CREATE) && open },
        { title: 'View requests', go: () => navigation.navigate('Requisitions', { projectId: id }), show: s.status === 'done' },
      ],
      approval: [{ title: 'Open approvals', go: () => navigation.navigate('Approvals'), show: s.status === 'active' && can(user, PERMS.APPROVAL_ACT) }],
      procure: [
        { title: 'Items to order', go: () => navigation.navigate('PendingQuantities'), show: s.status === 'active' && can(user, PERMS.PURCHASE_MANAGE) },
        { title: 'Local purchase', go: () => navigation.navigate('LocalPurchases', { id }), show: s.status === 'active' && (can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.PURCHASE_MANAGE)) },
        { title: 'Issue from store', go: () => navigation.navigate('Store'), show: s.status === 'active' && can(user, PERMS.STORE_MANAGE) },
      ],
      receive: [
        { title: 'Check in deliveries', go: () => navigation.navigate('ProjectLots', { id }), show: s.status === 'active' && can(user, PERMS.RECEIVING_RECORD) },
        { title: 'Delivery challans', go: () => navigation.navigate('Challans', { projectId: id }), show: s.status !== 'todo' && (can(user, PERMS.RECEIVING_RECORD) || can(user, PERMS.STORE_MANAGE)) },
      ],
      issue: [{ title: 'Store issues', go: () => navigation.navigate('ProjectLots', { id }), show: s.status === 'active' }],
      execution: [
        { title: 'Record installation', go: () => navigation.navigate('Usage', { id }), show: open && can(user, PERMS.RECEIVING_RECORD) },
        { title: 'Stock count', go: () => navigation.navigate('StockCount', { id }), show: open && s.status === 'active' && can(user, PERMS.RECEIVING_RECORD) },
      ],
      billing: [{ title: 'Client billing', go: () => navigation.navigate('ProjectBilling', { id }), show: [PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) }],
      closure: [
        { title: 'Closing check', go: () => navigation.navigate('ProjectClosing', { id }), show: manage || can(user, PERMS.RECEIVING_RECORD) },
        { title: 'Handover & AMC', go: () => navigation.navigate('HandoverAmc', { id }), show: manage || can(user, PERMS.SERVICE_MANAGE) },
      ],
    };
    return byStep[s.key].filter((a) => a.show);
  };
  const current = wf.steps.find((s) => s.key === wf.current);
  const done = wf.steps.filter((s) => s.status === 'done').length;

  return (
    <View style={styles.box} testID="site-workflow">
      <View style={styles.head}>
        <Text style={styles.title}>Site workflow</Text>
        <Text style={styles.muted}>{done} of {wf.steps.filter((s) => s.status !== 'none').length} steps done</Text>
      </View>
      {current ? (
        <View style={styles.next} testID="site-workflow-next">
          <Text style={styles.nextLabel}>Next: {current.label}</Text>
          <Text style={styles.nextText}>{current.summary} · {current.owner}</Text>
          {actions(current).length ? (
            <View style={styles.actions}>
              {actions(current).map((a, j) => <Button key={a.title} title={a.title} variant={j === 0 ? 'primary' : 'outline'} onPress={a.go} testID={`wf-next-${a.title.toLowerCase().replace(/[^a-z]+/g, '-')}`} />)}
            </View>
          ) : <Text style={styles.nextText}>Waiting for: {current.owner}</Text>}
        </View>
      ) : null}
      {wf.steps.map((s, i) => {
        // Buttons only where work is open: the current step's are in the Next box above, other steps in progress
        // keep theirs here. Finished and not-yet-reached steps stay compact.
        const acts = s.key !== wf.current && s.status === 'active' ? actions(s) : [];
        const m = MARK[s.status];
        const isCurrent = s.key === wf.current;
        return (
          <View key={s.key} style={[styles.step, isCurrent && styles.current]} testID={`wf-${s.key}`}>
            <View style={[styles.dot, { backgroundColor: m.bg, borderColor: s.status === 'done' ? colors.success : colors.border }]}>
              {s.status === 'done' ? <Icon name="check" size={14} color={colors.success} /> : <Text style={styles.num}>{i + 1}</Text>}
            </View>
            <View style={styles.body}>
              <View style={styles.stepTop}>
                <Text style={styles.stepLabel}>{s.label}</Text>
                <Text style={[styles.badge, { color: m.color, backgroundColor: m.bg }]} testID={`wf-${s.key}-status`}>{m.text}</Text>
                <Text style={styles.owner}>{s.owner}</Text>
              </View>
              <Text style={styles.summary}>{s.summary}</Text>
              {acts.length ? (
                <View style={styles.actions}>
                  {acts.map((a, j) => <Button key={a.title} title={a.title} variant={isCurrent && j === 0 ? 'primary' : 'outline'} onPress={a.go} testID={`wf-${s.key}-${a.title.toLowerCase().replace(/[^a-z]+/g, '-')}`} />)}
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  next: { backgroundColor: '#EEF4FF', borderRadius: radius.md, padding: spacing.md, gap: 2 },
  nextLabel: { fontSize: 15, fontWeight: '800', color: colors.primaryDark },
  nextText: { fontSize: 14, color: colors.text },
  step: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  current: { backgroundColor: '#F8FAFF', borderWidth: 1, borderColor: '#C7D7FE' },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  num: { fontSize: 12, fontWeight: '800', color: colors.textMuted },
  body: { flex: 1, gap: 4 },
  stepTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  stepLabel: { fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  owner: { fontSize: 12, color: colors.textMuted },
  summary: { fontSize: 13, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
});
