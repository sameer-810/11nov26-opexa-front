import { Image, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { BRAND, BRAND_LOGO } from '../brand';

type Props = { size?: number; showName?: boolean; nameStyle?: TextStyle };

// The logo on a white tile, so the dark mark reads on light and dark backgrounds; contain keeps its proportions.
export function BrandMark({ size = 38, showName = true, nameStyle }: Props) {
  return (
    <View style={styles.row} accessibilityRole="image" accessibilityLabel={BRAND.name} testID="brand-mark">
      <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.3 }]}>
        <Image source={BRAND_LOGO} style={{ width: size * 0.8, height: size * 0.8 }} resizeMode="contain" />
      </View>
      {showName && <Text style={[styles.name, nameStyle]}>{BRAND.name}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: { backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  name: { fontSize: 20, fontWeight: '800' },
});
