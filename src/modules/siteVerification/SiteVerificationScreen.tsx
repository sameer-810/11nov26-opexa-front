import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { formatNumber, parseNumber } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { colors } from '../../shared/designSystem';
import { projectApi } from '../project/api/projectApi';
import { SitePicker } from '../project/components/SitePicker';
import { AttachmentList, pickAttachment } from '../requisition/components/Attachments';
import { errText, s, useData } from '../inventory/ui';
import { OUTCOME_LABEL, siteVerificationApi, type VerificationOutcome } from './siteVerificationApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SiteVerification'>;
const OUTCOMES = (Object.keys(OUTCOME_LABEL) as VerificationOutcome[]).map((value) => ({ value, label: OUTCOME_LABEL[value] }));

// The site engineer inspects the site against the BOQ. Nothing here changes the approved BOQ: a difference is sent to the owner as a variation.
export function SiteVerificationScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const fetcher = useCallback(async () => {
    const [project, items, rows] = await Promise.all([projectApi.get(id), projectApi.boq(id), siteVerificationApi.list(id)]);
    return { project, items, rows };
  }, [id]);
  const { data, error, reload } = useData(fetcher);
  const [siteId, setSiteId] = useState('');
  const [itemId, setItemId] = useState('');
  const [outcome, setOutcome] = useState<VerificationOutcome>('matches');
  const [actual, setActual] = useState('');
  const [changedQty, setChangedQty] = useState('');
  const [newRate, setNewRate] = useState('');
  const [diff, setDiff] = useState('');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matUnit, setMatUnit] = useState('');
  const [matQty, setMatQty] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (error) return <AppScreen title="Site verification" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  if (!data) return <AppScreen title="Site verification" onBack={back}><ActivityIndicator /></AppScreen>;

  const extra = outcome === 'extra_material';
  const ready = Boolean(siteId) && (extra ? matDesc.trim().length > 1 && matUnit.trim() && parseNumber(matQty) : Boolean(itemId) && (outcome === 'changed' ? parseNumber(changedQty) && parseNumber(newRate) !== null : outcome === 'matches' || parseNumber(actual) !== null));
  const save = async () => {
    setBusy('save'); setProblem(''); setMessage('');
    try {
      const v = await siteVerificationApi.create(id, {
        siteId, outcome, specDifference: diff.trim(), reason: reason.trim(), siteRemarks: remarks.trim(),
        ...(extra ? { extraMaterial: { description: matDesc.trim(), unit: matUnit.trim(), qty: parseNumber(matQty) ?? 0 } } : { workOrderItemId: itemId }),
        ...(outcome === 'additional' || outcome === 'reduced' ? { actualQty: parseNumber(actual) ?? 0 } : {}),
        ...(outcome === 'changed' ? { changedQty: parseNumber(changedQty) ?? 0, revisedRate: parseNumber(newRate) ?? 0 } : {}),
      });
      setMessage(`${v.number} recorded${v.variation ? ` - ${v.variation.number} sent to the owner for approval` : ''}.`);
      setActual(''); setChangedQty(''); setNewRate(''); setDiff(''); setReason(''); setRemarks(''); setMatDesc(''); setMatUnit(''); setMatQty('');
      await reload();
    } catch (e) { setProblem(errText(e)); }
    setBusy('');
  };

  return (
    <AppScreen title="Site verification" subtitle={`${data.project.code} ${data.project.name}`} onBack={back} testID="site-verification-screen">
      <Text style={s.muted}>Record what the site really needs against the approved BOQ. The BOQ is never changed here; a difference goes to the owner as a variation.</Text>
      {problem ? <ErrorBanner message={problem} testID="sv-error" /> : null}
      {message ? <Text style={{ color: colors.success, fontWeight: '600' }} testID="sv-message">{message}</Text> : null}
      <View style={s.form} testID="sv-form">
        <SitePicker projectId={id} value={siteId} onChange={setSiteId} label="Site" testID="sv-site" />
        <ChoiceChips label="What did you find?" options={OUTCOMES} value={outcome} onChange={(v) => setOutcome(v as VerificationOutcome)} testID="sv-outcome" />
        {extra ? (<>
          <TextField label="Material" value={matDesc} onChangeText={setMatDesc} testID="sv-mat-desc" />
          <TextField label="Unit" value={matUnit} onChangeText={setMatUnit} testID="sv-mat-unit" />
          <TextField label="Quantity needed" value={matQty} onChangeText={setMatQty} keyboardType="decimal-pad" testID="sv-mat-qty" />
        </>) : (
          <SelectField label="BOQ item" value={itemId} onChange={setItemId} placeholder="Choose the item" testID="sv-item" options={data.items.map((i) => ({ value: i.id, label: `${i.serialNo} · ${i.description}`, hint: `${formatNumber(i.quantity)} ${i.unit}` }))} />
        )}
        {outcome === 'additional' || outcome === 'reduced' ? <TextField label="Quantity the site actually needs" value={actual} onChangeText={setActual} keyboardType="decimal-pad" testID="sv-actual" /> : null}
        {outcome === 'changed' ? (<>
          <TextField label="Quantity that changes" value={changedQty} onChangeText={setChangedQty} keyboardType="decimal-pad" testID="sv-changed-qty" />
          <TextField label="Revised rate" value={newRate} onChangeText={setNewRate} keyboardType="decimal-pad" testID="sv-new-rate" />
        </>) : null}
        <TextField label="Specification difference" value={diff} onChangeText={setDiff} testID="sv-diff" />
        <TextField label="Reason for the difference" value={reason} onChangeText={setReason} testID="sv-reason" />
        <TextField label="Site remarks" value={remarks} onChangeText={setRemarks} testID="sv-remarks" />
        <Button title="Record verification" disabled={!ready} loading={busy === 'save'} onPress={save} testID="sv-save" />
      </View>

      <Text style={s.title}>Verifications</Text>
      {data.rows.length === 0 ? <Text style={s.muted}>None recorded yet.</Text> : null}
      {data.rows.map((v) => (
        <View key={v.id} style={s.card} testID={`sv-${v.number}`}>
          <View style={s.row}>
            <Text style={s.number}>{v.number}</Text>
            <StatusChip label={OUTCOME_LABEL[v.outcome]} tone={v.outcome === 'matches' ? 'success' : 'warning'} />
            <Text style={s.title}>{v.siteName}{v.serialNo ? ` · S.No ${v.serialNo}` : ''}</Text>
          </View>
          <Text style={s.muted}>
            {v.extraMaterial ? `${v.extraMaterial.description}: ${formatNumber(v.extraMaterial.qty)} ${v.extraMaterial.unit}` : `${v.boqNumber} · ${v.description} · BOQ ${formatNumber(v.originalQty)} · approved ${formatNumber(v.approvedQty)}${v.actualQty != null ? ` · site ${formatNumber(v.actualQty)}` : ''} ${v.unit}`}
          </Text>
          {v.reason || v.siteRemarks ? <Text style={s.muted}>{[v.reason, v.siteRemarks].filter(Boolean).join(' · ')}</Text> : null}
          <Text style={s.muted}>{v.inspectedBy?.name ?? ''} · {v.inspectedAt.slice(0, 10)}{v.variation ? ` · ${v.variation.number} (${v.variation.status.replace('_', ' ')})` : ''}</Text>
          {v.attachments.length ? <AttachmentList items={v.attachments.map((a) => ({ ...a, contentType: '', size: 0, uploadedAt: v.inspectedAt }))} onError={setProblem} fetchFile={(a) => siteVerificationApi.download(id, v.id, a.id)} /> : null}
          {v.outcome !== 'reduced' && v.outcome !== 'extra_material' && !v.requisitionId ? <Button title="Raise material request" variant="outline" onPress={async () => { try { const mr = await siteVerificationApi.raiseRequisition(id, v.id, {}); setMessage(`${mr.number} raised from ${v.number}`); await reload(); } catch (e) { setProblem(errText(e)); } }} testID={`sv-mr-${v.number}`} /> : null}
          <Button title="Add photo or document" variant="ghost" onPress={async () => { const f = await pickAttachment(); if (f) { await siteVerificationApi.attach(id, v.id, f); await reload(); } }} testID={`sv-attach-${v.number}`} />
        </View>
      ))}
    </AppScreen>
  );
}
