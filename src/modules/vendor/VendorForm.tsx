import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FormGrid } from '../../shared/ui/page';
import { ApiError } from '../../shared/api/apiClient';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { ErrorBanner } from '../../shared/ui/Banner';
import { colors, spacing } from '../../shared/designSystem';
import { vendorApi } from './api/vendorApi';
import type { Vendor, VendorInput } from './types';

const FIELDS = ['name', 'contactPerson', 'phone', 'email', 'gstin', 'pan', 'address', 'city', 'state', 'paymentTerms', 'paymentTermsDays', 'category', 'materials', 'accountName', 'bankName', 'ifsc', 'accountNumber'] as const;
type Key = (typeof FIELDS)[number];
type Form = Record<Key, string>;
const BANK: Key[] = ['accountName', 'bankName', 'ifsc', 'accountNumber'];

// The words of a saved supplier for the boxes. Bank details stay empty: the list shows only a part of them.
const wordsOf = (v?: Vendor) => Object.fromEntries(FIELDS.map((k) => [k, !v || (BANK as string[]).includes(k) ? '' : k === 'materials' ? v.materials.join(', ') : String(v[k as keyof Vendor] ?? '')])) as Form;

// Adds a supplier, or changes one (existing).
export function VendorForm({ existing, onSaved, onCancel }: { existing?: Vendor; onSaved: (v: Vendor) => void; onCancel: () => void }) {
  const [form, setForm] = useState<Form>(wordsOf(existing));
  const [errors, setErrors] = useState<Partial<Form>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: Key) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const field = (k: Key, labelText: string, extra: object = {}) => (
    <TextField key={k} label={labelText} testID={`vf-${k}`} value={form[k]} onChangeText={set(k)} error={errors[k]} {...extra} />
  );

  const save = async () => {
    if (form.name.trim().length < 2) return setErrors({ name: 'Enter the supplier name' });
    const days = form.paymentTermsDays.trim() ? Number(form.paymentTermsDays.trim()) : null;
    if (days !== null && !(Number.isInteger(days) && days >= 0 && days <= 365)) return setErrors({ paymentTermsDays: 'Whole days, 0 to 365' });
    const before = wordsOf(existing);
    const emptied = FIELDS.find((k) => k !== 'materials' && k !== 'paymentTermsDays' && before[k] && !form[k].trim());
    if (emptied) return setErrors({ [emptied]: 'Write the new value. It cannot be left empty once saved' });
    setBusy(true);
    setError('');
    try {
      const t = (k: Key) => form[k].trim() || undefined;
      const bank = Object.fromEntries(BANK.map((k) => [k, t(k)]).filter(([, v]) => v));
      const body: VendorInput = {
        name: form.name.trim(), contactPerson: t('contactPerson'), phone: t('phone'), email: t('email'), gstin: t('gstin'), pan: t('pan'), address: t('address'),
        city: t('city'), state: t('state'), paymentTerms: t('paymentTerms'), paymentTermsDays: days, category: t('category'),
        materials: form.materials.split(',').map((m) => m.trim()).filter(Boolean),
        ...(Object.keys(bank).length ? { bank } : {}),
        // The main contact is one of the saved contacts too, so both change together.
        ...(existing?.contacts.length ? { contacts: existing.contacts.map((c) => ({ name: (c.isPrimary && t('contactPerson')) || c.name, role: c.role ?? undefined, phone: (c.isPrimary ? t('phone') : c.phone) ?? undefined, email: (c.isPrimary ? t('email') : c.email) ?? undefined, isPrimary: c.isPrimary })) } : {}),
      };
      onSaved(existing ? await vendorApi.update(existing.id, body) : await vendorApi.create(body));
    } catch (e) {
      if (e instanceof ApiError) {
        const fe: Partial<Form> = {};
        e.details.forEach((d) => { fe[d.field.replace(/^bank\./, '') as Key] = d.message; });
        setErrors(fe);
        setError(e.message);
      } else setError('Something went wrong');
      setBusy(false);
    }
  };

  return (
    <View style={styles.box} testID="vendor-form">
      {error ? <ErrorBanner message={error} /> : null}
      <FormGrid>
        {field('name', 'Supplier Name')}{field('contactPerson', 'Contact Person')}
        {field('phone', 'Phone', { keyboardType: 'phone-pad' })}{field('email', 'E-mail', { keyboardType: 'email-address', autoCapitalize: 'none' })}
        {field('materials', 'Sells', { placeholder: 'Copper pipe, ducting' })}{field('category', 'Kind Of Supplier', { placeholder: 'Ducting' })}
        {field('gstin', 'GST Number', { autoCapitalize: 'characters' })}{field('pan', 'PAN', { autoCapitalize: 'characters' })}
        {field('address', 'Address')}{field('city', 'City')}
        {field('state', 'State')}{field('paymentTerms', 'Payment', { placeholder: '30 days after delivery' })}
        {field('paymentTermsDays', 'Days To Pay', { keyboardType: 'number-pad', placeholder: '30' })}
      </FormGrid>
      <Text style={styles.sub}>{existing?.bank?.accountNumber ? `Bank details are saved (${existing.bank.accountNumber}). Fill these only to change them.` : 'Bank details. Only accounts can see the full number.'}</Text>
      <FormGrid>{field('accountName', 'Account Name')}{field('bankName', 'Bank')}{field('ifsc', 'IFSC', { autoCapitalize: 'characters' })}{field('accountNumber', 'Account Number', { keyboardType: 'number-pad' })}</FormGrid>
      <View style={styles.row}>
        <Button title="Cancel" variant="outline" onPress={onCancel} />
        <Button title="Save Supplier" onPress={save} loading={busy} testID="vf-save" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  sub: { fontSize: 14, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
});
