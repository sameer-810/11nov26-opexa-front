import { useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { ErrorBanner } from '../../shared/ui/Banner';
import { Panel } from '../../shared/ui/page';
import { TextField } from '../../shared/ui/TextField';
import { errText } from '../inventory/ui';
import { clientApi, type Client, type ClientInput } from './clientApi';

export const blankClient: ClientInput = { name: '', companyName: '', gstNumber: '', clientPoNumber: '', address: '' };
export const clientProblem = (c: ClientInput) => (c.name.trim().length < 2 || c.companyName.trim().length < 2 ? 'Write the client name and the company name' : '');

// Add a client without leaving the page you are on.
export function NewClientPanel({ onAdded }: { onAdded: (c: Client) => void }) {
  const [form, setForm] = useState(blankClient);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (k: keyof ClientInput) => (v: string) => setForm((x) => ({ ...x, [k]: v }));
  const add = async () => {
    const wrong = clientProblem(form);
    setProblem(wrong);
    if (wrong) return;
    setBusy(true);
    try { onAdded(await clientApi.create(form)); setForm(blankClient); } catch (e) { setProblem(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Panel title="New Client" footer={<Button title="Add Client" variant="outline" onPress={add} loading={busy} testID="pf-create-client" />}>
      {problem ? <ErrorBanner message={problem} testID="new-client-problem" /> : null}
      <TextField label="Name" value={form.name} onChangeText={set('name')} testID="new-client-name" />
      <TextField label="Company Name" value={form.companyName} onChangeText={set('companyName')} testID="new-client-company" />
      <TextField label="GST Number" value={form.gstNumber} onChangeText={set('gstNumber')} placeholder="Optional" testID="new-client-gst" />
      <TextField label="Office Address" value={form.address} onChangeText={set('address')} placeholder="Optional" testID="new-client-address" />
    </Panel>
  );
}
