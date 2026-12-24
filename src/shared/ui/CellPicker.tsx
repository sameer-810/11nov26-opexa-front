import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { colors, radius } from '../designSystem';
import { CellMenu } from './CellMenu';

export type CellOption = { id: string; label: string; hint?: string };
export type CellKeyEvent = { nativeEvent: { key: string; shiftKey?: boolean }; shiftKey?: boolean; preventDefault?: () => void };
type Props = {
  // What the closed cell shows: the chosen option's label, or the typed text when `onText` is given.
  value: string;
  options: CellOption[];
  onPick: (id: string) => void;
  // Leave the cell after Enter. Called once per Enter, after any pick.
  onNext: () => void;
  // Tab keeps whatever the table already does with it; the list is closed first.
  onTab?: (back: boolean, e: CellKeyEvent) => void;
  // Free text is allowed (units): what is typed is the value, the list only suggests.
  onText?: (text: string) => void;
  onEscape?: () => void;
  onBlur?: () => void;
  inputRef?: (node: ComponentRef<typeof TextInput> | null) => void;
  placeholder?: string;
  autoFocus?: boolean;
  accessibilityLabel?: string;
  testID: string;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

const SHOWN = 8;

// A dropdown cell worked from the keyboard. Taking the focus opens the list with the current choice highlighted;
// Up / Down move the highlight; Enter takes the highlighted option and leaves the cell; Escape closes the list and
// keeps what was there. Passing through with Enter alone changes nothing. Typing narrows the list.
export function CellPicker({ value, options, onPick, onNext, onTab, onText, onEscape, onBlur, inputRef, placeholder, autoFocus, accessibilityLabel, testID, style, inputStyle }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState(false);
  const [at, setAt] = useState(-1);
  const before = useRef(value);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  const node = useRef<ComponentRef<typeof TextInput> | null>(null);
  const same = (o: CellOption, text: string) => { const t = text.trim().toLowerCase(); return t !== '' && (o.label.toLowerCase() === t || o.id.toLowerCase() === t); };
  const current = options.find((o) => same(o, value));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return open && typed && q ? options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q)) : options;
  }, [open, typed, query, options]);

  const close = () => { setOpen(false); setTyped(false); setQuery(''); setAt(-1); };
  // Taking the option that is already there is not a change: nothing is reported.
  const choose = (o: CellOption) => { if (onText ? o.id !== value && o.label !== value : o.id !== current?.id) onPick(o.id); close(); };
  const onKey = (e: CellKeyEvent) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault?.();
      if (!open) { setOpen(true); setAt(current ? options.indexOf(current) : -1); return; }
      setAt((n) => (k === 'ArrowDown' ? Math.min(n + 1, shown.length - 1) : Math.max(n - 1, 0)));
    } else if (k === 'Escape') {
      if (onText && typed) onText(before.current); // what was typed is taken back
      close();
      onEscape?.();
    } else if (k === 'Enter') {
      e.preventDefault?.();
      if (open && shown[at]) choose(shown[at]); else close();
      onNext();
    } else if (k === 'Tab') {
      close();
      onTab?.(Boolean(e.shiftKey ?? e.nativeEvent.shiftKey), e);
    }
  };
  const first = Math.max(0, Math.min(at - 3, shown.length - SHOWN));

  return (
    <View style={[styles.wrap, open && styles.wrapOpen, style]}>
      <TextInput
        ref={(n) => { node.current = n; inputRef?.(n); }} testID={testID} accessibilityLabel={accessibilityLabel} placeholder={placeholder} autoFocus={autoFocus} autoCapitalize="none"
        value={open && (typed || !onText) ? query : value}
        onFocus={() => { if (closing.current) clearTimeout(closing.current); before.current = value; setOpen(true); setTyped(false); setQuery(value); setAt(current ? options.indexOf(current) : -1); }}
        onChangeText={(v) => { setOpen(true); setTyped(true); setQuery(v); setAt(v.trim() ? 0 : -1); onText?.(v); }}
        onKeyPress={onKey as never}
        // A tap on an option arrives after the blur: the list stays for a moment so the tap lands.
        onBlur={() => { closing.current = setTimeout(close, 150); onBlur?.(); }}
        selectTextOnFocus
        style={[styles.input, inputStyle]}
      />
      {open && shown.length ? (
        <CellMenu anchorRef={node} testID={`${testID}-menu`}>
          {shown.slice(first, first + SHOWN).map((o, i) => (
            <Pressable key={o.id} onPress={() => choose(o)} style={[styles.option, first + i === at && styles.optionOn, o.id === current?.id && styles.optionCurrent]}
              testID={`${testID}-opt-${o.id}`} accessibilityRole="button" accessibilityState={{ selected: first + i === at }}>
              <Text numberOfLines={1} style={styles.text}>{o.label}{o.hint ? <Text style={styles.hint}>  {o.hint}</Text> : null}</Text>
            </Pressable>
          ))}
        </CellMenu>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 150, zIndex: 2 },
  wrapOpen: { zIndex: 20 },
  input: { width: 140, minHeight: 40, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 8, color: colors.text, backgroundColor: colors.surface },
  option: { padding: 8, borderBottomWidth: 1, borderColor: colors.border },
  optionOn: { backgroundColor: '#DBEAFE' },
  optionCurrent: { borderLeftWidth: 3, borderLeftColor: colors.primary },
  text: { fontSize: 14, color: colors.text },
  hint: { fontSize: 12, color: colors.textMuted },
});
