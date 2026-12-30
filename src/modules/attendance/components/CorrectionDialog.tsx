import { useState } from 'react';
import { ApiError } from '../../../shared/api/apiClient';
import { todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { DateBox } from '../../team/components/DateBox';
import { attendanceApi } from '../api/attendanceApi';
import { placeName, type AttendanceRecord, type Place } from '../types';
import { useIsOwner } from '../../../shared/useIsOwner';

type Props = { records: AttendanceRecord[]; places: Place[]; record?: AttendanceRecord; date?: string; onClose: () => void; onSent: () => void };

// Ask to correct one's own times. A day with a check-in changes that record; a day without one is a missed day and needs the place.
export function CorrectionDialog({ records, places, record, date: start, onClose, onSent }: Props) {
  const owner = useIsOwner();
  const [id, setId] = useState(record?.id ?? '');
  const [date, setDate] = useState(record?.date ?? start ?? '');
  const [times, setTimes] = useState({ in: record?.checkIn.time ?? '09:00', out: record?.checkOut?.time ?? '18:00' });
  const [place, setPlace] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const row = records.find((r) => r.id === id);

  const pickDay = (d: string) => {
    const found = records.find((r) => r.date === d);
    setDate(d);
    setId(found?.id ?? '');
    if (found) setTimes({ in: found.checkIn.time, out: found.checkOut?.time ?? '18:00' });
  };
  const send = async () => {
    setError('');
    if (!date) return setError('Choose the day');
    if (row?.status === 'open') return setError('You are still checked in for this day. Check out first.');
    if (!row && !place) return setError('Choose where you worked');
    if (reason.trim().length < 3) return setError('Give a reason');
    setBusy(true);
    try {
      const where = place === 'office' ? { place: 'office' as const } : { place: 'project' as const, projectId: place };
      await attendanceApi.requestCorrection({ ...(row ? { attendanceId: row.id } : { date, ...where }), checkIn: times.in, checkOut: times.out, reason: reason.trim() });
      onSent();
    } catch (e) {
      setError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join(' - ') : 'Something went wrong');
      setBusy(false);
    }
  };

  return (
    <Dialog title="Ask For A Correction" help={owner ? 'Give the right times and the reason, then approve.' : 'Give the right times and the reason. It is changed after it is approved.'} onClose={onClose} testID="att-fix"
      footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title={owner ? 'Approve' : 'Send'} onPress={() => void send()} loading={busy} testID="att-fix-send" /></>}>
      <DateBox label="Day" value={date} onChange={pickDay} max={todayLocal()} testID="att-fix-date" />
      {date && !row ? <SelectField label="Place" value={place} onChange={setPlace} placeholder="Where you worked" options={places.map((p) => ({ value: p.projectId ?? 'office', label: placeName(p.name) }))} testID="att-fix-place" /> : null}
      <FormGrid>
        <DateBox type="time" label="In" value={times.in} onChange={(v) => setTimes({ ...times, in: v })} testID="att-fix-in" />
        <DateBox type="time" label="Out" value={times.out} onChange={(v) => setTimes({ ...times, out: v })} testID="att-fix-out" />
      </FormGrid>
      <TextField label="Reason" value={reason} onChangeText={setReason} placeholder="Forgot to check out, left at 6:30 PM" testID="att-fix-reason" />
      {error ? <ErrorBanner message={error} testID="att-fix-error" /> : null}
    </Dialog>
  );
}
