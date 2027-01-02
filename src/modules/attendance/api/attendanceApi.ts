import { api, apiBlob } from '../../../shared/api/apiClient';
import type { AttendanceRecord, AttendanceReport, Calendar, Correction, CorrectionInput, Leave, LeaveType, Mine, Office, ReportFilters, RouteDay, TeamDay, TeamMonth, Today } from '../types';

export type PunchInput = { place: 'project' | 'office'; projectId?: string | null; lat: number; lng: number; accuracy: number; mocked: boolean };

function form(p: PunchInput, selfie: Blob | { uri: string; name: string; type: string } | null) {
  const f = new FormData();
  f.append('place', p.place);
  if (p.projectId) f.append('projectId', p.projectId);
  f.append('lat', String(p.lat));
  f.append('lng', String(p.lng));
  f.append('accuracy', String(p.accuracy));
  f.append('mocked', String(p.mocked));
  // Web sends a Blob with a file name; phones send React Native's { uri, name, type } file object.
  if (selfie && typeof Blob !== 'undefined' && selfie instanceof Blob) f.append('selfie', selfie, 'selfie.jpg');
  else if (selfie) f.append('selfie', selfie as unknown as Blob);
  return f;
}

const reportQs = (f: ReportFilters) => `?${Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}`;

export const attendanceApi = {
  report: (f: ReportFilters) => api<AttendanceReport>(`/attendance/report${reportQs(f)}`),
  reportExcel: (f: ReportFilters) => apiBlob(`/attendance/report.xlsx${reportQs(f)}`),
  today: () => api<Today>('/attendance/today'),
  gpsRoutes: (date: string) => api<RouteDay[]>(`/attendance/gps/routes?date=${date}`),
  gpsRouteImage: (id: string) => apiBlob(`/attendance/gps/routes/${id}/image`),
  gpsStart: (attendanceId: string) => api<{ id: string; open?: boolean; serverTime?: number; config?: { samplingIntervalSeconds: number } }>('/attendance/gps/sessions', { method: 'POST', body: { attendanceId } }),
  gpsPoints: (sessionId: string, points: object[]) => api<{ accepted: number; duplicates: number; rejected: number; open: boolean }>(`/attendance/gps/sessions/${sessionId}/points`, { method: 'POST', body: { points } }),
  gpsComplete: (sessionId: string) => api<{ id: string }>(`/attendance/gps/sessions/${sessionId}/complete`, { method: 'POST' }),
  checkIn: (p: PunchInput, selfie: Parameters<typeof form>[1]) => api<AttendanceRecord>('/attendance/check-in', { method: 'POST', body: form(p, selfie) }),
  checkOut: (p: PunchInput, selfie: Parameters<typeof form>[1]) => api<AttendanceRecord>('/attendance/check-out', { method: 'POST', body: form(p, selfie) }),
  mine: (month?: string) => api<Mine>(`/attendance/mine${month ? `?month=${month}` : ''}`),
  teamDay: (date: string, projectId?: string) => api<TeamDay>(`/attendance/team?date=${date}${projectId ? `&projectId=${projectId}` : ''}`),
  teamMonth: (month: string) => api<TeamMonth>(`/attendance/team?month=${month}`),
  correct: (id: string, body: { checkIn: string; checkOut: string; reason: string }) => api<AttendanceRecord>(`/attendance/${id}/correct`, { method: 'POST', body }),
  manual: (body: { userId: string; place: 'project' | 'office'; projectId?: string; date: string; checkIn: string; checkOut: string; reason: string }) => api<AttendanceRecord>('/attendance/manual', { method: 'POST', body }),
  reportPrintLink: (f: ReportFilters) => api<{ url: string }>(`/attendance/report/print-link${reportQs(f)}`),
  corrections: (q: { status?: string; userId?: string; month?: string } = {}) => api<Correction[]>(`/attendance/corrections${reportQs(q as ReportFilters)}`),
  requestCorrection: (body: CorrectionInput) => api<Correction>('/attendance/corrections', { method: 'POST', body }),
  leave: (q: { userId?: string; month?: string } = {}) => api<Leave[]>(`/attendance/leave${reportQs(q as ReportFilters)}`),
  addLeave: (body: { userId: string; from: string; to: string; type: LeaveType; reason?: string }) => api<Leave>('/attendance/leave', { method: 'POST', body }),
  cancelLeave: (id: string) => api<Leave>(`/attendance/leave/${id}/cancel`, { method: 'POST' }),
  calendar: (month: string, userId?: string) => api<Calendar>(`/attendance/calendar?month=${month}${userId ? `&userId=${userId}` : ''}`),
  office: () => api<Office>('/attendance/office'),
  setOffice: (body: { name: string; lat: number; lng: number; radiusM: number }) => api<Office>('/attendance/office', { method: 'PUT', body }),
};
