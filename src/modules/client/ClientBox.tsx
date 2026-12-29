import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../../shared/designSystem';
import { useSearchText } from '../../shared/hooks/useDebouncedValue';
import { Icon } from '../../shared/ui/Icon';
import { TextField } from '../../shared/ui/TextField';
import { clientApi, type Client } from './clientApi';

const clientLabel = (c: Client) => [c.name, c.companyName].filter(Boolean).join(', ');
type Props = { client: Client | null; name: string; onChoose: (c: Client) => void; onType: (name: string) => void; error?: string };

// Choose a client from the list by name, company or GST number. A name that is not in the list is kept as typed.
export function ClientBox({ client, name, onChoose, onType, error }: Props) {
  const [open, setOpen] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const search = useSearchText(client ? '' : name);
  useEffect(() => {
    let live = true; // a late answer to an earlier search is dropped
    clientApi.list(search).then((c) => { if (live) setClients(c); }, () => { if (live) setClients([]); });
    return () => { live = false; };
  }, [search]);
  // Typing in the box of a chosen client starts a new search.
  const type = (text: string) => {
    const chosen = client ? clientLabel(client) : '';
    onType(chosen && text.startsWith(chosen) ? text.slice(chosen.length).trimStart() : text);
    setOpen(true);
  };
  return (
    <View>
      <View>
        <TextField label="Client" testID="pf-client-search" value={client ? clientLabel(client) : name} onChangeText={type} onFocus={() => setOpen(true)} placeholder="Choose or add a client" error={error} style={styles.room} />
        <Pressable onPress={() => { if (client) onType(''); setOpen(client ? true : !open); }} style={styles.side} accessibilityRole="button" accessibilityLabel={client ? 'Change client' : 'Show clients'} accessibilityState={{ expanded: open }} testID="pf-client-clear">
          {client ? <Text style={styles.change}>Change</Text> : <Icon name="chevronDown" size={18} color={colors.textMuted} />}
        </Pressable>
      </View>
      {open && !client && clients.length ? (
        <ScrollView style={styles.menu} keyboardShouldPersistTaps="handled">
          {clients.map((c) => (
            <Pressable key={c.id} onPress={() => { onChoose(c); setOpen(false); }} accessibilityRole="button" style={({ pressed }) => [styles.option, pressed && styles.pressed]} testID={`pf-client-${c.id}`}>
              <Text style={styles.name}>{c.name}</Text>
              <Text style={styles.hint}>{c.companyName}{c.gstNumber ? `, GST ${c.gstNumber}` : ''}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  room: { paddingRight: 72 },
  side: { position: 'absolute', right: 0, top: 26, height: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  change: { fontSize: 14, fontWeight: '600', color: colors.primary },
  menu: { marginTop: 6, maxHeight: 280, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  option: { minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: colors.border },
  pressed: { backgroundColor: colors.primarySoft },
  name: { fontSize: 15.5, color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted },
});
