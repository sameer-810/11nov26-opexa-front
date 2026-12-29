import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '../../shared/designSystem';
import { placePopup, type Rect, type Size } from './placePopup';

type Props = {
  anchorRef: RefObject<HostInstance | null>; // the icon the popup belongs to
  visible: boolean;
  onClose: () => void; // outside click, Escape (web) or the phone's back button
  estimate: Size; // the popup's size until it has been drawn once
  children: ReactNode;
  testID: string;
  style?: StyleProp<ViewStyle>;
  label?: string; // its name for a screen reader
};

type KeyTarget = { addEventListener: (type: 'keydown', fn: (e: { key: string }) => void) => void; removeEventListener: (type: 'keydown', fn: (e: { key: string }) => void) => void };

// A small card floating next to its icon. It is drawn in a layer above the page (a transparent Modal), so it never
// pushes the form around, never sits under other content and is not clipped by it; a click outside it closes it.
export function FloatingPopup({ anchorRef, visible, onClose, estimate, children, testID, style, label }: Props) {
  const screen = useWindowDimensions();
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    if (!visible) { setAnchor(null); setSize(null); return; }
    anchorRef.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  }, [visible, anchorRef, screen.width, screen.height]);

  useEffect(() => {
    const doc = (globalThis as { document?: KeyTarget }).document;
    if (!visible || Platform.OS !== 'web' || !doc) return undefined;
    const onKey = (e: { key: string }) => { if (e.key === 'Escape') onClose(); };
    doc.addEventListener('keydown', onKey);
    return () => doc.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  if (!visible) return null;
  const at = anchor ? placePopup(anchor, size ?? estimate, screen) : { left: 8, top: 8, side: 'below' as const };
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" testID={`${testID}-backdrop`} />
      <View
        onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        style={[styles.card, style, { left: at.left, top: at.top, opacity: anchor && size ? 1 : 0 }]}
        testID={testID}
        accessibilityViewIsModal
        accessibilityLabel={label}
      >
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', zIndex: 1000, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, boxShadow: '0px 6px 20px rgba(15, 23, 42, 0.18)', elevation: 8 },
});
