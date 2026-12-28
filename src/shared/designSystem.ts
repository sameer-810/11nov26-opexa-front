// Client design, December 2026 ("B, blue"): navy menus, white cards on a pale blue page, blue for links and what is
// selected, and one orange button for the main action of a page.
// Status colours keep their meaning: green done, red error / overdue, orange waiting, blue information.
export const palette = { navy: '#173460', navyActive: '#2B4C82', blue: '#2F5FB3', sky: '#8EB0E2', orange: '#B85C1D' };

export const colors = {
  primary: palette.blue, // links, selected state (white text on it passes WCAG AA)
  primaryDark: palette.navy,
  primarySoft: '#EDF4FE', // selected chip / row background
  action: palette.orange, // the main button of a page (white text on it passes WCAG AA)
  accent: palette.sky,
  text: '#12203A',
  textMuted: '#526078',
  border: '#D8DFE9',
  borderStrong: '#B9C5D8', // outlined buttons and input boxes
  surface: '#FFFFFF',
  surfaceAlt: '#F4F7FC', // table headers, read-only fields
  danger: '#A62E1B',
  success: '#1D5C37',
  warning: '#8A3F0C', // orange-brown: something is waiting
  info: palette.blue,
};

// Navy surfaces: the desktop side menu and the phone header.
export const onNavy = { text: '#FFFFFF', muted: '#DBE5F5', line: '#3D5C90', active: palette.navyActive };

// Tokens of the signed-in web shell and dashboards (kept under their old names).
export const glass = {
  canvas: '#F4F7FC', // the page behind white cards, tables and bars: one light tint on phone and desktop
  panel: '#FFFFFF',
  panelBorder: colors.border,
  ink: colors.text,
  inkMuted: colors.textMuted,
  line: '#E6EBF1',
  indigo: palette.blue,
  violet: palette.navy,
  sky: palette.sky,
  pink: colors.danger,
  green: '#2E7D4F',
  amber: '#E2A06E',
  shadow: 'none',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40, xxl: 64 };
export const radius = { sm: 5, md: 7, lg: 9 };
// One type scale for every screen: page title, section heading, body, supporting text, small labels.
export const type = { title: 26, titlePhone: 22, heading: 17, body: 15, small: 13, label: 12 };
export const touch = 44; // smallest height of anything tapped on a phone
// Widths at which the layout changes: one column below `tablet`, the sidebar from `desktop`.
export const breakpoints = { tablet: 600, desktop: 1024 };
export const elevation = { card: 'none', sheet: '0px -6px 24px rgba(18,32,58,0.10)', menu: '0px 8px 20px rgba(18,32,58,0.16)' };
export const maxContentWidth = 1120;
export const maxDashboardWidth = 1440;
