import { useState } from 'react';
import { Platform, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { useAction } from '../../inventory/ui';
import { DateBox, isDate } from '../../procurement/components/DateBox';
import { styles } from '../../procurement/ui';
import { vendorApi } from '../api/vendorApi';

// Upload a supplier document (GST certificate, trade licence…) with an optional expiry date.
export function VendorDocumentUpload({ vendorId, onUploaded }: { vendorId: string; onUploaded: () => void }) {
  const [label, setLabel] = useState('');
  const [until, setUntil] = useState('');
  const { busy, problem, run } = useAction(() => { setLabel(''); setUntil(''); onUploaded(); });
  const pick = () => run('doc', async () => {
    if (until.trim() && !isDate(until.trim())) throw new Error('Choose the date from the calendar');
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    await vendorApi.addDocument(vendorId, { uri: a.uri, name: a.name, mimeType: a.mimeType, file: Platform.OS === 'web' ? a.file : undefined }, label.trim(), until.trim());
  });
  return (
    <View style={styles.list}>
      {problem ? <ErrorBanner message={problem} testID="vendor-doc-problem" /> : null}
      <FormGrid>
        <TextField label="Name Of The Paper" value={label} onChangeText={setLabel} placeholder="GST certificate" testID="vendor-doc-label" />
        <DateBox label="Good Till (Optional)" value={until} onChange={setUntil} testID="vendor-doc-until" />
      </FormGrid>
      <View style={styles.end}><Button title="Choose File" icon="upload" variant="outline" onPress={pick} loading={busy === 'doc'} testID="vendor-doc-upload" /></View>
    </View>
  );
}
