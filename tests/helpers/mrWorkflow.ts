import { fireEvent, screen } from '@testing-library/react-native';

export async function selectMrItem(serial = '1') {
  await fireEvent(screen.getByTestId('mr-boq-1'), 'focus');
  await fireEvent.press(await screen.findByText('BOQ-001'));
  await fireEvent(screen.getByTestId('mr-material-1'), 'focus');
  await fireEvent.press(await screen.findByText(`${serial} · Item ${serial}`));
}

// Nobody is picked by name: the form only says that everyone above is told.
export async function selectMrApprover() {
  expect(await screen.findByTestId('req-asked-above')).toHaveTextContent('Everyone above you gets a message. One of them approves.');
  expect(screen.queryByTestId('req-approver-md')).toBeNull();
}
