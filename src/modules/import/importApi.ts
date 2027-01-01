import { Platform } from 'react-native';
import type * as DocumentPicker from 'expo-document-picker';
import { api, apiBlob } from '../../shared/api/apiClient';

export type ImportDocType = 'boq' | 'mr' | 'delivery_challan' | 'supplier_price';
// covers: choosing this field makes those required ones unnecessary.
export type ImportField = { key: string; label: string; required: boolean; covers?: string[] };
export type ImportColumn = { col: number; header: string; field: string | null; samples?: string[] };
export type ImportRowBase = { row: number; errors: string[] };
export type ImportHistory = {
  id: string; number: string; docType: ImportDocType; docLabel: string; filename: string; sheet: string | null; projectName: string | null; targetNumber: string | null;
  uploadedBy: string | null; uploadedAt: string; importedCount: number; skippedCount: number; failedCount: number; status: 'completed' | 'failed'; errors: string[]; hasFile: boolean;
};
// What every document type returns for a checked file; R is the type's own row, X its own extras.
export type ImportPreview<R extends ImportRowBase = ImportRowBase, X = unknown> = {
  docType: ImportDocType; filename: string; sheets: string[]; sheet: string; headerRow: number; fields: ImportField[]; columns: ImportColumn[]; unknownColumns: string[]; missingFields: string[];
  firstRows?: { row: number; cells: string[] }[]; // the sheet as it stands, a value per column
  needsMapping: boolean; message?: string; rows: R[]; validCount: number; errorCount: number; duplicateOf: { number: string; uploadedAt: string; uploadedBy: string | null } | null;
  imported: number; skipped?: number; import?: ImportHistory;
} & X;
export type ImportMapping = { headerRow: number; columns: Record<string, string> };
export type Picked = DocumentPicker.DocumentPickerAsset;

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// The picked file as a multipart form; extra values are sent as text (objects as JSON).
export function toForm(file: Picked, extra: Record<string, unknown> = {}): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') form.append(k, typeof v === 'string' ? v : JSON.stringify(v));
  if (Platform.OS === 'web' && file.file) form.append('file', file.file, file.name);
  else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? XLSX_TYPE } as unknown as Blob);
  return form;
}

export const importApi = {
  run: <R extends ImportRowBase, X>(docType: ImportDocType, form: FormData, dryRun: boolean) => api<ImportPreview<R, X>>(`/imports/${docType}${dryRun ? '?dryRun=true' : ''}`, { method: 'POST', body: form }),
  history: (docType?: ImportDocType) => api<ImportHistory[]>(`/imports${docType ? `?docType=${docType}` : ''}`),
  file: (id: string) => apiBlob(`/imports/${id}/file`),
};
