import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { formatDate, formatMoney } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { TextField } from '../../../shared/ui/TextField';
import { AttachmentList, pickAttachment } from '../../requisition/components/Attachments';
import { s, useAction, useData } from '../../inventory/ui';
import { STAGE_LABEL, SUB_TYPE, subcontractApi, type Contact, type SubType } from '../subcontractApi';

type Props = NativeStackScreenProps<RootStackParamList, 'SubcontractorDetail'>;

// P4: the subcontractor file - type and contacts, documents, agreements and work orders, money position, history.
export function SubcontractorDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const manager = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.PURCHASE_MANAGE);
  const fetcher = useCallback(() => subcontractApi.subcontractor(id), [id]);
  const { data, error, reload } = useData(fetcher);
  const { busy, problem, run, setProblem } = useAction(() => void reload());
  const [contact, setContact] = useState<Contact>({ name: '', role: '', phone: '', email: '' });
  const [label, setLabel] = useState('');
  const back = () => navigation.navigate('Subcontract');
  const upload = () => run('doc', async () => { const f = await pickAttachment(); if (f) { await subcontractApi.addSubcontractorDocument(id, f, label.trim() || undefined); setLabel(''); } });
  const addContact = () => run('contact', async () => {
    if (contact.name.trim().length < 2) throw new Error('Enter the contact name');
    await subcontractApi.updateSubcontractor(id, { contacts: [...(data?.contacts ?? []), { name: contact.name.trim(), role: contact.role?.trim() || undefined, phone: contact.phone?.trim() || undefined, email: contact.email?.trim() || undefined }] });
    setContact({ name: '', role: '', phone: '', email: '' });
  });
  const removeContact = (i: number) => run(`rm-${i}`, () => subcontractApi.updateSubcontractor(id, { contacts: (data?.contacts ?? []).filter((_, j) => j !== i) }));
  const P = data?.position;
  return (
    <AppScreen title={data ? `${data.code} · ${data.name}` : 'Subcontractor'} subtitle={data ? `${SUB_TYPE[data.type]}${data.gstin ? ` · GSTIN ${data.gstin}` : ''}${data.isActive ? '' : ' · inactive'}` : undefined} onBack={back} testID="sub-detail" crumbs={[{ label: 'Subcontractors', onPress: back }, { label: data?.name ?? '…' }]}>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {problem ? <ErrorBanner message={problem} /> : null}
      {data && P ? (
        <View style={s.list}>
          <View style={s.row}>
            {[['Work orders', String(P.workOrders)], ['Ordered', formatMoney(P.orderedValue)], ['Certified', formatMoney(P.certifiedGross)], ['Paid', formatMoney(P.paid)], ['Outstanding', formatMoney(P.outstanding)], ['Retention held', formatMoney(P.retentionHeld)]].map(([l, v]) => (
              <View key={l} style={[s.card, s.cell]} testID={`sub-kpi-${l}`}><Text style={s.number}>{v}</Text><Text style={s.muted}>{l}</Text></View>
            ))}
          </View>
          {manager ? (
            <View style={s.row}>
              <ChoiceChips label="Type" options={(Object.keys(SUB_TYPE) as SubType[]).map((v) => ({ value: v, label: SUB_TYPE[v] }))} value={data.type} onChange={(v) => void run('type', () => subcontractApi.updateSubcontractor(id, { type: v as SubType }))} testID="sub-type" />
              <Button title={data.isActive ? 'Deactivate' : 'Reactivate'} variant="ghost" onPress={() => run('active', () => subcontractApi.updateSubcontractor(id, { isActive: !data.isActive }))} testID="sub-active" />
            </View>
          ) : null}

          <Text style={s.title}>Contacts</Text>
          {data.contacts.map((c, i) => (
            <View key={`${c.name}-${i}`} style={s.row} testID={`sub-contact-${i}`}>
              <Text style={[s.muted, s.cell]}>{c.name}{c.role ? ` · ${c.role}` : ''}{c.phone ? ` · ${c.phone}` : ''}{c.email ? ` · ${c.email}` : ''}</Text>
              {manager ? <Button title="Remove" variant="ghost" onPress={() => removeContact(i)} /> : null}
            </View>
          ))}
          {!data.contacts.length ? <Text style={s.muted}>{data.contactPerson || data.phone ? `${data.contactPerson || ''} ${data.phone || ''}`.trim() : 'No contacts yet.'}</Text> : null}
          {manager ? (
            <View style={s.form}>
              <View style={s.row}>
                <View style={s.cell}><TextField label="Name" value={contact.name} onChangeText={(v) => setContact({ ...contact, name: v })} testID="sub-c-name" /></View>
                <View style={s.cell}><TextField label="Role" value={contact.role ?? ''} onChangeText={(v) => setContact({ ...contact, role: v })} testID="sub-c-role" /></View>
                <View style={s.cell}><TextField label="Phone" value={contact.phone ?? ''} onChangeText={(v) => setContact({ ...contact, phone: v })} keyboardType="phone-pad" testID="sub-c-phone" /></View>
                <View style={s.cell}><TextField label="Email" value={contact.email ?? ''} onChangeText={(v) => setContact({ ...contact, email: v })} autoCapitalize="none" testID="sub-c-email" /></View>
              </View>
              <Button title="Add contact" variant="outline" onPress={addContact} loading={busy === 'contact'} testID="sub-c-add" style={s.self} />
            </View>
          ) : null}

          <Text style={s.title}>Documents</Text>
          <AttachmentList items={data.documents.map((d) => ({ ...d, name: d.label ? `${d.label} · ${d.name}` : d.name }))} onError={setProblem} fetchFile={(a) => subcontractApi.subcontractorDocument(id, a.id)} />
          {!data.documents.length ? <Text style={s.muted}>No documents yet (GST, PAN, agreement copies, licences).</Text> : null}
          {manager ? (
            <View style={s.row}>
              <View style={s.cell}><TextField label="Document label (e.g. GST certificate)" value={label} onChangeText={setLabel} testID="sub-doc-label" /></View>
              <Button title="Upload document" variant="outline" onPress={upload} loading={busy === 'doc'} testID="sub-doc-upload" />
            </View>
          ) : null}

          <Text style={s.title}>Agreements and work orders</Text>
          {data.agreements.map((a) => <Text key={a.id} style={s.muted}>{a.number} · {a.title} · retention {a.retentionPct}% · {a.status}</Text>)}
          {data.workOrders.map((w) => (
            <View key={w.id} style={s.row}>
              <Text style={s.number} onPress={() => navigation.navigate('SubcontractWorkOrder', { id: w.id })} testID={`sub-wo-${w.number}`}>{w.number}</Text>
              <StatusChip label={w.stage === 'final' ? w.status.replace('_', ' ') : STAGE_LABEL[w.stage]} tone={w.status === 'approved' ? 'success' : w.status === 'draft' ? 'info' : 'warning'} />
              <Text style={s.muted}>{formatMoney(w.value)}</Text>
            </View>
          ))}
          {!data.workOrders.length ? <Text style={s.muted}>No work orders yet.</Text> : null}

          <Text style={s.title}>History</Text>
          {data.history.map((h, i) => <Text key={i} style={s.muted} testID={`sub-hist-${i}`}>{formatDate(h.at)} · {h.action.replace(/_/g, ' ')} · {h.by}{h.remarks ? ` · ${h.remarks}` : ''}{h.changes.length ? ` · ${h.changes.map((c) => `${c.field}: ${String(c.old ?? '—')} → ${String(c.new ?? '—')}`).join(', ')}` : ''}</Text>)}
        </View>
      ) : null}
    </AppScreen>
  );
}
