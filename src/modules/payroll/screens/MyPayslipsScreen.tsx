import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { ApiError } from '../../../shared/api/apiClient';
import { Button } from '../../../shared/ui/Button';
import { openPrint } from '../../invoice/invoiceApi';
import { formatDate } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { HubTabs } from '../../../shared/ui/HubTabs';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { ErrorState } from '../../../shared/ui/ErrorState';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { Lines, List, Panel, Split, useWide } from '../../../shared/ui/page';
import { colors } from '../../../shared/designSystem';
import { monthLabel, payrollApi, payslipLines, type Payslip, rupees } from '../payrollApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Payslips'>;

// The newest payslip opened, the older ones as a list under it (beside it on a computer).
export function MyPayslipsScreen({ navigation }: Props) {
  const phone = !useWide(700);
  const [data, setData] = useState<{ advanceOutstanding: number; payslips: Payslip[] } | null>(null);
  const [month, setMonth] = useState('');
  const [error, setError] = useState('');
  const [printError, setPrintError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setData(await payrollApi.myPayslips());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const slips = data?.payslips ?? [];
  const slip = slips.find((p) => p.month === month) ?? slips[0];
  const others = slips.filter((p) => p !== slip);
  const print = async () => {
    setPrintError('');
    try { await openPrint((await payrollApi.payslipLink(slip.month)).url); } catch (e) { setPrintError(e instanceof ApiError ? e.message : 'Could not open'); }
  };
  const pdf = slip ? <Button title="Save PDF" icon="download" variant="outline" onPress={() => void print()} style={phone ? styles.grow : undefined} testID={`payslip-print-${slip.month}`} /> : undefined;
  const advance = data?.advanceOutstanding ? <Panel><Lines items={[{ label: 'Advance left', sub: 'It is cut from the next pay', value: rupees(data.advanceOutstanding), testID: 'payslip-advance' }]} /></Panel> : null;

  return (
    <AppScreen title={slip ? `${monthLabel(slip.month, false)} Pay` : 'My Payslips'} help={phone ? 'What you were paid and why' : undefined} onBack={() => navigation.navigate('Dashboard')} right={phone ? undefined : pdf} footer={phone ? pdf : undefined} testID="payslips-screen">
      <HubTabs hub="hr" />
      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {printError ? <ErrorBanner message={printError} /> : null}
      {!data && !error ? <ActivityIndicator /> : null}
      {data && !slips.length ? <><EmptyState title="No payslips yet" body="They come here when the office finishes the pay of the month." />{advance}</> : null}
      {slip ? (
        <Split
          main={(
            <>
              <Panel>
                <Text style={styles.muted}>{slip.finalizedAt ? `Made ${formatDate(slip.finalizedAt)}` : monthLabel(slip.month)}</Text>
                <Text style={styles.big} testID="payslip-net">{rupees(slip.net)}</Text>
              </Panel>
              <Panel testID={`payslip-${slip.month}`}>
                <Lines items={[...payslipLines(slip), { label: 'To pay', value: rupees(slip.net) }]} />
                {slip.note ? <Text style={styles.muted}>{slip.note}</Text> : null}
              </Panel>
            </>
          )}
          side={others.length || advance ? (
            <>
              {others.length ? <List title={slip === slips[0] ? 'Before' : 'Other Months'} items={others.map((p) => ({ key: p.month, title: monthLabel(p.month), right: rupees(p.net), onPress: () => setMonth(p.month), testID: `payslip-open-${p.month}` }))} /> : null}
              {advance}
            </>
          ) : null}
        />
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  big: { fontSize: 32, lineHeight: 40, fontWeight: '600', color: colors.text, marginTop: -8 },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
