import { useState } from 'react';
import { parseNumber, todayLocal } from '../../../shared/format';
import { Button } from '../../../shared/ui/Button';
import { ChoiceChips } from '../../../shared/ui/ChoiceChips';
import { ErrorBanner } from '../../../shared/ui/Banner';
import { Dialog } from '../../../shared/ui/Dialog';
import { FormGrid } from '../../../shared/ui/page';
import { SelectField } from '../../../shared/ui/SelectField';
import { TextField } from '../../../shared/ui/TextField';
import { inventoryApi } from '../api/inventoryApi';
import { DateBox } from '../blocks';
import type { Party, Tool } from '../types';

export type ToolMode = 'issue' | 'return' | 'repair' | 'repaired' | 'service' | 'missing' | 'damaged';
type Run = (key: string, fn: () => Promise<unknown>) => Promise<boolean>;
type Props = { tool: Tool; mode: ToolMode; projects: { value: string; label: string }[]; busy: string; problem: string; run: Run; setProblem: (m: string) => void; onClose: () => void };

const PARTY = [{ value: 'employee', label: 'Employee' }, { value: 'subcontractor', label: 'Contractor' }, { value: 'other', label: 'Other' }];
const AT_ISSUE = [{ value: 'good', label: 'Good' }, { value: 'fair', label: 'Fair' }, { value: 'needs_repair', label: 'Needs Repair' }];
const AT_RETURN = [...AT_ISSUE, { value: 'damaged', label: 'Broken' }];
const SERVICE = [{ value: 'service', label: 'Service' }, { value: 'calibration', label: 'Calibration' }, { value: 'repair', label: 'Repaired Here' }];
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const optDate = (v: string) => (v.trim() ? v.trim() : undefined);

