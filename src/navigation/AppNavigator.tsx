import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View, useWindowDimensions } from 'react-native';
import { DefaultTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { WebShell } from './WebShell';
import { glass } from '../shared/designSystem';
import { NotificationAlert } from '../modules/notification/components/NotificationAlert';
import { PhoneShell } from './PhoneTabBar';
import { onPushTap } from '../shared/push/push';
import { OfflineSync } from '../shared/offline/OfflineSync';
import { routeForLink } from './routeForLink';
import type { RootStackParamList } from './types';
import { useAuth } from '../shared/store/useAuthStore';
import { RootNavigator, navMode } from './RootNavigator';
import { linking } from './linking';
import { nextProject } from './projectNav';
import { BRAND } from '../shared/brand';
import { preloadScreens } from './lazyScreen';
import { GpsBanner } from '../modules/attendance/gps/GpsBanner';

// Waits until the saved session has been checked before reading the URL,
// so links like /app open the right screen after a page reload.
const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function AppNavigator() {
  const { status, isSignedIn, user } = useAuth();
  const pendingLink = useRef<string | null>(null);
  const [route, setRoute] = useState<string | undefined>();
  const [tab, setTab] = useState<unknown>();
  // The project whose workspace is open (its menu replaces the company menu); null on company pages.
  const [projectId, setProjectId] = useState<string | null>(null);
  const track = () => {
    const r = navigationRef.getCurrentRoute();
    setRoute(r?.name);
    setTab((r?.params as { tab?: unknown } | undefined)?.tab);
    setProjectId((current) => nextProject(current, r?.name, r?.params as Record<string, unknown> | undefined));
  };
  const { width } = useWindowDimensions();
  // Wide browser windows get the sidebar layout; phones and narrow windows keep full-screen pages.
  const shell = Platform.OS === 'web' && width >= 1024 && isSignedIn && !user?.mustChangePassword;

  // Tapping a phone notification opens the screen it is about.
  const go = (link: string | null) => {
    const target = routeForLink(link, user);
    if (!target) return;
    if (navigationRef.isReady()) (navigationRef.navigate as (name: string, params?: object) => void)(target.name, target.params);
    else pendingLink.current = link;
  };
  useEffect(() => (isSignedIn ? onPushTap(go) : undefined), [isSignedIn, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (isSignedIn) preloadScreens(); }, [isSignedIn]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} testID="app-loading">
        <ActivityIndicator size="large" />
      </View>
    );
  }
  return (
    <NavigationContainer
      ref={navigationRef}
      onStateChange={track}
      theme={shell ? SHELL_THEME : PHONE_THEME}
      onReady={() => {
        track();
        const link = pendingLink.current;
        pendingLink.current = null;
        if (link) go(link);
      }}
      key={navMode(isSignedIn, user?.mustChangePassword)}
      linking={linking} documentTitle={{ formatter: (options) => options?.title ?? BRAND.product }}>
      {isSignedIn ? <OfflineSync /> : null}
      {isSignedIn && user && !user.mustChangePassword ? <GpsBanner userId={user.id} /> : null}
      {isSignedIn && !user?.mustChangePassword ? <NotificationAlert onOpen={go} /> : null}
      {shell ? (
        <WebShell route={route} tab={tab} projectId={projectId} go={(name, params) => (navigationRef.navigate as (n: string, p?: object) => void)(name, params)}>
          <RootNavigator transparent />
        </WebShell>
      ) : isSignedIn && !user?.mustChangePassword ? (
        <PhoneShell route={route} projectId={projectId} go={(name, params) => (navigationRef.navigate as (n: string, p?: object) => void)(name, params)}>
          <RootNavigator />
        </PhoneShell>
      ) : <RootNavigator />}
    </NavigationContainer>
  );
}

const PHONE_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: glass.canvas } };
const SHELL_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent' } };
