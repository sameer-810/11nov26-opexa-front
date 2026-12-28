import type { AppNotification } from './api/notificationApi';

// "Ravi Kulkarni asked for approval, MR-0014" for a new request; other messages keep their own words.
export const messageTitle = (n: AppNotification) => (n.type === 'approval.assigned' && n.meta?.submittedBy && n.meta.number ? `${n.meta.submittedBy} asked for approval, ${n.meta.number}` : n.title);

// Approval messages carry their project ("P-001 Worli Tower HVAC"); the others name it in the link or in the text.
export function messageProject(n: AppNotification, names: Record<string, string>): string {
  if (n.meta?.project) return n.meta.project.replace(/^[A-Z]+-\d+\s+/, '');
  const byLink = names[/\/projects\/([0-9a-f]{24})/.exec(n.link ?? '')?.[1] ?? ''];
  return byLink ?? Object.values(names).filter((x) => x && `${n.title} ${n.body}`.includes(x)).sort((a, b) => b.length - a.length)[0] ?? '';
}
