import { useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { ReminderForm } from './ReminderForm';

// Remind Me for any page: about the open project when there is one, otherwise a general reminder.
export function RemindMe({ about, projectId, testID = 'remind-me' }: { about: string; projectId?: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button title={saved ? 'Reminder Set' : 'Remind Me'} icon="bell" variant="outline" onPress={() => setOpen(true)} testID={testID} />
      {open ? (
        <Dialog title={`Remind me about ${about}`} help="Choose the date and time. You get a message in the app and by mail." onClose={close} testID={`${testID}-window`}>
          <ReminderForm module={projectId ? 'project' : 'general'} recordId={projectId} about={about} onSaved={() => { setSaved(true); close(); }} onCancel={close} testID={`${testID}-form`} />
        </Dialog>
      ) : null}
    </>
  );
}
