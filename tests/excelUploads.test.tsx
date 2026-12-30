import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as importModule from '../src/modules/import/importApi';
import { importApi, type ImportPreview } from '../src/modules/import/importApi';
import { ChallanImportScreen, type ChallanImportExtra, type ChallanImportRow } from '../src/modules/deliveryChallan/screens/ChallanImportScreen';
import { MrImportScreen, type MrImportExtra, type MrImportRow } from '../src/modules/requisition/screens/MrImportScreen';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///mr.xlsx', name: 'mr.xlsx', mimeType: 'x' }] })) }));
jest.mock('../src/modules/inventory/api/inventoryApi', () => ({ inventoryApi: { materials: jest.fn(async () => [{ id: 'm1', name: 'PVC conduit 25mm', code: 'MAT-1', unit: 'm', isActive: true }]) } }));

// The page frame needs the navigator; these tests are about the upload flow inside it.
jest.mock('../src/shared/ui/AppScreen', () => ({ AppScreen: ({ children, right }: { children: unknown; right?: unknown }) => [right, children] }));

const base = { filename: 'mr.xlsx', sheets: ['MR-1 Vashi', 'MR-2 Airoli'], sheet: 'MR-1 Vashi', headerRow: 9, fields: [], columns: [], unknownColumns: [], missingFields: [], needsMapping: false, duplicateOf: null, imported: 0 };
// The form is replaced by the values that would be sent with the file.
const sent = (call: unknown[]) => call[1] as Record<string, unknown>;
beforeEach(() => { jest.spyOn(importModule, 'toForm').mockImplementation((_file, extra) => extra as never); });
const nav = () => ({ navigate: jest.fn(), replace: jest.fn() });
const props = <P,>(navigation: ReturnType<typeof nav>, params: Record<string, string>) => ({ navigation, route: { params } }) as unknown as P;

afterEach(() => jest.restoreAllMocks());

test('MR upload: a row the system could not place is assigned by hand, then the draft is created', async () => {
  const mrRow = (row: number, description: string, extra: Partial<MrImportRow>): MrImportRow => ({ row, serial: String(row), description, make: '', unit: 'Nos', quantity: 4, remark: '', boqRef: '', target: null, matchedBy: null, qty: null, suggestions: [], warnings: [], errors: [], ...extra });
  const preview = (fixed: boolean): ImportPreview<MrImportRow, MrImportExtra> => ({
    ...base, docType: 'mr', scenario: 'A', boqs: [{ id: 'b1', number: 'BOQ-001' }], lineCount: fixed ? 2 : 1, sheetInfo: { requestNo: 'BCH-001', date: '', project: '' }, diff: null,
    options: [{ id: 'i1', label: 'BOQ-001 · 1 Split AC 2 TR', unit: 'Nos', balance: 10 }],
    rows: [
      mrRow(10, 'Split AC 2 TR', { target: { type: 'boq', id: 'i1', label: '1 Split AC 2 TR', boqNumber: 'BOQ-001', unit: 'Nos', balance: 10 }, matchedBy: 'description', qty: 4 }),
      fixed ? mrRow(11, 'PVC Conduit 25mm', { unit: 'm', target: { type: 'material', id: 'm1', label: 'MAT-1 PVC conduit 25mm', unit: 'm' }, matchedBy: 'manual', qty: 4 })
        : mrRow(11, 'PVC Conduit 25mm', { unit: 'm', errors: ['Not found in the approved BOQ: choose the BOQ line or material for this row'], suggestions: [{ type: 'material', id: 'm1', label: 'MAT-1 PVC conduit 25mm', unit: 'm' }] }),
    ],
    validCount: fixed ? 2 : 1, errorCount: fixed ? 0 : 1,
  });
  const run = jest.spyOn(importApi, 'run').mockImplementation(async (_t, form, dryRun) => {
    const fixed = JSON.stringify(sent([_t, form]).resolutions).includes('"materialId":"m1"');
    return (dryRun ? preview(fixed) : { ...preview(true), imported: 2, target: { type: 'requisition', id: 'r9', number: 'MR-0009' } }) as never;
  });
  const navigation = nav();
  await render(<MrImportScreen {...props<Parameters<typeof MrImportScreen>[0]>(navigation, { projectId: 'p1' })} />);

  await fireEvent.press(screen.getByTestId('import-choose'));
  expect(await screen.findByTestId('import-summary')).toHaveTextContent(/1 of 2 rows need a fix/);
  expect(screen.getByTestId('mr-import-scenario')).toHaveTextContent(/exactly the name of a BOQ item.*BCH-001/);
  // Two sheets: the uploader can choose, and the chosen sheet is checked on its own.
  await fireEvent.press(screen.getByTestId('import-sheet-MR-2 Airoli'));
  await waitFor(() => expect(sent(run.mock.calls[run.mock.calls.length - 1]).sheet).toBe('MR-2 Airoli'));
  expect(screen.queryByTestId('import-confirm')).toBeNull(); // nothing is imported while a row is open
  expect(screen.getByTestId('import-row-10')).toHaveTextContent(/BOQ-001.*By description/);

  await fireEvent.press(screen.getByTestId('mr-row-11'));
  await fireEvent.press(screen.getByTestId('mr-row-11-mat:m1'));
  await fireEvent.press(screen.getByTestId('mr-import-recheck'));
  await waitFor(() => expect(screen.getByTestId('import-summary')).toHaveTextContent(/All 2 rows are good/));
  expect(sent(run.mock.calls[run.mock.calls.length - 1]).resolutions).toEqual({ lines: { 11: { materialId: 'm1' } } });

  await fireEvent.press(screen.getByTestId('import-confirm'));
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('RequisitionDetail', { id: 'r9', draftSaved: true }));
  expect(sent(run.mock.calls[run.mock.calls.length - 1])).toMatchObject({ projectId: 'p1' });
});

