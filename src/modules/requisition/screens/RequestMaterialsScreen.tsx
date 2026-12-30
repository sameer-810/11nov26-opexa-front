import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, spacing, touch } from '../../../shared/designSystem';
import { newKey, submitOrQueue } from '../../../shared/offline/outbox';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AskedAbove } from '../../../shared/ui/AskedAbove';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { useWide } from '../../../shared/ui/page';
import { Notice } from '../../../shared/ui/simple';
import { projectApi } from '../../project/api/projectApi';
import type { Project } from '../../project/types';
import { requisitionApi, type PickedFile } from '../api/requisitionApi';
import type { BalanceRow, Requisition } from '../types';
import { overBalance, qtyOf, requestBody, keyOf, type SimpleLine } from '../simple/simpleLines';
import { StepProject } from '../simple/StepProject';
import { StepMaterials } from '../simple/StepMaterials';
import { StepDelivery } from '../simple/StepDelivery';
import { StepReview } from '../simple/StepReview';
import { Submitted } from '../simple/Submitted';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = NativeStackScreenProps<RootStackParamList, 'RequestMaterials'>;
type Step = 1 | 2 | 3 | 4;
const STEPS = ['Project', 'Materials', 'Details', 'Review'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

// The employee's earlier requests on this project, as quick picks (work-list items and catalogue materials).
function recentLines(reqs: Requisition[], userId: string | undefined): SimpleLine[] {
  const out: SimpleLine[] = [];
  for (const r of reqs.filter((x) => x.raisedBy.id === userId && x.status !== 'draft')) {
    for (const l of r.lines) {
      const line: SimpleLine | null = l.workOrderItemId && l.billable !== false
        ? { key: '', kind: 'boq', name: l.description, unit: l.unit, qty: '1', details: '', remark: '', workOrderItemId: l.workOrderItemId }
        : !l.workOrderItemId && l.materialId
          ? { key: '', kind: l.newMaterial ? 'new' : 'catalog', name: l.description, unit: l.unit, qty: '1', details: '', remark: '', materialId: l.materialId }
          : null;
      if (!line) continue;
      line.key = keyOf(line);
      if (!out.some((x) => x.key === line.key)) out.push(line);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

// Simple Mode material request: four short steps. Same API and rules as the full form (NewRequisitionScreen).
export function RequestMaterialsScreen({ navigation, route }: Props) {
  const owner = useIsOwner();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState(route.params?.projectId ?? '');
  const [projectAddress, setProjectAddress] = useState('');
  const [rows, setRows] = useState<BalanceRow[]>([]);
  const [recent, setRecent] = useState<SimpleLine[]>([]);
  const [step, setStep] = useState<Step>(1);
  const [lines, setLines] = useState<SimpleLine[]>([]);
  const [address, setAddress] = useState('');
  const [addressTouched, setAddressTouched] = useState(false);
  const [neededBy, setNeededBy] = useState('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [serverOver, setServerOver] = useState(false); // the server said the BOQ is exceeded
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ req: Requisition; attachFailed: number } | null>(null);
  const [queued, setQueued] = useState(false);
  const submitKey = useRef(newKey()); // one Idempotency-Key per prepared request: a retry never creates a second
  const sending = useRef(false); // a double tap arrives before `busy` re-renders

  useEffect(() => {
    projectApi.list().then((list) => {
      const open = list.filter((p) => p.status !== 'closed');
      setProjects(open);
      setProjectId((cur) => cur || (open.length === 1 ? open[0].id : ''));
    }).catch((e) => { setProjects([]); setProblem(message(e)); });
  }, []);

  useEffect(() => {
    if (!projectId) return;
    let live = true;
    setRows([]);
    setRecent([]);
    requisitionApi.balance(projectId).then((r) => { if (live) setRows(r); }).catch(() => { if (live) setRows([]); });
    requisitionApi.list({ projectId }).then((r) => { if (live) setRecent(recentLines(r, user?.id)); }).catch(() => undefined);
    projectApi.get(projectId).then((p) => { if (live) setProjectAddress(p.siteAddress ?? ''); }).catch(() => undefined);
    return () => { live = false; };
  }, [projectId, user?.id]);

  // The address follows the project's site address until the employee types their own.
  useEffect(() => {
    if (!addressTouched) setAddress(projectAddress);
  }, [projectAddress, addressTouched]);

  const project = projects?.find((p) => p.id === projectId);
  const needsApproval = serverOver || overBalance(lines, rows).length > 0;
  const dateError = neededBy && !DATE.test(neededBy) ? 'Choose a date, or write it like 2026-12-20' : '';

  const chooseProject = (id: string) => {
    if (id === projectId) return;
    setProjectId(id);
    setLines([]);
    setAddressTouched(false);
    setServerOver(false);
  };

  // What stops the employee moving on, in plain words.
  const blocker = (s: Step): string => {
    if (s === 1) {
      if (!projectId) return 'Choose the project first.';
    }
    if (s === 2) {
      if (!lines.length) return 'Add at least one material.';
      const noQty = lines.find((l) => !(qtyOf(l) > 0));
      if (noQty) return `Set the quantity for ${noQty.name}, or remove it.`;
      const noWhy = lines.find((l) => l.kind === 'extra' && l.remark.trim().length < 3);
      if (noWhy) return `Say why ${noWhy.name} is needed.`;
    }
    if (s === 3 && dateError) return dateError;
    return '';
  };

  const next = () => {
    const b = blocker(step);
    setProblem(b);
    if (b) return;
    if (step === 3) submitKey.current = newKey();
    setStep((step + 1) as Step);
  };
  const edit = (s: Step) => { setProblem(''); setStep(s); };
  const back = () => (step > 1 && !done ? edit((step - 1) as Step) : navigation.navigate('Dashboard'));

  const submit = async () => {
    if (sending.current) return;
    if (needsApproval && reason.trim().length < 3) return setReasonError(owner ? 'Write a short reason.' : 'Write a short reason for the manager.');
    sending.current = true;
    setReasonError('');
    setProblem('');
    setBusy(true);
    const body = requestBody({ lines, address, neededBy, note, reason: needsApproval ? reason.trim() : undefined });
    try {
      const count = body.lines.length;
      const r = await submitOrQueue<Requisition>(`Material request (${count} item${count === 1 ? '' : 's'})`, 'POST', `/projects/${projectId}/requisitions`, body, submitKey.current);
      if (r.queued) return setQueued(true);
      let attachFailed = 0;
      for (const f of picked) {
        try { await requisitionApi.addAttachment(r.data.id, f); } catch { attachFailed += 1; }
      }
      setDone({ req: r.data, attachFailed });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OVER_BOQ') {
        setServerOver(true);
        setReasonError(reason.trim().length >= 3 ? '' : owner ? 'Write a short reason.' : 'Write a short reason for the manager.');
      } else setProblem(message(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const startAgain = () => {
    setDone(null);
    setLines([]);
    setNote('');
    setPicked([]);
    setReason('');
    setNeededBy('');
    setServerOver(false);
    setStep(2);
  };

  const pc = useWide(1024);
  const grow = pc ? undefined : { flex: 1 };

  if (!projects) return <AppScreen title="New Material Request" onBack={back}><ActivityIndicator /></AppScreen>;

  if (queued) {
    return (
      <AppScreen title="New Material Request" onBack={() => navigation.navigate('Dashboard')} testID="request-materials-screen">
        <Notice tone="wait" testID="simple-queued">
          No internet right now. Your request is saved on this phone and will be sent by itself when the internet is back.
          {picked.length ? ' Photos and files are not saved offline: add them to the request after it is sent.' : ''}
        </Notice>
        <Button title="Go To Dashboard" onPress={() => navigation.navigate('Dashboard')} testID="simple-queued-home" />
      </AppScreen>
    );
  }

  if (done) {
    const buttons = (
      <>
        <Button title="See The Request" variant="outline" onPress={() => navigation.navigate('RequisitionDetail', { id: done.req.id })} style={grow} testID="simple-view-request" />
        <Button title="Ask For More" onPress={startAgain} style={grow} testID="simple-another" />
      </>
    );
    return (
      <AppScreen title={`${done.req.number} Is ${owner && done.req.status === 'open' ? 'Approved' : 'Sent'}`} help="See where your request has reached." onBack={() => navigation.navigate('Dashboard')} right={pc ? buttons : undefined} footer={pc ? undefined : buttons} testID="request-materials-screen">
        <Submitted req={done.req} attachFailed={done.attachFailed} />
      </AppScreen>
    );
  }

  const buttons = (
    <>
      {step > 1 ? <Button title="Back" variant="outline" onPress={back} disabled={busy} style={grow} testID="simple-back" /> : null}
      {step < 4 ? <Button title="Next" onPress={next} style={grow} testID="simple-next" /> : <Button title={owner ? 'Approve' : 'Send For Approval'} onPress={submit} loading={busy} style={grow} testID="simple-submit" />}
    </>
  );
  return (
    <AppScreen title="New Material Request" onBack={back} right={pc ? buttons : undefined} footer={pc ? undefined : buttons} testID="request-materials-screen">
      <View style={styles.gap}>
        {/* Where the person is in the request; a step already done can be reopened. */}
        <View style={styles.steps} accessibilityRole="tablist" testID="simple-steps">
          {STEPS.map((label, i) => {
            const n = (i + 1) as Step;
            return (
              <Pressable key={label} onPress={() => edit(n)} disabled={n >= step || busy} accessibilityRole="tab" accessibilityState={{ selected: n === step }} style={styles.stepTab} testID={`simple-steps-${n}`}>
                <View style={[styles.stepDot, n <= step && styles.stepDotOn]}><Text style={[styles.stepNo, n <= step && styles.stepNoOn]}>{n < step ? '✓' : n}</Text></View>
                <Text style={[styles.stepName, n === step && styles.stepNameOn]} numberOfLines={1}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {step === 1 ? <StepProject projects={route.params?.projectId ? projects.filter((p) => p.id === route.params?.projectId) : projects} projectId={projectId} onProject={chooseProject} /> : null}
        {step === 2 ? <StepMaterials rows={rows} recent={recent} lines={lines} onChange={(v) => { setLines(v); setServerOver(false); setProblem(''); }} /> : null}
        {step === 3 ? (
          <StepDelivery
            address={address}
            onAddress={(v) => { setAddress(v); setAddressTouched(true); }}
            neededBy={neededBy}
            onNeededBy={setNeededBy}
            dateError={dateError}
            note={note}
            onNote={setNote}
            picked={picked}
            onPick={setPicked}
          />
        ) : null}
        {step === 4 ? (
          <>
          <StepReview
            project={project ? project.name : ''}
            location=""
            address={address}
            lines={lines.filter((l) => qtyOf(l) > 0)}
            neededBy={neededBy}
            note={note}
            picked={picked}
            needsApproval={needsApproval}
            reason={reason}
            onReason={(v) => { setReason(v); setReasonError(''); }}
            reasonError={reasonError}
            onEdit={edit}
          />
          <AskedAbove testID="simple-asked-above" />
          </>
        ) : null}

        {problem ? <Notice tone="problem" testID="simple-problem">{problem}</Notice> : null}
        {projectId && step <= 2 && !lines.length ? <Pressable onPress={() => navigation.navigate('NewRequisition', { projectId })} accessibilityRole="link" style={styles.full} testID="simple-full-form"><Text style={styles.fullText}>Use The Full Sheet</Text></Pressable> : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md, paddingBottom: spacing.xl },
  steps: { flexDirection: 'row', gap: spacing.xs },
  stepTab: { flex: 1, alignItems: 'center', gap: 4, minHeight: touch },
  stepDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  stepDotOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  stepNo: { fontSize: 12, fontWeight: '800', color: colors.textMuted },
  stepNoOn: { color: '#FFFFFF' },
  stepName: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  stepNameOn: { color: colors.primaryDark, fontWeight: '800' },
  full: { minHeight: touch, alignItems: 'center', justifyContent: 'center' },
  fullText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
