import { useState, type ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { CommissioningScreen } from '../src/modules/commissioning/CommissioningScreen';
import { commissioningApi, type CommissioningTest } from '../src/modules/commissioning/commissioningApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import { SiteVerificationScreen } from '../src/modules/siteVerification/SiteVerificationScreen';
import { siteVerificationApi, type SiteVerification } from '../src/modules/siteVerification/siteVerificationApi';

jest.mock('@react-navigation/native', () => ({ ...jest.requireActual('@react-navigation/native'), useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false }), useFocusEffect: () => undefined }));
afterEach(() => jest.restoreAllMocks());
const navigate = jest.fn();
const show = (Screen: unknown) => {
  const S = Screen as (p: { navigation: object; route: object }) => ReactElement;
  // push / goBack stand in for the stack: a row opens the same screen with `open`.
  function Stack() {
    const [params, setParams] = useState<{ id: string; open?: string }>({ id: 'p1' });
    return <S navigation={{ navigate, push: (_: string, p: typeof params) => setParams(p), canGoBack: () => true, goBack: () => setParams({ id: 'p1' }) }} route={{ name: 'SiteVerification', params }} />;
  }
  return render(<Stack />);
};

const check = (over: Partial<SiteVerification> = {}): SiteVerification => ({
  id: 'v1', number: 'SV-0001', boqNumber: 'BOQ-1', workOrderItemId: 'i1', serialNo: '16.1', description: 'Drain Piping', unit: 'Rmt', outcome: 'additional', originalQty: 15, approvedQty: 15, actualQty: 18, additionalQty: 3, reducedQty: 0,
  specDifference: '', reason: 'Drain point moved', siteRemarks: '', extraMaterial: null, variation: { id: 'x', number: 'VAR-0004', status: 'pending_approval' }, requisitionId: null, inspectedBy: { id: 'u', name: 'Sunil' }, inspectedAt: '2026-12-24', attachments: [], ...over,
});

test('site check: the quantity the site needs decides if it is a BOQ change', async () => {
  jest.spyOn(projectApi, 'boq').mockResolvedValue([{ id: 'i1', projectId: 'p1', serialNo: '16.1', description: 'Drain Piping', unit: 'Rmt', quantity: 15, rate: 0, amount: 0 }]);
  jest.spyOn(siteVerificationApi, 'list').mockResolvedValue([]);
  const create = jest.spyOn(siteVerificationApi, 'create').mockResolvedValue(check());
  await show(SiteVerificationScreen);
  await fireEvent.press(await screen.findByTestId('sv-add'));
  await fireEvent.press(screen.getByTestId('sv-save'));
  expect(screen.getByTestId('sv-error')).toHaveTextContent('Choose the BOQ item');
  await fireEvent.press(screen.getByTestId('sv-item'));
  await fireEvent.press(screen.getByTestId('sv-item-i1'));
  expect(screen.getByTestId('sv-in-boq')).toHaveTextContent(/15 Rmt/);
  await fireEvent.changeText(screen.getByTestId('sv-reason'), 'Drain point moved');
  await fireEvent.changeText(screen.getByTestId('sv-needs'), '18');
  expect(screen.getByTestId('sv-result')).toHaveTextContent('This is 3 Rmt over the BOQ, so it needs a BOQ change.');
  await fireEvent.press(screen.getByTestId('sv-save'));
  await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ outcome: 'additional', workOrderItemId: 'i1', actualQty: 18, reason: 'Drain point moved' })));
  expect(await screen.findByTestId('sv-message')).toHaveTextContent(/BOQ change VAR-0004 is sent/);
});

test('site check: an open check shows both quantities and can ask for the material', async () => {
  jest.spyOn(projectApi, 'boq').mockResolvedValue([]);
  jest.spyOn(siteVerificationApi, 'list').mockResolvedValue([check()]);
  const ask = jest.spyOn(siteVerificationApi, 'raiseRequisition').mockResolvedValue({ id: 'r', number: 'MR-0012' });
  await show(SiteVerificationScreen);
  await fireEvent.press(await screen.findByTestId('sv-SV-0001'));
  expect(screen.getByTestId('sv-detail')).toHaveTextContent(/In BOQ15 Rmt.*Site needs18 Rmt/);
  expect(screen.queryByTestId('sv-table')).toBeNull(); // the check has its own page, not a panel beside the sheet
  await fireEvent.press(screen.getByTestId('sv-mr-SV-0001'));
  await waitFor(() => expect(ask).toHaveBeenCalledWith('p1', 'v1', {}));
  await fireEvent.press(await screen.findByTestId('sv-change-SV-0001'));
  expect(navigate).toHaveBeenCalledWith('ProjectVariations', { id: 'p1' });
});

test('testing: a failed test is tested again and the first result stays', async () => {
  const failed: CommissioningTest = { id: 't1', system: 'Copper Line, First Floor', testType: 'pressure', testDate: '2026-12-22', result: 'failed', readings: 'Dropped after 6 hours', witnessedBy: '', remarks: '', testedBy: null, updatedAt: '2026-12-22' };
  const summary = { count: 1, passed: 0, failed: 1, pending: 0 };
  jest.spyOn(commissioningApi, 'list').mockResolvedValue({ tests: [failed], summary, canEdit: true });
  const add = jest.spyOn(commissioningApi, 'add').mockResolvedValue({ tests: [failed], summary, canEdit: true });
  const update = jest.spyOn(commissioningApi, 'update');
  await show(CommissioningScreen);
  expect(await screen.findByTestId('tc-row-t1')).toHaveTextContent(/Test Again/);
  await fireEvent.press(screen.getByTestId('tc-row-t1'));
  expect(screen.getByTestId('tc-steps')).toHaveTextContent(/First Test.*Dropped after 6 hours.*Failed.*Test Again.*Client Signs/);
  await fireEvent.press(screen.getByTestId('tc-again'));
  await fireEvent.changeText(screen.getByTestId('tc-readings'), '550 psi after 24 hours');
  await fireEvent.press(screen.getByTestId('tc-save'));
  await waitFor(() => expect(add).toHaveBeenCalledWith('p1', expect.objectContaining({ system: 'Copper Line, First Floor', testType: 'pressure', result: 'passed', readings: '550 psi after 24 hours' })));
  expect(update).not.toHaveBeenCalled();
});

test('testing: a person who may only read sees no buttons to change', async () => {
  jest.spyOn(commissioningApi, 'list').mockResolvedValue({ tests: [], summary: { count: 0, passed: 0, failed: 0, pending: 0 }, canEdit: false });
  await show(CommissioningScreen);
  await screen.findByText('No test is written yet.');
  expect(screen.queryByTestId('tc-add')).toBeNull();
});
