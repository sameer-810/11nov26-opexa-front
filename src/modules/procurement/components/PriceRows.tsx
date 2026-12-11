import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../../shared/designSystem';
import { formatDate, formatMoney, formatNumber } from '../../../shared/format';
import { PRICE_KIND_LABEL, type PriceRow } from '../types';

// P11: dated price rows (quoted / PO / landed / invoiced), newest first; "similar" rows name their material.
export function PriceRows({ rows, unit, testID }: { rows: PriceRow[]; unit: string; testID?: string }) {
  if (!rows.length) return null;
  return (
    <View testID={testID}>
      {rows.map((r, i) => (
        <Text key={`${r.kind}-${r.docNo}-${r.vendorId}-${i}`} style={st.row} testID={testID ? `${testID}-${i}` : undefined}>
          <Text style={st.kind}>{PRICE_KIND_LABEL[r.kind]}</Text> · {formatDate(r.date)} · {r.vendorName ?? '—'} · {formatMoney(r.perUnit)}/{unit}{r.taxPercent ? ` (+GST ${r.taxPercent}%)` : ''} · {formatNumber(r.qty)} {unit} · {r.docNo}{r.make ? ` · ${r.make}${r.model ? ` ${r.model}` : ''}` : ''}{r.match === 'similar' ? ` · similar: ${r.materialName}` : ''}
        </Text>
      ))}
    </View>
  );
}

const st = StyleSheet.create({ row: { fontSize: 13, color: colors.textMuted }, kind: { fontWeight: '700', color: colors.text } });
