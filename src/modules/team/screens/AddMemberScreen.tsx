import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { FormGrid, Panel, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import type { Role } from '../../auth/types';
import { PermissionEditor } from '../components/PermissionEditor';
import { useTeamMeta } from '../hooks/useTeamMeta';
import { teamApi } from '../api/teamApi';
import { ROLE_HINT, ROLE_LABEL, type NewMemberInput } from '../types';
import { generateTempPassword, validateNewMember, type MemberErrors } from '../team.validation';

type Props = NativeStackScreenProps<RootStackParamList, 'AddMember'>;
const ROLES = ['project_manager', 'engineer', 'supervisor', 'purchaser', 'store_incharge', 'service_head', 'accounts', 'hr', 'hod', 'director', 'admin', 'staff', 'worker', 'contractor'] as const;

export function AddMemberScreen({ navigation }: Props) {
  const phone = !useWide(600);
  const [form, setForm] = useState<NewMemberInput>({ name: '', email: '', phone: '', role: '', password: generateTempPassword() });
  const { meta } = useTeamMeta();
  // null = untouched: the account gets the role's own defaults.
  const [perms, setPerms] = useState<string[] | null>(null);
  const [errors, setErrors] = useState<MemberErrors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [subcontractors, setSubcontractors] = useState<{ id: string; name: string }[]>([]);
  // A contractor login belongs to one subcontractor (Phase 2 access).
  useEffect(() => {
    if (form.role === 'contractor' && !subcontractors.length) void teamApi.assignmentOptions().then((o) => setSubcontractors(o.subcontractors)).catch(() => undefined);
  }, [form.role, subcontractors.length]);

  const set = (k: keyof NewMemberInput) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    setFormError('');
    const found = validateNewMember(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { subcontractorId, ...rest } = form;
      const member = await teamApi.create({ ...rest, email: form.email.trim(), ...(perms ? { permissions: perms } : {}), ...(form.role === 'contractor' && subcontractorId ? { subcontractorId } : {}) });
      navigation.replace('MemberDetail', { id: member.id, tempPassword: form.password });
    } catch (e) {
      if (e instanceof ApiError) {
        const fe: MemberErrors = {};
        e.details.forEach((d) => {
          fe[d.field as keyof NewMemberInput] = d.message;
        });
        setErrors(fe);
        setFormError(e.message);
      } else setFormError('Something went wrong');
      setBusy(false);
    }
  };

  const save = <Button title="Save" onPress={submit} loading={busy} style={phone ? styles.grow : undefined} testID="member-submit" />;
  const cancel = <Button title="Cancel" variant="outline" onPress={() => navigation.goBack()} style={phone ? styles.grow : undefined} />;
  const problem = (id: string, text?: string) => (text ? <Text style={styles.error} testID={id}>{text}</Text> : null);
  return (
    <AppScreen title="Add Person" onBack={() => navigation.goBack()} right={phone ? undefined : <>{cancel}{save}</>} footer={phone ? <>{cancel}{save}</> : undefined} testID="add-member-screen">
      {formError ? <ErrorBanner message={formError} testID="add-member-error" /> : null}
      <Panel title="Details">
        <FormGrid>
          <TextField label="Name" testID="member-name" value={form.name} onChangeText={set('name')} error={errors.name} />
          <View style={styles.field}>
            <SelectField label="Work" testID="member-role" value={form.role} onChange={(r) => { set('role')(r); setPerms(null); }} placeholder="Choose" options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], hint: ROLE_HINT[r] }))} />
            {problem('member-role-error', errors.role)}
          </View>
          {form.role === 'contractor' ? (
            <View style={styles.field}>
              <SelectField label="Contractor" testID="member-subcontractor" value={form.subcontractorId ?? ''} onChange={set('subcontractorId')} placeholder="Choose" options={subcontractors.map((s) => ({ value: s.id, label: s.name }))} />
              {problem('member-subcontractor-error', errors.subcontractorId)}
            </View>
          ) : null}
          <TextField label="Mobile" testID="member-phone" value={form.phone} onChangeText={set('phone')} error={errors.phone} keyboardType="phone-pad" inputMode="tel" />
          <TextField label="Email" testID="member-email" value={form.email} onChangeText={set('email')} error={errors.email} autoCapitalize="none" keyboardType="email-address" inputMode="email" />
          <View style={styles.password}>
            <View style={styles.grow}><TextField label="Temporary Password" testID="member-password" value={form.password} onChangeText={set('password')} error={errors.password} autoCapitalize="characters" /></View>
            <Button title="Make Another" icon="key" variant="outline" onPress={() => set('password')(generateTempPassword())} testID="member-generate" />
          </View>
        </FormGrid>
      </Panel>
      {form.role && meta ? (
        <>
          <Text style={styles.heading} accessibilityRole="header">What This Person Can Do</Text>
          <PermissionEditor catalog={meta.permissions} role={form.role} value={perms ?? meta.roleDefaults[form.role as Role] ?? []} onChange={setPerms} />
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  field: { gap: 6 },
  password: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  heading: { fontSize: 17, fontWeight: '600', color: colors.text },
  error: { fontSize: 13, color: colors.danger },
});
