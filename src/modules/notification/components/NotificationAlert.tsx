import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { useAuth } from '../../../shared/store/useAuthStore';
import { onPushReceived } from '../../../shared/push/push';
import { claimForSound, playSound, soundForBatch, stopSound } from '../../../shared/sound/alertSounds';
import { MODULE_LABEL, reminderApi, type ReminderModule } from '../../reminder/reminderApi';
import { notificationApi, type AppNotification } from '../api/notificationApi';

const POLL_MS = 30000;
const isReminder = (n: AppNotification) => n.type.startsWith('reminder.');
// A reminder someone set rings for as long as this person chose on the Reminders page; every other sound plays once.
const ring = (items: AppNotification[], seconds: number) => playSound(soundForBatch(items.map((n) => n.type)), items.some((n) => n.type === 'reminder.user') ? seconds : undefined);
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

// A pop-up for each new alert with its actions and Dismiss. The first load only learns what is already there, so old
// alerts never pop up. New alerts make one sound (the long one when a reminder has come due), if the person's own
// switch is on and the browser allows it; the pop-up shows either way.
export function NotificationAlert({ onOpen }: { onOpen: (link: string | null) => void }) {
  const { user } = useAuth();
  const seen = useRef<Set<string> | null>(null);
  const sounding = useRef<Set<string>>(new Set()); // the alerts the current sound was played for
  const [queue, setQueue] = useState<AppNotification[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState('');
  const soundOn = user?.notificationSound !== false;
  const ringSeconds = user?.reminderRingSeconds ?? 30;

  const poll = useCallback(async () => {
    try {
      const { items } = await notificationApi.list();
      const unread = items.filter((n) => !n.read);
      // Read elsewhere (the bell, another device, or replaced by a newer reminder): its pop-up goes too.
      const done = new Set(items.filter((n) => n.read).map((n) => n.id));
      if (done.size) {
        setQueue((q) => (q.some((n) => done.has(n.id)) ? q.filter((n) => !done.has(n.id)) : q));
        if (sounding.current.size && [...sounding.current].every((id) => done.has(id))) { stopSound(); sounding.current = new Set(); }
      }
      if (!seen.current) { seen.current = new Set(unread.map((n) => n.id)); return; }
      const fresh = unread.filter((n) => !seen.current?.has(n.id));
      fresh.forEach((n) => seen.current?.add(n.id));
      if (!fresh.length) return;
      // An alarm is shown before the messages that were already waiting.
      setQueue((q) => [...fresh.filter(isReminder), ...q, ...fresh.filter((n) => !isReminder(n))]);
      if (!soundOn || !claimForSound(fresh.map((n) => n.id))) return;
      const result = await ring(fresh, ringSeconds);
      if (result === 'played') { sounding.current = new Set(fresh.map((n) => n.id)); setBlocked(false); }
      if (result === 'blocked') setBlocked(true);
    } catch { /* offline: try again next time */ }
  }, [soundOn, ringSeconds]);
  useEffect(() => { void poll(); const t = setInterval(() => void poll(), POLL_MS); return () => clearInterval(t); }, [poll]);
  // A push that arrives while the app is open shows as this pop-up at once, not as a second banner.
  useEffect(() => onPushReceived(() => void poll()), [poll]);
  useEffect(() => stopSound, []);

  const top = queue[0];
  if (!top) return null;
  // Acting on the alert that is sounding silences it. The reminder itself is untouched unless "Mark completed" is used.
  const close = () => {
    if (sounding.current.has(top.id)) { stopSound(); sounding.current = new Set(); }
    notificationApi.read(top.id).catch(() => undefined);
    setError('');
    setQueue((q) => q.slice(1));
  };
  const open = (link: string | null | undefined) => { close(); onOpen(link ?? null); };
  const complete = async (reminderId: string) => {
    try { await reminderApi.complete(reminderId); close(); } catch { setError('Could not mark it completed. Open the reminder and try there.'); }
  };
  // A click is what browsers wait for before they allow sound.
  const enableSound = async () => setBlocked((await ring([top], ringSeconds)) === 'blocked');

  const m = top.meta;
  const reminder = isReminder(top);
  const approval = reminder && m?.module === 'approval'; // it stops by itself, so there is nothing to tick off
  const moduleName = m?.module ? MODULE_LABEL[m.module as ReminderModule] ?? '' : '';
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={[styles.card, reminder && styles.reminder]} testID="notification-alert" accessibilityRole="alert">
        {reminder ? (
          <>
            <Text style={styles.title} testID="alert-title">Reminder due: {[m?.recordLabel, m?.reminderTitle ?? top.title.replace(/^Reminder: /, '')].filter(Boolean).join(' — ')}</Text>
            {m?.note ? <Text style={styles.note}>{m.note}</Text> : !m?.reminderTitle && top.body ? <Text style={styles.line}>{top.body}</Text> : null}
            {moduleName || m?.recordLabel ? <Text style={styles.line}>{[moduleName, m?.recordLabel].filter(Boolean).join(' · ')}</Text> : null}
            {m?.dueAt ? <Text style={styles.line}>Scheduled for {when(m.dueAt)}</Text> : null}
            <Text style={styles.action}>{approval ? 'It waits for your approval.' : 'Action required: complete the task or respond.'}</Text>
          </>
        ) : (
          <>
            <Text style={styles.title} testID="alert-title">{top.title}</Text>
            {m?.project ? <Text style={styles.line}>{m.project}</Text> : null}
            {m?.number || m?.approvalType ? <Text style={styles.line}>{[m.number, m.approvalType].filter(Boolean).join(' · ')}</Text> : null}
            {m?.submittedBy ? <Text style={styles.line}>Submitted by {m.submittedBy}{m.submittedAt ? ` on ${new Date(m.submittedAt).toLocaleDateString('en-IN')}` : ''}</Text> : null}
            {m?.status ? <Text style={styles.line}>Status: {m.status}</Text> : top.body ? <Text style={styles.line}>{top.body}</Text> : null}
            {top.needsAction ? <Text style={styles.action}>Your response is needed.</Text> : null}
          </>
        )}
        {queue.length > 1 ? <Text style={styles.more}>+{queue.length - 1} more</Text> : null}
        {error ? <Text style={styles.error} testID="alert-error">{error}</Text> : null}
        {blocked && soundOn ? (
          <Pressable onPress={() => void enableSound()} accessibilityRole="button" testID="alert-enable-sound">
            <Text style={styles.link}>The browser blocked the alert sound. Turn sound on</Text>
          </Pressable>
        ) : null}
        <View style={styles.row}>
          {reminder ? (
            <>
              {m?.recordLink ? <Pressable onPress={() => open(m.recordLink)} style={styles.primary} accessibilityRole="button" testID="alert-open-record"><Text style={styles.primaryText}>Open {moduleName || 'record'}</Text></Pressable> : null}
              {approval && m?.recordLink ? null : <Pressable onPress={() => open(top.link)} style={m?.recordLink ? styles.outline : styles.primary} accessibilityRole="button" testID="alert-open"><Text style={m?.recordLink ? styles.outlineText : styles.primaryText}>View reminder</Text></Pressable>}
              {m?.reminderId && !approval ? <Pressable onPress={() => void complete(m.reminderId as string)} style={styles.outline} accessibilityRole="button" testID="alert-complete"><Text style={styles.outlineText}>Mark completed</Text></Pressable> : null}
            </>
          ) : (
            <Pressable onPress={() => open(top.link)} style={styles.primary} accessibilityRole="button" testID="alert-open"><Text style={styles.primaryText}>{top.needsAction ? 'Review' : 'View'}</Text></Pressable>
          )}
          <Pressable onPress={close} style={styles.ghost} accessibilityRole="button" testID="alert-dismiss"><Text style={styles.ghostText}>Dismiss</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: spacing.md, right: spacing.md, left: spacing.md, alignItems: 'flex-end', zIndex: 1000 },
  card: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  reminder: { borderWidth: 2 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  note: { fontSize: 14, color: colors.text },
  line: { fontSize: 13, color: colors.textMuted },
  action: { fontSize: 13, fontWeight: '700', color: colors.text },
  more: { fontSize: 12, color: colors.textMuted },
  error: { fontSize: 13, color: colors.danger },
  link: { fontSize: 13, fontWeight: '700', color: colors.primary, paddingVertical: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  primary: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: spacing.md },
  primaryText: { color: '#fff', fontWeight: '700' },
  outline: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 7, paddingHorizontal: spacing.md },
  outlineText: { color: colors.primary, fontWeight: '700' },
  ghost: { borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: spacing.md },
  ghostText: { color: colors.textMuted, fontWeight: '600' },
});
