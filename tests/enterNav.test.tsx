// Excel-style Enter in editable tables: Enter moves the cursor to the next cell that takes input (right, then down),
// opens a dropdown cell, and at the very end asks the table for one more row. Moving never changes a value.
import { useState } from 'react';
import { TextInput } from 'react-native';
import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useEnterNav } from '../src/shared/ui/enterNav';
import { BoqItemsEntry } from '../src/modules/project/components/BoqItemsEntry';
import { BoqGroupedTable } from '../src/modules/project/components/BoqGroupedTable';
import { MrSpreadsheet, newMrGridRow, type MrGridRow } from '../src/modules/requisition/components/MrSpreadsheet';
import { WorkForm } from '../src/modules/material/screens/UsageScreen';
import type { BoqItemInput, BoqSummary, BoqViewLine } from '../src/modules/project/types';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: true })) }));

// Which input the cursor was put in: the test renderer has no real focus, so the calls to focus() are watched.
let focusSpy: jest.SpyInstance;
beforeEach(() => { focusSpy = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus'); });
afterEach(() => jest.restoreAllMocks());
const focused = () => focusSpy.mock.contexts.map((c) => (c as { props: { testID?: string; accessibilityLabel?: string } }).props).map((p) => p.testID ?? p.accessibilityLabel);
const lastFocused = () => focused()[focused().length - 1];
const key = (k: string, more: Record<string, unknown> = {}) => ({ nativeEvent: { key: k }, ...more });
const press = (id: string, k = 'Enter', more: Record<string, unknown> = {}) => fireEvent(screen.getByTestId(id), 'keyPress', key(k, more));
// Enter in `from` puts the cursor in `to`; the real browser then fires the focus event, which the test does by hand.
const enterTo = async (from: string, to: string) => {
  const before = focusSpy.mock.calls.length;
  await press(from);
  expect(focusSpy.mock.calls.length).toBe(before + 1); // one move per Enter, never two
  expect(lastFocused()).toBe(to);
  await fireEvent(screen.getByTestId(to), 'focus');
};

describe('the shared Enter navigation', () => {
  const node = () => ({ focus: jest.fn() });
  const enter = (more: Record<string, unknown> = {}) => ({ nativeEvent: { key: 'Enter' }, preventDefault: jest.fn(), ...more });

  test('moves right, then down, from any cell; cells that are not registered or cannot be typed in are skipped', async () => {
    const add = jest.fn();
    const { result } = await renderHook(() => useEnterNav(add));
    const nav = result.current;
    // Two rows; columns 0, 2, 3 take input (1 is calculated: never registered). Row 1 column 2 is read-only.
    const cells = { '0-0': node(), '0-2': node(), '0-3': node(), '1-0': node(), '1-2': { ...node(), readOnly: true }, '1-3': node() };
    Object.entries(cells).forEach(([k, n]) => nav.ref(Number(k[0]), Number(k[2]))(n));

    const e = enter();
    nav.onEnter(0, 2, e); // from the middle of a row
    expect(cells['0-3'].focus).toHaveBeenCalledTimes(1);
    expect(e.preventDefault).toHaveBeenCalled(); // no form submit, no new line
    nav.onEnter(0, 3, enter()); // last cell of the row: first cell of the next row
    expect(cells['1-0'].focus).toHaveBeenCalledTimes(1);
    nav.onEnter(1, 0, enter()); // the read-only cell is passed over
    expect(cells['1-3'].focus).toHaveBeenCalledTimes(1);
    expect(cells['1-2'].focus).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled(); // a next row was there every time

    // Other keys are not Enter's business; Shift+Enter keeps its own meaning (a new line).
    nav.onEnter(0, 0, { nativeEvent: { key: 'Tab' } });
    nav.onEnter(0, 0, { nativeEvent: { key: 'ArrowDown' } });
    nav.onEnter(0, 0, enter({ shiftKey: true }));
    expect(cells['0-2'].focus).not.toHaveBeenCalled();
  });

  test('past the last cell: exactly one row is asked for, and its first cell takes the cursor once it is drawn', async () => {
    const add = jest.fn();
    const { result } = await renderHook(() => useEnterNav(add));
    const nav = result.current;
    const last = node();
    nav.ref(0, 0)(node()); nav.ref(0, 1)(last);
    nav.onEnter(0, 1, enter({ repeat: true })); // a held key never adds rows
    expect(add).not.toHaveBeenCalled();
    nav.onEnter(0, 1, enter());
    nav.onEnter(0, 1, enter()); // pressed again before the row is drawn
    expect(add).toHaveBeenCalledTimes(1);
    const first = node(); const second = node();
    nav.ref(1, 0)(first); nav.ref(1, 1)(second);
    expect(first.focus).toHaveBeenCalledTimes(1);
    expect(second.focus).not.toHaveBeenCalled();
    nav.onEnter(0, 1, enter()); // the next row exists now: it is used, nothing is added
    expect(add).toHaveBeenCalledTimes(1);
    expect(first.focus).toHaveBeenCalledTimes(2);
  });

  test('a table that cannot add rows stays as it is at its end; the phone keyboard\'s return key moves once', async () => {
    const { result } = await renderHook(() => useEnterNav());
    const nav = result.current;
    const a = node(); const b = node();
    nav.ref(0, 0)(a); nav.ref(1, 0)(b);
    expect(nav.move(1, 0)).toBe(false);
    const props = nav.cell(0, 0);
    props.onKeyPress(enter());
    props.onSubmitEditing(); // the same key press reported a second way
    expect(b.focus).toHaveBeenCalledTimes(1);
  });
});

describe('first entry of a BOQ', () => {
  const Entry = ({ format, onSave = jest.fn(async () => undefined) }: { format: 'sitc' | 'supply_installation'; onSave?: (rows: BoqItemInput[], k: string) => Promise<void> }) => (
    <BoqItemsEntry format={format} serialFor={(n) => `002.${n + 1}`} onSave={onSave} />
  );

  test('SITC: Enter walks the row, opens the unit list, arrows choose, Enter takes the unit and moves on once', async () => {
    const onSave = jest.fn(async () => undefined);
    await render(<Entry format="sitc" onSave={onSave} />);
    await fireEvent.changeText(screen.getByTestId('bie-itemCode-0'), 'D-01');
    await enterTo('bie-itemCode-0', 'bie-description-0');
    await fireEvent.changeText(screen.getByTestId('bie-description-0'), 'GI duct');
    await enterTo('bie-description-0', 'bie-specification-0');
    await enterTo('bie-specification-0', 'bie-quantity-0');
    await fireEvent.changeText(screen.getByTestId('bie-quantity-0'), '100');
    expect(screen.queryByTestId('bie-unit-0-menu')).toBeNull();
    await enterTo('bie-quantity-0', 'bie-unit-0');

    // Arriving in Unit opens the company's unit list; nothing is chosen yet.
    expect(screen.getByTestId('bie-unit-0-menu')).toBeTruthy();
    expect(screen.getByTestId('bie-unit-0-opt-Nos')).toBeTruthy();
    expect(screen.getByTestId('bie-unit-0').props.value).toBe('');
    for (let i = 0; i < 6; i += 1) await press('bie-unit-0', 'ArrowDown'); // m, Rmt, kg, L, Sqm, Sqft
    expect(screen.getByTestId('bie-unit-0-opt-Sqft').props.accessibilityState).toMatchObject({ selected: true });
    await press('bie-unit-0', 'ArrowDown');
    await press('bie-unit-0', 'ArrowUp'); // back to Sqft
    expect(screen.getByTestId('bie-unit-0').props.value).toBe(''); // arrows only move the highlight
    await enterTo('bie-unit-0', 'bie-rate-0'); // Enter takes Sqft and moves on: one move, not two
    expect(screen.getByTestId('bie-unit-0').props.value).toBe('Sqft');
    expect(screen.queryByTestId('bie-unit-0-menu')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('bie-rate-0'), '650');

    // The last cell of the last row: one new row, numbered next, cursor in its first cell. Nothing is saved.
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(1);
    await press('bie-rate-0');
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(2);
    expect(lastFocused()).toBe('bie-itemCode-1');
    expect(screen.getByTestId('bie-serial-0')).toHaveTextContent('002.1');
    expect(screen.getByTestId('bie-serial-1')).toHaveTextContent('002.2');
    // Enter there again: the next row is already there, so it is used and none is added.
    await press('bie-rate-0');
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(2);
    expect(onSave).not.toHaveBeenCalled();
    // The existing buttons still do their job.
    await fireEvent.press(screen.getByTestId('bie-add-row'));
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('bie-remove-2'));
    await fireEvent.press(screen.getByTestId('bie-save'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect((onSave.mock.calls[0] as unknown as [BoqItemInput[]])[0]).toEqual([{ serialNo: '002.1', itemCode: 'D-01', description: 'GI duct', specification: '', unit: 'Sqft', quantity: 100, rate: 650 }]);
  });

  test('walking through a filled row changes nothing; Escape keeps the unit; typing still narrows the list', async () => {
    await render(<Entry format="sitc" />);
    const fill = { itemCode: 'A', description: 'AHU', specification: 'Double skin', quantity: '2', unit: 'Nos', rate: '300000' };
    for (const [k, v] of Object.entries(fill)) await fireEvent.changeText(screen.getByTestId(`bie-${k}-0`), v);
    const values = () => Object.keys(fill).map((k) => screen.getByTestId(`bie-${k}-0`).props.value);
    const before = values();
    await enterTo('bie-itemCode-0', 'bie-description-0');
    await enterTo('bie-description-0', 'bie-specification-0');
    await enterTo('bie-specification-0', 'bie-quantity-0');
    await enterTo('bie-quantity-0', 'bie-unit-0');
    // The list opens on the unit that is there.
    expect(screen.getByTestId('bie-unit-0-opt-Nos').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('bie-unit-0-opt-Sqft').props.accessibilityState).toMatchObject({ selected: false });
    await enterTo('bie-unit-0', 'bie-rate-0'); // Enter alone: the same unit stays
    expect(values()).toEqual(before);

    // Highlight another unit, then Escape: closed, unit unchanged, cursor stays.
    await fireEvent(screen.getByTestId('bie-unit-0'), 'focus');
    await press('bie-unit-0', 'ArrowUp');
    expect(screen.getByTestId('bie-unit-0-opt-Sqft').props.accessibilityState).toMatchObject({ selected: true });
    const moves = focusSpy.mock.calls.length;
    await press('bie-unit-0', 'Escape');
    expect(screen.queryByTestId('bie-unit-0-menu')).toBeNull();
    expect(focusSpy.mock.calls.length).toBe(moves);
    expect(values()).toEqual(before);

    // Typed text narrows the list and Enter takes the first match.
    await fireEvent(screen.getByTestId('bie-unit-0'), 'focus');
    await fireEvent.changeText(screen.getByTestId('bie-unit-0'), 'sq');
    expect(screen.queryByTestId('bie-unit-0-opt-Nos')).toBeNull();
    expect(screen.getByTestId('bie-unit-0-opt-Sqm').props.accessibilityState).toMatchObject({ selected: true });
    await press('bie-unit-0', 'Escape'); // what was typed is taken back too
    expect(values()).toEqual(before);
    await fireEvent(screen.getByTestId('bie-unit-0'), 'focus');
    await fireEvent.changeText(screen.getByTestId('bie-unit-0'), 'sq');
    await enterTo('bie-unit-0', 'bie-rate-0');
    expect(screen.getByTestId('bie-unit-0').props.value).toBe('Sqm');
  });

  test('Supply + Installation: its own columns in order, then a new row', async () => {
    await render(<Entry format="supply_installation" />);
    await enterTo('bie-quantity-0', 'bie-unit-0');
    await enterTo('bie-unit-0', 'bie-supplyRate-0');
    await enterTo('bie-supplyRate-0', 'bie-installationRate-0');
    await press('bie-installationRate-0', 'Enter', { repeat: true }); // the key held down: no row
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(1);
    await press('bie-installationRate-0');
    expect(screen.getAllByTestId(/^bie-row-/)).toHaveLength(2);
    expect(lastFocused()).toBe('bie-itemCode-1');
  });
});

describe('the Tendering BOQ sheet', () => {
  const base = { projectId: 'p', billedQty: 0, overBoq: false, overBoqQty: 0, executedQty: 0, approvedQty: 0, variationQty: 0, variationAmount: 0, variationRemark: '', executionQty: 0, executionAmount: 0, executionRemark: '' };
  const lines = Array.from({ length: 10 }, (_, i) => ({ ...base, id: `l${i + 1}`, serialNo: String(i + 1), itemCode: `C-${i + 1}`, description: `Item ${i + 1}`, unit: 'Nos', quantity: 10 + i, rate: 100, amount: (10 + i) * 100, remarks: `note ${i + 1}` })) as unknown as BoqViewLine[];
  const summary = { tender: { qty: 0, amount: 0 }, variation: { qty: 0, amount: 0 }, revised: { qty: 0, amount: 0 }, execution: { qty: 0, amount: 0 }, remaining: { qty: 0, amount: 0 } } as BoqSummary;
  const wide = () => { const d = { width: 1366, height: 900, scale: 2, fontScale: 1 }; jest.requireActual('react-native').Dimensions.set({ window: d, screen: d }); };
  const input = () => screen.getByTestId('boqg-input');
  const at = () => input().props.accessibilityLabel as string;
  const enter = (more: Record<string, unknown> = {}) => fireEvent(input(), 'keyPress', key('Enter', more));

  test('from the middle of a 10-row BOQ: Enter goes right through the cells that take input, then to the next row; nothing is saved', async () => {
    wide();
    const commit = jest.fn(async () => undefined);
    const onPastEnd = jest.fn();
    await render(<BoqGroupedTable lines={lines} summary={summary} edit={{ canEdit: (_l, k) => k !== 'variationQty' && k !== 'variationRemark', commit, onPastEnd }} />);
    await fireEvent.press(screen.getByTestId('boqg-cell-5-quantity'));
    expect(at()).toBe('Tender Qty, Sr. No. 5');
    expect(input().props.value).toBe('14');
    await enter();
    expect(at()).toBe('Unit Price, Sr. No. 5');
    expect(input().props.value).toBe('100');
    await enter();
    expect(at()).toBe('BOQ No., Sr. No. 5'); // Total Amount is calculated: passed over
    await enter();
    expect(at()).toBe('Remarks, Sr. No. 5'); // so are the variation and execution columns
    expect(input().props.value).toBe('note 5');
    await enter();
    expect(at()).toBe('Sr. No., Sr. No. 6'); // the first cell of the next row
    await enter();
    expect(at()).toBe('Description, Sr. No. 6');
    expect(input().props.value).toBe('Item 6');
    expect(commit).not.toHaveBeenCalled(); // moving is not editing
    expect(onPastEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId('boqg-cell-5-quantity')).toHaveTextContent('14');
    expect(screen.getByTestId('boqg-cell-5-remarks')).toHaveTextContent('note 5');
    expect(screen.getAllByTestId(/^boqg-row-/)).toHaveLength(10);
  });

  test('the Unit cell opens the unit list; arrows and Enter save the chosen unit and move on; Enter alone saves nothing', async () => {
    wide();
    const commit = jest.fn(async () => undefined);
    await render(<BoqGroupedTable lines={lines} summary={summary} edit={{ canEdit: (_l, k) => k !== 'variationQty', commit }} />);
    await fireEvent.press(screen.getByTestId('boqg-cell-3-description'));
    await enter();
    expect(at()).toBe('Specification, Sr. No. 3');
    await enter();
    expect(at()).toBe('Unit, Sr. No. 3');
    await fireEvent(input(), 'focus'); // the cell takes the cursor as it opens
    expect(screen.getByTestId('boqg-input-opt-Nos').props.accessibilityState).toMatchObject({ selected: true });
    await enter(); // the unit that was there: nothing to save
    expect(at()).toBe('Tender Qty, Sr. No. 3');
    expect(commit).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('boqg-cell-3-unit'));
    await fireEvent(input(), 'focus');
    await fireEvent(input(), 'keyPress', key('ArrowUp')); // Nos -> Sqft
    await fireEvent(input(), 'keyPress', key('ArrowUp')); // -> Sqm
    await enter();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ id: 'l3' }), 'unit', 'Sqm');
    expect(at()).toBe('Tender Qty, Sr. No. 3'); // moved on once

    await fireEvent.press(screen.getByTestId('boqg-cell-4-unit'));
    await fireEvent(input(), 'focus');
    await fireEvent(input(), 'keyPress', key('ArrowDown'));
    await fireEvent(input(), 'keyPress', key('Escape')); // nothing chosen, the cell closes
    expect(screen.queryByTestId('boqg-input')).toBeNull();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('boqg-cell-4-unit')).toHaveTextContent('Nos');
  });

  test('the last cell of the last row asks for one new row, where the table adds rows; a changed cell is still saved on Enter', async () => {
    wide();
    const commit = jest.fn(async () => undefined);
    const onPastEnd = jest.fn();
    const view = await render(<BoqGroupedTable lines={lines} summary={summary} edit={{ canEdit: (_l, k) => k !== 'variationQty', commit, onPastEnd }} />);
    await fireEvent.press(screen.getByTestId('boqg-cell-10-remarks'));
    await enter({ repeat: true });
    expect(onPastEnd).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('boqg-cell-10-remarks'));
    await enter();
    expect(onPastEnd).toHaveBeenCalledTimes(1);
    expect(commit).not.toHaveBeenCalled();
    // Typing and Enter is the existing save of that one cell.
    await fireEvent.press(screen.getByTestId('boqg-cell-2-quantity'));
    await fireEvent.changeText(input(), '25');
    await enter();
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({ id: 'l2' }), 'quantity', '25');
    expect(at()).toBe('Unit Price, Sr. No. 2');
    // Tab and Shift+Enter keep what they did: Tab selects the next cell without opening it, Shift+Enter goes up.
    await fireEvent(input(), 'keyPress', key('Tab'));
    expect(screen.queryByTestId('boqg-input')).toBeNull();
    expect(screen.getByTestId('boqg-bar')).toHaveTextContent(/BOQ No\. · Sr\. 2/);
    await fireEvent.press(screen.getByTestId('boqg-cell-2-quantity'));
    await fireEvent(input(), 'keyPress', key('Enter', { shiftKey: true }));
    expect(screen.getByTestId('boqg-bar')).toHaveTextContent(/Tender Qty · Sr\. 1/);
    await view.unmount();

    // A table that does not add rows (an approved BOQ under revision): the end is the end.
    await render(<BoqGroupedTable lines={lines} summary={summary} edit={{ canEdit: (_l, k) => k !== 'variationQty', commit }} />);
    await fireEvent.press(screen.getByTestId('boqg-cell-10-remarks'));
    await enter();
    expect(screen.getAllByTestId(/^boqg-row-/)).toHaveLength(10);
  });
});

