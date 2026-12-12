import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { useIsSimple } from '../../../shared/uiMode';
import { BigButton, ChoiceCard } from '../../../shared/ui/simple';
import { attendanceApi } from '../api/attendanceApi';
import { projectApi } from '../../project/api/projectApi';
import type { ProjectSite } from '../../project/types';
import { CaptureError, currentPosition, takeSelfie } from '../capture';
import { FLAG_LABEL, hm, type AttendanceRecord, type Correction, type Mine, type Today } from '../types';
import { TextField } from '../../../shared/ui/TextField';
import { DataTable } from '../../../shared/ui/DataTable';

type Props = NativeStackScreenProps<RootStackParamList, 'Attendance'>;
const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));

export function AttendanceScreen({ navigation }: Props) {
  const simple = useIsSimple();
  const [today, setToday] = useState<Today | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [placeKey, setPlaceKey] = useState('');
  // Phase 3: a project with several sites asks which one (each has its own location and radius).
  const [sites, setSites] = useState<ProjectSite[]>([]);
  const [siteId, setSiteId] = useState('');
  useEffect(() => {
    setSites([]);
    setSiteId('');
    if (!placeKey || placeKey === 'office') return;
    let live = true;
    projectApi.sites(placeKey).then((list) => {
      if (!live) return;
      const open = list.filter((x) => x.isActive);
      setSites(open);
      setSiteId(open.length === 1 ? open[0].id : '');
    }).catch(() => undefined);
    return () => { live = false; };
  }, [placeKey]);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [, tick] = useState(0);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [fix, setFix] = useState<{ id: string; in: string; out: string; reason: string } | null>(null);
  const [fixError, setFixError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [t, m] = await Promise.all([attendanceApi.today(), attendanceApi.mine()]);
      setToday(t);
      setMine(m);
      attendanceApi.corrections().then(setCorrections).catch(() => undefined);
      const usable = t.places.filter((p) => p.hasLocation);
      if (usable.length === 1) setPlaceKey(usable[0].projectId ?? 'office');
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));
  // Keep the timer moving while the screen is open.
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const run = async (kind: 'in' | 'out') => {
    setError('');
    setMessage('');
    try {
      const place = today!.places.find((p) => (p.projectId ?? 'office') === placeKey);
      if (kind === 'in' && !place) throw new CaptureError('Choose where you are working today.');
      if (kind === 'in' && sites.length > 1 && !siteId) throw new CaptureError('Choose the site you are at.');
      setStep('Getting your location…');
      const pos = await currentPosition();
      if (pos.mocked) throw new CaptureError('A fake-location app is on. Turn it off to mark attendance.');
      setStep(kind === 'in' ? 'Take a selfie…' : 'Saving…');
      const selfie = kind === 'in' ? await takeSelfie() : null;
      setStep('Saving…');
      const input = { place: (place?.place ?? today!.open?.place ?? 'project') as 'project' | 'office', projectId: place?.projectId, ...(siteId ? { siteId } : {}), ...pos };
      if (kind === 'in') {
        const r = await attendanceApi.checkIn(input, selfie);
        setMessage(`Checked in at ${r.checkIn.time}${r.project ? ` at ${r.project.name}` : ''}.`);
      } else {
        const r = await attendanceApi.checkOut(input, null);
        setMessage(`Checked out at ${r.checkOut?.time}. Worked ${hm(r.workedMinutes)}.`);
      }
      await load();
    } catch (e) {
      setError(e instanceof ApiError || e instanceof CaptureError ? e.message : 'Something went wrong. Check GPS and network and try again.');
    }
    setStep('');
  };

  const askCorrection = async () => {
    if (!fix) return;
    setFixError('');
    if (fix.reason.trim().length < 3) return setFixError('Give a reason');
    try {
      await attendanceApi.requestCorrection({ attendanceId: fix.id, checkIn: fix.in, checkOut: fix.out, reason: fix.reason.trim() });
      setFix(null);
      setMessage('Correction request sent for approval.');
      await load();
    } catch (e) {
      setFixError(e instanceof ApiError ? [e.message, ...e.details.map((d) => d.message)].join(' - ') : 'Something went wrong');
    }
  };

  if (!today) return <AppScreen title="Attendance" onBack={() => navigation.navigate('Dashboard')}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;

  const open = today.open;
  const shift = today.shiftHours * 60;
  const worked = open ? minutesSince(open.checkIn.at) : 0;
  const busy = Boolean(step);
  const canCheckIn = !!placeKey && !!today.places.find((p) => (p.projectId ?? 'office') === placeKey)?.hasLocation;
  const where = (r: AttendanceRecord) => `${r.project ? r.project.name : 'Office'}${r.flags.length ? ` · ${r.flags.map((f) => FLAG_LABEL[f] ?? f).join(', ')}` : ''}`;
  const was = (h: NonNullable<AttendanceRecord['history']>[number]) => `Was ${h.checkIn} – ${h.checkOut ?? '—'} · changed ${formatDate(h.at.slice(0, 10))}: ${h.reason}`;
  const fixButton = (r: AttendanceRecord) => (r.status !== 'open' && !corrections.some((c) => c.attendanceId === r.id && c.status === 'pending') ? <Button title="Ask to correct" variant="ghost" onPress={() => { setFix({ id: r.id, in: r.checkIn.time, out: r.checkOut?.time ?? '18:00', reason: '' }); setFixError(''); }} testID={`att-fix-${r.id}`} /> : null);
  const fixForm = fix ? (
    <View style={styles.card} testID="att-fix">
      <View style={styles.between}>
        <View style={styles.half}><TextField label="In (HH:MM)" value={fix.in} onChangeText={(v) => setFix({ ...fix, in: v })} testID="att-fix-in" /></View>
        <View style={styles.half}><TextField label="Out (HH:MM)" value={fix.out} onChangeText={(v) => setFix({ ...fix, out: v })} testID="att-fix-out" /></View>
      </View>
      <TextField label="Why" value={fix.reason} onChangeText={(v) => setFix({ ...fix, reason: v })} placeholder="e.g. forgot to check out, left at 6" testID="att-fix-reason" />
      {fixError ? <ErrorBanner message={fixError} testID="att-fix-error" /> : null}
      <View style={styles.between}><Button title="Send for approval" onPress={askCorrection} testID="att-fix-send" /><Button title="Cancel" variant="ghost" onPress={() => setFix(null)} /></View>
    </View>
  ) : null;

  return (
    <AppScreen title="Attendance" subtitle={`Today, ${formatDate(today.date)}`} onBack={() => navigation.navigate('Dashboard')} testID="attendance-screen">
      <HubTabs hub="hr" />
      {message ? <Text style={styles.ok} testID="att-message">{message}</Text> : null}
      {open ? (
        <View style={styles.card} testID="att-open">
          <Text style={styles.big} testID="att-timer">{hm(worked)}</Text>
          <Text style={styles.text}>Checked in at {open.checkIn.time} · {open.project ? open.project.name : 'Office'}</Text>
          <View style={styles.bar}><View style={[styles.fill, { width: `${Math.min(100, (worked / shift) * 100)}%` }, worked >= shift && styles.done]} /></View>
          <Text style={styles.muted}>{worked >= shift ? `${today.shiftHours} hours done. Check out when you leave.` : `${hm(shift - worked)} left of the ${today.shiftHours}-hour day`}</Text>
          {simple ? <BigButton title="Check out" icon="logout" onPress={() => run('out')} loading={busy} testID="att-check-out" />
            : <Button title="Check out" onPress={() => run('out')} loading={busy} testID="att-check-out" style={styles.self} />}
        </View>
      ) : (
        <View style={styles.card}>
          {today.places.length === 0 ? (
            <Text style={styles.text} testID="att-no-places">You are not on any site yet. Ask your manager to add you to a project.</Text>
          ) : simple ? (
            <>
              <Text style={styles.h2}>Where are you working today?</Text>
              {today.places.map((p) => (
                <ChoiceCard key={p.projectId ?? 'office'} title={p.name} detail={p.hasLocation ? undefined : 'No location set: ask your manager'} icon="pin"
                  selected={placeKey === (p.projectId ?? 'office')} onPress={() => setPlaceKey(p.projectId ?? 'office')} testID={`att-place-${p.projectId ?? 'office'}`} />
              ))}
            </>
          ) : (
            <ChoiceChips label="Where are you working today?" value={placeKey} onChange={setPlaceKey} testID="att-place"
              options={today.places.map((p) => ({ value: p.projectId ?? 'office', label: p.hasLocation ? p.name : `${p.name} (no location set)` }))} />
          )}
          <Text style={styles.muted}>You must be at the site. Your GPS position and a selfie are saved with the check-in.</Text>
          {sites.length > 1 && simple ? sites.map((x) => (
            <ChoiceCard key={x.id} title={x.name} selected={siteId === x.id} onPress={() => setSiteId(x.id)} testID={`att-site-${x.id}`} />
          )) : null}
          {sites.length > 1 && !simple ? <ChoiceChips label="Which site?" value={siteId} onChange={setSiteId} testID="att-site" options={sites.map((x) => ({ value: x.id, label: x.name }))} /> : null}
          {simple ? <BigButton title="Check in" icon="clock" onPress={() => run('in')} loading={busy} disabled={!canCheckIn} testID="att-check-in" />
            : <Button title="Check in" onPress={() => run('in')} loading={busy} disabled={!canCheckIn} testID="att-check-in" style={styles.self} />}
        </View>
      )}
      {step ? <Text style={styles.muted} testID="att-step">{step}</Text> : null}
      {error ? <ErrorBanner message={error} testID="att-error" /> : null}

      {mine ? (
        <>
          <View style={styles.between}><Text style={styles.h2}>This month</Text><Button title="Calendar" variant="ghost" onPress={() => navigation.navigate('AttendanceCalendar')} testID="att-open-calendar" /></View>
          <Text style={styles.text} testID="att-month">{mine.daysPresent} day{mine.daysPresent === 1 ? '' : 's'} present · {hm(mine.totalMinutes)} worked</Text>
          {simple ? mine.records.map((r) => (
            <View key={r.id} style={styles.row} testID={`att-rec-${r.id}`}>
              <Text style={styles.text}>{formatDate(r.date)} · {r.checkIn.time} – {r.checkOut?.time ?? 'now'} · {hm(r.workedMinutes)}</Text>
              <Text style={styles.muted}>{where(r)}</Text>
              {r.history?.map((h, i) => <Text key={i} style={styles.muted}>{was(h)}</Text>)}
              {fixButton(r)}
              {fix?.id === r.id ? fixForm : null}
            </View>
          )) : (
            <>
              {fix ? fixForm : null}
              <DataTable
                columns={[
                  { key: 'date', label: 'Date', width: 110, render: (r) => formatDate(r.date), sort: (r) => r.date },
                  { key: 'in', label: 'In', width: 80, render: (r) => r.checkIn.time },
                  { key: 'out', label: 'Out', width: 80, render: (r) => r.checkOut?.time ?? 'now' },
                  { key: 'worked', label: 'Worked', width: 90, align: 'right', render: (r) => hm(r.workedMinutes), csv: (r) => r.workedMinutes, sort: (r) => r.workedMinutes, total: (rs) => hm(rs.reduce((t, r) => t + r.workedMinutes, 0)) },
                  { key: 'where', label: 'Project / flags', width: 240, render: where },
                  { key: 'history', label: 'Changes', width: 260, render: (r) => r.history?.map(was).join('\n') ?? '' },
                  { key: 'act', label: '', width: 150, noExport: true, render: (r) => fixButton(r) ?? '' },
                ]}
                rows={mine.records} keyOf={(r) => r.id} serial testID="att-records" rowTestID={(r) => `att-rec-${r.id}`} empty="No attendance this month yet." exportName={`Attendance ${mine.month}`} footLabel="Total"
              />
            </>
          )}
          {corrections.length ? <Text style={styles.h2}>Correction requests</Text> : null}
          {corrections.map((c) => (
            <Text key={c.id} style={styles.muted} testID={`att-corr-${c.number}`}>{c.number} · {formatDate(c.date)} · {c.proposed.checkIn} – {c.proposed.checkOut} · {c.status}{c.reviewComment ? ` (${c.reviewComment})` : ''}</Text>
          ))}
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  big: { fontSize: 40, fontWeight: '800', color: colors.text },
  text: { fontSize: 15, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  ok: { fontSize: 15, color: colors.success, fontWeight: '700' },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: spacing.md },
  row: { borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 6, gap: 2 },
  bar: { height: 8, backgroundColor: colors.surfaceAlt, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.primary },
  done: { backgroundColor: colors.success },
  self: { alignSelf: 'flex-start' },
  between: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  half: { flex: 1, minWidth: 120 },
});
