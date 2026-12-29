import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { RingTime } from '../src/modules/reminder/RingTime';
import * as client from '../src/shared/api/apiClient';

const mockSet = jest.fn();
jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'u1' }, setCurrentUser: mockSet }) }));

test('30 seconds to start with; 1 minute is saved for the person, and a failure is shown', async () => {
  const saved = { id: 'u1', reminderRingSeconds: 60 };
  const api = jest.spyOn(client, 'api').mockResolvedValueOnce(saved).mockRejectedValueOnce(new Error('offline'));
  await render(<RingTime />);
  expect(screen.getByTestId('ring-time-30').props['aria-checked'] ?? screen.getByTestId('ring-time-30').props.accessibilityState.checked).toBe(true);
  await fireEvent.press(screen.getByTestId('ring-time-60'));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/auth/me/preferences', { method: 'PATCH', body: { reminderRingSeconds: 60 } }));
  await waitFor(() => expect(mockSet).toHaveBeenCalledWith(saved));
  await fireEvent.press(screen.getByTestId('ring-time-60'));
  expect(await screen.findByTestId('ring-time-problem')).toBeTruthy();
});
