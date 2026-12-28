import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Panel } from '../../../shared/ui/page';
import { AuthLayout } from '../../auth/components/AuthLayout';
import { colors } from '../../../shared/designSystem';
import { passwordProblem } from '../../auth/auth.validation';
import { authApi } from '../../auth/api/authApi';

type Props = NativeStackScreenProps<RootStackParamList, 'ChangePassword' | 'SetPassword'>;
type Form = { currentPassword: string; newPassword: string; confirm: string };

export function ChangePasswordScreen({ navigation }: Props) {
  const { user, setCurrentUser, setSession, signOut } = useAuth();
  const forced = Boolean(user?.mustChangePassword);
  const [form, setForm] = useState<Form>({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Partial<Form>>({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    setFormError('');
    const e: Partial<Form> = {};
    if (!form.currentPassword) e.currentPassword = forced ? 'Enter the temporary password' : 'Enter the password you use now';
    const p = passwordProblem(form.newPassword);
    if (p) e.newPassword = p;
    if (form.confirm !== form.newPassword) e.confirm = 'The two passwords are not the same';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { accessToken, refreshToken, ...updated } = await authApi.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setDone(true);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      // The old session (and the temporary password) stopped working with this change; carry on with the new one.
      if (accessToken && refreshToken) await setSession({ accessToken, refreshToken }, updated);
      else setCurrentUser(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        const fe: Partial<Form> = {};
        err.details.forEach((d) => {
          fe[d.field as keyof Form] = d.message;
        });
        setErrors(fe);
        setFormError(err.message);
      } else setFormError('Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const fields = (
    <>
      {done && !forced ? <Text style={styles.ok} testID="password-changed">Your new password is saved.</Text> : null}
      {formError ? <ErrorBanner message={formError} testID="change-password-error" /> : null}
      <TextField label={forced ? 'Temporary Password' : 'Password Now'} testID="cp-current" value={form.currentPassword} onChangeText={set('currentPassword')} error={errors.currentPassword} secureTextEntry autoComplete="current-password" />
      <TextField label="New Password" testID="cp-new" value={form.newPassword} onChangeText={set('newPassword')} error={errors.newPassword} secureTextEntry autoComplete="new-password" />
      <TextField label="Type The New Password Again" testID="cp-confirm" value={form.confirm} onChangeText={set('confirm')} error={errors.confirm} secureTextEntry autoComplete="new-password" onSubmitEditing={submit} />
      <Button title="Save Password" onPress={submit} loading={busy} testID="cp-submit" />
      <Text style={styles.note}>Use at least 8 letters and numbers.</Text>
    </>
  );
  if (forced) {
    return (
      <AuthLayout title="Set A New Password" phoneTitle="Set A New Password" phoneNote="Type the temporary password one time, and your new password two times." testID="change-password-screen">
        {fields}
        <Button title="Sign Out" variant="ghost" onPress={signOut} testID="cp-signout" />
      </AuthLayout>
    );
  }
  return (
    <AppScreen title="Set A New Password" onBack={() => navigation.navigate('Dashboard')} testID="change-password-screen">
      <View style={styles.form}><Panel>{fields}</Panel></View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  form: { width: '100%', maxWidth: 480 },
  note: { fontSize: 15, color: colors.textMuted },
  ok: { color: colors.success, fontWeight: '600', fontSize: 15 },
});
