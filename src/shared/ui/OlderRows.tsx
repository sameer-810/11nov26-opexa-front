import { StyleSheet, Text, View } from 'react-native';
import type { Pages } from '../api/pages';
import { colors } from '../designSystem';
import { ErrorBanner } from './Banner';
import { Button } from './Button';

// Under a long list that does not show its oldest records yet: how many are shown, and "See More". Nothing otherwise.
// count: false where one list is put together from several, so the numbers are not its rows.
export function OlderRows({ of, pages, onMore, count = true, testID }: { of: Omit<Pages<unknown>, 'items'> & { items: unknown[] }; pages: number; onMore: () => void; count?: boolean; testID: string }) {
  if (!of.more) return null;
  return (
    <View style={styles.box} testID={testID}>
      {of.problem ? <ErrorBanner message={of.problem} /> : null}
      <Text style={styles.text}>{count ? `Showing ${of.items.length} of ${of.total}` : 'Older ones are not shown yet'}</Text>
      <Button title="See More" variant="outline" onPress={onMore} loading={of.asked < pages} testID={`${testID}-more`} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 8 },
  text: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
});
