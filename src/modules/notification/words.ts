import { dayText } from '../reminder/when';
import type { AppNotification } from './api/notificationApi';

// "Ravi Kulkarni asked for approval, MR-0014" for a new request; other messages keep their own words.
export const messageTitle = (n: AppNotification) => (n.type === 'approval.assigned' && n.meta?.submittedBy && n.meta.number ? `${n.meta.submittedBy} asked for approval, ${n.meta.number}` : n.title);

// Approval messages carry their project ("P-001 Worli Tower HVAC"); the others name it in the link or in the text.
export function messageProject(n: AppNotification, names: Record<string, string>): string {
  if (n.meta?.project) return n.meta.project.replace(/^[A-Z]+-\d+\s+/, '');
  const byLink = names[/\/projects\/([0-9a-f]{24})/.exec(n.link ?? '')?.[1] ?? ''];
  return byLink ?? Object.values(names).filter((x) => x && `${n.title} ${n.body}`.includes(x)).sort((a, b) => b.length - a.length)[0] ?? '';
}

// "Just Now", "2 mins ago", "1 hr ago", then "Yesterday" or the date.
export function agoText(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (mins < 1) return 'Just Now';
  if (mins < 60) return `${mins} ${mins === 1 ? 'min' : 'mins'} ago`;
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `${hours} ${hours === 1 ? 'hr' : 'hrs'} ago` : dayText(iso);
}

// Cuts a sentence so the parts worth seeing first can be bold: record numbers (MR-0014), amounts, and who asked.
export function keyParts(text: string, name?: string): { text: string; key: boolean }[] {
  const who = name ? `${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|` : '';
  const re = new RegExp(`(${who}\\b[A-Z]{2,}(?:[-/][A-Z0-9]+)*[-/]\\d+(?:[-/][A-Z0-9]+)*|₹\\s?[\\d,]+(?:\\.\\d+)?)`);
  return text.split(re).map((part, i) => ({ text: part, key: i % 2 === 1 })).filter((x) => x.text);
}
