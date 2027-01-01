// The pricing format belongs to each BOQ: chosen when the BOQ is created, used for its first entry of items (several
// rows saved together) and for its Excel import. The project form no longer has it; the chosen client shows in the box.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as importModule from '../src/modules/import/importApi';
import { importApi, type ImportPreview } from '../src/modules/import/importApi';
import { ApiError } from '../src/shared/api/apiClient';
import { BoqItemsEntry } from '../src/modules/project/components/BoqItemsEntry';
import { BoqListPanel } from '../src/modules/project/components/BoqListPanel';
import { BoqExcelImport, type BoqImportRow } from '../src/modules/project/components/BoqExcelImport';
import { ProjectFormScreen } from '../src/modules/project/screens/ProjectFormScreen';
import { projectFinanceApi, type BoqHeader, type BoqHeaderDetail } from '../src/modules/projectFinance/projectFinanceApi';
import { projectApi } from '../src/modules/project/api/projectApi';
import { clientApi, type Client } from '../src/modules/client/clientApi';
import type { BoqItemInput, Project } from '../src/modules/project/types';

jest.mock('../src/shared/store/useAuthStore', () => ({ useAuth: () => ({ user: { id: 'md', role: 'owner', permissions: ['project.manage', 'boq.edit'] } }) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///boq.xlsx', name: 'client boq.xlsx', mimeType: 'x' }] })) }));
jest.mock('../src/shared/ui/AppScreen', () => ({ AppScreen: ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => <>{right}{children}</> }));
// The BOQ sheet itself is not part of this change: only what it is given is checked here.
jest.mock('../src/modules/project/components/ProjectBoqPanel', () => ({
  ProjectBoqPanel: (p: { format: string; boqId: string; addendum?: boolean; frame: (x: { children: unknown }) => unknown }) => {
    const { Text: T } = jest.requireActual('react-native');
    return p.frame({ children: <T testID={p.addendum ? 'addendum-panel' : 'tender-panel'}>{`${p.boqId}:${p.format}`}</T> });
  },
}));
afterEach(() => jest.restoreAllMocks());

const type = async (row: number, values: Record<string, string>) => {
  for (const [k, v] of Object.entries(values)) await fireEvent.changeText(screen.getByTestId(`bie-${k}-${row}`), v);
};

describe('first entry of a BOQ: several rows, saved together', () => {
  test('SITC: one empty row, Add Row adds exactly one, rows can be removed, all are saved in one call', async () => {
    const onSave = jest.fn(async (_rows: BoqItemInput[], _key: string) => undefined);
    await render(<BoqItemsEntry format="sitc" serialFor={(n) => String(n + 1)} onSave={onSave} />);
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(1);
    expect(screen.queryByTestId('bie-supplyRate-0')).toBeNull(); // SITC: one rate field only
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(4);

    await type(0, { description: 'Split AC 2 TR', quantity: '10', unit: 'nos', rate: '50,000', itemCode: 'AC-01', specification: 'Inverter' });
    await type(1, { description: 'Copper pipe', quantity: '120', unit: 'Rmt', rate: '450' });
    await type(2, { description: 'To be removed', quantity: '1', unit: 'Nos', rate: '1' });
    expect(screen.getByTestId('bie-total-0')).toHaveTextContent(/5,00,000/);
    expect(screen.getByTestId('bie-sum-0')).toHaveTextContent(/5,54,001/);
    await fireEvent.press(screen.getByTestId('bie-remove-2'));
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(3); // the last, still empty, row stays and is not saved
    expect(screen.getByTestId('bie-sum-0')).toHaveTextContent(/5,54,000/);

    await fireEvent.press(screen.getByTestId('bie-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toEqual([
      { serialNo: '1', itemCode: 'AC-01', description: 'Split AC 2 TR', specification: 'Inverter', unit: 'Nos', quantity: 10, rate: 50000 },
      { serialNo: '2', itemCode: '', description: 'Copper pipe', specification: '', unit: 'Rmt', quantity: 120, rate: 450 },
    ]);
  });

  test('incomplete and invalid rows are named and nothing is sent; an empty form is refused', async () => {
    const onSave = jest.fn(async () => undefined);
    await render(<BoqItemsEntry format="sitc" serialFor={(n) => `002.${n + 1}`} onSave={onSave} />);
    await fireEvent.press(screen.getByTestId('bie-save'));
    expect(screen.getByTestId('bie-problem')).toHaveTextContent(/Enter at least one item/);
    await type(0, { description: 'Split AC 2 TR', quantity: '10', unit: 'Nos', rate: '50000' });
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    await type(1, { description: 'Copper pipe', quantity: 'ten', unit: 'bundle' });
    expect(screen.getByTestId('bie-serial-1')).toHaveTextContent('002.2'); // numbering follows the BOQ
    await fireEvent.press(screen.getByTestId('bie-save'));
    expect(screen.getByTestId('bie-problem')).toHaveTextContent(/Nothing was saved/);
    expect(screen.getByTestId('bie-error-1-quantity')).toBeTruthy();
    expect(screen.getByTestId('bie-error-1-unit')).toBeTruthy();
    expect(screen.getByTestId('bie-error-1-rate')).toBeTruthy();
    expect(screen.queryByTestId('bie-error-0-quantity')).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  test('Supply + Installation: its own fields and amounts; Save pressed twice sends once; a server refusal lands on its row', async () => {
    let release: () => void = () => undefined;
    const onSave = jest.fn((_rows: BoqItemInput[], _key: string) => new Promise<void>((resolve) => { release = resolve; }));
    await render(<BoqItemsEntry format="supply_installation" serialFor={(n) => String(n + 1)} onSave={onSave} />);
    expect(screen.queryByTestId('bie-rate-0')).toBeNull();
    await type(0, { description: 'AHU 8000 CFM', quantity: '2', unit: 'Nos', supplyRate: '300000', installationRate: '20000' });
    expect(screen.getByTestId('bie-supply-0')).toHaveTextContent(/6,00,000/);
    expect(screen.getByTestId('bie-install-0')).toHaveTextContent(/40,000/);
    expect(screen.getByTestId('bie-total-0')).toHaveTextContent(/6,40,000/);
    // Two presses while the first save is still on its way: the press is not awaited, the save has not answered yet.
    const first = fireEvent.press(screen.getByTestId('bie-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const second = fireEvent.press(screen.getByTestId('bie-save'));
    await new Promise((r) => setTimeout(r, 50));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toEqual([{ serialNo: '1', itemCode: '', description: 'AHU 8000 CFM', specification: '', unit: 'Nos', quantity: 2, supplyRate: 300000, installationRate: 20000 }]);
    const firstKey = onSave.mock.calls[0][1];
    release();
    await Promise.all([first, second]);
    // Unchanged rows keep their key (the server answers a repeat once); a changed row is a new save.
    onSave.mockRejectedValueOnce(new ApiError('Some rows have problems. Nothing was saved.', 422, 'VALIDATION_ERROR', [{ field: 'items.0.serialNo', message: 'S.No 1 is already used in this project' }]));
    await waitFor(() => expect(screen.getByTestId('bie-save')).toBeEnabled());
    await fireEvent.press(screen.getByTestId('bie-save'));
    await waitFor(() => expect(screen.getByTestId('bie-error-0-serialNo')).toHaveTextContent(/already used/));
    expect(onSave.mock.calls[1][1]).toBe(firstKey);
    await waitFor(() => expect(screen.getByTestId('bie-save')).toBeEnabled());
    await type(0, { quantity: '3' });
    void fireEvent.press(screen.getByTestId('bie-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(3));
    expect(onSave.mock.calls[2][1]).not.toBe(firstKey);
  });
});

describe('creating a BOQ', () => {
  const project = { id: 'p1', code: 'P-001', name: 'Khandeshwar', clientName: 'CIDCO', status: 'active' } as unknown as Project;
  const head = (over: Partial<BoqHeader>): BoqHeader => ({ id: 'b1', projectId: 'p1', number: 'BOQ-001', name: 'Original Tender BOQ', type: 'tender', description: '', pricingFormat: null, status: 'draft', approvalStatus: 'draft', revisionNo: 0, locked: false, discountPct: 0, taxPct: 0, createdAt: '2026-12-24T00:00:00Z', createdBy: null, approvedAt: null, approvedBy: null, itemCount: 0, finalValue: 0, ...over } as BoqHeader);
  const detail = (h: BoqHeader): BoqHeaderDetail => ({ ...h, comments: [], items: [] } as unknown as BoqHeaderDetail);

  test('the first BOQ takes its name and format from the create form, then its items in several rows', async () => {
    let list = [head({})];
    jest.spyOn(projectFinanceApi, 'boqs').mockImplementation(async () => list);
    jest.spyOn(projectFinanceApi, 'boq').mockImplementation(async () => detail(list[0]));
    const create = jest.spyOn(projectFinanceApi, 'createBoq').mockImplementation(async (_id, body) => { list = [head({ name: body.name, pricingFormat: body.pricingFormat })]; return detail(list[0]); });
    const addItems = jest.spyOn(projectFinanceApi, 'addBoqItems').mockImplementation(async () => { list = [{ ...list[0], itemCount: 2 }]; return detail(list[0]); });
    await render(<BoqListPanel project={project} navigation={{ navigate: jest.fn() } as never} onChanged={jest.fn()} />);
    // BOQ-001 is not a BOQ until it is created: nothing to open yet.
    await waitFor(() => expect(projectFinanceApi.boqs).toHaveBeenCalled());
    expect(screen.queryByTestId('boq-open-BOQ-001')).toBeNull();

    await fireEvent.press(screen.getByTestId('boq-create-toggle'));
    await fireEvent.changeText(screen.getByTestId('boq-create-name'), 'HVAC tender');
    await fireEvent.press(screen.getByTestId('boq-create-save')); // a format must be chosen first
    expect(screen.getByTestId('boq-create-format-needed')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boq-create-format-supply_installation'));
    await fireEvent.press(screen.getByTestId('boq-create-save'));
    await waitFor(() => expect(create).toHaveBeenCalledWith('p1', { name: 'HVAC tender', pricingFormat: 'supply_installation' }));

    // The new BOQ opens on its multi-row entry, with the fields of its own format.
    expect(await screen.findByTestId('boq-items-entry')).toBeTruthy();
    expect(screen.getByTestId('bie-supplyRate-0')).toBeTruthy();
    expect(screen.queryByTestId('bie-rate-0')).toBeNull();
    await type(0, { description: 'AHU', quantity: '2', unit: 'Nos', supplyRate: '300000', installationRate: '20000' });
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    await type(1, { description: 'GI duct', quantity: '100', unit: 'Sqm', supplyRate: '600', installationRate: '150' });
    await fireEvent.press(screen.getByTestId('bie-save'));
    await waitFor(() => expect(addItems).toHaveBeenCalledTimes(1));
    expect(addItems.mock.calls[0].slice(0, 3)).toEqual(['p1', 'b1', [expect.objectContaining({ serialNo: '1', supplyRate: 300000 }), expect.objectContaining({ serialNo: '2', installationRate: 150 })]]);
    // Once the BOQ has items the first-entry form is gone; the tender BOQ's own table carries on, in the BOQ's format.
    await waitFor(() => expect(screen.queryByTestId('boq-items-entry')).toBeNull());
    expect(await screen.findByTestId('tender-panel')).toHaveTextContent('b1:supply_installation');
  });

  test('one project lists BOQs of different formats; a later BOQ is an addendum with its own format', async () => {
    let list = [head({ pricingFormat: 'sitc', itemCount: 3 }), head({ id: 'b2', number: 'BOQ-002', name: 'VRF', type: 'addendum', pricingFormat: 'supply_installation', itemCount: 1 })];
    jest.spyOn(projectFinanceApi, 'boqs').mockImplementation(async () => list);
    jest.spyOn(projectFinanceApi, 'boq').mockImplementation(async (_p, boqId) => ({ ...detail(list.find((b) => b.id === boqId) as BoqHeader), items: boqId === 'b2' ? [{ id: 'i9', serialNo: '002.1', description: 'Outdoor unit', unit: 'Nos', quantity: 2, rate: 500000, supplyRate: 480000, installationRate: 20000 }] : [] }) as unknown as BoqHeaderDetail);
    const create = jest.spyOn(projectFinanceApi, 'createBoq').mockImplementation(async (_id, body) => { list = [...list, head({ id: 'b3', number: 'BOQ-003', name: body.name, type: 'addendum', pricingFormat: body.pricingFormat })]; return detail(list[2]); });
    const navigate = jest.fn();
    await render(<BoqListPanel project={project} navigation={{ navigate } as never} onChanged={jest.fn()} />);
    expect(await screen.findByTestId('boq-list-row-BOQ-001')).toHaveTextContent(/SITC/);
    expect(screen.getByTestId('boq-list-row-BOQ-002')).toHaveTextContent(/Supply \+ Installation/);

    // An existing BOQ with items opens on the same sheet as the tender (no multi-row entry), in its own format.
    await fireEvent.press(screen.getByTestId('boq-open-BOQ-002'));
    expect(await screen.findByTestId('addendum-panel')).toHaveTextContent('b2:supply_installation');
    expect(screen.queryByTestId('boq-items-entry')).toBeNull();

    await fireEvent.press(screen.getByTestId('boq-create-toggle'));
    await fireEvent.changeText(screen.getByTestId('boq-create-name'), 'Extra ducting');
    await fireEvent.press(screen.getByTestId('boq-create-format-sitc'));
    await fireEvent.press(screen.getByTestId('boq-create-save'));
    await waitFor(() => expect(create).toHaveBeenCalledWith('p1', { name: 'Extra ducting', pricingFormat: 'sitc' }));
    expect(await screen.findByTestId('boq-list-row-BOQ-003')).toHaveTextContent(/SITC/);
    expect(await screen.findByTestId('bie-rate-0')).toBeTruthy(); // SITC entry in a project whose other addendum is split
    expect(screen.queryByTestId('bie-supplyRate-0')).toBeNull();
  });
});

describe("Import BOQ from Excel: columns mapped to the fields of the BOQ's format", () => {
  const sent = (call: unknown[]) => call[1] as Record<string, unknown>;
  const row = (n: number, over: Partial<BoqImportRow>): BoqImportRow => ({ row: n, serialNo: '', itemCode: '', description: '', specification: '', unit: '', quantity: null, remarks: '', skipped: false, warnings: [], issues: [], errors: [], ...over } as BoqImportRow);
  const field = (key: string, label: string, required = false) => ({ key, label, required });
  const common = [field('description', 'Description', true), field('unit', 'Unit', true), field('quantity', 'Quantity', true)];
  const optional = [field('itemCode', 'Item Code'), field('specification', 'Specification'), field('remarks', 'Remarks')];
  const FIELDS = {
    sitc: [...common, field('rate', 'SITC Rate', true), ...optional],
    supply_installation: [...common, field('supplyRate', 'Supply Rate', true), field('installationRate', 'Installation Rate', true), ...optional],
  };
  const base = { docType: 'boq' as const, filename: 'client boq.xlsx', sheets: ['Cover', 'HVAC'], sheet: 'HVAC', headerRow: 4, unknownColumns: [], duplicateOf: null, imported: 0, firstRows: [{ row: 5, cells: ['DUCTING', '', '', '', '', ''] }, { row: 6, cells: ['GI duct 24G', 'Sqm', '100', '650', '700', 'Zeco'] }] };

  test('SITC: suggested mapping is shown for review, can be corrected, errors name the row, nothing is saved before the confirmation', async () => {
    jest.spyOn(importModule, 'toForm').mockImplementation((_file, extra) => extra as never);
    const columns = [{ col: 0, header: 'Work', field: 'description', samples: ['DUCTING', 'GI duct 24G'] }, { col: 1, header: 'UOM', field: 'unit', samples: ['Sqm'] }, { col: 2, header: 'Qty', field: 'quantity', samples: ['100'] }, { col: 3, header: 'Old price', field: 'rate', samples: ['650'] }, { col: 4, header: 'New price', field: null, samples: ['700'] }, { col: 5, header: 'Make', field: 'specification', samples: ['Zeco'] }];
    const preview = (rate: number, bad: boolean): ImportPreview<BoqImportRow, Record<string, unknown>> => ({
      ...base, fields: FIELDS.sitc, missingFields: [], needsMapping: false, pricingFormat: 'sitc', skippedCount: 1,
      columns: columns.map((c) => (rate === 700 ? { ...c, field: c.col === 3 ? null : c.col === 4 ? 'rate' : c.field } : c)),
      rows: [
        row(5, { description: 'DUCTING', skipped: true, warnings: ['Heading or note row (no unit, quantity or rate): not imported'] }),
        row(6, { serialNo: '1', description: 'GI duct 24G', unit: 'Sqm', quantity: 100, rate, amount: 100 * rate }),
        ...(bad ? [row(7, { description: 'Damper', unit: 'bundle', errors: ['Unit (column "UOM", value "bundle"): This unit is not in the unit list.'] })] : []),
      ],
      validCount: 1, errorCount: bad ? 1 : 0, totals: { amount: 100 * rate, supplyAmount: null, installationAmount: null },
    } as never);
    let bad = true;
    const run = jest.spyOn(importApi, 'run').mockImplementation(async (_t, form, dryRun) => {
      const mapping = sent([_t, form]).mapping as { columns: Record<string, string> } | null | undefined;
      const p = preview(mapping?.columns?.['4'] === 'rate' ? 700 : 650, bad);
      return (dryRun ? p : { ...preview(700, false), imported: 1 }) as never;
    });
    const onDone = jest.fn();
    await render(<BoqExcelImport projectId="p1" boqId="b1" format="sitc" onDone={onDone} />);
    expect(screen.getByTestId('boq-import-format')).toHaveTextContent(/SITC/);
    await fireEvent.press(screen.getByTestId('import-choose'));

    // The uploader's own sheet with a choice above each column; the choices are the fields of this BOQ's format only.
    expect(await screen.findByTestId('import-mapping')).toBeTruthy();
    expect(sent(run.mock.calls[0])).toMatchObject({ projectId: 'p1', boqId: 'b1' });
    expect(screen.getByTestId('import-raw-6')).toHaveTextContent('GI duct 24GSqm100650700Zeco');
    expect(screen.getByTestId('map-col-3')).toHaveTextContent('SITC Rate');
    expect(screen.getByTestId('map-col-4')).toHaveTextContent('Not used');
    await fireEvent.press(screen.getByTestId('map-col-3'));
    expect(screen.getAllByTestId(/^map-col-3-/).map((n) => (n.props.testID as string).replace('map-col-3-', ''))).toEqual([...FIELDS.sitc.map((f) => f.key), '']);
    await fireEvent.press(screen.getByTestId('map-col-3-rate'));
    expect(screen.getByTestId('import-sheet-Cover')).toBeTruthy(); // another sheet of the workbook can be chosen
    expect(screen.queryByTestId('import-confirm')).toBeNull();

    await fireEvent.press(screen.getByTestId('import-recheck'));
    // A bad row is explained and blocks the import; a heading row is reported, not dropped silently.
    expect(await screen.findByTestId('import-row-7')).toHaveTextContent(/column "UOM", value "bundle".*not in the unit list/);
    expect(screen.getByTestId('import-row-5')).toHaveTextContent(/Heading or note row/);
    expect(screen.queryByTestId('import-confirm')).toBeNull();

    // The uploader corrects the suggested rate column: what is shown is stale until the file is checked again.
    bad = false;
    await fireEvent.press(screen.getByTestId('import-back'));
    await fireEvent.press(screen.getByTestId('map-col-3'));
    await fireEvent.press(screen.getByTestId('map-col-3-'));
    expect(screen.getByTestId('import-missing')).toHaveTextContent(/SITC Rate/); // a needed column cannot stay without a choice
    expect(screen.getByTestId('import-recheck').props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByTestId('map-col-4'));
    await fireEvent.press(screen.getByTestId('map-col-4-rate'));
    expect(screen.getByTestId('import-dirty')).toBeTruthy();
    expect(screen.queryByTestId('import-confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId('map-col-5'));
    await fireEvent.press(screen.getByTestId('map-col-5-')); // optional: not used
    await fireEvent.press(screen.getByTestId('import-recheck'));
    await waitFor(() => expect(screen.getByTestId('boq-import-totals')).toHaveTextContent(/70,000/));
    expect(sent(run.mock.calls[run.mock.calls.length - 1]).mapping).toMatchObject({ columns: { 4: 'rate', 5: '' } });
    expect(screen.getByTestId('boq-import-skipped')).toHaveTextContent(/1/);

    expect(run.mock.calls.every((c) => c[2] === true)).toBe(true); // only checks so far: nothing saved
    await fireEvent.press(screen.getByTestId('import-confirm'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(run.mock.calls[run.mock.calls.length - 1][2]).toBe(false);
  });

  test('Supply + Installation: supply and installation rate fields, no SITC rate; a missing required column stops the import', async () => {
    jest.spyOn(importModule, 'toForm').mockImplementation((_file, extra) => extra as never);
    const needs = {
      ...base, fields: FIELDS.supply_installation, pricingFormat: 'supply_installation',
      columns: [{ col: 0, header: 'Item', field: 'description', samples: ['AHU'] }, { col: 1, header: 'Unit', field: 'unit', samples: ['Nos'] }, { col: 2, header: 'Qty', field: 'quantity', samples: ['2'] }, { col: 3, header: 'Material', field: null, samples: ['300000'] }, { col: 4, header: 'Labour', field: null, samples: ['20000'] }],
      missingFields: ['supplyRate', 'installationRate'], needsMapping: true, message: 'Could not find these columns: Supply Rate, Installation Rate. Choose which column holds each.', rows: [], validCount: 0, errorCount: 0,
    };
    jest.spyOn(importApi, 'run').mockResolvedValue(needs as never);
    await render(<BoqExcelImport projectId="p1" boqId="b2" format="supply_installation" onDone={jest.fn()} />);
    expect(screen.getByTestId('boq-import-format')).toHaveTextContent(/Supply \+ Installation/);
    await fireEvent.press(screen.getByTestId('import-choose'));
    expect(await screen.findByTestId('import-missing')).toHaveTextContent('Still to choose: Supply Price, Fixing Price.'); // nothing is guessed
    expect(screen.getByTestId('map-col-3')).toHaveTextContent('Not used');
    await fireEvent.press(screen.getByTestId('map-col-3'));
    expect(screen.getByTestId('map-col-3-supplyRate')).toBeTruthy();
    expect(screen.getByTestId('map-col-3-installationRate')).toBeTruthy();
    expect(screen.queryByTestId('map-col-3-rate')).toBeNull();
    expect(screen.getByTestId('import-recheck').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByTestId('import-confirm')).toBeNull();
  });

  test('Supply + Installation: a SITC rate column is enough; S.No and other columns may stay Not used', async () => {
    jest.spyOn(importModule, 'toForm').mockImplementation((_file, extra) => extra as never);
    const fields = [...common, field('supplyRate', 'Supply Rate', true), field('installationRate', 'Installation Rate', true), { ...field('sitcRate', 'SITC Rate'), covers: ['supplyRate', 'installationRate'] }];
    const columns = [['S.No', null], ['Description', 'description'], ['Unit', 'unit'], ['Qty', 'quantity'], ['SITC rate', null], ['Remarks', null]].map(([header, f], col) => ({ col, header, field: f, samples: [] }));
    jest.spyOn(importApi, 'run').mockResolvedValue({ ...base, fields, pricingFormat: 'supply_installation', columns, missingFields: [], needsMapping: true, rows: [], validCount: 0, errorCount: 0 } as never);
    await render(<BoqExcelImport projectId="p1" boqId="b3" format="supply_installation" onDone={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('import-choose'));
    expect(await screen.findByTestId('import-missing')).toHaveTextContent('Still to choose: Supply Price, Fixing Price. Or choose SITC Rate instead of the price columns.');
    await fireEvent.press(screen.getByTestId('map-col-4'));
    await fireEvent.press(screen.getByTestId('map-col-4-sitcRate'));
    expect(screen.queryByTestId('import-missing')).toBeNull();
    expect(screen.getByTestId('import-recheck').props.accessibilityState).toMatchObject({ disabled: false });
  });
});

describe('project form', () => {
  const client = (id: string, name: string, companyName: string, gstNumber: string): Client => ({ id, name, companyName, gstNumber, clientPoNumber: '', address: 'Mumbai', createdAt: '2026-01-01' });
  const lodha = client('c1', 'Lodha', 'Lodha Developers Ltd', '27AAACL1490J1Z1');
  const oberoi = client('c2', 'Oberoi', 'Oberoi Realty', '27AAACO1234A1Z5');

  test('the chosen client shows inside the search box, can be changed, and its id is what is saved; no BOQ format here', async () => {
    const all = [lodha, oberoi];
    const list = jest.spyOn(clientApi, 'list').mockImplementation(async (q = '') => all.filter((c) => !q || [c.name, c.companyName, c.gstNumber].some((v) => v.toLowerCase().includes(q.toLowerCase()))));
    const create = jest.spyOn(projectApi, 'create').mockResolvedValue({ id: 'p9' } as never);
    const navigation = { replace: jest.fn(), navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
    await render(<ProjectFormScreen {...({ navigation, route: { params: undefined } } as unknown as Parameters<typeof ProjectFormScreen>[0])} />);
    expect(screen.queryByTestId('pf-boq-format-sitc')).toBeNull(); // the pricing format is chosen per BOQ
    expect(screen.queryByTestId('pf-boq-format-supply_installation')).toBeNull();

    // Search by GST number, then by company.
    await fireEvent.changeText(screen.getByTestId('pf-client-search'), '27AAACO');
    expect(await screen.findByTestId('pf-client-c2')).toHaveTextContent(/Oberoi.*27AAACO1234A1Z5/);
    await waitFor(() => expect(screen.queryByTestId('pf-client-c1')).toBeNull());
    await fireEvent.changeText(screen.getByTestId('pf-client-search'), 'developers');
    await fireEvent.press(await screen.findByTestId('pf-client-c1'));
    expect(list).toHaveBeenCalledWith('developers');

    // Chosen: the box itself shows the client; there is no separate details line.
    expect(String(screen.getByTestId('pf-client-search').props.value)).toMatch(/Lodha.*Lodha Developers Ltd/);
    expect(screen.queryByTestId('pf-client-details')).toBeNull();

    // Change: clears the choice and searches again.
    await fireEvent.press(screen.getByTestId('pf-client-clear'));
    expect(screen.getByTestId('pf-client-search').props.value).toBe('');
    await fireEvent.changeText(screen.getByTestId('pf-client-search'), 'oberoi');
    await fireEvent.press(await screen.findByTestId('pf-client-c2'));
    expect(String(screen.getByTestId('pf-client-search').props.value)).toMatch(/Oberoi.*Oberoi Realty/);

    await fireEvent.changeText(screen.getByTestId('pf-name'), 'Worli Tower HVAC');
    await fireEvent.press(screen.getByTestId('pf-submit'));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toMatchObject({ name: 'Worli Tower HVAC', clientId: 'c2' });
    expect(create.mock.calls[0][0]).not.toHaveProperty('boqFormat');
  });
});
