import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatMoney, formatNumber, parseNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { openPrint } from '../../invoice/invoiceApi';
import { s, useAction, useData } from '../../inventory/ui';
import { STAGE_LABEL, subcontractApi, type WoLine } from '../subcontractApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractWorkOrder'>;

// P4: one subcontract work order - quoted vs agreed rates, negotiation rounds, attachments, print, certificates.
export function WorkOrderDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const pm = can(user, PERMS.PROJECT_MANAGE);
  const fetcher = useCallback(() => subcontractApi.workOrder(id), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [rates, setRates] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [stage, setStage] = useState<'negotiated' | 'final'>('negotiated');
  const [label, setLabel] = useState('');
  const back = () => navigation.navigate('Subcontract');
  const negotiate = () => run('neg', async () => {
    if (!data) return;
    if (reason.trim().length < 3) throw new Error('Give the reason for this round');
    await subcontractApi.negotiate(id, { stage, reason: reason.trim(), lines: data.lines.map((l) => ({ lineId: l.id, rate: parseNumber(rates[l.id] ?? '') ?? l.rate })) });
    setRates({}); setReason('');
  });
  const upload = () => run('doc', async () => { const f = await pickAttachment(); if (f) { await subcontractApi.addWorkOrderAttachment(id, f, label.trim() || undefined); setLabel(''); } });
  const print = () => run('print', async () => openPrint((await subcontractApi.workOrderPrintLink(id)).url));
  const draft = data?.status === 'draft';
  const columns: Column<WoLine>[] = [
    { key: 'sr', label: 'S.No', width: 60, render: (l) => l.serialNo },
    { key: 'desc', label: 'Scope of work', width: 260, render: (l) => `${l.description}${l.workOrderItemId ? '' : ' (free text)'}` },
    { key: 'qty', label: 'Qty', width: 100, align: 'right', render: (l) => `${formatNumber(l.qty)} ${l.unit}` },
    { key: 'quoted', label: 'Quoted', width: 100, align: 'right', render: (l) => (l.quotedRate != null ? formatMoney(l.quotedRate) : '—') },
    { key: 'rate', label: 'Agreed', width: 110, align: 'right', render: (l) => (draft && pm ? <TextField label="" value={rates[l.id] ?? String(l.rate)} onChangeText={(v) => setRates({ ...rates, [l.id]: v })} keyboardType="decimal-pad" testID={`wo-neg-rate-${l.serialNo}`} /> : formatMoney(l.rate)) },
    { key: 'value', label: 'Amount', width: 120, align: 'right', render: (l) => formatMoney(l.value), total: (rows) => formatMoney(rows.reduce((a, r) => a + r.value, 0)) },
    { key: 'done', label: 'Approved work', width: 140, align: 'right', render: (l) => (draft ? '' : `${formatNumber(l.approvedQty)} (${l.progressPct}%)`) },
  ];
  return (
    <AppScreen title={data ? `${data.number}${data.revision ? ` Rev ${data.revision}` : ''}` : 'Work order'} subtitle={data ? `${STAGE_LABEL[data.stage]} · ${data.status.replace('_', ' ')} · ${data.workType}` : undefined} onBack={back} testID="wo-detail" crumbs={[{ label: 'Subcontractors', onPress: back }, { label: data?.number ?? '…' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {data ? (
        <View style={s.list}>
          <View style={s.row}>
            <StatusChip label={STAGE_LABEL[data.stage]} tone={data.stage === 'final' ? 'success' : 'info'} testID="wo-stage" />
            <Text style={s.muted} testID="wo-values">Quoted {formatMoney(data.quotedValue)} · agreed {formatMoney(data.value)}{data.quotedValue !== data.value ? ` · saved ${formatMoney(data.quotedValue - data.value)}` : ''}</Text>
            <Button title="Print / PDF" variant="outline" onPress={print} loading={busy === 'print'} testID="wo-print" />
          </View>
          {data.description ? <Text style={s.muted}>{data.description}</Text> : null}
          <DataTable exportName="Work order lines" columns={columns} rows={data.lines} keyOf={(l) => l.id} testID="wo-lines" />
          {draft && pm ? (
            <View style={s.form} testID="wo-negotiate">
              <Text style={s.title}>Negotiation round</Text>
              <Text style={s.muted}>Change the agreed rates above, say why, then save this round or mark the work order final (it then goes for approval).</Text>
              <ChoiceChips label="Outcome" options={[{ value: 'negotiated', label: 'Negotiated (keep talking)' }, { value: 'final', label: 'Final (send for approval)' }]} value={stage} onChange={(v) => setStage(v as 'negotiated' | 'final')} testID="wo-neg-stage" />
              <TextField label="Reason / what was agreed" value={reason} onChangeText={setReason} testID="wo-neg-reason" />
              <Button title={stage === 'final' ? 'Finalise work order' : 'Save round'} onPress={negotiate} loading={busy === 'neg'} testID="wo-neg-save" style={s.self} />
            </View>
          ) : null}
          {data.terms ? <><Text style={s.title}>Terms</Text><Text style={s.muted}>{data.terms}</Text></> : null}

          <Text style={s.title}>Attachments</Text>
          <AttachmentList items={data.documents.map((d) => ({ ...d, name: d.label ? `${d.label} · ${d.name}` : d.name }))} onError={setProblem} fetchFile={(a) => subcontractApi.workOrderAttachment(id, a.id)} />
          {pm ? (
            <View style={s.row}>
              <View style={s.cell}><TextField label="Label (e.g. signed quotation)" value={label} onChangeText={setLabel} testID="wo-doc-label" /></View>
              <Button title="Upload" variant="outline" onPress={upload} loading={busy === 'doc'} testID="wo-doc-upload" />
            </View>
          ) : null}

          {data.history.length ? <Text style={s.title}>History</Text> : null}
          {data.history.map((h) => <Text key={h.revision} style={s.muted} testID={`wo-hist-${h.revision}`}>Round {h.revision} ({h.stage ?? 'revision'}) · {formatDate(h.at)} · {h.reason} · was {formatMoney(h.lines.reduce((a, l) => a + l.qty * l.rate, 0))}</Text>)}

          {data.certificates.length ? <Text style={s.title}>Certificates</Text> : null}
          {data.certificates.map((c) => (
            <View key={c.id} style={s.row}>
              <Text style={s.number} onPress={() => navigation.navigate('SubcontractCertificate', { id: c.id })} testID={`wo-cert-${c.number}`}>{c.number}</Text>
              <StatusChip label={c.status.replace('_', ' ')} tone={c.status === 'approved' ? 'success' : 'warning'} />
              <Text style={s.muted}>{formatDate(c.createdAt)} · gross {formatMoney(c.gross)} · net {formatMoney(c.net)} · paid {formatMoney(c.paid)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </AppScreen>
  );
}