describe('material request grid', () => {
  const items = [
    { workOrderItemId: 'a', boqId: 'boq-1', boqNumber: 'BOQ-001', serialNo: '1', description: '25 mm conduit', unit: 'Mtr', boqQty: 100, requested: 0, approved: 0, balance: 80 },
    { workOrderItemId: 'b', boqId: 'boq-1', boqNumber: 'BOQ-001', serialNo: '2', description: '25 mm flexible conduit', unit: 'Mtr', boqQty: 50, requested: 0, approved: 0, balance: 10 },
  ];
  let latest: MrGridRow[] = [];
  function Grid({ initial }: { initial: MrGridRow[] }) {
    const [rows, setRows] = useState(initial);
    latest = rows;
    return <MrSpreadsheet items={items} value={rows} onChange={setRows} />;
  }
  const filled = (): MrGridRow => ({ ...newMrGridRow(), boqId: 'boq-1', workOrderItemId: 'b', specification: 'ISI', make: 'Polycab', qty: '5', remark: 'urgent' });

  test('Enter walks a filled row without changing it, uses the next row when there is one, and adds one row at the end', async () => {
    const first = filled();
    await render(<Grid initial={[first, newMrGridRow()]} />);
    await fireEvent(screen.getByTestId('mr-boq-1'), 'focus');
    await enterTo('mr-boq-1', 'mr-material-1'); // the BOQ that is there stays: the material is not reset
    expect(screen.getByTestId('mr-material-1-opt-b').props.accessibilityState).toMatchObject({ selected: true });
    await enterTo('mr-material-1', 'mr-spec-1');
    await enterTo('mr-spec-1', 'mr-make-1');
    await enterTo('mr-make-1', 'mr-qty-1');
    await enterTo('mr-qty-1', 'mr-remark-1');
    await enterTo('mr-remark-1', 'mr-boq-2'); // the next row exists: no row is added
    expect(latest).toHaveLength(2);
    expect(latest[0]).toEqual(first);

    await press('mr-remark-2'); // the last cell of the last row
    expect(latest).toHaveLength(3);
    expect(lastFocused()).toBe('mr-boq-3');
    expect(screen.getByTestId('mr-add-row')).toBeTruthy();
  });

  test('a suggestion that is highlighted is taken by Enter before moving on', async () => {
    await render(<Grid initial={[{ ...newMrGridRow(), boqId: 'boq-1' }]} />);
    await fireEvent(screen.getByTestId('mr-material-1'), 'focus');
    await fireEvent.changeText(screen.getByTestId('mr-material-1'), 'flex');
    expect(screen.queryByTestId('mr-material-1-opt-a')).toBeNull();
    await enterTo('mr-material-1', 'mr-spec-1');
    expect(latest[0].workOrderItemId).toBe('b');
  });
});

