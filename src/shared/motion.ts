import { Platform, StyleSheet, type ViewStyle } from 'react-native';

// Short movements of the web app. The phone apps use the system's own.
const web = (s: object) => (Platform.OS === 'web' ? s : {}) as ViewStyle;
const quick = { animationDuration: '150ms', animationTimingFunction: 'ease-out' };

export const motion = StyleSheet.create({
  // A window, sheet or small menu that opens over the page. It can be used from the first moment.
  fade: web({ ...quick, animationKeyframes: [{ '0%': { opacity: 0 }, '100%': { opacity: 1 } }] }),
  rise: web({ ...quick, animationKeyframes: [{ '0%': { transform: 'translateY(16px)' }, '100%': { transform: 'translateY(0)' } }] }),
  // The grey shapes while a page is loading.
  pulse: web({ animationDuration: '1400ms', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out', animationKeyframes: [{ '0%': { opacity: 1 }, '50%': { opacity: 0.55 }, '100%': { opacity: 1 } }] }),
});

// For a person who asked their computer or phone for less movement, nothing on the web app moves.
export function installReducedMotion() {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.getElementById('less-motion')) return;
  const el = document.createElement('style');
  el.id = 'less-motion';
  el.textContent = '@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}';
  document.head.appendChild(el);
}
