import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { useAuth } from '../../../shared/store/useAuthStore';
import { notificationApi, type AppNotification } from '../api/notificationApi';

const POLL_MS = 30000;

// A short two-tone chime (web only; phones use the push sound).
export async function playNotificationSound() {
  if (Platform.OS !== 'web') return false;
  try {
    const Ctx = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') await ctx.resume();
    [660, 880].forEach((hz, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = hz; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.16);
    });
    setTimeout(() => void ctx.close(), 800); return true;
  } catch { return false; /* the browser may block audio until the person has clicked once */ }
}

// A pop-up for each new alert (project, number, who sent it, type, status) with View / Review and Dismiss. The first
// load only learns what is already there, so old alerts never pop up. The sound follows the person's own switch.
export function NotificationAlert({ onOpen }: { onOpen: (link: string | null) => void }) {
  const { user } = useAuth();
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<AppNotification[]>([]);
  const soundOn = user?.notificationSound !== false;

  const poll = useCallback(async () => {
    try {
      const { items } = await notificationApi.list();
      const unread = items.filter((n) => !n.read);
      if (!seen.current) { seen.current = new Set(unread.map((n) => n.id)); return; }
      const fresh = unread.filter((n) => !seen.current?.has(n.id));
      fresh.forEach((n) => seen.current?.add(n.id));
      if (fresh.length) { setQueue((q) => [...q, ...fresh]); if (soundOn) void playNotificationSound(); }
    } catch { /* offline: try again next time */ }
  }, [soundOn]);
  useEffect(() => { void poll(); const t = setInterval(() => void poll(), POLL_MS); return () => clearInterval(t); }, [poll]);

  const top = queue[0];
  if (!top) return null;
  const done = (open: boolean) => {
    notificationApi.read(top.id).catch(() => undefined);
    setQueue((q) => q.slice(1));
    if (open) onOpen(top.link);
  };
  const m = top.meta;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.card} testID="notification-alert" accessibilityRole="alert">
        <Text style={styles.title}>{top.title}</Text>
        {m?.project ? <Text style={styles.line}>{m.project}</Text> : null}
        {m?.number || m?.approvalType ? <Text style={styles.line}>{[m.number, m.approvalType].filter(Boolean).join(' · ')}</Text> : null}
        {m?.submittedBy ? <Text style={styles.line}>Submitted by {m.submittedBy}{m.submittedAt ? ` on ${new Date(m.submittedAt).toLocaleDateString('en-IN')}` : ''}</Text> : null}
        {m?.status ? <Text style={styles.line}>Status: {m.status}</Text> : top.body ? <Text style={styles.line}>{top.body}</Text> : null}
        {queue.length > 1 ? <Text style={styles.more}>+{queue.length - 1} more</Text> : null}
        <View style={styles.row}>
          <Pressable onPress={() => done(true)} style={styles.primary} testID="alert-open"><Text style={styles.primaryText}>{top.needsAction ? 'Review' : 'View'}</Text></Pressable>
          <Pressable onPress={() => done(false)} style={styles.ghost} testID="alert-dismiss"><Text style={styles.ghostText}>Dismiss</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: spacing.md, right: spacing.md, left: spacing.md, alignItems: 'flex-end', zIndex: 1000 },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  line: { fontSize: 13, color: colors.textMuted },
  more: { fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  primary: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: spacing.md },
  primaryText: { color: '#fff', fontWeight: '700' },
  ghost: { borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: spacing.md },
  ghostText: { color: colors.textMuted, fontWeight: '600' },
});
