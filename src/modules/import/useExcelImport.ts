import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { ApiError } from '../../shared/api/apiClient';
import { importApi, toForm, XLSX_TYPE, type ImportDocType, type ImportMapping, type ImportPreview, type ImportRowBase, type Picked } from './importApi';

const TYPES = [XLSX_TYPE, 'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', '.csv'];
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? (e.details.length ? `${e.message}: ${e.details.map((d) => `${d.field} ${d.message}`).join('; ')}` : e.message) : fallback);

// The steps of every Excel upload: choose a file, check it (nothing is saved), check again with another mapping or sheet, confirm.
export function useExcelImport<R extends ImportRowBase, X>({ docType, fields, onDone }: { docType: ImportDocType; fields: Record<string, unknown>; onDone: (result: ImportPreview<R, X>) => void }) {
  const [file, setFile] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportPreview<R, X> | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [sheet, setSheet] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'import'>('');
  // The mapping was changed after the last check: the rows shown are no longer what would be imported.
  const [dirty, setDirty] = useState(false);

  const check = async (f: Picked, map: ImportMapping | null, sheetName = sheet) => {
    setError('');
    setBusy('check');
    try {
      setPreview(await importApi.run<R, X>(docType, toForm(f, { ...fields, mapping: map, sheet: sheetName }), true));
      setDirty(false);
      return true;
    } catch (e) {
      setPreview(null);
      setError(message(e, 'Could not read the file'));
      return false;
    } finally {
      setBusy('');
    }
  };
  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    setFile(res.assets[0]);
    setMapping(null);
    setSheet('');
    await check(res.assets[0], null, '');
  };
  const confirm = async () => {
    if (!file || !preview) return;
    setError('');
    setBusy('import');
    try {
      const done = await importApi.run<R, X>(docType, toForm(file, { ...fields, mapping, sheet, allowDuplicate: preview.duplicateOf ? 'true' : undefined }), false);
      setFile(null);
      setPreview(null);
      onDone(done);
    } catch (e) {
      setError(message(e, 'Import failed'));
    } finally {
      setBusy('');
    }
  };
  const chooseSheet = (name: string) => { setSheet(name); setMapping(null); if (file) void check(file, null, name); };
  return { file, preview, mapping, setMapping, error, busy, dirty, setDirty, check, pick, chooseSheet, confirm };
}
