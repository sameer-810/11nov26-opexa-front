import type { ReactNode } from 'react';
import { View } from 'react-native';

// What is inside takes the width of its table column and never makes the column wider: long names wrap instead of pushing the table sideways.
export const Fill = ({ children }: { children: ReactNode }) => <View style={{ width: 0, minWidth: '100%' }}>{children}</View>;
