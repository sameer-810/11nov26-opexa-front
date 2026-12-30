import { useEffect, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { routeForLink } from '../../../navigation/routeForLink';
import { ApiError, cached } from '../../../shared/api/apiClient';
import { colors, touch } from '../../../shared/designSystem';
import { motion } from '../../../shared/motion';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { lit } from '../../../shared/ui/Glass';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { useProjectNames } from '../../project/useProjectName';
import { FloatingPopup } from '../../reminder/FloatingPopup';
import { reminderApi } from '../../reminder/reminderApi';
import { notificationApi, type AppNotification } from '../api/notificationApi';
import { lookOf } from '../look';
import { agoText, keyParts, messageProject, messageTitle } from '../words';
import { EmailPreference, SoundPreference } from './EmailPreference';

const SHOWN = 20; // the newest ones; See All has the rest
const WIDTH = 384;
type Go = (route: string, params?: object) => void;
type PanelProps = {
  visible: boolean;
  onClose: () => void;
  go: Go;
  projectId?: string | null;
  onUnread: (count: number) => void; // keeps the number on the bell right
};

// The window that opens from the bell: on a computer it hangs from the bell, on a phone it comes up from the bottom.
// It only shows and marks messages; new-message pop-ups and sounds stay with NotificationAlert.
export function NotificationPanel({ anchorRef, ...p }: PanelProps & { anchorRef?: RefObject<HostInstance | null> }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Escape (or the phone's back button) in a row's small menu closes that menu only, not the panel under it.
  const menuUntil = useRef(0);
  const onMenu = (open: boolean) => { menuUntil.current = open ? Infinity : Date.now() + 400; };
  const close = () => { if (Date.now() > menuUntil.current) p.onClose(); };
  useEffect(() => { menuUntil.current = 0; }, [p.visible]);
  if (!p.visible) return null;
  if (anchorRef) {
    return (
      <FloatingPopup anchorRef={anchorRef} visible onClose={close} estimate={{ width: WIDTH, height: 460 }} testID="notif-panel" label="Notifications" style={styles.float}>
        <Content {...p} onMenu={onMenu} maxList={Math.min(440, height - 190)} />
      </FloatingPopup>
    );
  }
  return (
    <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={close} statusBarTranslucent>
      <View style={[styles.scrim, motion.fade]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Close" testID="notif-panel-backdrop" />
        <View style={[styles.sheet, motion.rise, { paddingBottom: insets.bottom }]} role="dialog" accessibilityViewIsModal accessibilityLabel="Notifications" testID="notif-panel">
          <View style={styles.handle} />
          <Content {...p} onMenu={onMenu} maxList={height * 0.62} phone />
        </View>
      </View>
    </Modal>
  );
}

function Content({ onClose, go, projectId, onUnread, onMenu, maxList, phone }: PanelProps & { onMenu: (open: boolean) => void; maxList: number; phone?: boolean }) {
  const { user } = useAuth();
  const names = useProjectNames();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const [settings, setSettings] = useState(false);
  const live = useRef(true);
  const count = useRef(0);
  const unread = (n: number) => { count.current = n; onUnread(n); };

  const load = () => {
    setError('');
    cached(() => notificationApi.list(), (r) => { if (live.current) { setItems(r.items); unread(r.unread); } })
      .catch((e) => { if (live.current) setError(e instanceof ApiError ? e.message : 'Could not load the notifications'); });
  };
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Shown as read at once; put back if the server did not take it.
  const read = (n: AppNotification) => {
    if (n.read) return;
    const mark = (value: boolean) => setItems((all) => all?.map((x) => (x.id === n.id ? { ...x, read: value } : x)) ?? null);
    mark(true); setProblem(''); unread(Math.max(0, count.current - 1));
    notificationApi.read(n.id).catch(() => { unread(count.current + 1); if (live.current) { mark(false); setProblem('Could not mark it as read. Try again.'); } });
  };
  const visit = (n: AppNotification, link: string | null | undefined) => {
    read(n);
    const target = routeForLink(link, user);
    if (target) { onClose(); go(target.name, target.params); }
  };
  const complete = async (n: AppNotification) => {
    setProblem('');
    try { await reminderApi.complete(n.meta?.reminderId as string); read(n); } catch { if (live.current) setProblem('Could not mark it completed. Open the reminder and try there.'); }
  };
  const all = () => { onClose(); go('Notifications'); };

  // Inside a project no other project is named: its messages wait under See All.
  const here = projectId ? names[projectId] : undefined;
  const other = (n: AppNotification) => { const name = here ? messageProject(n, names) : ''; return Boolean(name && name !== here); };
  const mine = items?.filter((n) => !other(n)) ?? [];
  const elsewhere = items?.some((n) => !n.read && other(n));

  return (
    <View style={phone ? undefined : styles.fixed}>
      <View style={[styles.head, settings && styles.headBack]}>
        {settings ? <Tap icon="chevronLeft" label="Back To Notifications" onPress={() => setSettings(false)} testID="notif-settings-back" phone={phone} /> : null}
        <Text style={styles.heading} accessibilityRole="header">{settings ? 'Notification Settings' : 'Notifications'}</Text>
        {settings ? null : <Tap icon="gear" label="Notification Settings" onPress={() => setSettings(true)} testID="notif-settings" phone={phone} />}
      </View>
      {settings ? <View style={styles.settings}><EmailPreference /><SoundPreference /></View> : (
        <>
          {problem ? <Text style={styles.problem} accessibilityRole="alert">{problem}</Text> : null}
          <ScrollView style={{ maxHeight: maxList }} testID="notif-list">
            {error && !items ? <View style={styles.pad}><ErrorState message={error} onRetry={load} /></View> : null}
            {!items && !error ? <ActivityIndicator style={styles.wait} /> : null}
            {items && !mine.length ? <Text style={styles.none}>{here ? 'No notifications for this project yet.' : 'No notifications yet. When someone asks, approves or sends something, you see it here.'}</Text> : null}
            {mine.slice(0, SHOWN).map((n) => (
              <Row key={n.id} n={n} project={here ? '' : messageProject(n, names)} phone={phone} onMenu={onMenu} onPress={() => visit(n, n.link)}
                actions={[
                  n.meta?.recordLink && n.meta.recordLink !== n.link && routeForLink(n.meta.recordLink, user) ? { label: 'Open Record', icon: 'file' as const, id: 'record', run: () => visit(n, n.meta?.recordLink) } : null,
                  routeForLink(n.link, user) ? { label: n.type === 'reminder.user' && n.meta?.recordLink !== n.link ? 'View Reminder' : 'Open', icon: 'chevronRight' as const, id: 'open', run: () => visit(n, n.link) } : null,
                  n.meta?.reminderId && n.meta.module !== 'approval' && !n.read ? { label: 'Mark Completed', icon: 'check' as const, id: 'complete', run: () => void complete(n) } : null,
                  n.read ? null : { label: 'Mark As Read', icon: 'check' as const, id: 'read', run: () => read(n) },
                  { label: 'Show In All Notifications', icon: 'list' as const, id: 'all', run: all },
                ].filter((a) => a !== null)} />
            ))}
          </ScrollView>
          {elsewhere ? <Text style={styles.elsewhere}>Unread ones outside this project are in See All</Text> : null}
          <Pressable onPress={all} accessibilityRole="link" style={(s) => [styles.all, lit(s) && styles.lit]} testID="notif-see-all"><Text style={styles.allText}>See All Notifications</Text></Pressable>
        </>
      )}
    </View>
  );
}

type Action = { label: string; icon: IconName; id: string; run: () => void };

function Row({ n, project, phone, onMenu, onPress, actions }: { n: AppNotification; project: string; phone?: boolean; onMenu: (open: boolean) => void; onPress: () => void; actions: Action[] }) {
  const look = lookOf(n);
  const dots = useRef<HostInstance | null>(null);
  const [open, setOpenState] = useState(false);
  const setOpen = (value: boolean) => { setOpenState(value); onMenu(value); };
  const title = messageTitle(n);
  // The body of an approval repeats its title, except when it was handed over or needs its details.
  const body = n.type === 'approval.assigned' ? '' : n.body;
  const ago = agoText(n.createdAt);
  return (
    <View style={[styles.row, !n.read && styles.rowNew]} testID={`notif-row-${n.id}`}>
      <Pressable onPress={onPress} style={(s) => [styles.press, lit(s) && styles.lit]} accessibilityRole="button" testID={`notif-item-${n.id}`}
        accessibilityLabel={[n.read ? '' : 'New', look.label, title, body, project, ago].filter(Boolean).join(', ')}>
        <View style={[styles.round, { backgroundColor: look.back }]}><Icon name={look.icon} size={16} color={look.color} /></View>
        <View style={styles.words}>
          <Text style={[styles.title, n.read && styles.old]} numberOfLines={3}>{keyParts(title, n.meta?.submittedBy).map((x, i) => <Text key={i} style={x.key ? styles.key : undefined}>{x.text}</Text>)}</Text>
          {body ? <Text style={styles.body} numberOfLines={2}>{keyParts(body).map((x, i) => <Text key={i} style={x.key ? styles.key : undefined}>{x.text}</Text>)}</Text> : null}
          <View style={styles.foot}>
            {n.read ? null : <View style={styles.dot} testID={`notif-new-${n.id}`} />}
            <Text style={styles.ago} numberOfLines={1}>{[ago, project].filter(Boolean).join('  ·  ')}</Text>
          </View>
        </View>
      </Pressable>
      <Pressable ref={dots} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Actions for ${title}`} accessibilityState={{ expanded: open }} aria-expanded={open}
        style={(s) => [styles.dots, phone && styles.dotsPhone, lit(s) && styles.lit]} testID={`notif-menu-${n.id}`}>
        <Icon name="dots" size={18} color={colors.textMuted} strokeWidth={3} />
      </Pressable>
      <FloatingPopup anchorRef={dots} visible={open} onClose={() => setOpen(false)} estimate={{ width: 232, height: 150 }} testID={`notif-actions-${n.id}`} label="Actions" style={styles.menu}>
        {actions.map((a) => (
          <Pressable key={a.id} onPress={() => { setOpen(false); a.run(); }} accessibilityRole="button" style={(s) => [styles.action, lit(s) && styles.lit]} testID={`notif-${a.id}-${n.id}`}>
            <Icon name={a.icon} size={16} color={colors.textMuted} /><Text style={styles.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </FloatingPopup>
    </View>
  );
}

function Tap({ icon, label, onPress, testID, phone }: { icon: IconName; label: string; onPress: () => void; testID: string; phone?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={(s) => [styles.tap, phone && styles.tapPhone, lit(s) && styles.lit]} testID={testID}><Icon name={icon} size={20} color={colors.textMuted} /></Pressable>;
}

const styles = StyleSheet.create({
  float: { borderRadius: 14, borderColor: colors.border, boxShadow: '0px 12px 32px rgba(18,32,58,0.18)', overflow: 'hidden' },
  fixed: { width: WIDTH },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(18,32,58,0.45)' },
  sheet: { width: '100%', maxWidth: 560, backgroundColor: colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginTop: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingLeft: 18, paddingRight: 10 },
  headBack: { paddingLeft: 6 },
  heading: { flex: 1, fontSize: 17, lineHeight: 24, fontWeight: '700', color: colors.text },
  tap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tapPhone: { width: touch, height: touch, borderRadius: touch / 2 },
  settings: { paddingHorizontal: 18, paddingBottom: 18, gap: 10 },
  pad: { paddingHorizontal: 18, paddingBottom: 12 },
  wait: { marginVertical: 36 },
  none: { paddingHorizontal: 18, paddingVertical: 24, fontSize: 15, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
  problem: { paddingHorizontal: 18, paddingBottom: 8, fontSize: 14, color: colors.danger },
  row: { flexDirection: 'row', alignItems: 'flex-start', borderTopWidth: 1, borderColor: '#EEF2F7' },
  rowNew: { backgroundColor: '#F5F9FF' },
  press: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 12, paddingLeft: 18, paddingRight: 4, paddingVertical: 13 },
  round: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  words: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 15, lineHeight: 21, color: colors.text },
  old: { color: colors.textMuted },
  key: { fontWeight: '700', color: colors.text, ...(Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as object) : {}) }, // MR-0014 stays on one line
  body: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  ago: { flexShrink: 1, fontSize: 13, lineHeight: 17, color: colors.textMuted },
  dots: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 8, marginRight: 10 },
  dotsPhone: { width: touch, height: touch, borderRadius: touch / 2, marginTop: 5, marginRight: 6 },
  menu: { padding: 6, borderRadius: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: touch, minWidth: 220, paddingHorizontal: 10, borderRadius: 6 },
  actionText: { fontSize: 15, color: colors.text },
  lit: { backgroundColor: colors.primarySoft },
  elsewhere: { paddingVertical: 10, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  all: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: '#EEF2F7' },
  allText: { fontSize: 15, fontWeight: '700', color: colors.primary },
});
