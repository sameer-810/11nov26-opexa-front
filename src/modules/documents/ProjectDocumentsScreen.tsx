import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { routeForLink } from '../../navigation/routeForLink';
import { useAuth } from '../../shared/store/useAuthStore';
import { saveBlob } from '../../shared/download';
import { colors, glass } from '../../shared/designSystem';
import { todayLocal } from '../../shared/format';
import { AppScreen } from '../../shared/ui/AppScreen';
import { Button } from '../../shared/ui/Button';
import { DataTable, type Column } from '../../shared/ui/DataTable';
import { Dialog } from '../../shared/ui/Dialog';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorBanner } from '../../shared/ui/Banner';
import { ErrorState } from '../../shared/ui/ErrorState';
import { FormGrid, Panel, Split, Tabs, Two, useWide } from '../../shared/ui/page';
import { SelectField } from '../../shared/ui/SelectField';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { useAction, useData } from '../inventory/ui';
import { DateBox } from '../procurement/components/DateBox';
import { useProjectName } from '../project/useProjectName';
import { dayText } from '../reminder/when';
import { driveApi, type DriveAttachment, type DriveDoc, type DriveFolder } from './driveApi';
import { AttachmentDetails, DocDetails } from './DriveCards';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectDocuments'>;
type File = { key: string; title: string; kind: string; version: string; by: string; at: string; doc?: DriveDoc; att?: DriveAttachment };

const NOTES = 'Meeting notes';
// The folders as people call them, in the order they are looked for; the server keeps its own names.
const NAMES: Record<string, string> = {
  Drawings: 'Drawings', BOQ: 'BOQ', 'Change requests': 'BOQ Changes', 'Delivery challans': 'Challans', Invoices: 'Bills', 'Site photos': 'Site Photos', [NOTES]: 'Meeting Notes', 'Material requests': 'Material Requests',
  GRNs: 'Returns', Quotations: 'Quotes', 'Purchase orders': 'Orders', 'Measurement sheets': 'Measurement Sheets', Expenses: 'Vouchers', Payments: 'Payments', Handover: 'Handover', Contracts: 'Contracts', Other: 'Other',
};
const ORDER = Object.keys(NAMES);
const MAIN = ORDER.slice(0, 7);
const nameOf = (folder: string) => NAMES[folder] ?? folder;
const place = (folder: string) => (ORDER.indexOf(folder) + 100) % 100;
const PHONE_TABS = [['Drawings', 'Drawings'], ['Delivery challans', 'Challans'], ['Site photos', 'Photos']] as const;
const MORE = 'more';
const typeOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? 'File').toUpperCase();

