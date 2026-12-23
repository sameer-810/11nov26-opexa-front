import { createElement, useEffect, useId, useRef, useState, type ComponentRef } from 'react';
import { Platform, View, type TextInputProps } from 'react-native';
import { findUnit, titleCase, useUnits, type Unit } from '../units';
import { TextField } from './TextField';

// The browser's own searchable list of the unit catalogue: code, then name and category.
export function UnitDatalist({ id, units }: { id: string; units: Unit[] }) {
  if (Platform.OS !== 'web') return null;
  return createElement('datalist', { id }, units.map((u) => createElement('option', { key: u.id, value: u.code }, `${u.name} · ${titleCase(u.dimension)}`)));
}
// Ties a text input to a datalist (react-native-web has no prop for it).
export const listRef = (id: string) => (node: unknown) => { (node as { setAttribute?: (k: string, v: string) => void } | null)?.setAttribute?.('list', id); };

type Props = Omit<TextInputProps, 'value' | 'onChangeText'> & { label: string; value: string; onChangeText: (v: string) => void; error?: string; testID?: string };

// Unit input for every form: suggests the active units of the central catalogue as you type, writes the catalogue's
// own spelling, and says so when the text is not a unit. A unit already saved on a record is left as it is.
export function UnitField({ label, value, onChangeText, error, onBlur, ...rest }: Props) {
  const units = useUnits();
  const id = `units-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const box = useRef<ComponentRef<typeof View>>(null);
  const [saved] = useState(value);
  useEffect(() => {
    const el = box.current as unknown as { querySelector?: (s: string) => unknown } | null;
    listRef(id)(el?.querySelector?.('input'));
  }, [id]);
  const match = findUnit(units, value);
  const unknown = value.trim() && units.length && !match && value !== saved ? 'Not in the unit list' : '';
  return (
    <View ref={box}>
      <TextField
        label={label} value={value} onChangeText={onChangeText} error={error || unknown} autoCapitalize="none" placeholder="Type to search units"
        onBlur={(e) => { if (match && match.code !== value) onChangeText(match.code); onBlur?.(e); }}
        {...rest}
      />
      <UnitDatalist id={id} units={units} />
    </View>
  );
}
