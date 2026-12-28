import { useState } from 'react';
import { errText } from '../../inventory/ui';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, WideField } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { invoiceApi, type Billing } from '../invoiceApi';
import { CompanyLogo } from './CompanyLogo';

const FIELDS: [Exclude<keyof Billing, 'hasLogo' | 'address' | 'terms'>, string][] = [['legalName', 'Company legal name'], ['gstin', 'Our GSTIN'], ['state', 'State'], ['email', 'Email'], ['bankName', 'Bank'], ['bankAccount', 'Account number'], ['ifsc', 'IFSC'], ['invoicePrefix', 'Bill number starts with']];

// What is printed on every bill: our name, address, GSTIN, bank account, terms and logo.
export function CompanyBillDetails({ billing: saved, onSaved, onClose }: { billing: Billing; onSaved: (b: Billing) => void; onClose: () => void }) {
  const [billing, setBilling] = useState(saved);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (k: Exclude<keyof Billing, 'hasLogo'>, label: string) => <TextField key={k} label={label} value={billing[k]} onChangeText={(v) => setBilling({ ...billing, [k]: v })} testID={`bill-${k}`} />;
  const save = async () => {
    setError('');
    setBusy(true);
    try {
      onSaved(await invoiceApi.setBilling(billing));
      onClose();
    } catch (e) { setError(errText(e)); }
    setBusy(false);
  };
  return (
    <Dialog title="Company Details On Bills" help="Printed on every bill we send." onClose={onClose} width={760} testID="bill-dialog"
      footer={<><Button title="Close" variant="outline" onPress={onClose} testID="bill-close" /><Button title="Save" onPress={save} loading={busy} testID="bill-save" /></>}>
      <FormGrid>
        {FIELDS.map(([k, label]) => field(k, label))}
        <WideField>{field('address', 'Address')}</WideField>
        <WideField>{field('terms', 'Terms printed on the bill')}</WideField>
      </FormGrid>
      <CompanyLogo billing={billing} onChange={setBilling} />
      {error ? <ErrorBanner message={error} /> : null}
    </Dialog>
  );
}
