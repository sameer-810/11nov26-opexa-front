import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDate, formatNumber, parseNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { colors } from '../../../shared/designSystem';
import { openPrint } from '../../invoice/invoiceApi';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { billingApi, type Correction, type CorrectionRole, type Sheet } from '../billingApi';

const ROLES: { value: CorrectionRole; label: string }[] = [
  { value: 'site', label: 'Site measurement' }, { value: 'client_engineer', label: 'Client engineer' }, { value: 'pm', label: 'Project manager' },
];
const roleLabel = (r: CorrectionRole) => ROLES.find((x) => x.value === r)?.label.toLowerCase() ?? r;
// "26 → 25.5 by Mr. Shah (client engineer), 23 Nov 2026"
export const correctionText = (c: Correction) => `${formatNumber(c.oldQty)} → ${formatNumber(c.newQty)} by ${c.byName || roleLabel(c.role)}${c.byName ? ` (${roleLabel(c.role)})` : ''}, ${formatDate(c.at)}`;
const STATUS: Record<string, string> = { draft: 'Being Made', submitted: 'With Client', client_verified: 'Client Checked', approved: 'Approved', rejected: 'Rejected' };
const OPEN = ['draft', 'submitted', 'client_verified'];

type Props = {
  sheet: Sheet; projectId: string; serialNo: string; picked: boolean; onPick: () => void;
  run: (key: string, fn: () => Promise<unknown>) => Promise<boolean>; busy: string; onError: (m: string) => void;
};

