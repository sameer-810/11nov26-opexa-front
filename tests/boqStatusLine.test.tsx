import { fireEvent, render } from '@testing-library/react-native';
import { BoqStatusLine } from '../src/modules/project/components/BoqStatusLine';
import type { Variation } from '../src/modules/variation/types';

const base = { lineCount: 2, waitingFor: '', variations: [] as Variation[], unsent: false, changeWaits: false };
const variation = { id: 'v1', number: 'VAR-0001', serialNo: '1', description: 'Copper pipe', unit: 'm', extraQty: 13, status: 'pending_approval' } as Variation;

test('a draft BOQ is in tendering, not sent', async () => {
  const s = await render(<BoqStatusLine {...base} boqStatus="draft" />);
  expect(s.getByText('Draft')).toBeTruthy();
  expect(s.getByText('Not sent')).toBeTruthy();
  expect(s.getByText('After approval')).toBeTruthy();
});

test('an approved BOQ with a sent variation waits, and step 3 lists it', async () => {
  const s = await render(<BoqStatusLine {...base} boqStatus="approved" variations={[variation]} />);
  expect(s.getByText('Waiting for approval')).toBeTruthy();
  await fireEvent.press(s.getByTestId('boq-step-3'));
  expect(s.getByText('VAR-0001 · Sr. 1 · Copper pipe · +13 m')).toBeTruthy();
});
