import { lazy, Suspense, type ComponentType } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

const loaders: (() => Promise<unknown>)[] = [];
const RELOADED = 'opexa.reloadedForUpdate';

// A screen file that is gone means a newer version of the app was published while this tab was open:
// load the new version once, instead of leaving a blank page.
function reloadOnce(error: unknown): never {
  if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(RELOADED)) {
    sessionStorage.setItem(RELOADED, '1');
    globalThis.location?.reload();
  }
  throw error;
}

/**
 * A screen whose code is fetched the first time it is opened. On the web each one is its own small file, so the
 * first visit downloads the frame and the dashboard only; on phones the code is already inside the app.
 * Usage: `const TeamScreen = lazyScreen(() => import('../modules/team/screens/TeamScreen'), 'TeamScreen')`.
 */
export function lazyScreen<M, K extends keyof M & string>(load: () => Promise<M>, name: K): M[K] {
  loaders.push(load);
  const Inner = lazy(() => load().then((m) => ({ default: m[name] as ComponentType<object> }), reloadOnce));
  const Screen = (props: object) => (
    <Suspense fallback={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} testID="screen-loading"><ActivityIndicator /></View>}>
      <Inner {...props} />
    </Suspense>
  );
  Screen.displayName = name;
  return Screen as M[K]; // the caller sees the screen's own props
}

// Every screen's code, now. Resolves when all of it is in (a file that fails is left for when it is opened).
export const loadAllScreens = () => Promise.all(loaders.map((load) => load().catch(() => undefined)));

// Fetches every screen's code in the background once the first screen is up, so opening a menu item does not wait.
// A few files at a time, each started when the browser is idle, so the page stays responsive while it happens.
export function preloadScreens() {
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 50));
  let next = 0;
  const step = () => {
    const load = loaders[next];
    next += 1;
    if (load) void load().catch(() => undefined).then(() => idle(step));
    else if (Platform.OS === 'web' && typeof sessionStorage !== 'undefined') sessionStorage.removeItem(RELOADED);
  };
  for (let lane = 0; lane < 4; lane += 1) idle(step);
}
