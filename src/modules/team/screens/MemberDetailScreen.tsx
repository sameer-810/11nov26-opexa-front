import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { TextField } from '../../../shared/ui/TextField';
import { SelectField } from '../../../shared/ui/SelectField';
import { StatusChip } from '../../../shared/ui/StatusChip';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { FormGrid, Lines, Panel, Split, useWide, WideField } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { teamApi } from '../api/teamApi';
import { canManageGps, GPS_OPTIONS, keysOf, partsFor, seesAll } from '../access';
import { DateBox } from '../components/DateBox';
import { PermissionEditor } from '../components/PermissionEditor';
import { NewPasswordDialog, ResetPasswordDialog } from '../components/UserActionDialogs';
import { useTeamMeta } from '../hooks/useTeamMeta';
import { ROLE_HINT, ROLE_LABEL, type EmployeeDoc, type MemberUpdate, type TeamMember } from '../types';
import { pickAttachment } from '../../requisition/components/Attachments';
import { saveBlob } from '../../../shared/download';
import { formatDate } from '../../../shared/format';
import type { Role } from '../../auth/types';
import { DepartmentPicker } from '../../department/DepartmentPicker';
import { ProjectAssignments } from '../components/ProjectAssignments';
import { can, PERMS } from '../../../shared/permissions';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';

type Props = NativeStackScreenProps<RootStackParamList, 'MemberDetail'>;

const formOf = (m: TeamMember) => ({
  name: m.name, phone: m.phone ?? '', role: m.role as Role, departmentId: m.departmentId ?? null,
  designation: m.employee?.designation ?? '', joiningDate: m.employee?.joiningDate ?? '', address: m.employee?.address ?? '', reportingManagerId: m.employee?.reportingManagerId ?? '',
});
type Form = ReturnType<typeof formOf>;
const EMPLOYEE = ['designation', 'joiningDate', 'address', 'reportingManagerId'] as const;

