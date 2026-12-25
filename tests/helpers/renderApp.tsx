import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../../src/shared/store/useAuthStore';
import { RootNavigator, navMode } from '../../src/navigation/RootNavigator';
import { PhoneShell } from '../../src/navigation/PhoneTabBar';
import { loadAllScreens } from '../../src/navigation/lazyScreen';
import type { RootStackParamList } from '../../src/navigation/types';

// Screens load their code when first opened; tests start with all of it loaded, as the app does a moment after it opens.
beforeAll(async () => { await loadAllScreens(); }, 120000);

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

// The app as a phone shows it (AppNavigator): pages inside the tab bar frame once signed in.
export async function renderApp({ showLanding = true } = {}) {
  const ref = createNavigationContainerRef<RootStackParamList>();
  function Shell() {
    const { status, isSignedIn, user } = useAuth();
    const [route, setRoute] = useState<string | undefined>();
    if (status === 'loading') return null;
    const pages = <RootNavigator showLanding={showLanding} />;
    const track = () => setRoute(ref.getCurrentRoute()?.name);
    return (
      <NavigationContainer key={navMode(isSignedIn, user?.mustChangePassword)} ref={ref} onReady={track} onStateChange={track}>
        {isSignedIn && !user?.mustChangePassword
          ? <PhoneShell route={route} go={(name, params) => (ref.navigate as (n: string, p?: object) => void)(name, params)}>{pages}</PhoneShell>
          : pages}
      </NavigationContainer>
    );
  }
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.toJSON()).not.toBeNull());
  return ref;
}
