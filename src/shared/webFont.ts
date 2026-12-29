import { Platform } from 'react-native';
import { installReducedMotion } from './motion';

// Albert Sans on the web, from our own server. The phone app keeps the phone's own font.
export function installWebFont() {
  installReducedMotion(); // the app's other page-wide style
  if (Platform.OS !== 'web' || typeof document === 'undefined' || document.getElementById('albert-sans')) return;
  const face = (file: string, range: string) => `@font-face{font-family:'Albert Sans';font-style:normal;font-display:swap;font-weight:100 900;src:url(/fonts/${file}) format('woff2');unicode-range:${range}}`;
  const el = document.createElement('style');
  el.id = 'albert-sans';
  el.textContent = face('albert-sans-latin-ext-wght-normal.woff2', 'U+100-259,U+2020,U+20A8,U+20B9-20BD,U+2113')
    + face('albert-sans-latin-wght-normal.woff2', 'U+20-7E,U+A0-FF,U+131,U+152-153,U+2C6,U+2DA,U+2DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+2044,U+20AC,U+2122,U+2212,U+2215')
    // react-native-web writes its own font on every text, so this one has to win over it. Figures line up in columns.
    + "body,#root *,[role=dialog] *{font-family:'Albert Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif!important;font-variant-numeric:tabular-nums}";
  document.head.appendChild(el);
}
