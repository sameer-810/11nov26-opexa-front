import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { FollowUpForm } from '../src/modules/procurement/components/FollowUpForm';
import { procurementApi } from '../src/modules/procurement/api/procurementApi';

afterEach(() => jest.restoreAllMocks());

test('creates a five-minute repeating follow-up reminder', async () => {
  const add = jest.spyOn(procurementApi, 'addFollowUp').mockResolvedValue({} as never);
  const view = await render(<FollowUpForm purchaseOrderId="po-1" onSaved={jest.fn()} onCancel={jest.fn()} />);
  await fireEvent.changeText(view.getByTestId('fu-remarks'), 'Supplier confirmed dispatch tomorrow');
  await fireEvent.press(view.getByText('Repeat'));
  await fireEvent.press(view.getByText('5 min'));
  await fireEvent.press(view.getByTestId('fu-save'));
  await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ purchaseOrderId: 'po-1', reminderMode: 'repeating', repeatMinutes: 5 })));
});

test('requires a future scheduled reminder date and time', async () => {
  const add = jest.spyOn(procurementApi, 'addFollowUp').mockResolvedValue({} as never);
  const view = await render(<FollowUpForm purchaseOrderId="po-1" onSaved={jest.fn()} onCancel={jest.fn()} />);
  await fireEvent.changeText(view.getByTestId('fu-remarks'), 'Supplier confirmed dispatch tomorrow');
  await fireEvent.press(view.getByText('Specific time'));
  await fireEvent.changeText(view.getByTestId('fu-reminder-date'), '2000-01-01');
  await fireEvent.changeText(view.getByTestId('fu-reminder-time'), '10:00');
  await fireEvent.press(view.getByTestId('fu-save'));
  expect(view.getByText('Choose a future reminder date and time')).toBeTruthy();
  expect(add).not.toHaveBeenCalled();
});
