import { useRef, useState } from 'react';
import { View, type HostInstance } from 'react-native';
import { formatDate, todayLocal } from '../../shared/format';
import { s } from '../inventory/ui';
import { DatePopup } from './DatePopup';
import { FloatingPopup } from './FloatingPopup';
import { PickerField } from './PickerField';
import { TimePopup } from './TimePopup';
import { formatTime12, parseTimeInput } from './timeInput';

type Props = { date: string; time: string; onDate?: (d: string) => void; onTime: (t: string) => void; minDate?: string; testID: string };

const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

// A date and a time, typed or picked. Shown as 28 Dec 2026 and 04:30 PM. Without onDate, only the time.
export function DateTimeFields({ date, time, onDate, onTime, minDate = todayLocal(), testID }: Props) {
  const [typing, setTyping] = useState(false);
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const timeBeforePicker = useRef('');
  const dateIcon = useRef<HostInstance>(null);
  const timeIcon = useRef<HostInstance>(null);
  const closePicker = () => setPicker(null);
  return (
    <>
      <View style={s.row}>
        {onDate ? <View style={s.cell}><PickerField label="Date" value={!typing && isDate(date) ? formatDate(date) : date} onChangeText={onDate} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} placeholder="Choose a date" iconName="calendar" iconRef={dateIcon} iconLabel="Open calendar" expanded={picker === 'date'} onIconPress={() => setPicker(picker === 'date' ? null : 'date')} testID={`${testID}-date`} /></View> : null}
        <View style={s.cell}><PickerField label="Time" value={time} onChangeText={onTime} onBlur={() => { const t = parseTimeInput(time); if (t) onTime(formatTime12(t)); }} placeholder="04:30 PM" autoCapitalize="characters" iconName="clock" iconRef={timeIcon} iconLabel="Open time picker" expanded={picker === 'time'} onIconPress={() => { timeBeforePicker.current = time; setPicker(picker === 'time' ? null : 'time'); }} testID={`${testID}-time`} /></View>
      </View>
      <FloatingPopup anchorRef={dateIcon} visible={picker === 'date'} onClose={closePicker} estimate={{ width: 298, height: 330 }} testID={`${testID}-calendar-popup`}>
        <DatePopup value={date} minDate={minDate} onPick={(d) => { onDate?.(d); closePicker(); }} onClose={closePicker} testID={`${testID}-calendar`} />
      </FloatingPopup>
      <FloatingPopup anchorRef={timeIcon} visible={picker === 'time'} onClose={closePicker} estimate={{ width: 266, height: 250 }} testID={`${testID}-clock-popup`}>
        <TimePopup value={time} onChange={onTime} onDone={closePicker} onCancel={() => { onTime(timeBeforePicker.current); closePicker(); }} testID={`${testID}-clock`} />
      </FloatingPopup>
    </>
  );
}