// The drawings, notes and photos of a project, with the files that came with its requests, challans and bills, folder by folder.
export function ProjectDocumentsScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const phone = !useWide(600);
  const name = useProjectName(id);
  const [chosen, setChosen] = useState('');
  const [allFolders, setAllFolders] = useState(false);
  const [archived, setArchived] = useState(false);
  const { data, error, reload } = useData(useCallback(() => driveApi.get(id, '', archived), [id, archived]));
  const { busy, problem, run } = useAction(() => void reload());
  const [adding, setAdding] = useState<'' | 'file' | 'note'>('');
  const [openKey, setOpenKey] = useState('');
  const [form, setForm] = useState({ folder: 'Drawings', title: '', note: '' });
  const [meeting, setMeeting] = useState({ title: '', date: todayLocal(), attendees: '', text: '' });
  const back = () => navigation.navigate('ProjectWorkspace', { id });
  if (error) return <AppScreen title="Documents" onBack={back}><ErrorState message={error} onRetry={reload} /></AppScreen>;

  const upload = (forTitle: string, forFolder: string, note = '') => run(`up-${forTitle}`, async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const f = new FormData();
    if (Platform.OS === 'web' && a.file) f.append('file', a.file, a.name);
    else f.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } as unknown as Blob);
    f.append('folder', forFolder);
    f.append('title', forTitle);
    if (note) f.append('note', note);
    await driveApi.upload(id, f);
    setForm((x) => ({ ...x, title: '', note: '' })); setAdding(''); setChosen(forFolder);
  });
  const download = (d: DriveDoc, version: number) => run(`dl-${d.id}`, async () => { saveBlob(await driveApi.file(id, d.id, version), d.versions[version - 1]?.name || d.title); });
  const downloadAttachment = (a: DriveAttachment) => run(`dl-${a.id}`, async () => { saveBlob(await driveApi.attachment(id, a.id), a.name); });
  const openSource = (a: DriveAttachment) => {
    const t = routeForLink(a.source.link, user);
    if (t) (navigation.navigate as (n: string, p?: object) => void)(t.name, t.params);
  };
  const saveNote = () => run('note', async () => {
    await driveApi.note(id, { title: meeting.title, date: meeting.date, attendees: meeting.attendees.split(',').map((x) => x.trim()).filter(Boolean), text: meeting.text });
    setMeeting({ title: '', date: todayLocal(), attendees: '', text: '' }); setAdding(''); setChosen(NOTES);
  });

  const total = (f: DriveFolder) => f.count + f.attachments;
  const folders = [...(data?.folders ?? [])].sort((x, y) => place(x.name) - place(y.name));
  const shown = folders.filter((f) => allFolders || total(f) || MAIN.includes(f.name));
  const folder = chosen || (phone ? 'Drawings' : (folders.find(total)?.name ?? 'Drawings'));
  const files: File[] = [
    ...(data?.documents ?? []).filter((d) => d.folder === folder).map((d) => {
      const last = d.versions[d.versions.length - 1];
      return { key: d.id, title: d.title, kind: d.kind === 'note' ? 'Meeting Note' : typeOf(last?.name ?? ''), version: d.kind === 'note' ? '' : `R${d.currentVersion}`, by: d.addedBy ?? '', at: last?.at ?? d.meeting?.date ?? '', doc: d };
    }),
    ...(data?.attachments ?? []).filter((x) => x.folder === folder).map((x) => ({ key: x.id, title: x.name, kind: [x.source.label, x.source.number].filter(Boolean).join(' '), version: 'R1', by: x.addedBy ?? '', at: x.uploadedAt, att: x })),
  ];
  const open = files.find((f) => f.key === openKey);
  const rowId = (f: File) => (f.doc ? `doc-${f.title}` : `att-${f.title}`);
  const openButton = (f: File) => <Button title="Open" variant="outline" onPress={() => setOpenKey(f.key)} testID={`${rowId(f)}-see`} />;
  const columns: Column<File>[] = [
    { key: 'title', label: nameOf(folder), width: 280, render: (f) => <Two title={f.title} sub={f.kind} />, sort: (f) => f.title, csv: (f) => f.title },
    { key: 'version', label: 'Version', width: 90, render: (f) => f.version },
    { key: 'by', label: 'Added By', width: 160, render: (f) => f.by || 'Not known' },
    { key: 'date', label: 'Date', width: 140, render: (f) => dayText(f.at), sort: (f) => f.at },
    { key: 'open', label: '', width: 100, align: 'right', noExport: true, render: openButton },
  ];
  const canAdd = Boolean(data?.canWrite) && !archived;
  const wide = phone ? styles.fill : undefined;
  const noteButton = <Button title="Meeting Note" icon="plus" variant="outline" onPress={() => setAdding('note')} testID="note-new" />;
  const uploadButton = <Button title={phone ? 'Add Photo Or File' : 'Upload'} icon={phone ? 'camera' : 'upload'} onPress={() => { setForm((x) => ({ ...x, folder: folder === NOTES ? 'Drawings' : folder })); setAdding('file'); }} style={wide} testID="doc-upload" />;
  const oldFiles = <Button title={archived ? 'See Files In Use' : 'See Old Files'} variant="ghost" onPress={() => { setArchived(!archived); setOpenKey(''); }} testID={archived ? 'doc-show-live' : 'doc-show-archived'} />;

  const folderList = (
    <Panel title="Folders">
      <View>
        {shown.map((f, i) => (
          <Pressable key={f.name} onPress={() => setChosen(f.name)} accessibilityRole="radio" accessibilityState={{ selected: f.name === folder }} aria-checked={f.name === folder} style={[styles.folder, i > 0 && styles.line, f.name === folder && !phone && styles.on]} testID={`doc-folder-${f.name}`}>
            <Text style={[styles.text, f.name === folder && !phone && styles.b]}>{nameOf(f.name)}</Text><Text style={styles.b}>{total(f)}</Text>
          </Pressable>
        ))}
      </View>
      {folders.length > shown.length || allFolders ? <Button title={allFolders ? 'Fewer Folders' : 'All Folders'} variant="ghost" onPress={() => setAllFolders((x) => !x)} testID="doc-all-folders" /> : null}
      {oldFiles}
    </Panel>
  );
  const list = !data ? <ActivityIndicator /> : files.length ? (
    <DataTable columns={columns} rows={files} keyOf={(f) => f.key} testID="documents" rowTestID={rowId} onRowPress={(f) => setOpenKey(f.key)}
      phoneRow={(f) => ({ title: f.title, sub: [f.doc ? f.version : f.kind, dayText(f.at)].filter(Boolean).join(', '), right: openButton(f) })} />
  ) : <EmptyState title={archived ? 'No Old Files Here' : 'Nothing In This Folder Yet'} body={canAdd ? `Add the first file with ${phone ? 'Add Photo Or File' : 'Upload'}.` : undefined} testID="drive-empty" />;
  const onTab = PHONE_TABS.some(([f]) => f === folder);

  return (
    <AppScreen title={phone || !name ? 'Documents' : `${name} Documents`} onBack={back} testID="documents-screen"
      right={canAdd && !phone ? <>{noteButton}{uploadButton}</> : undefined} footer={canAdd && phone ? uploadButton : undefined}>
      {problem ? <ErrorBanner message={problem} testID="doc-problem" /> : null}
      {archived ? <StatusChip label="Old Files" tone="warning" /> : null}
      {phone ? (
        <>
          <Tabs label="Folder" value={chosen === MORE || !onTab ? MORE : folder} onChange={setChosen} options={[...PHONE_TABS.map(([value, label]) => ({ value, label })), { value: MORE, label: 'More' }]} testID="doc-tab" />
          {chosen === MORE ? <>{folderList}{canAdd ? noteButton : null}</> : <>{onTab ? null : <Text style={styles.h2}>{nameOf(folder)}</Text>}{list}</>}
        </>
      ) : <Split sideFirst width={260} from={900} side={data ? folderList : undefined} main={list} />}

      {open ? (
        <Dialog title={open.title} help={[open.kind, open.version, open.by && `added by ${open.by}`].filter(Boolean).join(', ')} onClose={() => setOpenKey('')} width={620} footer={<Button title="Close" variant="outline" onPress={() => setOpenKey('')} testID="doc-close" />} testID="doc-window">
          {open.doc && data ? (
            <DocDetails key={open.key} d={open.doc} canWrite={data.canWrite} canManage={data.canManage} busy={busy}
              onDownload={download} onNewVersion={(x) => upload(x.title, x.folder)}
              onComment={(x, text) => run(`c-${x.id}`, () => driveApi.comment(id, x.id, text))}
              onArchive={(x, reason) => { setOpenKey(''); void run(`a-${x.id}`, () => driveApi.archive(id, x.id, reason)); }}
              onRestore={(x) => { setOpenKey(''); void run(`r-${x.id}`, () => driveApi.restore(id, x.id)); }} />
          ) : null}
          {open.att ? <AttachmentDetails a={open.att} busy={busy} onOpen={(x) => { setOpenKey(''); openSource(x); }} onDownload={downloadAttachment} /> : null}
        </Dialog>
      ) : null}
      {adding === 'file' ? (
        <Dialog title={phone ? 'Add Photo Or File' : 'Upload A File'} help="PDF, photo, Excel, Word or drawing, up to 10 MB. The same name in the same folder becomes a new version." onClose={() => setAdding('')} testID="doc-upload-window"
          footer={<><Button title="Cancel" variant="outline" onPress={() => setAdding('')} style={wide} /><Button title="Choose File" icon={phone ? 'camera' : 'upload'} onPress={() => void upload(form.title.trim(), form.folder, form.note.trim())} disabled={form.title.trim().length < 2} loading={busy === `up-${form.title.trim()}`} style={wide} testID="doc-choose" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <SelectField label="Folder" value={form.folder} onChange={(v) => setForm((x) => ({ ...x, folder: v }))} options={folders.filter((f) => f.name !== NOTES).map((f) => ({ value: f.name, label: nameOf(f.name) }))} testID="doc-into" />
          <TextField label="Name" value={form.title} onChangeText={(v) => setForm((x) => ({ ...x, title: v }))} placeholder="HVAC Layout, Ground Floor" testID="doc-title" />
          <TextField label="What Changed" value={form.note} onChangeText={(v) => setForm((x) => ({ ...x, note: v }))} placeholder="Optional" testID="doc-note" />
        </Dialog>
      ) : null}
      {adding === 'note' ? (
        <Dialog title="New Meeting Note" help="Write what was decided, so everyone on the project can read it." onClose={() => setAdding('')} testID="note-form"
          footer={<><Button title="Cancel" variant="outline" onPress={() => setAdding('')} style={wide} /><Button title="Save Note" onPress={() => void saveNote()} disabled={meeting.title.trim().length < 2 || !meeting.text.trim()} loading={busy === 'note'} style={wide} testID="note-save" /></>}>
          {problem ? <ErrorBanner message={problem} /> : null}
          <FormGrid>
            <TextField label="Meeting" value={meeting.title} onChangeText={(v) => setMeeting((m) => ({ ...m, title: v }))} placeholder="Weekly site meeting" testID="note-title" />
            <DateBox label="Date" value={meeting.date} onChange={(v) => setMeeting((m) => ({ ...m, date: v }))} testID="note-date" />
          </FormGrid>
          <TextField label="Who Was There" value={meeting.attendees} onChangeText={(v) => setMeeting((m) => ({ ...m, attendees: v }))} placeholder="Names with a comma between them" testID="note-attendees" />
          <TextField label="What Was Decided" value={meeting.text} onChangeText={(v) => setMeeting((m) => ({ ...m, text: v }))} multiline testID="note-text" />
        </Dialog>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  folder: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44, paddingHorizontal: 8 },
  line: { borderTopWidth: 1, borderColor: glass.line },
  on: { backgroundColor: colors.primarySoft },
  text: { flexShrink: 1, fontSize: 15, color: colors.text },
  b: { fontSize: 15, fontWeight: '600', color: colors.text },
  h2: { fontSize: 17, fontWeight: '600', color: colors.text },
});
