import { Image, StyleSheet, View } from 'react-native';
import { BRAND, BRAND_LOGO, BRAND_LOGO_FULL } from '../brand';

type Props = { size?: number; showName?: boolean };

// showName: the full logo (globe + name). Otherwise the globe alone on a white tile.
export function BrandMark({ size = 38, showName = true }: Props) {
  if (showName) return <Image source={BRAND_LOGO_FULL} style={{ height: size * 1.3, width: size * 1.3 * (912 / 212) }} resizeMode="contain" accessibilityRole="image" accessibilityLabel={BRAND.name} testID="brand-mark" />;
  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel={BRAND.name} testID="brand-mark">
      <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.3 }]}>
        <Image source={BRAND_LOGO} style={{ width: size * 0.8, height: size * 0.8 }} resizeMode="contain" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
});
