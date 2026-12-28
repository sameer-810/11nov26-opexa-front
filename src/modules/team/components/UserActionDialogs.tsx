import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { Button } from '../../../shared/ui/Button';
import { Dialog } from '../../../shared/ui/Dialog';
import { Icon } from '../../../shared/ui/Icon';
import { Steps, useWide } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { colors, radius } from '../../../shared/designSystem';
import { passwordProblem } from '../../auth/auth.validation';
import type { Role } from '../../auth/types';
import { teamApi } from '../api/teamApi';
import { ROLE_LABEL, type ActionTarget } from '../types';

const roleName = (role: string) => ROLE_LABEL[role as Role] ?? role;
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong');

// A new temporary password in large letters with Copy beside it, and what happens next. It is shown only one time.
export function IssuedPassword({ password }: { password: string }) {
  const wide = useWide(600);
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(password); setCopied(true); } catch { setCopied(false); } };
  const button = Platform.OS === 'web' ? <Button title={copied ? 'Copied' : 'Copy'} icon={copied ? 'check' : 'clipboard'} onPress={() => void copy()} style={wide ? undefined : styles.big} testID="reset-copy" /> : null;
  return (
    <>
      <View style={[styles.secretBox, !wide && styles.center]}>
        <Text style={styles.secret} selectable testID="reset-issued">{password}</Text>
        {wide ? button : null}
      </View>
      {wide ? (
        <Steps items={[
          { state: 'done', label: 'Password Is Made', sub: 'It is shown only one time' },
          { state: 'now', label: 'Copy And Send It', sub: 'By WhatsApp or message' },
          { state: 'later', label: 'They Sign In With It' },
          { state: 'later', label: 'They Set A New Password', sub: 'They type the new one two times' },
        ]} />
      ) : (
        <>
          <Text style={styles.text}>It is shown only one time. Send it to the person. After signing in, they set their own password.</Text>
          {button}
        </>
      )}
    </>
  );
}

// The password of a person who was just added.
export function NewPasswordDialog({ target, password, onClose }: { target: ActionTarget; password: string; onClose: () => void }) {
  const wide = useWide(600);
  return (
    <Dialog title="Temporary Password" help={`For ${target.name}, ${target.email}`} onClose={onClose} testID="new-password-dialog" footer={<Button title="Done" variant="outline" onPress={onClose} style={wide ? undefined : styles.wideButton} testID="new-password-done" />}>
      <IssuedPassword password={password} />
    </Dialog>
  );
}

type ResetProps = { target: ActionTarget; onClose: () => void };

// The app makes a temporary password (or takes a typed one). The person is signed out everywhere, so it asks once first,
// and they must set their own password at the next sign-in.
export function ResetPasswordDialog({ target, onClose }: ResetProps) {
  const wide = useWide(600);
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
    <Dialog title="Temporary Password" help={`For ${target.name}, ${target.email}`} onClose={onClose} testID="reset-dialog"
      footer={issued ? <Button title="Done" variant="outline" onPress={onClose} style={wide ? undefined : styles.wideButton} testID="reset-done" /> : (
        <>
          <Button title="Cancel" variant="outline" onPress={onClose} testID="reset-cancel" />
          <Button title="Make Password" icon="key" onPress={submit} loading={busy} testID="reset-confirm" />
        </>
      )}>
      {issued ? <IssuedPassword password={issued} /> : (
        <>
          <Text style={styles.text}>The old password stops working and they are signed out everywhere. They sign in with the new one and then set their own.</Text>
          {error ? <ErrorBanner message={error} testID="reset-error" /> : null}
          <TextField label="Your Own Choice (Leave Empty And The App Makes One)" value={password} onChangeText={(v) => { setPassword(v); setFieldError(''); }} error={fieldError} autoCapitalize="none" testID="reset-temp-input" />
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
    <Dialog title={`Delete ${target.name}?`} help={`${target.name} cannot sign in after this. Old requests, challans and vouchers stay in the records, with “Deleted user” in place of the name.`} onClose={onClose} testID="delete-dialog"
      footer={(
        <>
          <Button title="Cancel" variant="outline" onPress={onClose} testID="delete-cancel" />
          <Button title="Delete Person" icon="trash" onPress={submit} loading={busy} disabled={!agreed} style={styles.danger} testID="delete-confirm" />
        </>
      )}>
      {error ? <ErrorBanner message={error} testID="delete-error" /> : null}
      <SelectField
        label="Give Pending Work To"
        value={replacement}
        onChange={setReplacement}
        placeholder="Nobody, a manager will give it later"
        options={[{ value: '', label: 'Nobody, a manager will give it later' }, ...people.map((p) => ({ value: p.id, label: p.name, hint: roleName(p.role) }))]}
        testID="delete-replacement"
      />
      <Pressable onPress={() => setAgreed((a) => !a)} style={styles.agree} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} aria-checked={agreed} testID="delete-agree">
        <View style={[styles.box, agreed && styles.boxOn]}>{agreed ? <Icon name="check" size={16} color="#FFFFFF" strokeWidth={2.4} /> : null}</View>
        <Text style={[styles.text, styles.shrink]}>Yes, delete this person. This cannot be undone.</Text>
      </Pressable>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  shrink: { flexShrink: 1 },
  secretBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt, paddingHorizontal: 16, paddingVertical: 14 },
  center: { justifyContent: 'center' },
  secret: { fontSize: 25, fontWeight: '600', letterSpacing: 2, color: colors.text },
  wideButton: { flex: 1 },
  big: { minHeight: 50 },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.danger, borderColor: colors.danger },
  danger: { backgroundColor: colors.danger },
});
