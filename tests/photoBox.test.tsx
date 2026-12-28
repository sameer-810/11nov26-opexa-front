import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as client from '../src/shared/api/apiClient';
import * as attach from '../src/modules/requisition/components/Attachments';
import { PhotoBox, sendPhotos } from '../src/modules/documents/PhotoBox';

const of = { projectId: 'p1', type: 'lot' as const, id: 'l1', label: 'Challan 22' };
const doc = { id: 'd1', versions: [{ version: 1, name: 'a.jpg', note: '', at: '2026-12-28T10:00:00Z' }] };
afterEach(() => jest.restoreAllMocks());

test('shows the photos of the record and adds one to Site Photos, linked to it', async () => {
  const api = jest.spyOn(client, 'api').mockResolvedValueOnce({ documents: [] }).mockResolvedValueOnce(doc).mockResolvedValueOnce({ documents: [doc] });
  jest.spyOn(attach, 'pickImage').mockResolvedValue({ name: 'a.jpg', file: { uri: 'x', name: 'a.jpg', type: 'image/jpeg' } });
  await render(<PhotoBox of={of} testID="ph" />);
  await fireEvent.press(await screen.findByTestId('ph-add'));
  await waitFor(() => expect(screen.getByTestId('ph')).toHaveTextContent(/Photos, 1/));
  expect(api.mock.calls[0][0]).toBe('/projects/p1/documents?linkedType=lot&linkedId=l1');
  expect(api.mock.calls[1][0]).toBe('/projects/p1/documents');
});

test('hidden for a person who cannot open the documents; a photo that fails is counted', async () => {
  jest.spyOn(client, 'api').mockRejectedValue(new Error('no'));
  await render(<PhotoBox of={of} testID="ph" />);
  expect(screen.queryByTestId('ph')).toBeNull();
  expect(await sendPhotos(of, [{ name: 'a.jpg', file: new Blob([]) as never }])).toBe(1);
});
