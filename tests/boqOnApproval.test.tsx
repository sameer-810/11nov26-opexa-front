import { render, screen } from '@testing-library/react-native';
import { BoqOnApproval } from '../src/modules/approval/components/BoqOnApproval';
import { projectApi } from '../src/modules/project/api/projectApi';

const boqView = jest.spyOn(projectApi, 'boqView');
beforeEach(() => boqView.mockResolvedValue({ boqFormat: 'sitc', lines: [] } as never));

test('a new BOQ approval says tendering and loads the tender BOQ', async () => {
  await render(<BoqOnApproval projectId="p1" d={{ kind: 'boq_baseline' }} />);
  expect(await screen.findByText('Tendering: the tender BOQ')).toBeTruthy();
  expect(boqView).toHaveBeenCalledWith('p1', undefined);
});

test('a change says variation and loads the BOQ it changes', async () => {
  await render(<BoqOnApproval projectId="p1" d={{ kind: 'boq_revision', boqId: 'b2', boqNumber: 'BOQ-002' }} />);
  expect(await screen.findByText('Variation: a change to addendum BOQ-002')).toBeTruthy();
  expect(boqView).toHaveBeenCalledWith('p1', 'b2');
});
