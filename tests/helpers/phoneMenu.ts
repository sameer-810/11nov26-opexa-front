import { fireEvent, screen } from '@testing-library/react-native';

// Where each module opens from on a phone: a bottom tab, a quick action, or the module list in the More menu
// (material requests moved there when the bar became Home, My Work, Projects, Alerts, More).
const DIRECT: Record<string, string> = { projects: 'tab-Projects', notifications: 'tab-Notifications' };
const QUICK: Record<string, string> = { approvals: 'quick-Approvals', attendance: 'quick-Attendance', receive: 'quick-receive' };

// Opens the More menu (quick actions and all modules), as a phone user does.
export async function openMenu() {
  const fab = await screen.findByTestId('tab-fab');
  if (!screen.queryByTestId('phone-menu')) await fireEvent.press(fab);
  await screen.findByTestId('phone-menu');
}

export async function openModule(id: string) {
  if (DIRECT[id]) return void (await fireEvent.press(await screen.findByTestId(DIRECT[id])));
  await openMenu();
  await fireEvent.press(await screen.findByTestId(QUICK[id] ?? `menu-${id}`));
}
