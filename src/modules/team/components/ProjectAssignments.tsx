import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { brandName } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { SelectField } from '../../../shared/ui/SelectField';
import { colors, glass, radius } from '../../../shared/designSystem';
import { teamApi } from '../api/teamApi';
import type { AssignmentInput, AssignmentOptions } from '../types';

type Props = { userId: string; canEdit: boolean };
type Draft = Record<string, AssignmentInput>;
const key = (d: Draft) => JSON.stringify(Object.values(d).map((r) => [r.projectId, [...r.siteIds].sort(), r.financeAccess]).sort());

// The projects of one person: Remove, Add Project, and whether they see rates and amounts there. Nothing changes until
// Save Projects is pressed. A project with more than one site (older records) also shows its sites.
export function ProjectAssignments({ userId, canEdit }: Props) {
  const [options, setOptions] = useState<AssignmentOptions | null>(null);
  const [seesAll, setSeesAll] = useState(false);
  const [saved, setSaved] = useState<Draft>({});
  const [draft, setDraft] = useState<Draft>({});
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const apply = (rows: AssignmentInput[]) => {
    // The server no longer sends siteIds (one project = one site), so default it.
    const d = Object.fromEntries(rows.map((r) => [r.projectId, { projectId: r.projectId, siteIds: r.siteIds ?? [], financeAccess: r.financeAccess }]));
    setSaved(d);
    setDraft(d);
  };
  const load = useCallback(async () => {
    setError('');
    try {
      const [o, a] = await Promise.all([teamApi.assignmentOptions(), teamApi.assignments(userId)]);
      setOptions(o);
      setSeesAll(a.seesAllProjects);
      apply(a.assignments);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the projects');
    }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  if (!options) return error ? <ErrorBanner message={error} testID="assign-error" /> : <ActivityIndicator />;

  const add = (id: string) => { setMessage(''); setAdding(false); setDraft((d) => ({ ...d, [id]: { projectId: id, siteIds: [], financeAccess: false } })); };
  const remove = (id: string) => { setMessage(''); setDraft(({ [id]: _gone, ...rest }) => rest); };
  const change = (id: string, patch: Partial<AssignmentInput>) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  const mine = options.projects.filter((p) => draft[p.id]);
  const others = options.projects.filter((p) => !draft[p.id]);
  const changed = key(draft) !== key(saved);

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await teamApi.saveAssignments(userId, Object.values(draft));
      apply(res.assignments);
      setMessage('Projects saved. The change applies at once.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap} testID="project-assignments">
      {seesAll ? <Text style={styles.muted} testID="assign-sees-all">This person can look at every project. Add the projects they work on.</Text> : null}
      {error ? <ErrorBanner message={error} testID="assign-error" /> : null}
      {message ? <Text style={styles.ok} testID="assign-message">{message}</Text> : null}
      {mine.length === 0 && !seesAll ? <Text style={styles.muted}>No projects yet.</Text> : null}
      {mine.map((p, i) => {
        const a = draft[p.id];
        const sites = p.sites ?? [];
        return (
          <View key={p.id} style={[styles.item, i > 0 && styles.line]} testID={`assigned-${p.code}`}>
            <View style={styles.row}>
              <Text style={styles.project}>{brandName(p.name)}</Text>
              {canEdit ? <Button title="Remove" variant="outline" onPress={() => remove(p.id)} testID={`unassign-${p.code}`} /> : null}
            </View>
            {sites.length > 1 ? (
              <View style={styles.chips}>
                {sites.map((s) => {
                  const on = a.siteIds.includes(s.id);
                  return (
                    <Pressable key={s.id} disabled={!canEdit} onPress={() => change(p.id, { siteIds: on ? a.siteIds.filter((x) => x !== s.id) : [...a.siteIds, s.id] })} style={[styles.chip, on && styles.chipOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} testID={`assign-${p.code}-${s.code}`}>
                      <Text style={styles.project}>{s.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <View style={styles.row}>
              <Text onPress={canEdit ? () => change(p.id, { financeAccess: !a.financeAccess }) : undefined} style={[styles.muted, styles.press]}>Sees rates and amounts</Text>
              <Switch value={a.financeAccess} onValueChange={(on) => change(p.id, { financeAccess: on })} disabled={!canEdit} accessibilityLabel={`Sees rates and amounts of ${p.name}`} testID={`assign-${p.code}-finance`} />
            </View>
          </View>
        );
      })}
      {canEdit && adding ? <SelectField label="Add Project" value="" onChange={add} startOpen options={others.map((p) => ({ value: p.id, label: brandName(p.name), hint: p.status !== 'active' ? p.status : undefined }))} testID="assign-pick" /> : null}
      {canEdit && !adding && others.length ? <Button title="Add Project" variant="outline" onPress={() => setAdding(true)} testID="assign-add" /> : null}
      {canEdit && changed ? <Button title="Save Projects" variant="outline" icon="check" onPress={save} loading={busy} testID="save-assignments" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  press: { paddingVertical: 12 }, // the words can be pressed too: the switch alone is small for a finger
  wrap: { gap: 10 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted, flexShrink: 1 },
  ok: { fontSize: 14, color: colors.success, fontWeight: '600' },
  item: { gap: 4, paddingBottom: 6 },
  line: { borderTopWidth: 1, borderColor: glass.line, paddingTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  project: { fontSize: 15, lineHeight: 21, color: colors.text, flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary, boxShadow: `inset 0 0 0 1px ${colors.primary}` },
});
