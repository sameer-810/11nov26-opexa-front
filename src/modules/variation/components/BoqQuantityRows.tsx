import { Text, View } from 'react-native';
import { formatMoney, formatNumber } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { StatusChip } from '../../../shared/ui/StatusChip';
import type { BoqViewLine } from '../../project/types';
import { s } from '../../inventory/ui';

const n = (x: number | null | undefined) => (x == null ? '—' : formatNumber(x));

// Per BOQ line the four separate quantities: original, approved, variation (approved extra; pending shown apart) and
// execution; amount = execution × rate, shown only when the server sends it (Owner/MD and commercial PMs).
export function BoqQuantityRows({ lines, onRequest }: { lines: BoqViewLine[]; onRequest?: (line: BoqViewLine) => void }) {
  return (
    <View style={s.list} testID="variation-boq">
      {lines.map((l) => (
        <View key={l.id} style={s.card} testID={`vq-${l.serialNo}`}>
          <View style={s.row}>
            <Text style={s.title}>S.No {l.serialNo} · {l.description}</Text>
            {l.pendingVariationQty ? <StatusChip label={`+${formatNumber(l.pendingVariationQty)} waiting for approval`} tone="warning" /> : null}
            {l.overBoq ? <StatusChip label={`${formatNumber(l.overBoqQty)} beyond the limit`} tone="danger" /> : null}
          </View>
          <Text style={s.muted}>
            Original {n(l.originalQty)} · approved {n(l.boqApprovedQty ?? l.quantity)} · variation {n(l.variationQty)} · execution {n(l.executedQty)} {l.unit}
            {' '}· limit {n(l.allowedQty ?? l.quantity)}{typeof l.executedAmount === 'number' ? ` · amount ${formatMoney(l.executedAmount)}` : ''}
          </Text>
          {onRequest ? <Button title="Request more" variant="ghost" onPress={() => onRequest(l)} testID={`vq-request-${l.serialNo}`} style={s.self} /> : null}
        </View>
      ))}
    </View>
  );
}
