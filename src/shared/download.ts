import { Platform } from 'react-native';

// Saves a Blob as a file. Web: browser download. Phones: handled in a later phase (share sheet).
export function saveBlob(blob: Blob, filename: string): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// Opens a PDF or photo in a new browser tab to look at it (bill preview). Phones: not yet (returns false).
export function openBlob(blob: Blob): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
