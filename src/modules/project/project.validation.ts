import { parseNumber } from '../../shared/format';

export type ProjectForm = { name: string; clientName: string; siteAddress: string; clientPoNumber: string; lat: string; lng: string; geofenceRadiusM: string; architect: string; mepConsultancy: string; shippingAddress: string; shipLat: string; shipLng: string; startDate: string; completionDate: string };
export type ProjectFormErrors = Partial<Record<keyof ProjectForm | 'projectManagerId' | 'workAreas', string>>;

export function validateProjectForm(f: ProjectForm): ProjectFormErrors {
  const e: ProjectFormErrors = {};
  if (f.name.trim().length < 2) e.name = 'Enter the project name';
  if (f.clientName.trim().length < 2) e.clientName = 'Enter the client name';
  const lat = parseNumber(f.lat);
  const lng = parseNumber(f.lng);
  if ((f.lat.trim() || f.lng.trim()) && (lat === null || lng === null)) e.lat = 'Enter both latitude and longitude, or leave both empty';
  if (lat !== null && (lat < -90 || lat > 90)) e.lat = 'Latitude must be between -90 and 90';
  if (lng !== null && (lng < -180 || lng > 180)) e.lng = 'Longitude must be between -180 and 180';
  const sLat = parseNumber(f.shipLat);
  const sLng = parseNumber(f.shipLng);
  if ((f.shipLat.trim() || f.shipLng.trim()) && (sLat === null || sLng === null || sLat < -90 || sLat > 90 || sLng < -180 || sLng > 180)) e.shipLat = 'Enter a valid latitude and longitude, or leave both empty';
  for (const k of ['startDate', 'completionDate'] as const) if (f[k].trim() && !/^\d{4}-\d{2}-\d{2}$/.test(f[k].trim())) e[k] = 'Choose the date from the calendar';
  if (f.startDate.trim() && f.completionDate.trim() && f.completionDate.trim() < f.startDate.trim()) e.completionDate = 'The finish date cannot be before the start date';
  const r = parseNumber(f.geofenceRadiusM);
  if (r === null || r < 50 || r > 2000 || !Number.isInteger(r)) e.geofenceRadiusM = 'Enter a whole number from 50 to 2000';
  return e;
}

export type ItemForm = { serialNo: string; itemCode: string; description: string; unit: string; quantity: string; rate: string; supplyRate: string; installationRate: string; remarks: string; specification: string };
export type ItemErrors = Partial<Record<keyof ItemForm, string>>;

export function validateItemForm(f: ItemForm): ItemErrors {
  const e: ItemErrors = {};
  if (!f.serialNo.trim()) e.serialNo = 'Required';
  if (f.description.trim().length < 2) e.description = 'Enter a description';
  if (!f.unit.trim()) e.unit = 'Required';
  const q = parseNumber(f.quantity);
  if (q === null || q <= 0) e.quantity = 'More than 0';
  for (const k of ['rate', 'supplyRate', 'installationRate'] as const) {
    const r = parseNumber(f[k]);
    if (f[k].trim() && (r === null || r < 0)) e[k] = 'Not negative';
  }
  return e;
}
