import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid, Panel } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { errText } from '../../inventory/ui';
import { styles } from '../../procurement/ui';
import { vendorApi } from '../api/vendorApi';
import type { VendorContact } from '../types';

type Draft = { name: string; role: string; phone: string; email: string };
const EMPTY: Draft = { name: '', role: '', phone: '', email: '' };
const toInput = (c: VendorContact) => ({ name: c.name, role: c.role ?? undefined, phone: c.phone ?? undefined, email: c.email ?? undefined, isPrimary: c.isPrimary });

// Several contacts per supplier (2A.1); the primary one is used on RFQs and purchase orders.
export function VendorContacts({ vendorId, contacts, onChanged }: { vendorId: string; contacts: VendorContact[]; onChanged: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (next: VendorContact[]) => {
    setBusy(true); setProblem('');
    try { await vendorApi.update(vendorId, { contacts: next.map(toInput) }); setDraft(null); onChanged(); } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };
  const add = () => {
    if (!draft || !draft.name.trim()) return setProblem('Enter the contact name');
    return save([...contacts, { name: draft.name.trim(), role: draft.role.trim() || null, phone: draft.phone.trim() || null, email: draft.email.trim() || null, isPrimary: contacts.length === 0 }]);
  };
  const set = (k: keyof Draft) => (v: string) => setDraft((d) => ({ ...(d ?? EMPTY), [k]: v }));

  return (
    <Panel title="All Contacts" right={<Button title="Add Contact" variant="outline" onPress={() => setDraft(EMPTY)} testID="contact-add" />} testID="vendor-contacts">
      {problem && !draft ? <Text style={styles.danger} testID="contact-problem">{problem}</Text> : null}
      {contacts.length === 0 ? <Text style={styles.muted}>No contacts yet.</Text> : null}
      {contacts.map((c, i) => (
        <View key={`${c.name}-${i}`} style={styles.row} testID={`contact-${c.name}`}>
          <View style={styles.cell}><Text style={styles.title}>{c.name}</Text><Text style={styles.muted}>{[c.role, c.phone, c.email].filter(Boolean).join(', ')}</Text></View>
          {c.isPrimary ? <StatusChip label="Main" tone="info" /> : <Button title="Make Main" variant="outline" onPress={() => void save(contacts.map((x, j) => ({ ...x, isPrimary: j === i })))} testID={`contact-primary-${c.name}`} />}
          {contacts.length > 1 ? <Button title="Remove" variant="outline" onPress={() => void save(contacts.filter((_, j) => j !== i))} testID={`contact-remove-${c.name}`} /> : null}
        </View>
      ))}
      {draft ? (
        <Dialog title="Add Contact" onClose={() => setDraft(null)} footer={<><Button title="Cancel" variant="outline" onPress={() => setDraft(null)} /><Button title="Save Contact" onPress={() => void add()} loading={busy} testID="contact-save" /></>}>
          {problem ? <Text style={styles.danger} testID="contact-problem">{problem}</Text> : null}
          <FormGrid>
            <TextField label="Name" value={draft.name} onChangeText={set('name')} testID="contact-name" />
            <TextField label="Work" value={draft.role} onChangeText={set('role')} placeholder="Sales, accounts" testID="contact-role" />
            <TextField label="Phone" value={draft.phone} onChangeText={set('phone')} keyboardType="phone-pad" testID="contact-phone" />
            <TextField label="E-mail" value={draft.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" testID="contact-email" />
          </FormGrid>
        </Dialog>
      ) : null}
    </Panel>
  );
}
