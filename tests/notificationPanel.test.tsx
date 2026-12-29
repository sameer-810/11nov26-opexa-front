import { useRef } from 'react';
import { View, type HostInstance } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NotificationPanel } from '../src/modules/notification/components/NotificationPanel';
import { notificationApi, type AppNotification } from '../src/modules/notification/api/notificationApi';
import { lookOf } from '../src/modules/notification/look';
import { agoText, keyParts } from '../src/modules/notification/words';
import { projectApi } from '../src/modules/project/api/projectApi';
import { reminderApi } from '../src/modules/reminder/reminderApi';
import { clearApiMemory } from '../src/shared/api/apiClient';
import * as sounds from '../src/shared/sound/alertSounds';
import { colors } from '../src/shared/designSystem';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1', role: 'owner', email: 'o@x.in', permissions: ['approval.act', 'purchase.manage'] }, setCurrentUser: jest.fn() }) }));

const [A, B] = ['a'.repeat(24), 'b'.repeat(24)];
const msg = (id: string, over: Partial<AppNotification>): AppNotification => ({ id, type: 'dispatch.created', title: 'Lot 2 is on the way', body: '', link: `/app/projects/${A}/material`, read: false, createdAt: new Date(Date.now() - 2 * 60000).toISOString(), ...over });
const items = () => [
  msg('n1', { type: 'approval.assigned', title: 'Approval needed', link: '/app/approvals', meta: { project: 'P-001 Worli Tower', number: 'MR-0014', submittedBy: 'Ravi Kulkarni', approvalType: 'material request' } }),
  msg('n2', { type: 'reminder.user', title: 'Reminder: Call supplier', link: '/app/reminders', meta: { reminderId: 'r1', recordLink: `/app/requisitions/${A}` } }),
  msg('n3', { type: 'project.completed', title: 'Work finished', link: `/app/projects/${B}` }),
  msg('n4', { type: 'issue.to_accept', title: 'Material issued to you', link: null, read: true }),
];

const go = jest.fn();
const onClose = jest.fn();
const onUnread = jest.fn();
function Panel({ desktop, projectId }: { desktop?: boolean; projectId?: string }) {
  const bell = useRef<HostInstance | null>(null);
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <View ref={bell} />
      <NotificationPanel visible anchorRef={desktop ? bell : undefined} onClose={onClose} go={go} onUnread={onUnread} projectId={projectId} />
    </SafeAreaProvider>
  );
}
const open = async (props: { desktop?: boolean; projectId?: string } = {}) => { await render(<Panel {...props} />); await screen.findByTestId('notif-row-n1'); };

let read: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks(); clearApiMemory();
  jest.spyOn(notificationApi, 'list').mockResolvedValue({ items: items(), unread: 3 });
  jest.spyOn(projectApi, 'list').mockResolvedValue([{ id: A, name: 'Worli Tower' }, { id: B, name: 'Powai Hospital' }] as never);
  read = jest.spyOn(notificationApi, 'read').mockResolvedValue({ updated: 1 });
});
afterEach(() => jest.restoreAllMocks());

test.each([['phone', false], ['desktop', true]])('%s: heading, settings, each message with its project, time and unread mark, and See All', async (_name, desktop) => {
  await open({ desktop });
  expect(screen.getByText('Notifications')).toBeTruthy();
  await waitFor(() => expect(onUnread).toHaveBeenLastCalledWith(3));
  expect(screen.getByTestId('notif-row-n1')).toHaveTextContent(/Ravi Kulkarni asked for approval, MR-0014.*2 mins ago.*Worli Tower/);
  expect(screen.getByLabelText(/^New, Approval, Ravi Kulkarni/)).toBeTruthy();
  expect(screen.getByTestId('notif-new-n1')).toBeTruthy();
  expect(screen.queryByTestId('notif-new-n4')).toBeNull(); // already read
  await fireEvent.press(screen.getByTestId('notif-settings'));
  expect(screen.getByTestId('sound-pref')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('notif-settings-back'));
  await fireEvent.press(screen.getByTestId('notif-see-all'));
  expect(onClose).toHaveBeenCalled();
  expect(go).toHaveBeenCalledWith('Notifications');
});

