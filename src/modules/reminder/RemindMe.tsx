import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { onNavy, touch } from '../../shared/designSystem';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { ReminderForm } from './ReminderForm';

const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Remind Me for any page: about the open project when there is one, otherwise a general reminder. onBar: the small one
// in the navy bar of a phone, beside the bell.
export function RemindMe({ about, projectId, onBar, testID = 'remind-me' }: { about: string; projectId?: string; onBar?: boolean; testID?: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const close = () => setOpen(false);
  const label = saved ? 'Reminder Set' : 'Remind Me';
  return (
    <>
      {onBar ? (
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={styles.bar} testID={testID}><Text style={styles.barText}>{label}</Text></Pressable>
      ) : <Button title={label} icon="bell" variant="outline" onPress={() => setOpen(true)} testID={testID} />}
      {open ? (
        <Dialog title="Remind Me" help="This reminder is also shown on the All Projects reminder page." onClose={close} testID={`${testID}-window`}>
          <ReminderForm module={projectId ? 'project' : 'general'} recordId={projectId} about={first(about)} choose onSaved={() => { setSaved(true); close(); }} onCancel={close} testID={`${testID}-form`} />
        </Dialog>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: touch, justifyContent: 'center', paddingHorizontal: 10 },
  barText: { color: onNavy.text, fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
});
