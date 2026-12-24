import { api } from '../../../shared/api/apiClient';

export type NotificationMeta = { project?: string; number?: string; approvalType?: string; submittedBy?: string; submittedAt?: string; status?: string;
  // A reminder that has come due.
  reminderId?: string; module?: string; recordLink?: string | null; recordLabel?: string; reminderTitle?: string; note?: string; dueAt?: string };
export type AppNotification = { id: string; type: string; title: string; body: string; link: string | null; read: boolean; needsAction?: boolean; meta?: NotificationMeta | null; createdAt: string };

export const notificationApi = {
  list: (projectId?: string) => api<{ items: AppNotification[]; unread: number }>(`/notifications${projectId ? `?projectId=${projectId}&limit=5` : ''}`),
  read: (id: string) => api<{ updated: number }>(`/notifications/${id}/read`, { method: 'POST' }),
  readAll: () => api<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
};
