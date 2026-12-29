import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ApiError } from '../../../shared/api/apiClient';
import { colors, radius } from '../../../shared/designSystem';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { CellMenu } from '../../../shared/ui/CellMenu';
import { projectFinanceApi, type BoqHeader, type BoqHeaderDetail, type BoqPerson } from '../../projectFinance/projectFinanceApi';
import { ROLE_LABEL } from '../../team/types';
import type { Project } from '../types';

type Person = NonNullable<BoqPerson>;
type Props = { project: Project; boq: BoqHeader; onAssigned: (boq: BoqHeaderDetail) => void };
const SEARCH_FROM = 8; // a search box once the list is longer than this
const roleOf = (p: Person) => ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? p.role;
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

// The "Assigned to" cell of the BOQ list. The owner and people who manage projects get "+ Assign" on an approved
// BOQ, or the assignee's name with a list to change or remove it; everyone else reads the name. The list hangs from
// the cell (CellMenu draws it above the page on the web, so the scrolling table cannot cut it). The server checks
// who may assign, which BOQ and to whom again.
// ponytail: on a phone app (not the web) the list closes by tapping the cell again; add a backdrop if that is not enough.
export function BoqAssignCell({ project, boq, onAssigned }: Props) {
  const { user } = useAuth();
  const mayAssign = user?.role === 'owner' || can(user, PERMS.PROJECT_MANAGE);
  const approved = boq.status === 'approved'; // only an approved BOQ takes a new assignee; removing is always open
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const sending = useRef(false);
  const phone = useWindowDimensions().width < 600;
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const menuId = `boq-assign-menu-${boq.number}`;

  useEffect(() => {
    if (!open || Platform.OS !== 'web') return undefined;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      const cell = anchor.current as unknown as Node | null;
      if (!cell?.contains(t) && !document.querySelector(`[data-testid="${menuId}"]`)?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open, menuId]);

  if (!mayAssign || (!approved && !boq.assignedTo)) return <Text style={styles.name} testID={`boq-assigned-${boq.number}`}>{boq.assignedTo?.name ?? '—'}</Text>;

  const show = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true); setProblem(''); setQuery(''); setPeople(approved ? null : []);
    if (!approved) return;
    try { setPeople(await projectFinanceApi.assignableUsers(project.id, boq.id)); } catch (e) { setPeople([]); setProblem(message(e, 'Could not load the employees')); }
  };
  const save = async (to: string | null) => {
    if (sending.current) return;
    if (to === (boq.assignedTo?.id ?? null)) { setOpen(false); return; }
    sending.current = true; setBusy(true); setProblem('');
    try { onAssigned(await projectFinanceApi.assignBoq(project.id, boq.id, to)); setOpen(false); } catch (e) { setProblem(message(e, 'Could not assign the BOQ')); } finally { sending.current = false; setBusy(false); }
  };
  const q = query.trim().toLowerCase();
  const shown = (people ?? []).filter((p) => !q || `${p.name} ${roleOf(p)}`.toLowerCase().includes(q));

  return (
    <View style={[styles.wrap, open && styles.wrapOpen]}>
      <Pressable ref={anchor} onPress={show} style={[styles.trigger, phone && styles.finger, !boq.assignedTo && styles.add]} accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={boq.assignedTo ? `${boq.number} assigned to ${boq.assignedTo.name}. Change or remove` : `Assign ${boq.number}`} testID={`boq-assign-${boq.number}`}>
        <Text numberOfLines={1} style={boq.assignedTo ? styles.name : styles.addText}>{boq.assignedTo ? boq.assignedTo.name : '+ Assign'}</Text>
        {boq.assignedTo ? <Text style={styles.caret}>▾</Text> : null}
      </Pressable>
      {open ? (
        <CellMenu anchorRef={anchor} testID={menuId}>
          {(people?.length ?? 0) > SEARCH_FROM ? (
            <TextInput autoFocus value={query} onChangeText={setQuery} placeholder="Search name or role" placeholderTextColor={colors.textMuted} autoCapitalize="none"
              style={styles.search} accessibilityLabel="Search employees" testID={`${menuId}-search`} />
          ) : null}
          {problem ? <Text style={styles.error} accessibilityRole="alert" testID={`${menuId}-error`}>{problem}</Text> : null}
          {!people ? <Text style={styles.note} testID={`${menuId}-loading`}>Loading employees…</Text> : null}
          {approved && people && !people.length && !problem ? <Text style={styles.note} testID={`${menuId}-empty`}>No eligible employees.</Text> : null}
          {people?.length && !shown.length ? <Text style={styles.note}>No employee matches.</Text> : null}
          {!approved ? <Text style={styles.note}>This BOQ is not approved: it can only be taken back.</Text> : null}
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {shown.map((p) => {
              const current = p.id === boq.assignedTo?.id;
              return (
                <Pressable key={p.id} disabled={busy} onPress={() => save(p.id)} style={[styles.option, current && styles.optionCurrent, busy && styles.dim]}
                  accessibilityRole="button" accessibilityState={{ selected: current, disabled: busy }} testID={`${menuId}-opt-${p.id}`}>
                  <Text numberOfLines={1} style={styles.optionText}>{p.name}<Text style={styles.hint}>  {roleOf(p)}</Text></Text>
                  {current ? <Text style={styles.currentTag}>Current</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          {boq.assignedTo ? (
            <Pressable disabled={busy} onPress={() => save(null)} style={[styles.option, busy && styles.dim]} accessibilityRole="button" testID={`${menuId}-remove`}>
              <Text style={styles.remove}>Remove assignment</Text>
            </Pressable>
          ) : null}
        </CellMenu>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 2, alignSelf: 'flex-start', maxWidth: '100%' },
  wrapOpen: { zIndex: 20 },
  finger: { minHeight: 44 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  add: { borderColor: colors.primary, borderStyle: 'dashed' },
  addText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  name: { fontSize: 14, color: colors.text, flexShrink: 1 },
  caret: { fontSize: 12, color: colors.textMuted },
  search: { minHeight: 36, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: colors.border, fontSize: 14, color: colors.text },
  list: { maxHeight: 200 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: 8, borderBottomWidth: 1, borderColor: colors.border },
  optionCurrent: { borderLeftWidth: 3, borderLeftColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { fontSize: 14, color: colors.text, flexShrink: 1 },
  hint: { fontSize: 12, color: colors.textMuted },
  currentTag: { fontSize: 11, fontWeight: '600', color: colors.primary },
  remove: { fontSize: 14, color: colors.danger },
  note: { padding: 8, fontSize: 13, color: colors.textMuted },
  error: { padding: 8, fontSize: 13, color: colors.danger },
  dim: { opacity: 0.5 },
});
