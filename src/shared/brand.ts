import gatMark from '../../assets/brand/gat-mark.png';

// The one place the visible brand lives. Technical identifiers (storage keys, the opexa:// link scheme, bundle IDs,
// the Expo slug) keep the old name on purpose: changing them would sign everyone out or break installed apps.
export const BRAND = {
  name: 'Global Air Tech',
  product: 'Global Air Tech ERP',
  filePrefix: 'global-air-tech',
} as const;

// Temporary mark taken from the company's delivery challan; swap this file for the official logo when it arrives.
export const BRAND_LOGO = gatMark;

export const brandFile = (name: string) => `${BRAND.filePrefix}-${name}`;
export const pageTitle = (title?: string) => (title ? `${title} - ${BRAND.product}` : BRAND.product);
