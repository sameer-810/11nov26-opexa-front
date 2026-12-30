import { useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import type { RootStackParamList } from '../../../navigation/types';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Lines } from '../../../shared/ui/page';
import { procurementApi } from '../api/procurementApi';
import { label, type FollowUp, type ProcurementPo } from '../types';
import { History, Section, errorText, styles } from '../ui';
import { FollowUpForm } from './FollowUpForm';
import { RevisionForm } from './RevisionForm';
import { SupplierInvoiceForm } from './SupplierInvoiceForm';
import { useIsOwner } from '../../../shared/useIsOwner';

const reminderText = (f: FollowUp) => [
  f.reminderMode === 'repeating' ? `Every ${f.repeatMinutes} minutes` : f.reminderMode === 'scheduled' ? `Once, ${formatDateTime(f.scheduledAt)}` : 'No reminder',
  f.reminderMode === 'none' ? '' : label(f.reminderStatus).toLowerCase(), f.nextReminderAt ? `next ${formatDateTime(f.nextReminderAt)}` : '', f.lastNotificationAt ? `last sent ${formatDateTime(f.lastNotificationAt)}` : '',
].filter(Boolean).join(', ');
const changeText = (v: unknown) => String(v ?? 'none').slice(0, 10);

// The rest of an order, under its main page: amounts, changes, the supplier's bill, reminders of calls and history.
export function PoProcurementPanel({ po, onChanged }: { po: ProcurementPo; onChanged: () => void }) {
  const owner = useIsOwner();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const [mode, setMode] = useState<'' | 'revise' | 'followup' | 'invoice'>('');
  const [editing, setEditing] = useState<FollowUp | null>(null);
  const [problem, setProblem] = useState('');
  const close = () => { setMode(''); setEditing(null); };
  const done = () => { close(); onChanged(); };
  const act = (f: FollowUp, action: 'acknowledge' | 'cancel') => () => void procurementApi.reminderAction(f.id, action).then(done).catch((e) => setProblem(errorText(e)));
  const live = po.status === 'issued';

  return (
    <View style={styles.list} testID="po-procurement">
      {problem ? <ErrorBanner message={problem} /> : null}
      <Section title="Amount And Changes" right={(
        <View style={styles.end}>
          {live && !po.pendingRevisionId ? <Button title="Change Order" variant="outline" onPress={() => setMode('revise')} testID="po-revise" /> : null}
          {live ? <Button title="Add Message" variant="outline" onPress={() => setMode('followup')} testID="po-followup" /> : null}
          {live || po.status === 'closed' ? <Button title="Add Supplier Bill" variant="outline" onPress={() => setMode('invoice')} testID="po-invoice" /> : null}
        </View>
      )}>
        {po.pendingRevisionId ? <Text style={styles.warn}>A change is waiting for approval.{owner ? '' : ' All levels above got the message, one of them approves.'}</Text> : null}
        <Lines items={[
          { label: 'Request', value: po.requisitionNumbers.join(', ') },
          ...(po.rfqNumber ? [{ label: 'Quotes', value: po.rfqNumber }] : []),
          { label: 'Before GST', value: formatMoney(po.taxable) },
          { label: po.igst ? 'IGST' : 'CGST and SGST', value: formatMoney(po.gst) },
          ...(po.freight ? [{ label: 'Transport', value: formatMoney(po.freight) }] : []),
          { label: 'Total', value: formatMoney(po.total) },
          { label: 'At site', value: label(po.receiptStatus), testID: 'po-receipt-status' },
          ...po.lines.filter((l) => l.cancelledQty).map((l) => ({ label: `${l.description}, not needed any more`, value: `${formatNumber(l.cancelledQty)} ${l.unit}` })),
          ...po.revisions.map((r) => ({ label: `Change ${r.revisionNo}: ${r.reason}`, sub: r.changes.map((c) => `${label(c.field)}: ${changeText(c.from)} to ${changeText(c.to)}`).join('; '), value: label(r.status) })),
        ]} />
      </Section>
      {po.followUps.length ? (
        <Section title="Reminders Of Calls">
          {po.followUps.map((f) => (
            <View key={f.id} style={styles.list}>
              <View><Text style={styles.title}>{f.remarks}</Text><Text style={styles.muted}>{[f.responsible.name, f.nextFollowUpDate ? `call again ${formatDate(f.nextFollowUpDate)}` : '', reminderText(f)].filter(Boolean).join('. ')}</Text></View>
              <View style={styles.row}>
                <Button title="Change Reminder" variant="outline" onPress={() => setEditing(f)} testID={`fu-edit-${f.id}`} />
                {f.reminderStatus === 'active' ? <><Button title="I Have Seen It" variant="outline" onPress={act(f, 'acknowledge')} /><Button title="Stop Reminder" variant="outline" onPress={act(f, 'cancel')} /></> : null}
              </View>
            </View>
          ))}
        </Section>
      ) : null}
      <History rows={po.history} />
      {mode === 'revise' ? <Dialog title={`Change ${po.number}`} width={760} onClose={close}><RevisionForm po={po} onSaved={done} onCancel={close} /></Dialog> : null}
      {mode === 'followup' ? <Dialog title="Call Or Message" width={640} onClose={close}><FollowUpForm purchaseOrderId={po.id} onSaved={done} onCancel={close} /></Dialog> : null}
      {editing ? <Dialog title="Call Or Message" width={640} onClose={close}><FollowUpForm purchaseOrderId={po.id} existing={editing} onSaved={done} onCancel={close} /></Dialog> : null}
      {mode === 'invoice' ? <Dialog title={`Supplier Bill For ${po.number}`} width={860} onClose={close}><SupplierInvoiceForm po={po} onSaved={(inv) => { done(); navigation.navigate('SupplierInvoiceDetail', { id: inv.id }); }} onCancel={close} /></Dialog> : null}
    </View>
  );
}
