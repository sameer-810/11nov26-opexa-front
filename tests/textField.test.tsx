import { render, screen, fireEvent } from '@testing-library/react-native';
import { TextField } from '../src/shared/ui/TextField';

test('password field toggles visibility', async () => {
  await render(<TextField label="Password" testID="pw" value="x" secureTextEntry />);
  expect(screen.getByTestId('pw').props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByTestId('pw-eye'));
  expect(screen.getByTestId('pw').props.secureTextEntry).toBe(false);
});

test('plain field has no toggle', async () => {
  await render(<TextField label="Email" testID="em" value="" />);
  expect(screen.queryByTestId('em-eye')).toBeNull();
});
