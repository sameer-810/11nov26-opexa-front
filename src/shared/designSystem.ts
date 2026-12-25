// Clean white ERP theme: white pages, near-black text, grey borders, navy / teal / cyan for brand and actions.
// Status colours keep their meaning: green done, red error / overdue, amber waiting, teal information.
export const palette = { deepTeal: '#00232B', navy: '#003B5C', teal: '#007FA3', cyan: '#00A6D6' };

export const colors = {
  primary: palette.teal, // primary buttons, links, selected state (white text on it passes WCAG AA)
  primaryDark: palette.navy,
  primarySoft: '#E6F4F8', // selected chip / row background
  accent: palette.cyan,
  text: '#111827',
  textMuted: '#64748B',
  border: '#D1D5DB',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F4F6', // table headers, read-only fields
  danger: '#DC2626',
  success: '#16A34A',
  warning: '#B45309', // amber: something is waiting
  info: palette.teal,
};

// Tokens of the signed-in web shell and dashboards (kept under their old names): now flat white panels.
export const glass = {
  canvas: '#F5F7FA', // the page behind white cards, tables and bars: one light tint on phone and desktop
  panel: '#FFFFFF',
  panelBorder: colors.border,
  ink: colors.text,
  inkMuted: colors.textMuted,
  line: '#E5E7EB',
  indigo: palette.teal,
  violet: palette.navy,
  sky: palette.cyan,
  pink: '#EC4899',
  green: '#10B981',
  amber: '#F59E0B',
  shadow: 'none',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40, xxl: 64 };
export const radius = { sm: 6, md: 10, lg: 16 };
// One type scale for every screen: page title, section heading, body, supporting text, small labels.
export const type = { title: 24, titlePhone: 21, heading: 17, body: 15, small: 13, label: 12 };
export const touch = 44; // smallest height of anything tapped on a phone
// Widths at which the layout changes: one column below `tablet`, the sidebar from `desktop`.
export const breakpoints = { tablet: 600, desktop: 1024 };
export const elevation = { card: '0px 1px 2px rgba(15,23,42,0.06)', sheet: '0px -6px 24px rgba(15,23,42,0.10)', menu: '0px 8px 20px rgba(15,23,42,0.10)' };
export const maxContentWidth = 1120;
export const maxDashboardWidth = 1440;
