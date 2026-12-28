import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { formatNumber, parseNumber, todayLocal } from '../../../shared/format';
import { AppScreen } from '../../../shared/ui/AppScreen';
import { Button } from '../../../shared/ui/Button';
import { DataTable, type Column } from '../../../shared/ui/DataTable';
import { FormGrid, Panel, SearchBox, Two, useWide, WideField } from '../../../shared/ui/page';
import { TextField } from '../../../shared/ui/TextField';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { requisitionApi } from '../../requisition/api/requisitionApi';
import type { RequisitionLine } from '../../requisition/types';
import { vendorApi } from '../../vendor/api/vendorApi';
import type { Vendor } from '../../vendor/types';
import { procurementApi } from '../api/procurementApi';
import { DateBox, isDate } from '../components/DateBox';
import { NumberBox } from '../components/NumberBox';
import { PickBox } from '../components/PickBox';
import { useOnTime, type OnTime } from '../onTime';
import { Loading, errorText, styles, useLoad } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'NewRfq'>;
const inDays = (n: number) => todayLocal(new Date(Date.now() + n * 86400000));
const sells = (v: Vendor) => v.materials?.slice(0, 3).join(', ') || v.category;
const about = (v: Vendor, onTime?: OnTime) => [sells(v), onTime ? `${sells(v) ? 'on' : 'On'} time ${onTime.good} of ${onTime.of}` : ''].filter(Boolean).join(', ') || 'Not used yet';

export function NewRfqScreen({ navigation, route }: Props) {
  const { requisitionId } = route.params;
  const wide = useWide(900);
  const fetcher = useCallback(async () => {
    const [req, vendors] = await Promise.all([requisitionApi.get(requisitionId), vendorApi.list()]);
    return { req, vendors: vendors.filter((v) => v.isActive) };
  }, [requisitionId]);
  const { data, error, reload } = useLoad(fetcher);
  const onTime = useOnTime();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [deadline, setDeadline] = useState(inDays(3));
  const [paymentTerms, setPaymentTerms] = useState('');
  const [terms, setTerms] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');

  const open = data?.req.lines.filter((l) => (l.toOrder ?? 0) > 0) ?? [];
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async (publish: boolean) => {
    setProblem('');
    if (!picked.length) return setProblem('Choose at least one supplier');
    if (!isDate(deadline)) return setProblem('Choose the date to quote by');
    const lines = open.map((l) => ({ requisitionLineId: l.id, qty: parseNumber(qtys[l.id] ?? String(l.toOrder)) ?? 0 })).filter((l) => l.qty > 0);
    if (!lines.length) return setProblem('Enter a quantity for at least one item');
    setBusy(publish ? 'send' : 'later');
    try {
      const rfq = await procurementApi.createRfq({ requisitionId, vendorIds: picked, deadline: `${deadline}T18:00:00+05:30`, paymentTerms, terms, publish, lines });
      navigation.replace('RfqDetail', { id: rfq.id, links: rfq.links?.length ? JSON.stringify(rfq.links) : undefined });
    } catch (e) { setProblem(errorText(e)); setBusy(''); }
  };

  const qtyBox = (l: RequisitionLine) => (
    <View style={st.qty}>
      <View style={st.box}><NumberBox value={qtys[l.id] ?? String(l.toOrder ?? '')} onChangeText={(v) => setQtys((x) => ({ ...x, [l.id]: v }))} accessibilityLabel={`Quantity of ${l.description}, in ${l.unit}`} testID={`rfq-qty-${l.serialNo}`} /></View>
      <Text style={styles.text}>{l.unit}</Text>
    </View>
  );
  const left = (l: RequisitionLine) => `${formatNumber(l.toOrder ?? 0)} ${l.unit} left to buy`;
  const cols: Column<RequisitionLine>[] = [
    { key: 'item', label: 'Item', width: 320, render: (l) => <Two title={l.description} sub={left(l)} /> },
    { key: 'qty', label: 'Qty', width: 170, align: 'right', render: qtyBox },
  ];
  const vendors = data?.vendors.filter((v) => !q || `${v.name} ${v.category ?? ''} ${v.materials?.join(' ') ?? ''}`.toLowerCase().includes(q.toLowerCase())) ?? [];
  const grow = wide ? undefined : { flex: 1 };
  const buttons = data ? (
    <>
      <Button title="Save For Later" variant="outline" onPress={() => submit(false)} loading={busy === 'later'} disabled={Boolean(busy)} style={grow} testID="rfq-draft" />
      <Button title={picked.length ? `Send To ${picked.length} ${picked.length === 1 ? 'Supplier' : 'Suppliers'}` : 'Send To Suppliers'} onPress={() => submit(true)} loading={busy === 'send'} disabled={Boolean(busy)} style={grow} testID="rfq-send" />
    </>
  ) : null;

  return (
    <AppScreen title={data ? `Get Quotes For ${data.req.number}` : 'Get Quotes'} onBack={() => navigation.goBack()} right={wide ? buttons : null} footer={wide ? null : buttons} testID="new-rfq-screen">
      <Loading error={error} onRetry={reload} loaded={Boolean(data)} />
      {problem ? <ErrorBanner message={problem} testID="rfq-error" /> : null}
      {data && data.req.status !== 'open' ? <ErrorBanner message="This request is not approved for purchase yet." /> : null}
      {data ? (
        <View style={[st.halves, wide && st.halvesWide]}>
          <View style={wide ? st.half : undefined}>
            <DataTable columns={cols} rows={open} keyOf={(l) => l.id} testID="rfq-lines" empty="Everything on this request is already ordered." phoneRow={(l) => ({ title: l.description, sub: left(l), extra: qtyBox(l) })} />
          </View>
          <View style={[st.stack, wide && st.half]}>
            <Panel title="Suppliers">
              {data.vendors.length > 8 ? <SearchBox label="Search suppliers" value={q} onChange={setQ} placeholder="Name or what they sell" testID="rfq-vendor-search" /> : null}
              {data.vendors.length ? null : <Text style={styles.muted}>No suppliers yet. Add one on the Suppliers page.</Text>}
              {vendors.map((v) => <PickBox key={v.id} title={v.name} sub={about(v, onTime[v.id])} on={picked.includes(v.id)} onPress={() => toggle(v.id)} testID={`rfq-vendor-${v.name}`} />)}
            </Panel>
            <Panel title={data.req.projectName ?? undefined}>
              <FormGrid>
                <DateBox label="Quote By (6 PM)" value={deadline} onChange={setDeadline} minDate={todayLocal()} testID="rfq-deadline" />
                <TextField label="Payment" value={paymentTerms} onChangeText={setPaymentTerms} placeholder="30 days" testID="rfq-payment" />
                <WideField><TextField label="Note" value={terms} onChangeText={setTerms} placeholder="Deliver to site in one trip" testID="rfq-note" /></WideField>
              </FormGrid>
            </Panel>
          </View>
        </View>
      ) : null}
    </AppScreen>
  );
}

const st = StyleSheet.create({
  halves: { gap: 14 },
  halvesWide: { flexDirection: 'row', alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
  stack: { gap: 14 },
  qty: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 170 },
  box: { width: 110 },
});
