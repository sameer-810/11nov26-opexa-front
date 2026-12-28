import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../shared/api/apiClient';
import { colors } from '../../shared/designSystem';
import { saveBlob } from '../../shared/download';
import { formatDateTime } from '../../shared/format';
import { Button } from '../../shared/ui/Button';
import { pickImage } from '../requisition/components/Attachments';
import type { PickedFile } from '../requisition/api/requisitionApi';
import { driveApi, type DriveDoc } from './driveApi';

// Photos of one record of a project. They are kept in the project's Documents, under Site Photos.
export type PhotoOf = { projectId: string; type: 'usage' | 'lot' | 'return' | 'test' | 'service_ticket'; id: string; label: string };

const photosOf = async (o: PhotoOf) => (await api<{ documents: DriveDoc[] }>(`/projects/${o.projectId}/documents?linkedType=${o.type}&linkedId=${o.id}`)).documents;

async function addPhoto(o: PhotoOf, file: PickedFile, n = 0) {
  const f = new FormData();
  f.append('file', file.file as Blob);
  f.append('folder', 'Site photos');
  // Two documents of a folder cannot share a title.
  f.append('title', `${o.label.slice(0, 110)}, ${formatDateTime(new Date().toISOString())}, ${Date.now().toString(36)}${n}`);
  f.append('linkedType', o.type);
  f.append('linkedId', o.id);
  f.append('linkedLabel', o.label.slice(0, 120));
  await driveApi.upload(o.projectId, f);
}

// After the record is saved: how many of the chosen photos could not be sent.
export async function sendPhotos(o: PhotoOf, files: PickedFile[]) {
  let failed = 0;
  for (const [n, f] of files.entries()) await addPhoto(o, f, n).catch(() => { failed += 1; });
  return failed;
}

// In a form that is not saved yet: photos are chosen now and sent after the save.
export function PhotoPick({ label = 'Photo', files, onChange, testID }: { label?: string; files: PickedFile[]; onChange: (f: PickedFile[]) => void; testID: string }) {
  const add = async () => { const f = await pickImage(); if (f) onChange([...files, f]); };
  return (
    <View style={styles.box} testID={testID}>
      <Text style={styles.label}>{label}</Text>
      {files.map((f, i) => (
        <View key={`${f.name}${i}`} style={styles.row}><Text style={styles.text} numberOfLines={1}>{f.name}</Text><Button title="Remove" variant="ghost" onPress={() => onChange(files.filter((_, x) => x !== i))} testID={`${testID}-remove-${i + 1}`} /></View>
      ))}
      <Button title={files.length ? 'Add Another Photo' : 'Add A Photo'} icon="camera" variant="outline" onPress={() => void add()} testID={`${testID}-add`} />
    </View>
  );
}

// On a saved record. Hidden for a person who cannot open this project's documents.
export function PhotoBox({ of, label = 'Photos', canAdd = true, testID }: { of: PhotoOf; label?: string; canAdd?: boolean; testID: string }) {
  const { projectId, type, id, label: about } = of;
  const [photos, setPhotos] = useState<DriveDoc[] | null>(null);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const load = useCallback(() => photosOf({ projectId, type, id, label: about }).then(setPhotos, () => setPhotos(null)), [projectId, type, id, about]);
  useEffect(() => { void load(); }, [load]);
  if (!photos || (!canAdd && !photos.length)) return null;

  const run = async (key: string, fn: () => Promise<void>, sorry: string) => {
    setBusy(key);
    setProblem('');
    try { await fn(); } catch (e) { setProblem(e instanceof Error && e.message ? e.message : sorry); }
    setBusy('');
  };
  const add = async () => {
    const f = await pickImage();
    if (f) await run('add', async () => { await addPhoto(of, f); await load(); }, 'The photo could not be added');
  };
  const see = (d: DriveDoc) => run(d.id, async () => { const v = d.versions[d.versions.length - 1]; if (!saveBlob(await driveApi.file(projectId, d.id, v.version), v.name)) setProblem('Open this on the web to see the photo.'); }, 'The photo could not be opened');
  return (
    <View style={styles.box} testID={testID}>
      <Text style={styles.label}>{label}{photos.length ? `, ${photos.length}` : ''}</Text>
      {photos.map((d) => {
        const v = d.versions[d.versions.length - 1];
        return <View key={d.id} style={styles.row}><Text style={styles.text} numberOfLines={2}>{formatDateTime(v?.at)}</Text><Button title="See" variant="ghost" onPress={() => void see(d)} loading={busy === d.id} /></View>;
      })}
      {canAdd ? <Button title={photos.length ? 'Add Another Photo' : 'Add A Photo'} icon="camera" variant="outline" onPress={() => void add()} loading={busy === 'add'} testID={`${testID}-add`} /> : null}
      {problem ? <Text style={styles.bad} accessibilityRole="alert">{problem}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 14, color: colors.textMuted },
  text: { fontSize: 15, color: colors.text, flexShrink: 1 },
  bad: { fontSize: 14, color: colors.danger },
});
