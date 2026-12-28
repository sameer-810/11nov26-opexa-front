import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { Button } from '../../../shared/ui/Button';
import { useWide } from '../../../shared/ui/page';
import { colors, palette } from '../../../shared/designSystem';
import { BRAND } from '../../../shared/brand';
import { StoryLine } from '../../auth/components/StoryLine';
import { features, steps } from '../content';

type Props = NativeStackScreenProps<RootStackParamList, 'Landing'>;

export function LandingScreen({ navigation }: Props) {
  const wide = useWide(900);
  const signIn = () => navigation.navigate('SignIn');
  return (
    <ScrollView style={styles.page} testID="landing-screen">
      <View style={[styles.hero, wide && styles.heroWide]}>
        <View style={[styles.inner, wide && styles.innerWide]}>
          <View style={styles.header}>
            <Text style={styles.brand}>{BRAND.name}</Text>
            <Button title="Sign In" variant="outline" onPress={signIn} testID="header-signin" />
          </View>
          <Text style={[styles.title, wide && styles.titleWide]} accessibilityRole="header">Know where every material is</Text>
          <Text style={[styles.body, wide && styles.bodyWide]}>Ask, buy, receive, fix and bill from one app, on your phone at site or on the PC in the office.</Text>
          {wide ? <View style={styles.line}><StoryLine steps={steps} at={steps.length - 1} /></View> : (
            <>
              <View style={styles.gap}><StoryLine steps={steps} at={steps.length - 1} labels={false} /></View>
              <Button title="Sign In" onPress={signIn} testID="hero-signin" />
            </>
          )}
        </View>
      </View>
      <View style={[styles.inner, wide && styles.innerWide, styles.features, wide && styles.featuresWide]}>
        {features.map((f) => (
          <View key={f.title} style={wide ? styles.flex : undefined}>
            <Text style={styles.featureTitle} accessibilityRole="header">{f.title}</Text>
            <Text style={styles.featureBody}>{f.body}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.inner, wide && styles.innerWide, styles.footer]}>© {new Date().getFullYear()} {BRAND.name}, {BRAND.address}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { marginVertical: 12 },
  page: { flex: 1, backgroundColor: colors.surface },
  hero: { backgroundColor: palette.navy, paddingBottom: 36 },
  heroWide: { minHeight: 560 },
  inner: { width: '100%', alignSelf: 'center', paddingHorizontal: 24 },
  innerWide: { maxWidth: 1440, paddingHorizontal: 80 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 24 },
  brand: { fontSize: 21, fontWeight: '600', color: '#fff' },
  title: { marginTop: 28, fontSize: 33, lineHeight: 41, fontWeight: '600', color: '#fff' },
  titleWide: { marginTop: 48, fontSize: 52, lineHeight: 62 },
  body: { marginTop: 14, fontSize: 17, lineHeight: 25, color: '#E4EBF5' },
  bodyWide: { maxWidth: 640, fontSize: 20, lineHeight: 30 },
  line: { marginTop: 58, maxWidth: 1140 },
  features: { gap: 24, paddingVertical: 32 },
  featuresWide: { flexDirection: 'row', gap: 40, paddingVertical: 44 },
  featureTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  featureBody: { marginTop: 7, fontSize: 15.5, lineHeight: 23, color: colors.textMuted },
  footer: { paddingVertical: 24, fontSize: 13, color: colors.textMuted },
});
