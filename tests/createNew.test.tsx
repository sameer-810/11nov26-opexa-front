import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { projectApi } from '../src/modules/project/api/projectApi';
import { CreateNew } from '../src/modules/project/components/CreateNew';
import { downloadCsv } from '../src/shared/tableExport';

jest.mock('../src/modules/project/api/projectApi', () => ({ projectApi: { list: jest.fn() } }));
const list = projectApi.list as jest.Mock;

const project = (id: string, code: string, status = 'active') => ({ id, code, name: `Site ${code}`, clientName: 'C', status, siteAddress: null, clientPoNumber: null, poDate: null, location: null, geofenceRadiusM: 200, memberIds: [] });

test('from a general page it asks for the project, skipping closed ones', async () => {
  list.mockResolvedValue([project('p1', 'P-001'), project('p7', 'P-007'), project('p9', 'P-009', 'closed')]);
  const onGo = jest.fn();
  await render(<CreateNew title="+ Create BOQ" testID="cb" onGo={onGo} />);
  await fireEvent.press(screen.getByTestId('cb'));
  expect(await screen.findByTestId('cb-project-p7')).toBeTruthy();
  expect(screen.queryByTestId('cb-project-p9')).toBeNull();
  await fireEvent.press(screen.getByTestId('cb-project-p7'));
  expect(onGo).toHaveBeenCalledWith({ project: expect.objectContaining({ id: 'p7', code: 'P-007' }) });
});

test('from inside a project it uses that project without asking', async () => {
  list.mockResolvedValue([project('p1', 'P-001'), project('p7', 'P-007')]);
  const onGo = jest.fn();
  await render(<CreateNew title="+ Create BOQ" testID="cb" projectId="p7" onGo={onGo} />);
  await fireEvent.press(screen.getByTestId('cb'));
  await waitFor(() => expect(onGo).toHaveBeenCalledWith({ project: expect.objectContaining({ id: 'p7' }) }));
  expect(screen.queryByTestId('cb-picker')).toBeNull();
});

test('Excel export quotes commas and quotes', () => {
  const blobs: string[] = [];
  const OrigBlob = globalThis.Blob;
  globalThis.Blob = class { constructor(parts: string[]) { blobs.push(parts.join('')); } } as unknown as typeof Blob;
  downloadCsv('x.csv', { title: 't', head: ['Name', 'Note'], rows: [['A, B', 'say "hi"']] });
  globalThis.Blob = OrigBlob;
  expect(blobs[0]).toBe('﻿Name,Note\r\n"A, B","say ""hi"""');
});
