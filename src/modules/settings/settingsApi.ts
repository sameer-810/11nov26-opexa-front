import { api } from '../../shared/api/apiClient';

export type PayHead = { code: string; name: string; kind: 'earning' | 'deduction'; calc: 'fixed' | 'percentOfBasic'; value: number };
export type Holiday = { date: string; name: string };
export type AllocationMethod = 'attendance_hours' | 'attendance_days' | 'percentage' | 'manual';
export type CompanySettings = {
  features: { payroll: boolean };
  shiftHours: number;
  attendance: { defaultRadiusM: number; breakMinutes: number; weeklyOffs: number[]; holidays: Holiday[] };
  payroll: { heads: PayHead[]; allocationMethod: AllocationMethod };
};
// Each section may be sent alone; the server merges it into the company record.
export type SettingsPatch = Partial<{ features: Partial<CompanySettings['features']>; shiftHours: number; attendance: Partial<CompanySettings['attendance']>; payroll: Partial<CompanySettings['payroll']> }>;

import type { Unit } from '../../shared/units';
export type { Unit };
export type UnitInput = { code: string; name: string; dimension: string; description?: string; baseUnit?: string; conversionFactor?: number; isActive?: boolean };
export type Conversion = { from: { qty: number; unit: string }; to: { qty: number; unit: string }; factor: number; dimension: Unit['dimension'] };

export type Responsible = { canEdit: boolean; parts: { part: string; people: { id: string; name: string; role: string }[] }[]; people: { id: string; name: string; role: string }[] };

export const settingsApi = {
  responsible: () => api<Responsible>('/settings/responsible'),
  setResponsible: (part: string, userIds: string[]) => api<Responsible>('/settings/responsible', { method: 'PUT', body: { part, userIds } }),
  get: () => api<CompanySettings>('/settings'),
  update: (body: SettingsPatch) => api<CompanySettings>('/settings', { method: 'PATCH', body }),
  units: (all = false) => api<Unit[]>(`/units${all ? '?all=true' : ''}`),
  convert: (from: string, to: string, qty: number) => api<Conversion>(`/units/convert?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&qty=${qty}`),
  addUnit: (body: UnitInput) => api<Unit>('/units', { method: 'POST', body }),
  updateUnit: (id: string, body: Partial<UnitInput>) => api<Unit>(`/units/${id}`, { method: 'PATCH', body }),
  removeUnit: (id: string) => api<{ id: string; deleted: boolean }>(`/units/${id}`, { method: 'DELETE' }),
};

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const ALLOCATION_LABELS: Record<AllocationMethod, string> = {
  attendance_hours: 'By hours worked at each project',
  attendance_days: 'By days present at each project',
  percentage: 'Fixed percentage per project',
  manual: 'Manual, approved per month',
};
