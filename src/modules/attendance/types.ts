import { brandName } from '../../shared/format';

export type Punch = { at: string; time: string; distanceM: number | null; insideSite: boolean | null; accuracyM: number | null; manual: boolean; photoUrl: string | null; lat?: number | null; lng?: number | null };
export type AttendanceRecord = {
  id: string; user: { id: string; name?: string; role?: string }; place: 'project' | 'office';
  project: { id: string; name: string; code: string } | null; date: string; checkIn: Punch; checkOut: Punch | null;
  status: 'open' | 'closed' | 'auto-closed'; workedMinutes: number; flags: string[]; correctionReason: string | null;
  history?: { checkIn: string; checkOut: string | null; workedMinutes: number; at: string; reason: string }[];
};
export type Place = { place: 'project' | 'office'; projectId: string | null; name: string; hasLocation: boolean; radiusM: number; location?: { lat: number; lng: number } | null };
export type Today = { date: string; shiftHours: number; open: AttendanceRecord | null; todayMinutes: number; places: Place[] };
export type Mine = { month: string; daysPresent: number; totalMinutes: number; records: AttendanceRecord[] };
export type TeamDay = { date: string; projects: { id: string; code: string; name: string }[]; records: AttendanceRecord[]; absent: { id: string; name: string; role: string }[] };
export type TeamMonth = { month: string; people: { user: { id: string; name: string; role: string }; daysPresent: number; totalMinutes: number; flagged: number; sessions: number }[] };
export type Office = { office: { name: string; lat: number; lng: number; radiusM: number } | null; shiftHours: number };

export const hm = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
export type RouteDay = { id: string; name: string; role: string | null; checkInAt: string; checkOutAt: string | null; status: 'pending' | 'ready' | 'failed'; pointCount: number | null };
export const clock = (mins: number) => `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
// 18:30 -> 6:30 PM
export const time12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
export const monthName = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long' });
// The server writes a site as "P-001 Worli"; pages show the name alone.
export const placeName = (name: string) => brandName(name.replace(/^[A-Z]+-\d+\s+/, ''));
export const FLAG_LABEL: Record<string, string> = {
  'checkout-outside': 'Checked out away from the site',
  'no-checkout': 'Forgot to check out',
  corrected: 'Times corrected',
  manual: 'Day added by hand',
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
  original: { checkIn: string; checkOut: string | null } | null; proposed: { checkIn: string; checkOut: string; place: string | null; projectId: string | null }; approvalRequestId?: string | null;
  decidedAt: string | null; createdAt: string;
};
// Corrections the person asked for themselves; one typed by the office is not a question.
export const askedByPerson = (c: Correction) => c.requestedBy.id === c.user.id;
export type LeaveType = 'casual' | 'sick' | 'earned' | 'unpaid';
export type Leave = { id: string; user: { id: string; name?: string }; from: string; to: string; type: LeaveType; reason: string; cancelled: boolean };
export type CalendarCell = { date: string; code: MusterCode; minutes: number; flags: string[]; holiday: string | null; leave: LeaveType | null; paid: boolean };
export type Calendar = { month: string; user: { id: string; name: string }; cells: CalendarCell[]; summary: { present: number; late: number; absent: number; leave: number; holidays: number; weeklyOffs: number; minutes: number } };
export const LEAVE_LABEL: Record<LeaveType, string> = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };
export const CODE_LABEL: Record<MusterCode, string> = { P: 'Present', L: 'Late', A: 'Absent', W: 'Weekly off', H: 'Holiday', LV: 'On leave', '': '' };
