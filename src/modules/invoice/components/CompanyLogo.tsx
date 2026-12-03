import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { ApiError } from '../../../shared/api/apiClient';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, spacing } from '../../../shared/designSystem';
import { invoiceApi, type Billing } from '../invoiceApi';

// Company logo for every print (challan, material request, PO, ...): PNG, JPG or WebP, at most 300 KB.
export function CompanyLogo({ billing, onChange }: { billing: Billing; onChange: (b: Billing) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<Billing | undefined>) => {
    setBusy(true);
    setError('');
    try {
      const b = await fn();
      if (b) onChange(b);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const upload = () => act(async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['image/png', 'image/jpeg', 'image/webp'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return undefined;
    const a = res.assets[0];
    const file = Platform.OS === 'web' && a.file ? a.file : { uri: a.uri, name: a.name, type: a.mimeType ?? 'image/png' };
    return invoiceApi.setLogo({ name: a.name, file });
  });
  return (
    <View style={styles.box} testID="company-logo">
      <Text style={styles.text}>{billing.hasLogo ? 'Logo uploaded: it prints on challans, material requests, purchase orders and other documents.' : 'No logo yet. Upload one to print it on every document.'}</Text>
      {error ? <ErrorBanner message={error} /> : null}
      <View style={styles.row}>
        <Button title={billing.hasLogo ? 'Replace logo' : 'Upload logo'} variant="outline" onPress={upload} loading={busy} testID="logo-upload" />
        {billing.hasLogo ? <Button title="Remove logo" variant="ghost" onPress={() => act(invoiceApi.removeLogo)} testID="logo-remove" /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  text: { fontSize: 14, color: colors.text },
});
