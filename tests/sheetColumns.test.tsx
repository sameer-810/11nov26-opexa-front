import { fireEvent, render, screen } from '@testing-library/react-native';
import { SheetColumns } from '../src/modules/import/SheetColumns';

const fields = [['description', 'Description'], ['unit', 'Unit'], ['supplyRate', 'Supply Price']].map(([key, label]) => ({ key, label, required: false }));
const columns = [{ col: 1, header: 'Item', field: '' }, { col: 2, header: 'UOM', field: 'unit' }];
const key = async (k: string) => fireEvent(screen.getByTestId('map-col-2'), 'keyDown', { nativeEvent: { key: k } });

describe('Upload column choice from the keyboard', () => {
  const onChange = jest.fn();
  beforeEach(async () => {
    onChange.mockClear();
    await render(<SheetColumns columns={columns} rows={[]} fields={fields} fieldOf={(c) => (c === 2 ? 'unit' : '')} onChange={onChange} />);
  });

  it('starts on the current choice, moves with the arrows and takes it with Enter', async () => {
    await key('ArrowDown');
    await key('ArrowDown');
    await key('Enter');
    expect(onChange).toHaveBeenCalledWith(2, 'supplyRate');
    expect(screen.queryByTestId('map-menu-2')).toBeNull();
  });

  // On the web the Enter key also arrives at onPress: it must not close what the key handler just opened.
  it('ignores the press that follows Enter on the web', async () => {
    await key('Enter');
    await fireEvent(screen.getByTestId('map-col-2'), 'press', { key: 'Enter' });
    expect(screen.getByTestId('map-menu-2')).toBeTruthy();
  });

  it('finds a choice by typing', async () => {
    await key('d');
    await key('Enter');
    expect(onChange).toHaveBeenCalledWith(2, 'description');
  });

  it('closes on Escape and on Tab without changing anything', async () => {
    for (const k of ['Escape', 'Tab']) {
      await key('ArrowDown');
      await key(k);
      expect(screen.queryByTestId('map-menu-2')).toBeNull();
    }
    expect(onChange).not.toHaveBeenCalled();
  });
});
