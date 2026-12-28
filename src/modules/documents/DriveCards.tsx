import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../shared/designSystem';
import { Button } from '../../shared/ui/Button';
import { StatusChip } from '../../shared/ui/StatusChip';
import { TextField } from '../../shared/ui/TextField';
import { Lines } from '../../shared/ui/page';
import { whenText } from '../reminder/when';
import type { DriveAttachment, DriveDoc } from './driveApi';

type DocProps = {
  d: DriveDoc; canWrite: boolean; canManage: boolean; busy: string;
  onDownload: (d: DriveDoc, version: number) => void; onNewVersion: (d: DriveDoc) => void;
  onComment: (d: DriveDoc, text: string) => Promise<boolean>; onArchive: (d: DriveDoc, reason: string) => void; onRestore: (d: DriveDoc) => void;
};

// Everything about one uploaded document or meeting note: its versions, comments, and moving it to the old files.
export function DocDetails({ d, canWrite, canManage, busy, onDownload, onNewVersion, onComment, onArchive, onRestore }: DocProps) {
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [archiving, setArchiving] = useState(false);
  const note = d.kind === 'note';
  const write = canWrite && !d.archived;
  return (
    <View style={styles.gap} testID="doc-details">
      {d.restricted ? <StatusChip label="Only Managers See This" tone="warning" /> : null}
      {note && d.meeting ? (
        <View testID={`note-${d.title}`}>
          <Text style={styles.muted}>{[d.meeting.date, ...d.meeting.attendees].filter(Boolean).join(', ')}</Text>
          <Text style={styles.text}>{d.meeting.text}</Text>
        </View>
      ) : null}
      {d.archived ? <Text style={styles.muted}>Moved to old files {whenText(d.archived.at)}. {d.archived.reason}</Text> : null}
      {d.versions.length ? (
        <Lines items={d.versions.slice().reverse().map((v) => ({
          label: `R${v.version}, ${v.name}`, sub: [whenText(v.at), v.note].filter(Boolean).join(', '),
          value: <Button title="Open File" variant="outline" onPress={() => onDownload(d, v.version)} loading={busy === `dl-${d.id}`} testID={`doc-dl-${d.title}-${v.version}`} />,
        }))} />
      ) : null}
      {!note && write ? <Button title="Add New Version" icon="upload" variant="outline" onPress={() => onNewVersion(d)} loading={busy === `up-${d.title}`} style={styles.start} testID={`doc-version-${d.title}`} /> : null}
      {d.comments.map((c) => <Text key={c.id} style={styles.muted}>{c.byName}, {whenText(c.at)}: {c.text}</Text>)}
      {write ? (
        <View style={styles.row}>
          <View style={styles.fill}><TextField label="Comment" value={text} onChangeText={setText} testID={`doc-comment-${d.title}`} /></View>
          <Button title="Add" variant="outline" onPress={async () => { if (await onComment(d, text)) setText(''); }} testID={`doc-comment-save-${d.title}`} />
        </View>
      ) : null}
      {write && !archiving ? <Button title="Move To Old Files" variant="ghost" onPress={() => setArchiving(true)} style={styles.start} testID={`doc-archive-${d.title}`} /> : null}
      {archiving ? (
        <View style={styles.row}>
          <View style={styles.fill}><TextField label="Why Is It Not Used Now" value={reason} onChangeText={setReason} placeholder="R2 has come" testID={`doc-archive-reason-${d.title}`} /></View>
          <Button title="Move" variant="outline" disabled={reason.trim().length < 3} onPress={() => onArchive(d, reason)} testID={`doc-archive-save-${d.title}`} />
        </View>
      ) : null}
      {d.archived && canManage ? <Button title="Bring Back" variant="outline" onPress={() => onRestore(d)} testID={`doc-restore-${d.title}`} /> : null}
    </View>
  );
}

// A file that came with a request, challan or bill: where it came from, and the way there.
export function AttachmentDetails({ a, busy, onOpen, onDownload }: { a: DriveAttachment; busy: string; onOpen: (a: DriveAttachment) => void; onDownload: (a: DriveAttachment) => void }) {
  return (
    <View style={styles.gap}>
      <Text style={styles.muted}>Added with {[a.source.label, a.source.number].filter(Boolean).join(' ')}, {whenText(a.uploadedAt)}</Text>
      <View style={styles.row}>
        <Button title="Open File" variant="outline" onPress={() => onDownload(a)} loading={busy === `dl-${a.id}`} testID={`att-dl-${a.name}`} />
        <Button title={`See ${a.source.label}`} variant="outline" onPress={() => onOpen(a)} testID={`att-open-${a.name}`} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 },
  fill: { flexGrow: 1, flexBasis: 200 },
  start: { alignSelf: 'flex-start' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
});