// One measurement sheet: rows with their working, correction history, corrections, files, print and the workflow.
export function SheetCard({ sheet: sh, projectId, serialNo, picked, onPick, run, busy, onError }: Props) {
  const [fix, setFix] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [role, setRole] = useState<CorrectionRole>('client_engineer');
  const [engineer, setEngineer] = useState(sh.clientEngineer);
  const [warning, setWarning] = useState<string | null>(null);
  const changed = sh.rows.filter((r) => parseNumber(fix[r.id] ?? '') !== null).map((r) => ({ rowId: r.id, correctedQty: parseNumber(fix[r.id] ?? '') ?? r.qty, reason: reason.trim() }));
  const act = (key: string, fn: () => Promise<unknown>) => run(`${key}-${sh.id}`, async () => { await fn(); setFix({}); setReason(''); });
  const needReason = () => {
    if (changed.length && reason.trim().length < 3) { onError('Give the reason for the correction'); return true; }
    return false;
  };
  const correct = () => {
    if (!changed.length) { onError('Enter the corrected quantity for at least one row'); return; }
    if (needReason()) return;
    void act('c', () => billingApi.sheetAction(projectId, sh.id, { action: 'correct', role, clientEngineer: role === 'client_engineer' ? engineer : undefined, corrections: changed }));
  };
  const verify = () => {
    if (needReason()) return;
    void act('v', () => billingApi.sheetAction(projectId, sh.id, { action: 'client_verify', clientEngineer: engineer, corrections: changed }));
  };
  const rowNo = (id: string) => sh.rows.findIndex((r) => r.id === id) + 1;

  const open = OPEN.includes(sh.status);
  const free = sh.status === 'approved' && !sh.invoiceId;

  return (
    <Panel testID={`sheet-${sh.number}`} title={sh.number} note={[serialNo && `Item ${serialNo}`, sh.zone, sh.department, sh.floor && `floor ${sh.floor}`].filter(Boolean).join(', ')}
      right={<StatusChip label={sh.invoiceId ? 'Billed' : STATUS[sh.status] ?? sh.status} tone={sh.status === 'approved' ? 'success' : 'info'} />}>
      {free ? <Pressable accessibilityRole="checkbox" aria-checked={picked} accessibilityState={{ checked: picked }} onPress={onPick} style={styles.check} testID={`ms-pick-${sh.number}`}><Text style={[styles.text, styles.pick]}>{picked ? '☑' : '☐'} Put In A Bill</Text></Pressable> : null}
      <Text style={styles.text}>Measured {formatNumber(sh.measuredQty)}, final {formatNumber(sh.finalQty)} {sh.unit ?? ''}{sh.clientEngineer ? `, checked by ${sh.clientEngineer}` : ''}</Text>
      {sh.rows.map((r, i) => (
        <View key={r.id} style={styles.row}>
          <Text style={[styles.muted, styles.grow]}>
            {i + 1}. {r.description || 'Row'}{r.deduct ? ' (taken away)' : ''}: {r.deduct ? '−' : ''}{formatNumber(r.qty)}{r.correctedQty != null ? ` → ${formatNumber(r.correctedQty)}` : ''}{r.formula ? `, ${r.formula}` : ''}
          </Text>
          {open ? <View style={styles.fix}><TextField label="Correct quantity" value={fix[r.id] ?? ''} onChangeText={(v) => setFix((x) => ({ ...x, [r.id]: v }))} keyboardType="decimal-pad" testID={`ms-fix-${r.id}`} /></View> : null}
        </View>
      ))}
      {sh.corrections.length ? (
        <View testID={`ms-history-${sh.number}`}>
          <Text style={[styles.text, styles.b]}>What Was Corrected</Text>
          {sh.corrections.map((c, i) => <Text key={`${c.rowId}-${i}`} style={styles.muted}>Row {rowNo(c.rowId)}: {correctionText(c)}{c.reason ? `. ${c.reason}` : ''}</Text>)}
        </View>
      ) : null}
      {open ? (
        <FormGrid>
          {sh.status !== 'submitted' ? <ChoiceChips label="Corrected by" options={ROLES} value={role} onChange={(v) => setRole(v as CorrectionRole)} testID={`ms-role-${sh.number}`} /> : null}
          {sh.status === 'submitted' || role === 'client_engineer' ? <TextField label="Client engineer" value={engineer} onChangeText={setEngineer} testID={`ms-engineer-${sh.number}`} /> : null}
          <TextField label="Reason for correction" value={reason} onChangeText={setReason} testID={`ms-reason-${sh.number}`} />
        </FormGrid>
      ) : null}
      {warning ? <Text style={styles.warn} testID={`ms-warning-${sh.number}`}>{warning}</Text> : null}
      <View style={styles.row}>
        {sh.status === 'draft' ? <Button title="Send To Client" variant="outline" onPress={() => act('s', () => billingApi.sheetAction(projectId, sh.id, { action: 'submit' }))} testID={`ms-submit-${sh.number}`} /> : null}
        {sh.status === 'submitted' ? <Button title="Client Has Checked" variant="outline" onPress={verify} loading={busy === `v-${sh.id}`} testID={`ms-verify-${sh.number}`} /> : null}
        {open && sh.status !== 'submitted' ? <Button title="Save Correction" variant="outline" onPress={correct} loading={busy === `c-${sh.id}`} testID={`ms-correct-${sh.number}`} /> : null}
        {sh.status === 'client_verified' ? <Button title="Approve" icon="check" variant="outline" onPress={() => act('a', async () => setWarning((await billingApi.sheetAction(projectId, sh.id, { action: 'approve' })).warning ?? null))} testID={`ms-approve-${sh.number}`} /> : null}
        <Button title="PDF" icon="download" variant="ghost" onPress={() => run(`p-${sh.id}`, async () => openPrint((await billingApi.sheetPrintLink(projectId, sh.id)).url))} testID={`ms-print-${sh.number}`} />
        {sh.status !== 'rejected' ? <Button title="Add Photo" icon="camera" variant="ghost" onPress={() => run(`f-${sh.id}`, async () => { const f = await pickAttachment(); if (f) await billingApi.addSheetFile(projectId, sh.id, f); })} testID={`ms-attach-${sh.number}`} /> : null}
      </View>
      <AttachmentList items={sh.attachments} onError={onError} fetchFile={(a) => billingApi.sheetFile(projectId, sh.id, a)} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  grow: { flex: 1, minWidth: 180 },
  fix: { width: 160 },
  check: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  pick: { color: colors.primary, fontWeight: '600' },
  b: { fontWeight: '600' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  warn: { fontSize: 14, lineHeight: 19, color: '#8A3F0C' },
});
