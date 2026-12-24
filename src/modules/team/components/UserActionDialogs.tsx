import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { passwordProblem } from '../../auth/auth.validation';
import type { Role } from '../../auth/types';
import { teamApi } from '../api/teamApi';
import { ROLE_LABEL, type ActionTarget } from '../types';

const roleName = (role: string) => ROLE_LABEL[role as Role] ?? role;
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

function Dialog({ title, onClose, testID, children }: { title: string; onClose: () => void; testID: string; children: ReactNode }) {
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card} testID={testID} accessibilityViewIsModal accessibilityLabel={title}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const Who = ({ target }: { target: ActionTarget }) => (
  <View style={styles.who}>
    <Text style={styles.name}>{target.name}</Text>
    <Text style={styles.muted}>{roleName(target.role)} · {target.email}</Text>
  </View>
);

type ResetProps = { target: ActionTarget; onClose: () => void };

// The administrator types a temporary password or leaves the box empty for the server to make one. Either way the
// person is signed out everywhere and must set their own password at the next sign-in.
export function ResetPasswordDialog({ target, onClose }: ResetProps) {
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState('');

  const submit = async () => {
    const typed = password.trim();
    const problem = typed ? passwordProblem(typed) : undefined;
    setFieldError(problem ?? '');
    if (problem) return;
    setBusy(true);
    setError('');
    try {
      const res = await teamApi.resetPassword(target.id, typed || undefined);
      setIssued(res.temporaryPassword ?? typed);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Reset password" onClose={onClose} testID="reset-dialog">
      <Who target={target} />
      {issued ? (
        <>
          <Text style={styles.text}>Password reset. Give this temporary password to {target.name}. It is shown only once.</Text>
          <Text style={styles.secret} selectable testID="reset-issued">{issued}</Text>
          <Text style={styles.muted}>They have been signed out everywhere and must set their own password at the next sign-in.</Text>
          <View style={styles.actions}><Button title="Done" onPress={onClose} testID="reset-done" /></View>
        </>
      ) : (
        <>
          <Text style={styles.text}>They will be signed out everywhere and must set their own password after signing in with the temporary one.</Text>
          {error ? <ErrorBanner message={error} testID="reset-error" /> : null}
          <TextField label="Temporary password (leave empty to generate one)" value={password} onChangeText={(v) => { setPassword(v); setFieldError(''); }} error={fieldError} autoCapitalize="none" testID="reset-temp-input" />
          <View style={styles.actions}>
            <Button title="Cancel" variant="ghost" onPress={onClose} testID="reset-cancel" />
            <Button title="Reset password" onPress={submit} loading={busy} testID="reset-confirm" />
          </View>
        </>
      )}
    </Dialog>
  );
}

type DeleteProps = { target: ActionTarget; onClose: () => void; onDeleted: () => void };

// Owner only. Permanent: the account and personal details are erased; past records stay under "Deleted user".
export function DeleteUserDialog({ target, onClose, onDeleted }: DeleteProps) {
  const [people, setPeople] = useState<ActionTarget[]>([]);
  const [replacement, setReplacement] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    teamApi.list().then((all) => setPeople(all.filter((m) => m.isActive && m.id !== target.id))).catch(() => undefined);
  }, [target.id]);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await teamApi.remove(target.id, replacement || null);
      onDeleted();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  return (
    <Dialog title="Delete user permanently" onClose={onClose} testID="delete-dialog">
      <Who target={target} />
      <Text style={styles.warn}>This cannot be undone.</Text>
      <Text style={styles.text}>
        The account, sign-in, personal details and documents of this person are erased, and they are signed out at once. Past records (requests, approvals, attendance, payments) are kept and show “Deleted user” in place of the name.
      </Text>
      {error ? <ErrorBanner message={error} testID="delete-error" /> : null}
      <SelectField
        label="Hand their current work to (optional)"
        value={replacement}
        onChange={setReplacement}
        placeholder="Nobody – project managers will reassign"
        options={[{ value: '', label: 'Nobody – project managers will reassign' }, ...people.map((p) => ({ value: p.id, label: p.name, hint: roleName(p.role) }))]}
        testID="delete-replacement"
      />
      <Pressable onPress={() => setAgreed((a) => !a)} style={styles.agree} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} testID="delete-agree">
        <View style={[styles.box, agreed && styles.boxOn]}>{agreed ? <Text style={styles.tick}>✓</Text> : null}</View>
        <Text style={styles.agreeText}>I understand that {target.name} will be deleted permanently.</Text>
      </Pressable>
      <View style={styles.actions}>
        <Button title="Cancel" variant="ghost" onPress={onClose} testID="delete-cancel" />
        <Button title="Delete permanently" onPress={submit} loading={busy} disabled={!agreed} style={styles.danger} testID="delete-confirm" />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  card: { width: '100%', maxWidth: 480, maxHeight: '90%', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  body: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  who: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, backgroundColor: colors.surfaceAlt },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  text: { fontSize: 14, color: colors.text, lineHeight: 20 },
  warn: { fontSize: 14, fontWeight: '700', color: colors.danger },
  secret: { fontSize: 22, fontWeight: '700', letterSpacing: 2, color: colors.text, textAlign: 'center', paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, flexWrap: 'wrap' },
  agree: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  agreeText: { fontSize: 14, color: colors.text, flexShrink: 1 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.danger, borderColor: colors.danger },
  tick: { color: '#fff', fontWeight: '800', fontSize: 14 },
  danger: { backgroundColor: colors.danger },
});
