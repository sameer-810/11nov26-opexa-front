import { api } from '../../shared/api/apiClient';

export type ReminderModule = 'boq' | 'requisition' | 'purchase_order' | 'delivery_challan' | 'invoice' | 'approval' | 'project' | 'general';
export type Repeat = 'once' | 'daily' | 'till_done';
export const REPEATS: { value: Repeat; label: string }[] = [{ value: 'once', label: 'Once' }, { value: 'daily', label: 'Every Day' }, { value: 'till_done', label: 'Till It Is Done' }];
export type ReminderState = 'upcoming' | 'due' | 'completed';
export type ReminderEvent = { at: string; byName: string; action: string; detail: string };
export type Reminder = {
  id: string; title: string; note: string; module: ReminderModule; recordId: string | null; recordLabel: string; projectId: string | null; link: string | null;
  dueAt: string; repeat?: Repeat; days?: number[]; status: 'pending' | 'completed'; state: ReminderState; overdue: boolean; completedAt: string | null; notifiedAt: string | null;
  createdBy: string; createdByName: string; createdAt: string; updatedAt: string; canManage: boolean; history: ReminderEvent[];
};
export type ReminderInput = { title: string; note?: string; module: ReminderModule; recordId?: string; dueAt: string; repeat?: Repeat; days?: number[]; };
// Weekdays of a daily reminder: 0 is Sunday. None chosen means every day.
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const repeatText = (r: Pick<Reminder, 'repeat' | 'days'>) => (!r.repeat || r.repeat === 'once' ? '' : r.repeat === 'daily' && r.days?.length && r.days.length < 7 ? `every ${r.days.map((d) => DAYS[d]).join(', ')}` : r.repeat === 'daily' ? 'every day' : 'till it is done');

export const MODULE_LABEL: Record<ReminderModule, string> = { boq: 'BOQ', requisition: 'Material Request', purchase_order: 'Order', delivery_challan: 'Challan', invoice: 'Bill', approval: 'Approval', project: 'Other', general: 'Other' };
export const STATE_LABEL: Record<ReminderState, string> = { upcoming: 'Coming Up', due: 'Due Now', completed: 'Done' };

const query = (q: Record<string, string | undefined>) => {
  const parts = Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`);
  return parts.length ? `?${parts.join('&')}` : '';
};

export const reminderApi = {
  list: (q: { state?: string; module?: string; recordId?: string; projectId?: string; q?: string } = {}) => api<{ items: Reminder[]; due: number }>(`/reminders${query(q)}`),
  get: (id: string) => api<Reminder>(`/reminders/${id}`),
  create: (body: ReminderInput) => api<Reminder>('/reminders', { method: 'POST', body }),
  update: (id: string, body: Partial<Pick<ReminderInput, 'title' | 'note' | 'dueAt' | 'repeat' | 'days'>>) => api<Reminder>(`/reminders/${id}`, { method: 'PATCH', body }),
  complete: (id: string) => api<Reminder>(`/reminders/${id}/complete`, { method: 'POST' }),
  reopen: (id: string) => api<Reminder>(`/reminders/${id}/reopen`, { method: 'POST' }),
  remove: (id: string) => api<{ deleted: boolean }>(`/reminders/${id}`, { method: 'DELETE' }),
};

const two = (n: number) => String(n).padStart(2, '0');
// The date and time a person types are in their own time zone; the server keeps the instant.
export const localParts = (iso: string) => { const d = new Date(iso); return { date: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, time: `${two(d.getHours())}:${two(d.getMinutes())}` }; };
export function toInstant(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t || Number(t[1]) > 23 || Number(t[2]) > 59) return null;
  const at = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  return at.getMonth() === Number(d[2]) - 1 && at.getDate() === Number(d[3]) ? at.toISOString() : null;
}