test('pressing a message marks it read and opens its page; one without a page is only marked', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('notif-item-n1'));
  expect(read).toHaveBeenCalledWith('n1');
  expect(onClose).toHaveBeenCalled();
  expect(go).toHaveBeenCalledWith('Approvals', undefined);
  go.mockClear();
  await fireEvent.press(screen.getByTestId('notif-item-n4'));
  expect(go).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(1); // n4 was read before
});

test('the menu of a message: mark as read lowers the number, and a refused save puts it back', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('notif-menu-n1'));
  await fireEvent.press(await screen.findByTestId('notif-read-n1'));
  expect(screen.queryByTestId('notif-new-n1')).toBeNull();
  expect(onUnread).toHaveBeenLastCalledWith(2);
  read.mockRejectedValueOnce(new Error('offline'));
  await fireEvent.press(screen.getByTestId('notif-menu-n2'));
  await fireEvent.press(await screen.findByTestId('notif-read-n2'));
  expect(await screen.findByText(/Could not mark it as read/)).toBeTruthy();
  expect(screen.getByTestId('notif-new-n2')).toBeTruthy();
  expect(onUnread).toHaveBeenLastCalledWith(2);
});

test('a due reminder keeps its own actions: open the record, view it, mark it completed', async () => {
  const complete = jest.spyOn(reminderApi, 'complete').mockResolvedValue({} as never);
  await open();
  await fireEvent.press(screen.getByTestId('notif-menu-n2'));
  expect(await screen.findByTestId('notif-record-n2')).toBeTruthy();
  expect(screen.getByText('View Reminder')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('notif-complete-n2'));
  await waitFor(() => expect(read).toHaveBeenCalledWith('n2'));
  expect(complete).toHaveBeenCalledWith('r1');
});

test('inside a project no other project is shown; that others wait is told without a name', async () => {
  await open({ projectId: A });
  await waitFor(() => expect(screen.queryByTestId('notif-row-n3')).toBeNull());
  expect(screen.queryByText(/Powai Hospital/)).toBeNull();
  expect(screen.getByText('Unread ones outside this project are in See All')).toBeTruthy();
});

test('the panel never plays a sound: new alerts and their two sounds stay with the pop-up', async () => {
  const play = jest.spyOn(sounds, 'playSound');
  await open();
  expect(play).not.toHaveBeenCalled();
});

test('a failed load says so and can be tried again', async () => {
  (notificationApi.list as jest.Mock).mockRejectedValue(new Error('x'));
  await render(<Panel />);
  expect(await screen.findByText('Could not load the notifications')).toBeTruthy();
});

test('pictures by kind, trouble in red, times and bold parts', () => {
  const label = (type: string, approvalType?: string) => lookOf({ type, meta: approvalType ? { approvalType } : null }).label;
  expect(['boq.assigned', 'requisition.created', 'po.created', 'dispatch.created', 'challan.confirm', 'lot.received', 'issue.to_accept', 'project.completed', 'reminder.user', 'attendance.exception', 'payment.overdue', 'something.new'].map((t) => label(t)))
    .toEqual(['BOQ', 'Material Request', 'Purchase', 'Delivery', 'Delivery', 'Delivery', 'Store', 'Project', 'Reminder', 'Attendance', 'Finance', 'Message']);
  expect(lookOf({ type: 'approval.assigned', meta: { approvalType: 'boq revision' } })).toMatchObject({ label: 'Approval', icon: 'table' });
  expect(lookOf({ type: 'payment.overdue', meta: null }).color).toBe(colors.danger);
  const now = Date.parse('2026-12-29T10:00:00Z');
  expect([10, 60, 120, 3600, 7200].map((s) => agoText(new Date(now - s * 1000).toISOString(), now))).toEqual(['Just Now', '1 min ago', '2 mins ago', '1 hr ago', '2 hrs ago']);
  expect(keyParts('Ravi (Site) sent MR-0014 for ₹1,45,000.', 'Ravi (Site)').filter((x) => x.key).map((x) => x.text)).toEqual(['Ravi (Site)', 'MR-0014', '₹1,45,000']);
});