test('work done: Enter goes to the next item\'s quantity, changes nothing and adds nothing', async () => {
  const items = [{ id: 'i1', serialNo: '1', description: 'Split AC', unit: 'Nos', atSite: 5 }, { id: 'i2', serialNo: '2', description: 'Copper pipe', unit: 'Rmt', atSite: 60 }];
  await render(<WorkForm projectId="p1" items={items} orders={[]} onClose={jest.fn()} onSaved={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('usage-item-1'));
  await fireEvent.press(screen.getByTestId('usage-item-1-i1'));
  await fireEvent.changeText(screen.getByTestId('usage-qty-1'), '3');
  await fireEvent.press(screen.getByTestId('usage-more-item'));
  await fireEvent.press(screen.getByTestId('usage-item-2'));
  await fireEvent.press(screen.getByTestId('usage-item-2-i2'));
  await enterTo('usage-qty-1', 'usage-qty-2');
  const moves = focusSpy.mock.calls.length;
  await press('usage-qty-2'); // the last line: nowhere to go, and this form does not add lines by itself
  expect(focusSpy.mock.calls.length).toBe(moves);
  expect(screen.getByTestId('usage-qty-1').props.value).toBe('3');
  expect(screen.getAllByTestId(/^usage-line-/)).toHaveLength(2);
});