// The form for one tool action: issue, return, send for repair, repaired, service record, lost or damaged.
export function ToolActionForm({ tool, mode, projects, busy, problem, run, setProblem, onClose }: Props) {
  const [kind, setKind] = useState<Party['kind']>('employee');
  const [name, setName] = useState('');
  const [condition, setCondition] = useState<string>(mode === 'issue' && ['good', 'fair', 'needs_repair'].includes(tool.condition) ? tool.condition : 'good');
  const [projectId, setProjectId] = useState(tool.holder?.projectId ?? '');
  const [date, setDate] = useState(todayLocal());
  const [due, setDue] = useState('');
  const [text, setText] = useState('');
  const [vendor, setVendor] = useState('');
  const [money, setMoney] = useState('');
  const [type, setType] = useState<'service' | 'calibration' | 'repair'>('service');
  const key = `${mode}-${tool.id}`;
  const done = (fn: () => Promise<unknown>) => run(key, fn).then((ok) => { if (ok) onClose(); });
  const amount = (): number | undefined | null => (money.trim() ? parseNumber(money) : undefined);

  const save = () => {
    if (!isDate(date) || (due && !isDate(due))) return setProblem('Check the date');
    const value = amount();
    if (value === null || (value !== undefined && value < 0)) return setProblem('Enter the amount in rupees');
    const project = projectId || undefined;
    if (mode === 'issue') {
      if (name.trim().length < 2) return setProblem('Write who takes the tool');
      return done(() => inventoryApi.issueTool(tool.id, { holder: { kind, name: name.trim() }, projectId: project, expectedReturn: optDate(due), condition: condition as 'good' | 'fair' | 'needs_repair' }));
    }
    if (mode === 'return') return done(() => inventoryApi.returnTool(tool.id, condition as 'good' | 'fair' | 'needs_repair' | 'damaged', { returnedAt: date, remarks: text.trim() || undefined }));
    if (mode === 'repair') return done(() => inventoryApi.sendForRepair(tool.id, { vendor: vendor.trim() || undefined, notes: text.trim() || undefined, date, projectId: project }));
    if (mode === 'repaired') return done(() => inventoryApi.markRepaired(tool.id, { cost: value, vendor: vendor.trim() || undefined, notes: text.trim() || undefined, date, nextDueDate: optDate(due), projectId: project }));
    if (mode === 'service') return done(() => inventoryApi.addMaintenance(tool.id, { type, cost: value, vendor: vendor.trim() || undefined, notes: text.trim() || undefined, date, nextDueDate: optDate(due), projectId: project }));
    if (text.trim().length < 3) return setProblem('Say what happened');
    const responsible = name.trim() ? { kind, name: name.trim() } : undefined;
    return done(() => inventoryApi.toolStatus(tool.id, mode, text.trim(), { responsible, recoveryAmount: value }));
  };

  const gone = mode === 'missing' || mode === 'damaged';
  const TITLE: Record<ToolMode, string> = { issue: 'Give Out', return: 'Tool Came Back', repair: 'Send For Repair', repaired: 'Back From Repair', service: 'Service Done', missing: 'Tool Is Lost', damaged: 'Tool Is Broken' };
  return (
    <Dialog title={`${TITLE[mode]}: ${tool.name}`} help={tool.holder ? `With ${tool.holder.name} now` : undefined} width={640} onClose={onClose} testID={`tool-form-${mode}`}
      footer={<><Button title="Cancel" variant="outline" onPress={onClose} /><Button title="Save" onPress={() => void save()} loading={busy === key} testID={mode === 'issue' ? 'tool-issue-save' : `tool-${mode}-save`} /></>}>
      {mode === 'service' ? <ChoiceChips label="What Was Done" options={SERVICE} value={type} onChange={(v) => setType(v as typeof type)} /> : null}
      {mode === 'issue' || gone ? <ChoiceChips label={mode === 'issue' ? 'Given To' : 'Who Is Responsible (Optional)'} options={PARTY} value={kind} onChange={(v) => setKind(v as Party['kind'])} testID="tool-party" /> : null}
      {mode === 'issue' || mode === 'return' ? <ChoiceChips label="Condition" options={mode === 'issue' ? AT_ISSUE : AT_RETURN} value={condition} onChange={setCondition} testID="tool-condition" /> : null}
      <FormGrid>
        {mode === 'issue' || gone ? <TextField label="Name" value={name} onChangeText={setName} placeholder={mode === 'issue' ? '' : tool.holder?.name ?? ''} testID={mode === 'issue' ? 'tool-holder' : 'tool-responsible'} /> : null}
        {['issue', 'repair', 'repaired', 'service'].includes(mode) && projects.length ? <SelectField label={mode === 'issue' ? 'Project' : 'Project That Pays'} options={[{ value: '', label: 'Office' }, ...projects]} value={projectId} onChange={setProjectId} testID="tool-project" /> : null}
        {mode !== 'issue' && !gone ? <DateBox label="Date" value={date} onChange={setDate} testID="tool-date" /> : null}
        {['issue', 'repaired', 'service'].includes(mode) ? <DateBox label={mode === 'issue' ? 'Back By' : 'Next Service'} value={due} onChange={setDue} testID="tool-due" /> : null}
        {['repair', 'repaired', 'service'].includes(mode) ? <TextField label="Repair Shop" value={vendor} onChangeText={setVendor} testID="tool-vendor" /> : null}
        {gone || mode === 'repaired' || mode === 'service' ? <TextField label={gone ? 'Amount To Recover ₹ (Optional)' : 'Cost ₹'} value={money} onChangeText={setMoney} keyboardType="decimal-pad" testID="tool-amount" /> : null}
      </FormGrid>
      {mode !== 'issue' ? <TextField label={gone ? 'What Happened' : 'Note'} value={text} onChangeText={setText} maxLength={300} testID="tool-text" /> : null}
      {problem ? <ErrorBanner message={problem} testID={`tool-problem-${tool.code}`} /> : null}
    </Dialog>
  );
}
