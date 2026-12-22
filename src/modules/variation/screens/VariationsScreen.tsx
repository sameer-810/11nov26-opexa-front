import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors } from '../../../shared/designSystem';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { projectApi } from '../../project/api/projectApi';
import type { BoqViewLine } from '../../project/types';
import { errText, s, useData } from '../../inventory/ui';
import { BoqQuantityRows } from '../components/BoqQuantityRows';
import { VariationCard } from '../components/VariationCard';
import { variationApi } from '../variationApi';
import { projectFinanceApi } from '../../projectFinance/projectFinanceApi';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { ApproverOption } from '../../requisition/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectVariations'>;
const FILTERS = [{ value: 'open', label: 'Waiting' }, { value: '', label: 'All' }];

// Phase 10: BOQ variations of a project. Each BOQ line shows original / approved / variation / execution quantities;
// more than the limit is asked for here (or raised by a material request) and counts only once the MD or an
// authorized PM approves it in Approvals. The approved BOQ quantity itself never changes.
export function VariationsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [filter, setFilter] = useState('open');
  const fetcher = useCallback(async () => {
    const [project, boq, variations, approvers] = await Promise.all([projectApi.get(id), projectApi.boqView(id), variationApi.list(id, filter === 'open' ? 'open' : undefined), requisitionApi.approvers(id)]);
    return { project, boq, variations, approvers };
  }, [id, filter]);
  const { data, error, reload } = useData(fetcher);
  const [line, setLine] = useState<BoqViewLine | null>(null);
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [vtype, setVtype] = useState<'' | 'additional' | 'reduced' | 'changed'>('');
  const [vname, setVname] = useState('');
  const [remarks, setRemarks] = useState('');
  const [changedQty, setChangedQty] = useState('');
  const [newRate, setNewRate] = useState('');
  const [approverId, setApproverId] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (error) return <AppScreen title="BOQ variations" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="BOQ variations" onBack={back}><ActivityIndicator /></AppScreen>;

  const mayRaise = [PERMS.REQUISITION_CREATE, PERMS.PROJECT_MANAGE, PERMS.BOQ_EDIT, PERMS.PURCHASE_MANAGE].some((p) => can(user, p)) && data.project.status !== 'closed';
  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key); setProblem(''); setMessage('');
    try { await fn(); if (done) setMessage(done); await reload(); } catch (e) { setProblem(errText(e)); }
    setBusy('');
  };
  const extra = parseNumber(qty);
  const submit = () => run('create', async () => {
    const v = await variationApi.create(id, { workOrderItemId: line!.id, reason: reason.trim(), ...(vtype ? { type: vtype } : {}), ...(vname.trim() ? { name: vname.trim() } : {}), ...(remarks.trim() ? { engineerRemarks: remarks.trim() } : {}), ...(vtype === 'changed' ? { changedQty: parseNumber(changedQty) ?? 0, revisedRate: parseNumber(newRate) ?? 0 } : { extraQty: extra ?? 0 }) });
    setLine(null); setQty(''); setReason(''); setVtype(''); setVname(''); setRemarks(''); setChangedQty(''); setNewRate('');
    setMessage(`${v.number} saved as a draft. Select an approver and submit it when ready.`);
  }, '');
  const requireApprover = () => {
    if (approverId) return true;
    setProblem('Select one Owner/MD or Project Manager before submitting the variation.');
    return false;
  };

  return (
    <AppScreen
      title="BOQ variations" subtitle={`${data.project.code} ${data.project.name}`} onBack={back} testID="variations-screen" scrollRef={scrollRef}
      crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: data.project.name, onPress: back }, { label: 'BOQ variations' }]}
    >
      <Text style={s.muted}>Variations can be drafted anytime. They can be sent for approval only after the Tendering BOQ is approved; approved variations alone affect procurement and contract value.</Text>
      {problem ? <ErrorBanner message={problem} testID="variation-error" /> : null}
      {message ? <Text style={{ color: colors.success, fontWeight: '600' }} testID="variation-message">{message}</Text> : null}

      {line ? (
        <View style={s.form} testID="variation-form">
          <Text style={s.title}>Variation on S.No {line.serialNo} · {line.description}</Text>
          <Text style={s.muted}>Approved {formatNumber(line.boqApprovedQty ?? line.quantity)} · approved extra {formatNumber(line.variationQty ?? 0)} · executed {formatNumber(line.executedQty)} {line.unit}</Text>
          <ChoiceChips label="Type" options={[{ value: 'additional', label: 'Additional work' }, { value: 'reduced', label: 'Reduced work' }, { value: 'changed', label: 'Changed work' }]} value={vtype} onChange={(x) => setVtype(x as typeof vtype)} testID="variation-type" />
          <TextField label="Variation name" value={vname} onChangeText={setVname} placeholder="e.g. Client added two rooms" testID="variation-name" />
          {vtype === 'changed' ? (<>
            <TextField label={`Quantity the change applies to (${line.unit})`} value={changedQty} onChangeText={setChangedQty} keyboardType="decimal-pad" testID="variation-changed-qty" />
            <TextField label="Revised rate" value={newRate} onChangeText={setNewRate} keyboardType="decimal-pad" testID="variation-new-rate" />
          </>) : null}
          {vtype !== 'changed' ? <TextField label={`Variation quantity (${line.unit}): plus to add, minus to reduce`} value={qty} onChangeText={setQty} keyboardType="numbers-and-punctuation" placeholder="e.g. 2 or -1" testID="variation-qty" /> : null}
          {extra && extra < 0 ? <Text style={s.muted} testID="variation-minus-note">Reduces the BOQ line to {formatNumber((line.allowedQty ?? line.quantity) + extra)} {line.unit}. It cannot go below what is already requested, measured or billed.</Text> : null}
          <TextField label="Engineer remarks" value={remarks} onChangeText={setRemarks} placeholder="What the site engineer found" testID="variation-remarks" />
          <TextField label="Reason / remark" value={reason} onChangeText={setReason} placeholder="e.g. Server room needs one more unit; client confirmed by mail" testID="variation-reason" />
          <View style={s.row}>
            <Button title="Save variation" disabled={(vtype === 'changed' ? !(parseNumber(changedQty) && parseNumber(newRate) !== null) : !extra) || reason.trim().length < 5} loading={busy === 'create'} onPress={submit} testID="variation-save" />
            <Button title="Close" variant="ghost" onPress={() => setLine(null)} />
          </View>
        </View>
      ) : null}

      <Text style={s.title}>Variations</Text>
      <ChoiceChips label="Show" options={FILTERS} value={filter} onChange={setFilter} testID="variation-filter" />
      {data.variations.some((v) => v.requestedBy?.id === user?.id && ['draft', 'sent_back'].includes(v.status)) ? <SelectField label="Approver for submission" placeholder="Search Owner/MD or Project Manager" options={data.approvers.map((a: ApproverOption) => ({ value: a.id, label: a.name, hint: a.label }))} value={approverId} onChange={setApproverId} testID="variation-approver" /> : null}
      {data.variations.length === 0 ? <Text style={s.muted}>{filter === 'open' ? 'Nothing waiting for approval.' : 'No variations yet.'}</Text> : null}
      {data.variations.map((v) => {
        const mine = v.requestedBy?.id === user?.id;
        const open = ['draft', 'pending_approval', 'sent_back'].includes(v.status);
        return (
          <VariationCard
            key={v.id} v={v} busy={busy === v.id}
            mayCancel={open && (mine || can(user, PERMS.PROJECT_MANAGE))} mayResubmit={v.status === 'sent_back' && mine && !v.requisition}
            maySubmit={v.status === 'draft' && mine}
            mayCreateMr={v.status === 'approved' && !v.requisition}
            mayReview={v.status === 'pending_approval' && can(user, PERMS.APPROVAL_ACT)}
            onCancel={(why) => run(v.id, () => variationApi.cancel(id, v.id, why), `${v.number} cancelled`)}
            onResubmit={(q, why) => { if (requireApprover()) void run(v.id, () => variationApi.resubmit(id, v.id, { extraQty: q, reason: why, approverId }), `${v.number} sent for approval again`); }}
            onSubmit={() => { if (requireApprover()) void run(v.id, () => variationApi.submit(id, v.id, approverId), `${v.number} submitted for approval`); }}
            onCreateMr={() => run(v.id, async () => { const mr = await projectFinanceApi.generateRequirement(id, { variationId: v.id }); navigation.navigate('RequisitionDetail', { id: mr.id }); }, '')}
            onReview={() => navigation.navigate('Approvals')}
            onOpenRequest={(reqId) => navigation.navigate('RequisitionDetail', { id: reqId })}
            mayAttach={(mine || can(user, PERMS.PROJECT_MANAGE)) && !['cancelled', 'rejected'].includes(v.status)}
            onAttach={(f) => run(v.id, () => variationApi.addAttachment(id, v.id, f), 'Document added')}
            fetchFile={(a) => variationApi.downloadAttachment(id, v.id, a.id)}
          />
        );
      })}

      <Text style={s.title}>BOQ quantities</Text>
      <BoqQuantityRows lines={data.boq.lines} onRequest={mayRaise ? (l) => { setLine(l); setQty(''); setReason(''); setMessage(''); scrollRef.current?.scrollTo({ y: 0, animated: true }); } : undefined} />
    </AppScreen>
  );
}
