import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '../../../shared/brand';
import { colors, palette } from '../../../shared/designSystem';
import { useWide } from '../../../shared/ui/page';
import { STORY } from '../../landing/content';
import { StoryLine } from './StoryLine';

// title: the heading above the form. phoneTitle, phoneNote: on a phone, what the navy top says in place of the story.
type Props = { title: string; children: ReactNode; onLogoPress?: () => void; phoneTitle?: string; phoneNote?: string; testID?: string };

// The pages before the app opens: navy with the story of the work on the left and the form on the right; on a phone the navy part is the top.
export function AuthLayout({ title, children, onLogoPress, phoneTitle, phoneNote, testID }: Props) {
  const wide = useWide(900);
  const top = useSafeAreaInsets().top;
  const brand = <Pressable onPress={onLogoPress} disabled={!onLogoPress} accessibilityRole={onLogoPress ? 'link' : undefined} style={styles.brandBox} testID="brand-mark"><Text style={styles.brand}>{BRAND.name}</Text></Pressable>;
  if (wide) {
    return (
      <View style={styles.split} testID={testID}>
        <View style={styles.left}>
          {brand}
          <Text style={styles.story}>{'Every material,\nfrom BOQ to bill'}</Text>
          <View style={styles.line}><StoryLine steps={STORY.map((label) => ({ label }))} at={3} /></View>
        </View>
        <ScrollView style={styles.right} contentContainerStyle={styles.rightPage} keyboardShouldPersistTaps="handled">
          <View style={styles.form}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            {children}
          </View>
        </ScrollView>
      </View>
    );
  }
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID={testID}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={[styles.top, { paddingTop: top + 48 }]}>
          {brand}
          <Text style={styles.topTitle} accessibilityRole="header">{phoneTitle ?? 'Every material, from BOQ to bill'}</Text>
          {phoneNote ? <Text style={styles.topNote}>{phoneNote}</Text> : <StoryLine steps={STORY.map((label) => ({ label }))} at={3} labels={false} />}
        </View>
        <View style={styles.phoneForm}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: 'row' },
  left: { width: '50%', backgroundColor: palette.navy, paddingHorizontal: 70, paddingTop: 58 },
  brandBox: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  brand: { fontSize: 23, fontWeight: '600', color: '#fff' },
  story: { marginTop: 130, fontSize: 41, lineHeight: 49, fontWeight: '600', color: '#fff' },
  line: { marginTop: 42, maxWidth: 560 },
  right: { width: '50%', backgroundColor: colors.surfaceAlt },
  rightPage: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  form: { width: '100%', maxWidth: 400, gap: 16 },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '600', color: colors.text },
  page: { flex: 1, backgroundColor: colors.surfaceAlt },
  top: { backgroundColor: palette.navy, paddingHorizontal: 26, paddingBottom: 36, gap: 20 },
  topTitle: { fontSize: 29, lineHeight: 37, fontWeight: '600', color: '#fff' },
  topNote: { fontSize: 16, lineHeight: 23, color: '#D5DFEE', marginTop: -8 },
  phoneForm: { padding: 26, gap: 16 },
});