// One person: their details, what they can do, their projects and papers. "Change Access" opens the table of rights.
export function MemberDetailScreen({ navigation, route }: Props) {
  const { id, tempPassword } = route.params;
  const { user: me } = useAuth();
  const phone = !useWide(600);
  const { meta } = useTeamMeta();
  const [member, setMember] = useState<TeamMember | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [access, setAccess] = useState<string[] | null>(null); // the table is open with these ticks
  const [password, setPassword] = useState<'' | 'new' | 'reset'>(tempPassword ? 'new' : '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'access' | 'active' | 'gps'>('');
  const [gps, setGps] = useState<boolean | null>(null); // unsaved GPS choice; null = nothing picked
  const [stopping, setStopping] = useState(false);
  const [docs, setDocs] = useState<EmployeeDoc[]>([]);
  const [docLabel, setDocLabel] = useState('');
  const [docMsg, setDocMsg] = useState('');
  const [team, setTeam] = useState<TeamMember[]>([]);

  const apply = (m: TeamMember) => { setMember(m); setForm(formOf(m)); };
  const load = useCallback(async () => {
    setLoadError('');
    try {
      apply(await teamApi.get(id));
      teamApi.documents(id).then(setDocs).catch(() => undefined);
      teamApi.list().then(setTeam).catch(() => undefined);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const run = async (kind: 'save' | 'access' | 'active' | 'gps', body: MemberUpdate, done: string) => {
    setError('');
    setMessage('');
    setBusy(kind);
    try {
      apply(await teamApi.update(id, body));
      setMessage(done);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join(' - ') : 'Something went wrong');
      return false;
    } finally {
      setBusy('');
    }
  };

  const back = () => navigation.navigate('Team');
  if (loadError) return <AppScreen title="Person" onBack={back}><ErrorState message={loadError} onRetry={load} /></AppScreen>;
  if (!member || !meta || !form) return <AppScreen title="Person" onBack={back}><ActivityIndicator /></AppScreen>;

  const isOwner = member.role === 'owner';
  const other = !isOwner && member.id !== me?.id;
  const canManage = can(me, PERMS.TEAM_MANAGE);
  const canSetGps = canManageGps(me, member.id);
  const gpsMode = (gps ?? !!member.gpsTracking) ? 'gps' : 'standard';
  const gpsChanged = gps !== null && gps !== !!member.gpsTracking;
  const was = formOf(member);
  const changed = (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== was[k]);
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setForm({ ...form, [k]: v });
  const grow = phone ? styles.grow : undefined;

  // Only what changed is sent. A new kind of work brings that work's usual rights, as before.
  const save = () => {
    const body: MemberUpdate = {};
    if (form.name.trim() !== was.name) body.name = form.name.trim();
    if (form.phone.trim() !== was.phone) body.phone = form.phone.trim();
    if (form.role !== was.role) { body.role = form.role; body.permissions = meta.roleDefaults[form.role] ?? []; }
    if (form.departmentId !== was.departmentId) body.departmentId = form.departmentId;
    if (EMPLOYEE.some((k) => form[k] !== was[k])) body.employee = { designation: form.designation.trim(), joiningDate: form.joiningDate.trim() || null, address: form.address.trim(), reportingManagerId: form.reportingManagerId || null };
    return run('save', body, 'Changes saved');
  };
  // Separate endpoint: PUT /users/:id/gps-tracking with only { gpsTracking }.
  const saveGps = async () => {
    if (gps === null) return;
    setError(''); setMessage(''); setBusy('gps');
    try {
      const saved = await teamApi.setGps(id, gps);
      setMember({ ...member, gpsTracking: saved.gpsTracking });
      setGps(null);
      setMessage('GPS setting saved');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy('');
    }
  };
  const saveAccess = async () => { if (access && await run('access', { permissions: access }, 'Access saved')) setAccess(null); };
  const uploadDoc = async () => {
    setDocMsg('');
    try {
      const picked = await pickAttachment();
      if (!picked) return;
      setDocs(await teamApi.uploadDocument(member.id, picked, docLabel.trim()));
      setDocLabel('');
      setDocMsg('Paper added.');
    } catch (e) {
      setDocMsg(e instanceof ApiError ? e.message : 'Could not add it');
    }
  };
  const setActive = (isActive: boolean) => run('active', { isActive }, isActive ? `${member.name} can sign in again` : 'Login stopped. They are signed out.').then(() => setStopping(false));

  if (access) {
    const buttons = (
      <>
        <Button title="Cancel" variant="outline" onPress={() => { setAccess(null); setError(''); }} style={grow} testID="access-cancel" />
        <Button title="Save Access" onPress={() => void saveAccess()} loading={busy === 'access'} style={grow} testID="save-access" />
      </>
    );
    return (
      <AppScreen key="access" title={`Access Of ${member.name}`} help={phone ? 'Choose Full or Own, then tick each part' : 'First choose Full or Own. Then tick what this person can do in each part of the app.'} onBack={() => setAccess(null)} right={phone ? undefined : buttons} footer={phone ? buttons : undefined} testID="member-access-screen">
        {error ? <ErrorBanner message={error} testID="member-error" /> : null}
        <PermissionEditor catalog={meta.permissions} role={member.role} value={access} onChange={setAccess} />
      </AppScreen>
    );
  }

  const parts = partsFor(meta.permissions);
  const open = parts.filter((p) => keysOf(p).some((k) => member.permissions.includes(k))).length;
  const saveButton = canManage ? <Button title="Save" onPress={() => void save()} loading={busy === 'save'} disabled={!changed} style={grow} testID="save-member" /> : undefined;
  const keyButton = canManage && other ? <Button title="Temporary Password" icon="key" variant="outline" onPress={() => setPassword('reset')} testID="reset-password" /> : null;
  const main = (
    <>
      <Panel title="Details" right={member.isActive ? undefined : <StatusChip label="Login Stopped" tone="danger" testID="member-status" />} testID="member-employee">
        <FormGrid>
          <TextField label="Name" value={form.name} onChangeText={set('name')} editable={canManage} testID="emp-name" />
          {isOwner || !canManage ? <TextField label="Work" value={ROLE_LABEL[member.role]} editable={false} testID="detail-role" />
            : <SelectField label="Work" value={form.role} onChange={(r) => set('role')(r as Role)} options={meta.roles.map((r) => ({ value: r, label: ROLE_LABEL[r], hint: ROLE_HINT[r] }))} testID="detail-role" />}
          <TextField label="Mobile" value={form.phone} onChangeText={set('phone')} editable={canManage} keyboardType="phone-pad" inputMode="tel" testID="emp-phone" />
          <TextField label="Email" value={member.email} editable={false} style={styles.fixed} testID="emp-email" />
          <DateBox label="Joined" value={form.joiningDate} onChange={set('joiningDate')} editable={canManage} testID="emp-joining" />
          {canManage ? <SelectField label="Reports To" value={form.reportingManagerId} onChange={set('reportingManagerId')} testID="emp-manager"
            options={[{ value: '', label: 'Nobody' }, ...team.filter((t) => t.id !== member.id && t.isActive).map((t) => ({ value: t.id, label: t.name }))]} />
            : <TextField label="Reports To" value={team.find((t) => t.id === form.reportingManagerId)?.name ?? 'Nobody'} editable={false} />}
          <TextField label="Job Title" value={form.designation} onChangeText={set('designation')} placeholder={ROLE_LABEL[form.role]} editable={canManage} testID="emp-designation" />
          <DepartmentPicker value={form.departmentId} onChange={set('departmentId')} testID="member-department" />
          <WideField><TextField label="Address" value={form.address} onChangeText={set('address')} editable={canManage} testID="emp-address" /></WideField>
          {canSetGps ? <WideField><ChoiceChips label="GPS Tracking" value={gpsMode} onChange={(v) => setGps(v === 'gps')} options={GPS_OPTIONS} testID="emp-gps" /></WideField>
            : <WideField><TextField label="GPS Tracking" value={GPS_OPTIONS.find((o) => o.value === gpsMode)?.label ?? ''} editable={false} testID="emp-gps-readonly" /></WideField>}
        </FormGrid>
        {canSetGps ? <Button title="Save GPS Setting" variant="outline" onPress={() => void saveGps()} loading={busy === 'gps'} disabled={!gpsChanged} style={styles.tall} testID="save-gps" /> : null}
        {form.role !== was.role ? <Text style={styles.muted} testID="role-note">After saving, this person gets the usual rights of a {ROLE_LABEL[form.role]}. You can then change them with Change Access.</Text> : null}
      </Panel>
      <Panel title="What This Person Can Do" testID="member-access">
        <Lines items={[
          { label: 'Sees', value: seesAll(member) ? 'Every Project' : 'Own Projects Only' },
          { label: 'Parts open', value: `${isOwner ? parts.length : open} of ${parts.length}` },
          { label: 'Can approve', value: isOwner ? 'Everything' : member.permissions.includes('approval.act') ? 'What Is Sent To Them' : 'Nothing' },
        ]} />
        {isOwner ? <Text style={styles.muted}>The owner always has full access. It cannot be changed.</Text>
          : canManage ? <Button title="Change Access" variant="outline" onPress={() => { setMessage(''); setAccess(member.permissions); }} style={styles.tall} testID="change-access" /> : null}
      </Panel>
    </>
  );
  const side = (
    <Panel title={isOwner ? 'Papers' : 'Projects'}>
      {isOwner ? null : <ProjectAssignments userId={member.id} canEdit={canManage} />}
      {isOwner ? null : <Text style={styles.heading} accessibilityRole="header">Papers</Text>}
      {docs.length ? (
        <Lines items={docs.map((d) => ({
          label: d.label || d.name, sub: d.uploadedAt ? formatDate(d.uploadedAt.slice(0, 10)) : undefined, testID: `emp-doc-${d.id}`,
          value: <Button title="Open" variant="outline" onPress={() => { teamApi.downloadDocument(member.id, d.id).then((b) => saveBlob(b, d.name)).catch(() => setDocMsg('Could not open it')); }} />,
        }))} />
      ) : <Text style={styles.muted}>No papers yet.</Text>}
      {canManage ? (
        <>
          <TextField label="Name Of The Paper" value={docLabel} onChangeText={setDocLabel} placeholder="ID Proof, Contract" testID="emp-doc-label" />
          <Button title="Add Paper" icon="upload" variant="outline" onPress={() => void uploadDoc()} testID="emp-doc-upload" />
        </>
      ) : null}
      {docMsg ? <Text style={styles.muted} testID="emp-doc-msg">{docMsg}</Text> : null}
      {phone ? keyButton : null}
      {canManage && other ? (
        <View style={styles.stop}>
          {!member.isActive ? <Button title="Let This Person Sign In Again" variant="outline" onPress={() => void setActive(true)} loading={busy === 'active'} style={styles.tall} testID="reactivate" />
            : stopping ? (
              <>
                <Text style={styles.text}>They are signed out at once and cannot sign in. Their records stay.</Text>
                <View style={styles.row}>
                  <Button title="Cancel" variant="outline" onPress={() => setStopping(false)} style={styles.grow} />
                  <Button title="Yes, Stop" onPress={() => void setActive(false)} loading={busy === 'active'} style={styles.danger} testID="confirm-deactivate" />
                </View>
              </>
            ) : <Button title="Stop This Person’s Login" variant="outline" onPress={() => setStopping(true)} style={styles.tall} testID="deactivate" />}
        </View>
      ) : null}
    </Panel>
  );

  return (
    <AppScreen title={member.name} onBack={back} right={phone ? undefined : <>{keyButton}{saveButton}</>} footer={phone ? saveButton : undefined} testID="member-detail-screen">
      {message ? <Text style={styles.ok} testID="member-message" accessibilityLiveRegion="polite">{message}</Text> : null}
      {error ? <ErrorBanner message={error} testID="member-error" /> : null}
      <Split main={main} side={side} />
      {password === 'new' && tempPassword ? <NewPasswordDialog target={member} password={tempPassword} onClose={() => setPassword('')} /> : null}
      {password === 'reset' ? <ResetPasswordDialog target={member} onClose={() => setPassword('')} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  tall: { minHeight: 46 },
  heading: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 10 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
  fixed: { backgroundColor: colors.surfaceAlt },
  row: { flexDirection: 'row', gap: 10 },
  stop: { gap: 10, marginTop: 24 },
  danger: { flex: 1, backgroundColor: colors.danger },
});
