import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { breakpoints, colors, radius, touch } from '../../../shared/designSystem';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import type { ActionTarget } from '../types';
import { DeleteUserDialog, ResetPasswordDialog } from './UserActionDialogs';

type Props = { target: ActionTarget; onEdit: () => void; onDeleted: () => void };

// The pencil, the key and the bin for one person, the same on the team list and on a project's team.
// What shows here only mirrors the rules; the server decides (delete is refused for anyone but the owner).
export function UserActions({ target, onEdit, onDeleted }: Props) {
  const { user: me } = useAuth();
  const phone = useWindowDimensions().width < breakpoints.tablet;
  const [open, setOpen] = useState<'' | 'reset' | 'delete'>('');
  if (!can(me, PERMS.TEAM_MANAGE)) return null;
  // Nobody resets or deletes the owner or their own account from a list.
  const other = target.role !== 'owner' && target.id !== me?.id;
  const action = (name: IconName, label: string, key: string, onPress: () => void, color: string = colors.text) => (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.btn, phone && styles.finger, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${label} ${target.name}`} hitSlop={3} testID={`${key}-${target.email}`}>
      <Icon name={name} size={18} color={color} />
    </Pressable>
  );
  return (
    <View style={styles.row}>
      {action('edit', 'Edit', 'edit-user', onEdit)}
      {other ? action('key', 'Temporary password for', 'reset-user', () => setOpen('reset')) : null}
      {other && me?.role === 'owner' ? action('trash', 'Delete', 'delete-user', () => setOpen('delete'), colors.danger) : null}
      {open === 'reset' ? <ResetPasswordDialog target={target} onClose={() => setOpen('')} /> : null}
      {open === 'delete' ? <DeleteUserDialog target={target} onClose={() => setOpen('')} onDeleted={() => { setOpen(''); onDeleted(); }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 7 },
  btn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  finger: { width: touch, height: touch },
  pressed: { opacity: 0.6 },
});
