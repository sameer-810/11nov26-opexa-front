import { Platform } from 'react-native';
import { saveBlob } from './download';

export type Grid = { title: string; head: string[]; rows: (string | number)[][] };

const csvCell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const html = (v: string | number) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

// Excel download of the rows on screen. ponytail: CSV with a BOM opens in Excel; a real .xlsx when a list needs styling.
export function downloadCsv(filename: string, g: Grid): boolean {
  const body = [g.head, ...g.rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  return saveBlob(new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' }), filename);
}

// Print / save as PDF from the browser's print dialog: the rows on screen as a plain table.
export function printGrid(g: Grid): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>${html(g.title)}</title><style>body{font:12px system-ui,sans-serif;margin:16px}h1{font-size:16px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #CBD5E1;padding:4px 6px;text-align:left}th{background:#EEF2FF}</style></head><body><h1>${html(g.title)}</h1><p>Printed ${html(new Date().toLocaleString())}</p><table><thead><tr>${g.head.map((h) => `<th>${html(h)}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r) => `<tr>${r.map((c) => `<td>${html(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);
  w.document.close();
  w.focus();
  w.print();
  return true;
}
