import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type HostInstance } from 'react-native';
import { DatePopup } from '../../modules/reminder/DatePopup';
import { FloatingPopup } from '../../modules/reminder/FloatingPopup';
import { PickerField } from '../../modules/reminder/PickerField';
import { colors } from '../designSystem';
import { todayLocal } from '../format';

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
// 28/12/2026 or 28-12-2026 as people write it; anything else is kept as typed.
const toIso = (s: string) => {
  const p = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s.trim());
  return p ? `${p[3]}-${p[2].padStart(2, '0')}-${p[1].padStart(2, '0')}` : s.trim();
};
const long = (ymd: string) => new Date(ymd).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

type Props = { label: string; value: string; onChange: (ymd: string) => void; minDate?: string; error?: string; placeholder?: string; testID: string };

// A date, picked from the calendar or typed. The value is YYYY-MM-DD; people see it as "28 December 2026".
export function DateField({ label, value, onChange, minDate = '2000-01-01', error, placeholder = 'Choose a date', testID }: Props) {
  const [typing, setTyping] = useState(false);
  const [open, setOpen] = useState(false);
  const icon = useRef<HostInstance>(null);
  const close = () => setOpen(false);
  return (
    <View>
      <PickerField label={label} value={!typing && isDate(value) ? long(value) : value} onChangeText={onChange} onFocus={() => setTyping(true)} onBlur={() => { setTyping(false); if (toIso(value) !== value) onChange(toIso(value)); }}
        placeholder={typing ? '28/12/2026' : placeholder} iconName="calendar" iconRef={icon} iconLabel={`Open the calendar for ${label}`} expanded={open} onIconPress={() => setOpen((x) => !x)} testID={testID} />
      {error ? <Text style={st.error} testID={`${testID}-error`}>{error}</Text> : null}
      <FloatingPopup anchorRef={icon} visible={open} onClose={close} estimate={{ width: 298, height: 330 }} testID={`${testID}-popup`}>
        <DatePopup value={isDate(value) ? value : todayLocal()} minDate={minDate} onPick={(d) => { onChange(d); close(); }} onClose={close} testID={`${testID}-calendar`} />
      </FloatingPopup>
    </View>
  );
}

const st = StyleSheet.create({ error: { fontSize: 13, color: colors.danger, marginTop: 6 } });
