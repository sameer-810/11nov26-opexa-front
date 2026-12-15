import gatLogo from '../../assets/brand/gat-logo.png';
import gatMark from '../../assets/brand/gat-mark.png';

// The one place the visible brand lives. Technical identifiers (storage keys, the opexa:// link scheme, bundle IDs,
// the Expo slug) keep the old name on purpose: changing them would sign everyone out or break installed apps.
export const BRAND = {
  name: 'Global Air Tecnix',
  product: 'Global Air Tecnix ERP',
  filePrefix: 'global-air-tecnix',
  address: '521, Fifth Floor, Omega Business Park, Wagle Industrial Estate, Thane West, Maharashtra 400604, India',
} as const;

// Globe mark (square: sidebar, icons) and the full logo with the name (sign-in, landing).
export const BRAND_LOGO = gatMark;
export const BRAND_LOGO_FULL = gatLogo;

export const brandFile = (name: string) => `${BRAND.filePrefix}-${name}`;
export const pageTitle = (title?: string) => (title ? `${title} - ${BRAND.product}` : BRAND.product);
