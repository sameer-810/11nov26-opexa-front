import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { useAuth } from '../../../shared/store/useAuthStore';
import { can, PERMS } from '../../../shared/permissions';
import { colors, radius, spacing } from '../../../shared/designSystem';
import { formatDate, formatNumber } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { projectApi } from '../api/projectApi';
import { ClosureStockTable } from '../components/ClosureStockTable';
import { ClosureExceptionPanel } from '../components/ClosureExceptionPanel';
import type { ClosureCheck } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProjectClosing'>;

// Phase 7 closing check: what the project still holds (site stock, material with subcontractors / staff, tools,
// open movements), what to do with each, the closure exception, and Close project once nothing blocks it.
export function ProjectClosingScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { user } = useAuth();
  const [c, setC] = useState<ClosureCheck | null>(null);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { setC(await projectApi.closureCheck(id)); } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not load'); }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const back = () => navigation.navigate('ProjectDetail', { id });
  if (error) return <AppScreen title="Closing check" onBack={back}><ErrorState message={error} onRetry={load} /></AppScreen>;
  if (!c) return <AppScreen title="Closing check" onBack={back}><ActivityIndicator /></AppScreen>;

  const recorder = can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.RECEIVING_RECORD);
  const open = c.project.status !== 'closed';
  const left = c.counts.siteStock + c.counts.custody + c.counts.tools + c.counts.movements;
  const close = async () => {
    setBusy(true); setProblem('');
    try {
      await projectApi.update(id, { status: 'closed' });
      setConfirming(false);
      await load();
    } catch (e) {
      setProblem(e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e.message) : 'Could not close the project');
    }
    setBusy(false);
  };
  const go = (key: string) => {
    const [kind, ref] = key.split(':');
    if (kind === 'return') navigation.navigate('ReturnDetail', { id: ref });
    else if (kind === 'lp') navigation.navigate('LocalPurchaseDetail', { id: ref });
    else if (kind === 'lot') navigation.navigate('LotDetail', { projectId: id, lotId: ref });
    else navigation.navigate('ProjectLots', { id });
  };

  return (
    <AppScreen
      title="Closing check"
      subtitle={`${c.project.code} · ${c.project.name}`}
      onBack={back}
      crumbs={[{ label: 'Projects', onPress: () => navigation.navigate('Projects') }, { label: c.project.name, onPress: back }, { label: 'Closing check' }]}
      testID="project-closing-screen"
    >
      <View style={[styles.banner, c.canClose ? styles.good : styles.warnBox]} testID="closing-summary">
        <Text style={styles.bannerTitle}>
          {!open ? 'Project closed' : c.clean ? 'Nothing is left: the project can close' : c.exceptionCovers ? 'Closure exception approved: the project can close' : `${left} thing${left === 1 ? '' : 's'} still to settle before closing`}
        </Text>
        {open && !c.clean ? <Text style={styles.text}>{c.counts.siteStock} stock line(s) at sites · {c.counts.custody} with subcontractors / staff · {c.counts.tools} tool(s) · {c.counts.movements} open movement(s)</Text> : null}
        {open && !c.clean && !c.exceptionCovers ? <Text style={styles.muted}>Return material to a main store, transfer it to another project or site, finish open movements - or request a closure exception.</Text> : null}
      </View>
      {problem ? <ErrorBanner message={problem} testID="closing-problem" /> : null}
      {open && c.mayClose && c.canClose ? (
        confirming ? (
          <View style={styles.confirm} testID="closing-confirm">
            <Text style={styles.text}>Close {c.project.code}? No more material can be received, used or moved on it.</Text>
            <View style={styles.row}>
              <Button title="Yes, close the project" onPress={() => void close()} loading={busy} testID="closing-confirm-yes" />
              <Button title="Cancel" variant="ghost" onPress={() => setConfirming(false)} />
            </View>
          </View>
        ) : <Button title="Close project" onPress={() => setConfirming(true)} testID="closing-close" style={styles.self} />
      ) : null}

      <Text style={styles.h2}>Stock left at sites</Text>
      <ClosureStockTable
        rows={c.sites}
        canAct={open && recorder}
        onReturn={(r) => navigation.navigate('NewReturn', { id, type: 'store', siteId: r.siteId })}
        onTransfer={(r) => navigation.navigate('NewReturn', { id, type: 'transfer', siteId: r.siteId })}
        onMove={(r) => navigation.navigate('SiteDetail', { projectId: id, siteId: r.siteId })}
      />

      {c.custody.length ? (
        <View style={styles.box} testID="closing-custody">
          <Text style={styles.h3}>With subcontractors / staff</Text>
          {c.custody.map((x) => <Text key={x.key} style={styles.text}>{x.number} · {x.name}: {formatNumber(x.qty)} {x.unit} with {x.holder} ({x.holderKind}){x.siteName ? ` · ${x.siteName}` : ''}</Text>)}
          <Button title="Settle in Store → Issues" variant="ghost" onPress={() => navigation.navigate('Store')} testID="closing-custody-open" style={styles.self} />
        </View>
      ) : null}
      {c.tools.length ? (
        <View style={styles.box} testID="closing-tools">
          <Text style={styles.h3}>Tools and machines at the project</Text>
          {c.tools.map((t) => <Text key={t.key} style={styles.text}>{t.code} {t.name} · with {t.holder}{t.since ? ` since ${formatDate(t.since)}` : ''} · home store {t.home}</Text>)}
          <Button title="Record returns in Store → Tools" variant="ghost" onPress={() => navigation.navigate('Store')} testID="closing-tools-open" style={styles.self} />
        </View>
      ) : null}
      {c.movements.length ? (
        <View style={styles.box} testID="closing-movements">
          <Text style={styles.h3}>Open movements to finish or resolve</Text>
          {c.movements.map((m) => (
            <View key={m.key} style={styles.row}>
              <Text style={[styles.text, styles.flex]}>{m.text}</Text>
              <Button title={m.kind === 'transfer' ? 'Resolve' : 'Open'} variant="ghost" onPress={() => go(m.key)} testID={`closing-open-${m.number}`} />
            </View>
          ))}
        </View>
      ) : null}

      {open ? <ClosureExceptionPanel check={c} onDone={() => void load()} /> : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius.md, padding: spacing.md, gap: 4 },
  good: { backgroundColor: '#E8F7EE' },
  warnBox: { backgroundColor: '#FFF7E6' },
  bannerTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  confirm: { borderWidth: 1, borderColor: colors.warning, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface },
  h2: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  h3: { fontSize: 15, fontWeight: '800', color: colors.text },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
  text: { fontSize: 14, color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  self: { alignSelf: 'flex-start' },
});
