jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///selfie.jpg' }] })),
  CameraType: { front: 'front' },
}));
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(async (uri: string) => ({ uri })), SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => jest.fn()), fetch: jest.fn(async () => ({ isConnected: true })) }));
// Phone-only modules: no native code in tests.
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test]' })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  AndroidImportance: { HIGH: 4 },
}));
jest.mock('expo-device', () => ({ isDevice: false }));

// In-memory replacement for SecureStore / localStorage in tests.
jest.mock('../src/shared/offline/kvStore', () => {
  const data = new Map<string, string>();
  return {
    kvStore: {
      get: jest.fn(async (k: string) => data.get(k) ?? null),
      set: jest.fn(async (k: string, v: string) => {
        data.set(k, v);
      }),
      remove: jest.fn(async (k: string) => {
        data.delete(k);
      }),
      __data: data,
    },
  };
});

afterEach(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  await require('@react-native-async-storage/async-storage').clear();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../src/shared/offline/connectivity').netStore.set({ online: true, showingSaved: false, pending: 0, failed: 0, syncing: false, refreshing: 0 });
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../src/shared/offline/kvStore').kvStore.__data.clear();
});

// The API client's short memory cache must not carry one test's answers into the next.
afterEach(() => require('../src/shared/api/apiClient').clearApiMemory());

// Existing tests drive the full (Advanced Mode) screens; Simple Mode tests opt back in with forceDefaultUiMode(null).
beforeEach(() => require('../src/shared/uiMode').forceDefaultUiMode('advanced'));

// The central unit catalogue comes from the server; tests get the standard set.
jest.mock('../src/shared/units', () => {
  const real = jest.requireActual('../src/shared/units');
  const units = [['m', 'Metre', 'length'], ['Rmt', 'Running metre', 'length'], ['kg', 'Kilogram', 'mass'], ['L', 'Litre', 'volume'], ['Sqm', 'Square metre', 'area'], ['Sqft', 'Square foot', 'area'], ['Nos', 'Numbers', 'count'], ['Set', 'Set', 'count']]
    .map(([code, name, dimension], i) => ({ id: `u${i}`, code, name, dimension, description: '', isSystem: true, isActive: true, factorToBase: 1, conversionConfigured: true, baseUnit: code, conversionFactor: 1 }));
  return { ...real, useUnits: () => units, loadUnits: async () => units, refreshUnits: async () => units };
});
