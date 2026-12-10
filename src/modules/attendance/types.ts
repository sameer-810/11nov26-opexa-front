export type Punch = { at: string; time: string; distanceM: number | null; insideSite: boolean | null; accuracyM: number | null; manual: boolean; photoUrl: string | null };
export type AttendanceRecord = {
  id: string; user: { id: string; name?: string; role?: string }; place: 'project' | 'office';
  project: { id: string; name: string; code: string } | null; date: string; checkIn: Punch; checkOut: Punch | null;
  status: 'open' | 'closed' | 'auto-closed'; workedMinutes: number; flags: string[]; correctionReason: string | null;
  history?: { checkIn: string; checkOut: string | null; workedMinutes: number; at: string; reason: string }[];
};
export type Place = { place: 'project' | 'office'; projectId: string | null; name: string; hasLocation: boolean; radiusM: number };
export type Today = { date: string; shiftHours: number; open: AttendanceRecord | null; todayMinutes: number; places: Place[] };
export type Mine = { month: string; daysPresent: number; totalMinutes: number; records: AttendanceRecord[] };
export type TeamDay = { date: string; projects: { id: string; code: string; name: string }[]; records: AttendanceRecord[]; absent: { id: string; name: string; role: string }[] };
export type TeamMonth = { month: string; people: { user: { id: string; name: string; role: string }; daysPresent: number; totalMinutes: number; flagged: number; sessions: number }[] };
export type Office = { office: { name: string; lat: number; lng: number; radiusM: number } | null; shiftHours: number };

export const hm = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
export const FLAG_LABEL: Record<string, string> = {
  'checkout-outside': 'Left site before check-out',
  'no-checkout': 'Forgot to check out',
  corrected: 'Corrected by manager',
  manual: 'Added by manager',
};

// 1H: attendance report for a date range (rows per employee) and the daily muster (P / L / A per date).
export type ReportRow = {
  user: { id: string; name: string; role: string; department: string | null; designation?: string | null };
  daysPresent: number; daysAbsent: number; leaveDays?: number; lateDays: number; totalMinutes: number; hours: number;
  outsideAttempts: number; checkoutOutside: number; corrections: number; missedCheckouts: number;
};
export type MusterCode = 'P' | 'L' | 'A' | 'W' | 'H' | 'LV' | '';
export type AttendanceReport = {
  from: string; to: string; lateAfter: string; dates: string[]; rows: ReportRow[];
  muster: { userId: string; name: string; cells: { date: string; code: MusterCode; minutes: number }[] }[];
  totals: { people: number; daysPresent: number; lateDays: number; hours: number; outsideAttempts: number; corrections: number };
};
export type ReportFilters = { from: string; to: string; userId?: string; projectId?: string; departmentId?: string; designation?: string; lateAfter?: string };

// P6: corrections go through approval; leave and holidays feed the calendar and payroll.
export type CorrectionInput = { attendanceId?: string; userId?: string; date?: string; place?: 'project' | 'office'; projectId?: string; checkIn: string; checkOut: string; reason: string };
export type Correction = {
  id: string; number: string; status: 'pending' | 'approved' | 'rejected'; date: string; reason: string; reviewComment: string;
  user: { id: string; name?: string }; requestedBy: { id: string; name?: string }; attendanceId: string | null;
  original: { checkIn: string; checkOut: string | null } | null; proposed: { checkIn: string; checkOut: string; place: string | null; projectId: string | null };
  decidedAt: string | null; createdAt: string;
};
export type LeaveType = 'casual' | 'sick' | 'earned' | 'unpaid';
export type Leave = { id: string; user: { id: string; name?: string }; from: string; to: string; type: LeaveType; reason: string; cancelled: boolean };
export type CalendarCell = { date: string; code: MusterCode; minutes: number; flags: string[]; holiday: string | null; leave: LeaveType | null; paid: boolean };
export type Calendar = { month: string; user: { id: string; name: string }; cells: CalendarCell[]; summary: { present: number; late: number; absent: number; leave: number; holidays: number; weeklyOffs: number; minutes: number } };
export const LEAVE_LABEL: Record<LeaveType, string> = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };
export const CODE_LABEL: Record<MusterCode, string> = { P: 'Present', L: 'Late', A: 'Absent', W: 'Weekly off', H: 'Holiday', LV: 'On leave', '': '' };
