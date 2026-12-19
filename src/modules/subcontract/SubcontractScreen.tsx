import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../shared/store/useAuthStore';
import { can, PERMS } from '../../shared/permissions';
import { formatDate, formatMoney, formatNumber, parseNumber, todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { ChoiceChips } from '../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { projectApi } from '../project/api/projectApi';
import { s, useAction, useData } from '../inventory/ui';
import { openPrint } from '../invoice/invoiceApi';
import { PAY_MODE, STAGE_LABEL, SUB_TYPE, subcontractApi, type Payment, type SubType } from './subcontractApi';
import { WorkOrderForm } from './WorkOrderForm';
import { RetentionTab } from './RetentionTab';

type Props = NativeStackScreenProps<RootStackParamList, 'Subcontract'>;

export function SubcontractScreen({ navigation, route }: Props) {
  const projectId = route.params?.projectId;
  const { user } = useAuth();
  const pm = can(user, PERMS.PROJECT_MANAGE);
  const finance = can(user, PERMS.SUPPLIER_INVOICE_VERIFY);
  const [tab, setTab] = useState('work');
  const fetcher = useCallback(async () => {
    const [subs, agreements, wos, progress, certs, summary, projects] = await Promise.all([subcontractApi.subcontractors(), subcontractApi.agreements(projectId), subcontractApi.workOrders(projectId), subcontractApi.progress(`?status=submitted,verified,correction_requested${projectId ? `&projectId=${projectId}` : ''}`), subcontractApi.certificates(projectId), subcontractApi.summary(projectId), projectApi.list().catch(() => [])]);
    return { subs, agreements, wos, progress, certs, summary, projects };
  }, [projectId]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run } = useAction(() => void reload());
  const [f, setF] = useState<Record<string, string>>({});
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  if (error) return <AppScreen title="Subcontractors" onBack={() => navigation.navigate('Dashboard')}><ErrorState message={error} onRetry={reload} /></AppScreen>;
  const subName = (sid: string) => data?.subs.find((x) => x.id === sid)?.name ?? '—';
  const lineOf = (woId: string, lineId: string) => data?.wos.find((w) => w.id === woId)?.lines.find((l) => l.id === lineId);

  return (
    <AppScreen title="Subcontractors" subtitle="Work orders, verified progress and payment certificates — pay only for approved work" onBack={() => navigation.navigate('Dashboard')} testID="subcontract-screen">
      {pm ? (
        <View style={s.row} testID="sc-create">
          <Button title="+ Create work order" onPress={() => setTab('work')} testID="sc-create-wo" />
          <Button title="+ Create bill" variant="outline" onPress={() => setTab('pay')} testID="sc-create-bill" />
          <Button title="+ Create subcontractor" variant="outline" onPress={() => setTab('setup')} testID="sc-create-sub" />
        </View>
      ) : null}
      <ChoiceChips label="Section" options={[{ value: 'work', label: 'Work orders' }, { value: 'progress', label: `Progress${data?.progress.length ? ` (${data.progress.length})` : ''}` }, { value: 'pay', label: 'Certificates' }, { value: 'retention', label: 'Retention & register' }, { value: 'setup', label: 'Subcontractors' }]} value={tab} onChange={setTab} testID="sc-tab" />
      {problem ? <ErrorBanner message={problem} testID="sc-problem" /> : null}
      {data && tab === 'work' ? (
        <View style={s.list}>
          {pm && data.agreements.length ? <WorkOrderForm agreements={data.agreements} onSave={(fn) => void run('wo', fn)} busy={busy === 'wo'} /> : null}
          {data.wos.map((w) => (
            <View key={w.id} style={s.card} testID={`wo-${w.number}`}>
              <View style={s.row}><Text style={s.number} onPress={() => navigation.navigate('SubcontractWorkOrder', { id: w.id })} testID={`wo-open-${w.number}`}>{w.number}</Text><StatusChip label={w.status === 'draft' ? STAGE_LABEL[w.stage] : w.status.replace('_', ' ')} tone={w.status === 'approved' ? 'success' : w.status === 'draft' ? 'info' : 'warning'} /><Text style={s.muted}>{subName(w.subcontractorId)} · {formatMoney(w.value)}{w.status === 'draft' ? ' · open the work order to negotiate' : ` · done ${w.progressPct}%`}</Text></View>
              {w.lines.map((l) => (
                <View key={l.id} style={s.row}>
                  <Text style={[s.muted, s.cell]}>S.No {l.serialNo} {l.description}: {formatNumber(l.approvedQty)}/{formatNumber(l.qty)} {l.unit} approved @ {formatMoney(l.rate)} · pending {formatNumber(l.pendingQty)}</Text>
                  {w.status === 'approved' && l.enteredQty < l.qty ? (
                    <>
                      <TextField label="Done today" value={f[`p-${l.id}`] ?? ''} onChangeText={set(`p-${l.id}`)} keyboardType="decimal-pad" testID={`wo-enter-${w.number}-${l.serialNo}`} />
                      <TextField label="Labour on site" value={f[`lc-${l.id}`] ?? ''} onChangeText={set(`lc-${l.id}`)} keyboardType="number-pad" testID={`wo-labour-${w.number}-${l.serialNo}`} />
                      <TextField label="Remarks" value={f[`rm-${l.id}`] ?? ''} onChangeText={set(`rm-${l.id}`)} testID={`wo-remarks-${w.number}-${l.serialNo}`} />
                      <Button title="Record work" variant="outline" onPress={() => run(`e-${l.id}`, async () => { await subcontractApi.addProgress({ workOrderId: w.id, lineId: l.id, date: todayLocal(), qty: parseNumber(f[`p-${l.id}`] ?? '') ?? 0, labourCount: parseNumber(f[`lc-${l.id}`] ?? '') ?? undefined, remarks: f[`rm-${l.id}`]?.trim() || undefined }); setF((x) => ({ ...x, [`p-${l.id}`]: '', [`lc-${l.id}`]: '', [`rm-${l.id}`]: '' })); })} loading={busy === `e-${l.id}`} testID={`wo-save-${w.number}-${l.serialNo}`} />
                    </>
                  ) : null}
                </View>
              ))}
            </View>
          ))}
          {!data.wos.length ? <Text style={s.muted}>No work orders yet. Create a subcontractor and agreement first.</Text> : null}
        </View>
      ) : null}
      {data && tab === 'progress' ? (
        <View style={s.list}>
          {data.progress.map((p) => {
            const l = lineOf(p.workOrderId, p.lineId);
            return (
              <View key={p.id} style={s.card} testID={`prog-${p.id}`}>
                <Text style={s.title}>{formatDate(p.date)} · S.No {l?.serialNo} {l?.description}: {formatNumber(p.qty)} {l?.unit}{p.verifiedQty != null ? ` · verified ${formatNumber(p.verifiedQty)}` : ''}{p.labourCount != null ? ` · ${p.labourCount} labour` : ''}{p.remarks ? ` · ${p.remarks}` : ''}</Text>
                <StatusChip label={p.status.replace('_', ' ')} tone={p.status === 'verified' ? 'info' : p.status === 'correction_requested' ? 'danger' : 'warning'} testID={`prog-status-${p.id}`} />
                {p.status === 'correction_requested' ? <Text style={s.warn} testID={`prog-note-${p.id}`}>Sent back: {p.history.at(-1)?.note}</Text> : null}
                {p.status === 'correction_requested' ? (
                  <View style={s.row}>
                    <TextField label="Corrected quantity" value={f[`c-${p.id}`] ?? ''} onChangeText={set(`c-${p.id}`)} keyboardType="decimal-pad" testID={`prog-correct-${p.id}`} />
                    <Button title="Correct and resubmit" onPress={() => run(`cs-${p.id}`, () => subcontractApi.correct(p.id, { qty: parseNumber(f[`c-${p.id}`] ?? '') ?? 0 }))} testID={`prog-resubmit-${p.id}`} />
                  </View>
                ) : (
                  <View style={s.row}>
                    <TextField label="Quantity accepted" value={f[`q-${p.id}`] ?? ''} onChangeText={set(`q-${p.id}`)} keyboardType="decimal-pad" placeholder={String(p.verifiedQty ?? p.qty)} />
                    {p.status === 'submitted' ? <Button title="Verify at site" onPress={() => run(`v-${p.id}`, () => subcontractApi.review(p.id, 'verify', parseNumber(f[`q-${p.id}`] ?? '') ?? undefined))} testID={`prog-verify-${p.id}`} /> : null}
                    {p.status === 'verified' && pm ? <Button title="Approve" onPress={() => run(`a-${p.id}`, () => subcontractApi.review(p.id, 'approve', parseNumber(f[`q-${p.id}`] ?? '') ?? undefined))} testID={`prog-approve-${p.id}`} /> : null}
                    <TextField label="Note for correction / rejection" value={f[`n-${p.id}`] ?? ''} onChangeText={set(`n-${p.id}`)} testID={`prog-note-in-${p.id}`} />
                    <Button title="Request correction" variant="outline" onPress={() => run(`rc-${p.id}`, () => subcontractApi.review(p.id, 'request_correction', undefined, f[`n-${p.id}`]?.trim() || ''))} testID={`prog-sendback-${p.id}`} />
                    <Button title="Reject" variant="ghost" onPress={() => run(`r-${p.id}`, () => subcontractApi.review(p.id, 'reject', undefined, f[`n-${p.id}`]?.trim() || 'Rejected at review'))} />
                  </View>
                )}
              </View>
            );
          })}
          {!data.progress.length ? <Text style={s.muted}>Nothing waiting for verification or approval.</Text> : null}
        </View>
      ) : null}
      {data && tab === 'pay' ? (
        <View style={s.list}>
          {data.summary.rows.map((r) => <Text key={r.subcontractorId} style={s.muted} testID={`sc-sum-${r.name}`}>{r.name}: ordered {formatMoney(r.orderedValue)} · done {formatMoney(r.approvedValue)} · certified {formatMoney(r.certifiedGross)} · retention held {formatMoney(r.retentionHeld)}{r.retentionReleased ? ` (released ${formatMoney(r.retentionReleased)})` : ''} · advance balance {formatMoney(r.advanceBalance)} · paid {formatMoney(r.paid)} · outstanding {formatMoney(r.outstanding)}{r.uncertifiedApprovedValue ? ` · approved, not yet certified ${formatMoney(r.uncertifiedApprovedValue)}` : ''}</Text>)}
          {pm ? (
            <View style={s.form} testID="certify-form">
              <Text style={s.title}>New bill (certificate) from approved work</Text>
              <ChoiceChips label="Work order" options={data.wos.filter((w) => w.status === 'approved').map((w) => ({ value: w.id, label: `${w.number} ${subName(w.subcontractorId)}` }))} value={f.cwo ?? ''} onChange={set('cwo')} testID="certify-wo" />
              <View style={s.row}>
                <View style={s.cell}><TextField label="GST %" value={f.cgst ?? ''} onChangeText={set('cgst')} keyboardType="decimal-pad" testID="certify-gst" /></View>
                <View style={s.cell}><TextField label="TDS %" value={f.ctds ?? ''} onChangeText={set('ctds')} keyboardType="decimal-pad" testID="certify-tds" /></View>
                <View style={s.cell}><TextField label="Subcontractor bill no." value={f.cinv ?? ''} onChangeText={set('cinv')} testID="certify-inv" /></View>
                <View style={s.cell}><TextField label="Bill date (YYYY-MM-DD)" value={f.cinvd ?? ''} onChangeText={set('cinvd')} testID="certify-invd" /></View>
              </View>
              <View style={s.row}>
                <View style={s.cell}><TextField label="Lump-sum / milestone line (optional)" value={f.cxd ?? ''} onChangeText={set('cxd')} testID="certify-extra-desc" /></View>
                <TextField label="Amount ₹" value={f.cxa ?? ''} onChangeText={set('cxa')} keyboardType="decimal-pad" testID="certify-extra-amount" />
              </View>
              <Button title="Certify" onPress={() => run('certify', () => { const xa = parseNumber(f.cxa ?? ''); return subcontractApi.certify({ workOrderId: f.cwo ?? '', gstPct: parseNumber(f.cgst ?? '') ?? undefined, tdsPct: parseNumber(f.ctds ?? '') ?? undefined, invoiceNo: f.cinv?.trim() || undefined, invoiceDate: f.cinvd?.trim() || undefined, extraLines: f.cxd?.trim() && xa ? [{ description: f.cxd.trim(), amount: xa }] : undefined, allowNoWork: Boolean(f.cxd?.trim() && xa) }); })} loading={busy === 'certify'} testID="certify-save" style={s.self} />
            </View>
          ) : null}
          {data.certs.map((c) => (
            <View key={c.id} style={s.card} testID={`cert-${c.number}`}>
              <View style={s.row}><Text style={s.number} onPress={() => navigation.navigate('SubcontractCertificate', { id: c.id })} testID={`cert-open-${c.number}`}>{c.number}</Text><StatusChip label={c.status.replace('_', ' ')} tone={c.status === 'approved' ? 'success' : 'neutral'} />{c.paymentStatus ? <StatusChip label={c.paymentStatus.replace('_', ' ')} tone={c.paymentStatus === 'paid' ? 'success' : c.paymentStatus === 'part_paid' ? 'info' : 'warning'} /> : null}{c.invoiceNo ? <Text style={s.muted}>bill {c.invoiceNo}</Text> : null}<Button title="Print / PDF" variant="ghost" onPress={() => run(`print-${c.id}`, async () => openPrint((await subcontractApi.certificatePrintLink(c.id)).url))} testID={`cert-print-${c.number}`} /></View>
              {(c.lines ?? []).map((l, i) => <Text key={i} style={s.muted} testID={`cert-line-${c.number}-${i}`}>{l.description}: {formatNumber(l.qty)} {l.unit} certified{l.reportedQty != null ? ` (${formatNumber(l.qty)} of ${formatNumber(l.reportedQty)} reported)` : ''} @ {formatMoney(l.rate)} = {formatMoney(l.amount)}</Text>)}
              {c.extraLines.map((x, i) => <Text key={i} style={s.muted}>{x.description} (lump sum): {formatMoney(x.amount)}</Text>)}
              <Text style={s.muted}>Gross {formatMoney(c.gross)}{c.gstAmount ? ` + GST ${formatMoney(c.gstAmount)}` : ''} − retention {formatMoney(c.retention)} − advance {formatMoney(c.advanceRecovery)}{c.tdsAmount ? ` − TDS ${formatMoney(c.tdsAmount)}` : ''} = net {formatMoney(c.net)} · paid {formatMoney(c.paid)} · outstanding {formatMoney(c.outstanding)}</Text>
              {finance && c.outstanding > 0 ? (
                <View style={s.row}>
                  <ChoiceChips label="Mode" options={(Object.keys(PAY_MODE) as Payment['mode'][]).map((m) => ({ value: m, label: PAY_MODE[m] }))} value={f[`mode-${c.id}`] ?? 'bank'} onChange={set(`mode-${c.id}`)} testID={`pay-mode-${c.number}`} />
                  <TextField label="Pay amount" value={f[`pay-${c.id}`] ?? ''} onChangeText={set(`pay-${c.id}`)} keyboardType="decimal-pad" testID={`pay-${c.number}`} />
                  <TextField label="Reference" value={f[`ref-${c.id}`] ?? ''} onChangeText={set(`ref-${c.id}`)} testID={`pay-ref-${c.number}`} />
                  <Button title="Record payment" onPress={() => run(`pay-${c.id}`, () => subcontractApi.pay(c.id, parseNumber(f[`pay-${c.id}`] ?? '') ?? 0, f[`ref-${c.id}`]?.trim() || undefined, (f[`mode-${c.id}`] ?? 'bank') as Payment['mode']))} testID={`pay-save-${c.number}`} />
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {data && tab === 'retention' ? <RetentionTab agreements={data.agreements} subs={data.subs} pm={pm} finance={finance || pm} /> : null}
      {data && tab === 'setup' ? (
        <View style={s.list}>
          <View style={s.form}>
            <Text style={s.title}>New subcontractor</Text>
            <View style={s.row}>
              <View style={s.cell}><TextField label="Name" value={f.sname ?? ''} onChangeText={set('sname')} testID="sc-name" /></View>
              <View style={s.cell}><TextField label="Phone" value={f.sphone ?? ''} onChangeText={set('sphone')} /></View>
              <View style={s.cell}><TextField label="GSTIN" value={f.sgst ?? ''} onChangeText={set('sgst')} autoCapitalize="characters" /></View>
            </View>
            <ChoiceChips label="Type" options={(Object.keys(SUB_TYPE) as SubType[]).map((v) => ({ value: v, label: SUB_TYPE[v] }))} value={f.stype ?? 'labour'} onChange={set('stype')} testID="sc-type" />
            <Button title="Save" onPress={() => run('sub', () => subcontractApi.createSubcontractor({ name: f.sname ?? '', phone: f.sphone || undefined, gstin: f.sgst || undefined, type: (f.stype ?? 'labour') as SubType }))} loading={busy === 'sub'} testID="sc-save" />
          </View>
          {pm ? (
            <View style={s.form}>
              <Text style={s.title}>New agreement</Text>
              <ChoiceChips label="Subcontractor" options={data.subs.map((x) => ({ value: x.id, label: x.name }))} value={f.asub ?? ''} onChange={set('asub')} testID="ag-sub" />
              <ChoiceChips label="Project" options={data.projects.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))} value={f.aproj ?? ''} onChange={set('aproj')} testID="ag-proj" />
              <View style={s.row}>
                <View style={s.cell}><TextField label="Title" value={f.atitle ?? ''} onChangeText={set('atitle')} testID="ag-title" /></View>
                <View style={s.cell}><TextField label="Retention %" value={f.aret ?? ''} onChangeText={set('aret')} keyboardType="decimal-pad" /></View>
                <View style={s.cell}><TextField label="Advance recovery %" value={f.aadv ?? ''} onChangeText={set('aadv')} keyboardType="decimal-pad" /></View>
                <View style={s.cell}><TextField label="DLP ends on (YYYY-MM-DD)" value={f.adlp ?? ''} onChangeText={set('adlp')} testID="ag-dlp" /></View>
              </View>
              <Button title="Save agreement" onPress={() => run('ag', () => subcontractApi.createAgreement({ subcontractorId: f.asub ?? '', projectId: f.aproj ?? '', title: f.atitle ?? '', retentionPct: parseNumber(f.aret ?? '') ?? 0, advanceRecoveryPct: parseNumber(f.aadv ?? '') ?? 0, ...(f.adlp ? { dlpEndsOn: f.adlp } : {}) }))} loading={busy === 'ag'} testID="ag-save" />
            </View>
          ) : null}
          {data.subs.map((x) => <Text key={x.id} style={s.muted} onPress={() => navigation.navigate('SubcontractorDetail', { id: x.id })} testID={`sc-open-${x.code}`}>{x.code} · {x.name} · {SUB_TYPE[x.type]}{x.gstin ? ` · ${x.gstin}` : ''}{x.isActive ? '' : ' · inactive'} ›</Text>)}
          {data.agreements.map((a) => <Text key={a.id} style={s.muted}>{a.number} · {subName(a.subcontractorId)} · {a.title} · retention {a.retentionPct}% · advance recovery {a.advanceRecoveryPct}%</Text>)}
        </View>
      ) : null}
    </AppScreen>
  );
}
