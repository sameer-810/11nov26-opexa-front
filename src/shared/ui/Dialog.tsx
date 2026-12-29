import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../designSystem';
import { motion } from '../motion';

// A small window over the page: what it is for, its boxes, and its buttons (always in view at the bottom).
export function Dialog({ title, help, onClose, footer, children, width = 520, testID }: { title: string; help?: string; onClose: () => void; footer?: ReactNode; children: ReactNode; width?: number; testID?: string }) {
  return (
    <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.scrim, motion.fade]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View style={[styles.card, { maxWidth: width }]} role="dialog" accessibilityViewIsModal accessibilityLabel={title} testID={testID}>
          <ScrollView style={styles.shrink} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View><Text style={styles.title} accessibilityRole="header">{title}</Text>{help ? <Text style={styles.help}>{help}</Text> : null}</View>
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.md, backgroundColor: 'rgba(18,32,58,0.5)' },
  card: { width: '100%', maxHeight: '94%', backgroundColor: colors.surface, borderRadius: radius.lg, boxShadow: '0px 16px 40px rgba(18,32,58,0.3)' },
  shrink: { flexShrink: 1 },
  body: { padding: 20, gap: 14 },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '600', color: colors.text },
  help: { fontSize: 15, lineHeight: 20, color: colors.textMuted, marginTop: 3 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderColor: colors.border },
});
