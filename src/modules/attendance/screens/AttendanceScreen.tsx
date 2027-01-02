import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../shared/store/useAuthStore';
import { ApiError } from '../../../shared/api/apiClient';
import { formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { Button } from '../../../shared/ui/Button';
import { DataTable } from '../../../shared/ui/DataTable';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { Icon } from '../../../shared/ui/Icon';
import { Lines, Panel, Progress, useWide } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { colors, radius } from '../../../shared/designSystem';
import { attendanceApi } from '../api/attendanceApi';
import { CaptureError, currentPosition, followPosition, metresBetween, metresFrom, takeSelfie } from '../capture';
import { MapPick } from '../../../shared/geo/MapPick';
import { gpsCheckedIn, gpsCheckedOut, gpsCheckingOut } from '../gps/tracker';
import { CorrectionDialog } from '../components/CorrectionDialog';
import { askedByPerson, clock, dayName, FLAG_LABEL, hm, monthName, placeName, time12, type AttendanceRecord, type Correction, type Mine, type Place, type Today } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'Attendance'>;
type Selfie = Awaited<ReturnType<typeof takeSelfie>>;
const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
const keyOf = (p: Place) => p.projectId ?? 'office';
const was = (h: NonNullable<AttendanceRecord['history']>[number]) => `Was ${time12(h.checkIn)} to ${h.checkOut ? time12(h.checkOut) : 'not checked out'}. ${h.reason}`;

export function AttendanceScreen({ navigation }: Props) {
  const { user } = useAuth();
  const phone = !useWide(700);
  const [today, setToday] = useState<Today | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [placeKey, setPlaceKey] = useState('');
  const [away, setAway] = useState<Record<string, number>>({});
  const [selfie, setSelfie] = useState<Selfie | null>(null);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [, tick] = useState(0);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [fix, setFix] = useState<{ record?: AttendanceRecord } | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [t, m] = await Promise.all([attendanceApi.today(), attendanceApi.mine()]);
      setToday(t);
      setMine(m);
      attendanceApi.corrections({ userId: user?.id }).then((c) => setCorrections(c.filter((x) => askedByPerson(x) && x.date.startsWith(m.month)))).catch(() => undefined);
      const usable = t.places.filter((p) => p.hasLocation);
      if (usable.length === 1) setPlaceKey(keyOf(usable[0]));
      const known = usable.filter((p) => p.location);
      if (t.open || !known.length) return;
      const metres = await metresFrom(known.map((p) => p.location!));
      if (!metres) return;
      setAway(Object.fromEntries(known.map((p, i) => [keyOf(p), metres[i]])));
      // The place the person is standing at is chosen for them.
      const near = metres.indexOf(Math.min(...metres));
      if (metres[near] <= known[near].radiusM) setPlaceKey((k) => k || keyOf(known[near]));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, [user?.id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  // The live dot: followed only while this screen is on show.
  const ready = Boolean(today);
  useFocusEffect(useCallback(() => (ready ? followPosition(setMe) : undefined), [ready]));
  // Keep the timer moving while the screen is open.
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    setError('');
    setMessage('');
    try { await work(); } catch (e) {
      setError(e instanceof ApiError || e instanceof CaptureError ? e.message : 'Something went wrong. Check GPS and network and try again.');
    }
    setStep('');
  };
  const run = (kind: 'in' | 'out') => attempt(async () => {
    const place = today!.places.find((p) => keyOf(p) === placeKey);
    if (kind === 'in' && !place) throw new CaptureError('Choose where you are working today.');
    setStep('Getting your location…');
    const pos = await currentPosition();
    if (pos.mocked) throw new CaptureError('A fake-location app is on. Turn it off to mark attendance.');
    setStep(kind === 'in' && !selfie ? 'Take a selfie…' : 'Saving…');
    const photo = kind === 'in' ? selfie ?? await takeSelfie() : null;
    setStep('Saving…');
    const input = { place: (place?.place ?? today!.open?.place ?? 'project') as 'project' | 'office', projectId: place?.projectId, ...pos };
    if (kind === 'in') {
      const r = await attendanceApi.checkIn(input, photo);
      setSelfie(null);
      setMessage(`Checked in at ${r.checkIn.time}${r.project ? ` at ${r.project.name}` : ''}.`);
      if (user) void gpsCheckedIn(user, r.id, pos); // does nothing unless GPS tracking is on for this person
    } else {
      const openId = today!.open!.id;
      void gpsCheckingOut(openId, pos);
      const r = await attendanceApi.checkOut(input, null);
      void gpsCheckedOut(openId);
      setMessage(`Checked out at ${r.checkOut?.time}. Worked ${hm(r.workedMinutes)}.`);
    }
    await load();
  });

  const back = () => navigation.navigate('Dashboard');
  if (!today) return <AppScreen title="Attendance" onBack={back}>{loadError ? <ErrorState message={loadError} onRetry={load} /> : <ActivityIndicator />}</AppScreen>;

  const open = today.open;
  const shift = today.shiftHours * 60;
  const worked = open ? minutesSince(open.checkIn.at) : 0;
  const place = today.places.find((p) => keyOf(p) === placeKey);
  // Once checked in, the map shows the site the person checked in at.
  const site = open ? today.places.find((p) => p.projectId === (open.project?.id ?? null)) : place;
  const metres = place?.location && me ? metresBetween(me, place.location) : place ? away[placeKey] : undefined;
  const map = Platform.OS === 'web' && (site?.location || me) ? (
    <MapPick circle={site?.location ? { ...site.location, radiusM: site.radiusM } : null} dots={me ? [{ ...me, color: colors.primary }] : []} height={260} testID="att-map" />
  ) : null;
  const there = place && metres !== undefined && metres <= place.radiusM;
  const where = (r: AttendanceRecord) => (r.project ? placeName(r.project.name) : 'Office');
  const flags = (r: AttendanceRecord) => r.flags.map((f) => FLAG_LABEL[f] ?? f).join(', ');
  const canFix = (r: AttendanceRecord) => r.status !== 'open' && !corrections.some((c) => c.attendanceId === r.id && c.status === 'pending');
  const askFix = (record?: AttendanceRecord) => { setMessage(''); setFix({ record }); };
  const fixButton = (r: AttendanceRecord) => (canFix(r) ? <Button title="Correct" variant="outline" onPress={() => askFix(r)} testID={`att-fix-${r.id}`} /> : null);
  const main = open
    ? <Button title="Check Out" onPress={() => void run('out')} loading={Boolean(step)} style={phone ? styles.grow : undefined} testID="att-check-out" />
    : <Button title="Check In" onPress={() => void run('in')} loading={Boolean(step)} disabled={!place?.hasLocation} style={phone ? styles.grow : undefined} testID="att-check-in" />;

  const card = open ? (
    <Panel testID="att-open">
      <View style={styles.center}>
        <Icon name="clock" size={34} color={colors.primary} />
        <Text style={styles.big} testID="att-timer">{hm(worked)}</Text>
        <Text style={styles.muted}>Checked in at {time12(open.checkIn.time)}, {where(open)}</Text>
      </View>
      {map}
      <Progress value={(worked / shift) * 100} label={worked >= shift ? `${today.shiftHours} hours done. Check out when you leave.` : `${hm(shift - worked)} left of the ${today.shiftHours}-hour day`} />
    </Panel>
  ) : today.places.length === 0 ? (
    <Panel><Text style={styles.text} testID="att-no-places">You are not on any site yet. Ask your manager to add you to a project.</Text></Panel>
  ) : (
    <>
      <Panel testID="att-where">
        <View style={styles.center}>
          <Icon name="pin" size={36} color={colors.primary} />
          <Text style={styles.big}>{place ? `${there ? 'You Are At ' : ''}${placeName(place.name)}` : 'Where Are You Working Today?'}</Text>
          <Text style={styles.muted}>{place && !place.hasLocation ? 'This place has no location yet. Ask your manager.'
            : metres !== undefined ? `${formatNumber(metres)} metres from the site centre${there ? '' : '. You must be at the site to check in.'}` : 'You must be at the site. Your location and a selfie are saved.'}</Text>
        </View>
        {map}
        {today.places.length > 1 ? <SelectField label="Place" value={placeKey} onChange={setPlaceKey} placeholder="Choose the place" testID="att-place" options={today.places.map((p) => ({ value: keyOf(p), label: placeName(p.name), hint: p.hasLocation ? undefined : 'No location yet, ask your manager' }))} /> : null}
      </Panel>
      <Pressable onPress={() => void attempt(async () => setSelfie(await takeSelfie()))} accessibilityRole="button" accessibilityLabel={selfie ? 'Take the selfie again' : 'Take a selfie'} style={styles.selfie} testID="att-selfie">
        {selfie ? <Image source={{ uri: selfie instanceof Blob ? URL.createObjectURL(selfie) : selfie.uri }} style={styles.photo} accessibilityLabel="Your selfie" /> : <Icon name="camera" size={38} color={colors.text} />}
        <Text style={styles.bold}>{selfie ? 'Take It Again' : 'Take A Selfie'}</Text>
      </Pressable>
    </>
  );

  const waiting = corrections.length ? (
    <Panel title="Asked To Correct">
      <Lines items={corrections.map((c) => ({ label: dayName(c.date), sub: `${time12(c.proposed.checkIn)} to ${time12(c.proposed.checkOut)}. ${c.reviewComment || c.reason}`, value: { pending: 'Waiting', approved: 'Corrected', rejected: 'Not Accepted' }[c.status], bad: c.status === 'rejected', testID: `att-corr-${c.number}` }))} />
    </Panel>
  ) : null;
  const month = mine ? (
    <Panel title={monthName(mine.month)} testID="att-month">
      <Lines items={[{ label: 'Days worked', value: String(mine.daysPresent) }, { label: 'Hours', value: clock(mine.totalMinutes) }]} />
      <Button title="See My Month" variant="outline" onPress={() => navigation.navigate('AttendanceCalendar')} testID="att-open-calendar" />
    </Panel>
  ) : null;
  const records = mine?.records ?? [];

  return (
    <AppScreen title="Attendance" onBack={back} right={phone ? undefined : main} footer={phone ? main : undefined} testID="attendance-screen">
      <HubTabs hub="hr" />
      {message ? <Text style={styles.ok} testID="att-message" accessibilityLiveRegion="polite">{message}</Text> : null}
      {step ? <Text style={styles.muted} testID="att-step">{step}</Text> : null}
      {error ? <ErrorBanner message={error} testID="att-error" /> : null}
      {card}
      <DataTable
        columns={[
          { key: 'date', label: 'Date', width: 110, render: (r) => dayName(r.date), csv: (r) => r.date, sort: (r) => r.date },
          { key: 'place', label: 'Place', width: 190, render: where, sort: where },
          { key: 'in', label: 'In', width: 70, align: 'right', render: (r) => r.checkIn.time },
          { key: 'out', label: 'Out', width: 80, align: 'right', render: (r) => r.checkOut?.time ?? 'Working' },
          { key: 'hours', label: 'Hours', width: 70, align: 'right', render: (r) => clock(r.workedMinutes), sort: (r) => r.workedMinutes },
          { key: 'note', label: 'Note', width: 220, render: (r) => [flags(r), ...(r.history ?? []).map(was)].filter(Boolean).join('\n') },
          { key: 'act', label: '', width: 110, align: 'right', noExport: true, render: (r) => fixButton(r) ?? '' },
        ]}
        rows={records} keyOf={(r) => r.id} testID="att-records" rowTestID={(r) => `att-rec-${r.id}`} empty="No attendance this month yet." exportName={mine ? `Attendance ${mine.month}` : undefined}
      />
      {month}
      {waiting}
      {fix ? <CorrectionDialog record={fix.record} records={records} places={today.places} onClose={() => setFix(null)} onSent={() => { setFix(null); setMessage('Your correction is sent. All levels above get the message, one of them approves.'); void load(); }} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  tall: { minHeight: 48 },
  center: { alignItems: 'center', gap: 6 },
  big: { fontSize: 23, lineHeight: 30, fontWeight: '600', color: colors.text, textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  bold: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  ok: { fontSize: 15, color: colors.success, fontWeight: '600' },
  selfie: { minHeight: 180, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.borderStrong, borderRadius: radius.lg, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14 },
  photo: { width: 120, height: 120, borderRadius: 60 },
});