test('challan upload: rejected quantity and challan type go with the file; the challan opens waiting for confirmation', async () => {
  const preview: ImportPreview<ChallanImportRow, ChallanImportExtra> = {
    ...base, docType: 'delivery_challan', sheets: ['Table 1'], sheet: 'Table 1', headerRow: 4, requisition: { id: 'r1', number: 'MR-0001' }, sheetInfo: { challanNo: 'VC-55', date: '2026-12-20' }, lineCount: 1,
    options: [{ id: 'l1', label: '1 Split AC 2 TR', unit: 'Nos', pending: 10 }],
    rows: [{ row: 5, serial: '1', description: 'Split AC 2 TR', unit: 'Nos', quantity: 6, target: { type: 'line', id: 'l1', label: '1 Split AC 2 TR', unit: 'Nos', pending: 10 }, matchedBy: 'description', qty: 6, rejectedQty: 0, rejectReason: '', suggestions: [], warnings: [], errors: [] }],
    validCount: 1, errorCount: 0,
  };
  const run = jest.spyOn(importApi, 'run').mockImplementation(async (_t, _f, dryRun) => (dryRun ? preview : { ...preview, imported: 1, target: { type: 'delivery_challan', id: 'dc1', number: 'DC-0001' } }) as never);
  const navigation = nav();
  await render(<ChallanImportScreen {...props<Parameters<typeof ChallanImportScreen>[0]>(navigation, { requisitionId: 'r1' })} />);

  await fireEvent.press(screen.getByTestId('dci-type-returnable'));
  await fireEvent.changeText(screen.getByTestId('dci-return-by'), '2027-01-15');
  await fireEvent.press(screen.getByTestId('import-choose'));
  expect(await screen.findByTestId('dci-info')).toHaveTextContent(/MR-0001.*VC-55.*2026-12-20/);
  expect(screen.queryByTestId('import-sheet')).toBeNull();
  // A row can be removed from the unsent challan and put back.
  await fireEvent.press(screen.getByTestId('dci-remove-5'));
  expect(screen.queryByTestId('dci-rej-qty-5')).toBeNull();
  await fireEvent.press(screen.getByTestId('dci-putback-5'));
  await fireEvent.changeText(screen.getByTestId('dci-rej-qty-5'), '2');
  await fireEvent.changeText(screen.getByTestId('dci-rej-reason-5'), 'Dented casing');
  await fireEvent.press(screen.getByTestId('import-confirm'));

  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('ChallanDetail', { id: 'dc1', justCreated: true }));
  const last = sent(run.mock.calls[run.mock.calls.length - 1]);
  expect(last).toMatchObject({ requisitionId: 'r1', challanType: 'returnable', returnBy: '2027-01-15' });
  expect(last.resolutions).toEqual({ lines: { 5: { skip: false, rejectedQty: 2, rejectReason: 'Dented casing' } } });
});
