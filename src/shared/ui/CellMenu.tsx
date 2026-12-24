import type { ReactNode, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../designSystem';

export type CellMenuProps = { anchorRef: RefObject<unknown>; testID: string; children: ReactNode };

// The option list of a dropdown cell, hanging under the cell. On the web a table clips what hangs out of it, so
// CellMenu.web.tsx draws the same list in a layer above the page instead.
export function CellMenu({ testID, children }: CellMenuProps) {
  return <View style={styles.menu} testID={testID}>{children}</View>;
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', top: '100%', left: 0, width: 230, maxHeight: 300, zIndex: 30, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: colors.surface },
});
