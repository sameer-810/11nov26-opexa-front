import { fireEvent, screen } from '@testing-library/react-native';

export async function selectMrItem(serial = '1') {
  await fireEvent(screen.getByTestId('mr-boq-1'), 'focus');
  await fireEvent.press(await screen.findByText('BOQ-001'));
  await fireEvent(screen.getByTestId('mr-material-1'), 'focus');
  await fireEvent.press(await screen.findByText(`${serial} · Item ${serial}`));
}

export async function selectMrApprover() {
  await fireEvent.press(await screen.findByTestId('req-approver-md'));
}
