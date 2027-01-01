import type { ReactNode, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../designSystem';

// `height`: the whole list is this tall. It shows in full where there is room and scrolls inside where there is not.
// `alignRight`: hang from the cell's right edge (native only; the web list keeps itself on the screen).
export type CellMenuProps = { anchorRef: RefObject<unknown>; testID: string; children: ReactNode; height?: number; alignRight?: boolean };

// The option list of a dropdown cell, hanging under the cell. On the web a table clips what hangs out of it, so
// CellMenu.web.tsx draws the same list in a layer above the page instead.
export function CellMenu({ testID, children, height, alignRight }: CellMenuProps) {
  return <View style={[styles.menu, height ? { maxHeight: height } : null, alignRight && styles.fromRight]} testID={testID}>{children}</View>;
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', top: '100%', left: 0, width: 230, maxHeight: 300, zIndex: 30, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.surface },
  fromRight: { left: 'auto', right: 0 },
});
