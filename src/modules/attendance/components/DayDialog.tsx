import { useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import { env } from '../../../config/env';
import { errText } from '../../inventory/ui';
import { brandName } from '../../../shared/format';
import { colors, radius } from '../../../shared/designSystem';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Lines, type Fact } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { MapPick } from '../../../shared/geo/MapPick';
import { DateBox } from '../../team/components/DateBox';
import { attendanceApi } from '../api/attendanceApi';
import { dayName, FLAG_LABEL, placeName, time12, type AttendanceRecord, type Punch, type TeamDay } from '../types';

type Props = { date: string; person: { id: string; name: string }; record?: AttendanceRecord; projects: TeamDay['projects']; onClose: () => void; onSaved: () => void; onMonth: () => void };
const punch = (label: string, p: Punch): Fact => ({ label, value: time12(p.time), sub: p.manual ? 'Typed by hand' : p.distanceM != null ? `${p.distanceM} m from the centre` : undefined, bad: p.insideSite === false });

// Where the person checked in (green) and out (red); times typed by hand have no place.
const dotsOf = (r: AttendanceRecord) => ([[r.checkIn, colors.success], [r.checkOut, colors.danger]] as const)
  .flatMap(([p, color]) => (p?.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng, color }] : []));

// One person's day: the selfie, where and when they checked in and out, and the box to correct the times.
// Without a record it adds the missed day. Both keep a reason.
export function DayDialog({ date, person, record, projects, onClose, onSaved, onMonth }: Props) {
  const [editing, setEditing] = useState(!record);
  const [form, setForm] = useState({ in: record?.checkIn.time ?? '09:00', out: record?.checkOut?.time ?? '18:00', reason: '', place: 'office' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setError('');
    const reason = form.reason.trim();
    if (reason.length < 3) return setError('Give a reason');
    setBusy(true);
    try {
      if (record) await attendanceApi.correct(record.id, { checkIn: form.in, checkOut: form.out, reason });
      else await attendanceApi.manual({ userId: person.id, date, checkIn: form.in, checkOut: form.out, reason, ...(form.place === 'office' ? { place: 'office' } : { place: 'project', projectId: form.place }) });
      onSaved();
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };

  return (
    <Dialog title={person.name} help={`${dayName(date)}${record ? `, ${record.project ? placeName(record.project.name) : 'Office'}` : ', no check in'}`} onClose={onClose} testID="att-day"
      footer={editing ? (
        <>
          <Button title="Cancel" variant="outline" onPress={() => (record ? setEditing(false) : onClose())} />
          <Button title={record ? 'Save Times' : 'Add This Day'} onPress={() => void save()} loading={busy} testID="att-edit-save" />
        </>
      ) : (
        <>
          <Button title="Full Month" variant="outline" onPress={onMonth} testID="att-day-month" />
          <Button title="Correct Times" onPress={() => setEditing(true)} testID="att-day-correct" />
        </>
      )}>
      {record && !editing ? (
        <>
          {record.checkIn.photoUrl ? <Image source={{ uri: env.apiUrl + record.checkIn.photoUrl }} style={styles.photo} resizeMode="contain" accessibilityLabel={`Selfie of ${person.name}`} /> : null}
          <Lines items={[
            punch('In', record.checkIn),
            record.checkOut ? punch('Out', record.checkOut) : { label: 'Out', value: 'Working' },
            ...record.flags.map((f) => ({ label: FLAG_LABEL[f] ?? f, value: '', sub: f === 'corrected' || f === 'manual' ? record.correctionReason ?? undefined : undefined })),
          ]} />
          {dotsOf(record).length ? <MapPick dots={dotsOf(record)} height={240} testID="att-day-map" /> : null}
        </>
      ) : null}
      {editing ? (
        <>
          {record ? null : <SelectField label="Place" value={form.place} onChange={set('place')} testID="att-edit-place" options={[{ value: 'office', label: 'Office' }, ...projects.map((p) => ({ value: p.id, label: brandName(p.name) }))]} />}
          <FormGrid>
            <DateBox type="time" label="In" value={form.in} onChange={set('in')} testID="att-edit-in" />
            <DateBox type="time" label="Out" value={form.out} onChange={set('out')} testID="att-edit-out" />
          </FormGrid>
          <TextField label="Reason" value={form.reason} onChangeText={set('reason')} placeholder="Phone battery was finished" testID="att-edit-reason" />
          {error ? <ErrorBanner message={error} testID="att-edit-error" /> : null}
        </>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({ photo: { width: '100%', height: 280, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt } });
