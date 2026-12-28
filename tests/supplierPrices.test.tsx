import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { ExcelImportPanel } from '../src/modules/import/ExcelImportPanel';
import { importApi, type ImportPreview, type ImportRowBase } from '../src/modules/import/importApi';
import { CompareTab } from '../src/modules/supplierPrice/components/CompareTab';
import { selectionTotals, supplierPriceApi, type CompareCell, type CompareRow, type Comparison } from '../src/modules/supplierPrice/supplierPriceApi';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///prices.xlsx', name: 'prices.xlsx', mimeType: 'x' }] })) }));
jest.mock('../src/modules/inventory/api/inventoryApi', () => ({ inventoryApi: { materials: jest.fn(async () => []) } }));

const cell = (vendorId: string, price: number | null, extra: Partial<CompareCell> = {}): CompareCell => ({
  vendorId, price, landedPerUnit: null, kind: 'purchase', date: '2026-12-01', quantity: 100, unit: 'm', reference: 'INV-1', comparable: price != null, outdated: false, notes: [], lastPurchaseDate: null, lastPurchaseQty: null,
  history: [{ vendorId, kind: 'purchase', date: '2026-12-01', qty: 100, unit: 'm', unitPrice: price ?? 550, perUnit: price, comparable: price != null, outdated: false, notes: [], reference: 'INV-1' }], ...extra,
});
const row = (id: string, name: string, cells: CompareCell[], requiredQty: number): CompareRow => {
  const ok = cells.filter((c) => c.comparable && c.price != null).sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  const [low, high] = [ok[0], ok[ok.length - 1]];
  return {
    material: { id, code: `MAT-${id}`, name, unit: 'm', specifications: '' }, requiredQty, requisitionLineId: `line-${id}`, cells,
    cheapest: low ? { vendorId: low.vendorId, price: low.price ?? 0 } : null, highest: high ? { vendorId: high.vendorId, price: high.price ?? 0 } : null,
    difference: ok.length > 1 ? (high.price ?? 0) - (low.price ?? 0) : null, differencePct: ok.length > 1 ? 7.14 : null, lastPurchase: null, notComparable: cells.length - ok.length, outdated: 0, missing: [], message: null,
  };
};
const rows = [
  row('cable', 'Copper cable', [cell('alpha', 42), cell('beta', 45, { kind: 'quotation', notes: ['Tax not recorded'] })], 100),
  row('conduit', 'PVC conduit', [cell('alpha', 60), cell('beta', null, { unit: 'Box', notes: ['Priced per Box; no conversion to Nos'] })], 10),
];
const comparison: Comparison = {
  basis: "per unit of the material's own unit, before tax", outdatedAfterDays: 180, requisition: { id: 'r1', number: 'MR-0007', projectId: 'p1' },
  vendors: [{ id: 'alpha', name: 'Alpha Electricals', code: 'SUP-1', isActive: true }, { id: 'beta', name: 'Beta Traders', code: 'SUP-2', isActive: true }],
  materials: rows, unmapped: [{ requisitionLineId: 'x', description: 'Site sundries', unit: 'Lot', qty: 1, reason: 'This BOQ line is not linked to a material yet' }],
};

afterEach(() => jest.restoreAllMocks());

test('selection totals: selected, lowest possible, difference and supplier-wise sums', () => {
  const t = selectionTotals(rows, { cable: 'beta', conduit: 'alpha' }, { cable: 100, conduit: 10 });
  expect(t).toMatchObject({ selected: 5100, lowest: 4800, difference: 300, unselected: 0, bySupplier: { beta: 4500, alpha: 600 } });
  // A supplier whose price cannot be compared, or no supplier at all, is not counted.
  expect(selectionTotals(rows, { cable: 'alpha', conduit: 'beta' }, { cable: 100, conduit: 10 })).toMatchObject({ selected: 4200, difference: 0, unselected: 1 });
});

test('comparison: lowest is preselected, a supplier is chosen per product and the plan is saved', async () => {
  jest.spyOn(supplierPriceApi, 'compare').mockResolvedValue(comparison);
  const create = jest.spyOn(supplierPriceApi, 'createPlan').mockResolvedValue({ id: 'plan1' } as never);
  const onSaved = jest.fn();
  await render(<CompareTab requisitionId="r1" onSaved={onSaved} />);

  expect(await screen.findByTestId('compare-selected')).toHaveTextContent(/4,800/); // 100 x 42 + 10 x 60
  expect(screen.getByTestId('compare-unmapped')).toHaveTextContent(/Site sundries.*not linked to a material/);
  expect(screen.getByTestId('cmp-cell-cable-alpha')).toHaveTextContent(/Lowest/);
  expect(screen.getByTestId('cmp-cell-cable-beta')).toHaveTextContent(/Highest.*Tax not recorded/);
  expect(screen.getByTestId('cmp-cell-conduit-beta')).toHaveTextContent(/no conversion.*Not comparable/);
  expect(screen.getByTestId('cmp-cell-conduit-beta')).toBeDisabled();

  await fireEvent.press(screen.getByTestId('cmp-cell-cable-beta'));
  expect(screen.getByTestId('compare-selected')).toHaveTextContent(/5,100/);
  expect(screen.getByTestId('compare-lowest')).toHaveTextContent(/300 more.*4,800/);
  await fireEvent.press(screen.getByTestId('cmp-product-cable'));
  expect(screen.getByTestId('cmp-history-cable')).toHaveTextContent(/Alpha Electricals.*INV-1/);

  await fireEvent.changeText(screen.getByTestId('cmp-qty-conduit'), '');
  await fireEvent.press(screen.getByTestId('compare-save'));
  expect(screen.getByTestId('compare-error')).toHaveTextContent('Enter a quantity for PVC conduit');
  expect(create).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('cmp-qty-conduit'), '10');
  await fireEvent.press(screen.getByTestId('compare-save'));
  // Only the choice and the quantity are sent: the server works out the prices and totals itself.
  await waitFor(() => expect(create).toHaveBeenCalledWith({
    requisitionId: 'r1', title: undefined,
    lines: [{ materialId: 'cable', vendorId: 'beta', qty: 100, requisitionLineId: 'line-cable' }, { materialId: 'conduit', vendorId: 'alpha', qty: 10, requisitionLineId: 'line-conduit' }],
  }));
  expect(onSaved).toHaveBeenCalledWith('plan1');
});

type Row = ImportRowBase & { material: string };
const base = {
  docType: 'supplier_price' as const, filename: 'prices.xlsx', sheets: ['Sheet1'], sheet: 'Sheet1', headerRow: 3, unknownColumns: ['Remarks'], duplicateOf: null, imported: 0,
  fields: [{ key: 'material', label: 'Material', required: true }, { key: 'unitPrice', label: 'Unit price', required: true }, { key: 'date', label: 'Date', required: false }],
  columns: [{ col: 0, header: 'Goods', field: null }, { col: 1, header: 'Cost each', field: null }, { col: 2, header: 'Remarks', field: null }],
};
const needsMapping: ImportPreview<Row> = { ...base, missingFields: ['material', 'unitPrice'], needsMapping: true, message: 'Could not find these columns: Material, Unit price. Choose which column holds each.', rows: [], validCount: 0, errorCount: 0 };
const withError: ImportPreview<Row> = { ...base, missingFields: [], needsMapping: false, rows: [{ row: 4, material: 'Cable', errors: [] }, { row: 5, material: 'Pipe', errors: ['Unit price missing or not a number'] }], validCount: 1, errorCount: 1 };
const clean: ImportPreview<Row> = { ...withError, rows: [withError.rows[0]], errorCount: 0, duplicateOf: { number: 'IMP-0001', uploadedAt: '2026-12-01', uploadedBy: 'Imran' } };

test('Excel import: unknown headings are mapped by hand, bad rows block the import, a repeat file is flagged', async () => {
  const run = jest.spyOn(importApi, 'run');
  run.mockResolvedValueOnce(needsMapping as never).mockResolvedValueOnce(withError as never);
  const onDone = jest.fn();
  await render(<ExcelImportPanel<Row> docType="supplier_price" fields={{ kind: 'purchase' }} onDone={onDone} columns={[{ key: 'material', label: 'Material', width: 200, render: (r) => <Text>{r.material}</Text> }]} />);

  await fireEvent.press(screen.getByTestId('import-choose'));
  expect(await screen.findByTestId('import-mapping')).toHaveTextContent(/Could not find these columns/);
  expect(screen.queryByTestId('import-confirm')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('map-cell-material').props.style)).not.toHaveProperty('width'); // other imports keep their one-field-per-line mapping
  await fireEvent.press(screen.getByTestId('map-material'));
  await fireEvent.press(await screen.findByTestId('map-material-0'));
  await fireEvent.press(screen.getByTestId('map-unitPrice'));
  await fireEvent.press(await screen.findByTestId('map-unitPrice-1'));
  await fireEvent.press(screen.getByTestId('import-recheck'));

  expect(await screen.findByTestId('import-summary')).toHaveTextContent(/1 of 2 rows have problems/);
  const sent = run.mock.calls[1][1] as unknown as { _parts?: [string, unknown][] } & FormData;
  const part = (name: string) => (sent.getAll ? sent.getAll(name)[0] : sent._parts?.find(([k]) => k === name)?.[1]);
  expect(JSON.parse(String(part('mapping')))).toEqual({ headerRow: 3, columns: { 0: 'material', 1: 'unitPrice' } });
  expect(part('kind')).toBe('purchase');
  expect(screen.getByTestId('import-row-5')).toHaveTextContent(/Unit price missing/);
  expect(screen.getByTestId('import-unknown')).toHaveTextContent(/Columns not used: Remarks/);
  expect(screen.queryByTestId('import-confirm')).toBeNull(); // nothing is imported while a row has a problem

  run.mockResolvedValueOnce(clean as never).mockResolvedValueOnce({ ...clean, imported: 0, skipped: 1 } as never);
  await fireEvent.press(screen.getByTestId('import-choose'));
  expect(await screen.findByTestId('import-duplicate')).toHaveTextContent(/already imported as IMP-0001 by Imran/);
  await fireEvent.press(screen.getByTestId('import-confirm'));
  await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ skipped: 1 })));
  expect(run.mock.calls[3][2]).toBe(false);
});
