import { StyleSheet, Text } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { Panel, Row } from '../../../shared/ui/page';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { Strip } from '../../project/components/BoqFrame';
import type { Revision } from '../../projectFinance/projectFinanceApi';

type Line = { key: string; name: string; was: string; asked: string; amount: number | null };
export const SHEET_STATUS: Record<string, { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }> = {
  draft: { label: 'Draft', tone: 'neutral' }, pending_approval: { label: 'Waiting', tone: 'warning' }, applied: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' }, sent_back: { label: 'Sent Back', tone: 'warning' },
};
export const sheetChangeTitle = (r: Revision) => `BOQ Change ${String(r.revisionNo).padStart(2, '0')}`;
export const refused = (r: Revision) => r.status === 'rejected' || r.status === 'sent_back';

const num = (x: unknown) => (typeof x === 'number' ? x : null);
const worth = (x: Record<string, unknown> | null) => { const q = num(x?.quantity); const r = num(x?.rate); return q === null || r === null ? null : q * r; };
const said = (x: Record<string, unknown> | null, withRate: boolean) => (x ? `${formatNumber(num(x.quantity) ?? 0)} ${String(x.unit ?? '')}${withRate && num(x.rate) !== null ? ` at ${formatMoney(num(x.rate) ?? 0)}` : ''}`.trim() : 'New');
const linesOf = (r: Revision): Line[] => r.changes.map((c, i) => {
  const after = { ...(c.before ?? {}), ...c.after };
  const now = worth(after);
  const priced = Boolean(c.before) && num(c.before?.rate) !== num(after.rate);
  return { key: String(i), name: `${String(after.serialNo ?? '')} ${String(after.description ?? '')}`.trim(), was: said(c.before, priced), asked: said(after, priced), amount: now === null ? null : now - (c.before ? worth(c.before) ?? 0 : 0) };
});

// The answer to one change typed in the BOQ sheet. The lines are sent and answered together, so they share the answer and its reason.
export function SheetChange({ r }: { r: Revision }) {
  const lines = linesOf(r);
  const st = SHEET_STATUS[r.status] ?? { label: r.status.replace(/_/g, ' '), tone: 'neutral' as const };
  const no = refused(r);
  const many = `${lines.length} line${lines.length === 1 ? '' : 's'}`;
  const cols: Column<Line>[] = [
    { key: 'name', label: 'BOQ Line', width: 280, render: (l) => l.name },
    { key: 'was', label: 'Was', width: 110, align: 'right', render: (l) => l.was },
    { key: 'asked', label: 'Asked', width: 110, align: 'right', render: (l) => l.asked },
    { key: 'amount', label: 'Amount', width: 120, align: 'right', hidden: lines.every((l) => l.amount === null), render: (l) => (l.amount === null ? '—' : formatMoney(l.amount)) },
    { key: 'answer', label: 'Answer', width: 130, csv: () => st.label, render: () => <StatusChip label={st.label} tone={st.tone} /> },
    { key: 'why', label: 'Reason From The Approver', width: 300, csv: () => r.decision?.comment || '—', render: () => <Text style={no && r.decision?.comment ? styles.b : styles.text}>{r.decision?.comment || '—'}</Text> },
  ];
  return (
    <>
      <Strip testID="boq-change-facts" items={[
        { label: 'Sent By', value: `${r.requestedBy ?? '—'}, ${formatDate(r.createdAt)}` },
        { label: 'Lines Sent', value: String(lines.length) },
        { label: 'Approved', value: String(r.status === 'applied' ? lines.length : 0), tone: r.status === 'applied' ? 'good' : undefined },
        { label: 'Rejected', value: String(no ? lines.length : 0), tone: no ? 'bad' : undefined },
      ]} />
      <DataTable columns={cols} rows={lines} keyOf={(l) => l.key} exportName={sheetChangeTitle(r)} testID="boq-change-lines"
        phoneRow={(l) => ({ title: l.name, sub: `Was ${l.was}, asked ${l.asked}${r.decision?.comment ? `. ${r.decision.comment}` : ''}`, right: <StatusChip label={st.label} tone={st.tone} /> })} />
      <Row>
        <Panel title="Why It Was Asked" style={styles.half}><Text style={styles.text}>{r.reason}</Text></Panel>
        {r.status === 'applied' ? <Panel title="Approved Lines" style={styles.half}><Text style={styles.text}>The BOQ now has {lines.length === 1 ? 'this line' : `these ${many}`} as asked{r.decision?.by ? `. Approved by ${r.decision.by}` : ''}.</Text></Panel>
          : no ? <Panel title="Rejected Lines" style={styles.half}><Text style={styles.text}>Read the reason, correct {lines.length === 1 ? 'this line' : `these ${many}`} in the BOQ and send again. The approved BOQ stays as it was.</Text></Panel>
            : <Panel title="Waiting For Approval" style={styles.half}><Text style={styles.text}>Sent to all levels above. The approved BOQ stays as it is until one of them approves.</Text></Panel>}
      </Row>
    </>
  );
}

const styles = StyleSheet.create({
  half: { flexGrow: 1, flexBasis: 280 },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  b: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
});
