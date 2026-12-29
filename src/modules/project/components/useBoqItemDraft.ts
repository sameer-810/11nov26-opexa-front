import { useState } from 'react';
import { ApiError } from '../../../shared/api/apiClient';
import { parseNumber } from '../../../shared/format';
import { validateItemForm, type ItemErrors, type ItemForm } from '../project.validation';
import type { BoqFormat, BoqItemInput } from '../types';
import { convertsTo, useUnits } from '../../../shared/units';
import type { BoqLine } from './BoqTable';

type Options = { money?: boolean; initial?: BoqLine; format?: BoqFormat; suggestedSerial?: string; onSave: (input: BoqItemInput) => Promise<void> };

// The editable state of one BOQ line, shared by the add / edit panel and the inline row editor: validation and the
// payload sent to the server live here once.
export function useBoqItemDraft({ initial, format = 'sitc', suggestedSerial, onSave, money = true }: Options) {
  const split = format === 'supply_installation';
  const [form, setForm] = useState<ItemForm>({
    serialNo: initial?.serialNo ?? suggestedSerial ?? '',
    itemCode: initial?.itemCode ?? '',
    description: initial?.description ?? '',
    unit: initial?.unit ?? '',
    quantity: initial ? String(initial.quantity) : '',
    rate: initial?.rate != null ? String(initial.rate) : '',
    supplyRate: initial?.supplyRate != null ? String(initial.supplyRate) : '',
    installationRate: initial?.installationRate != null ? String(initial.installationRate) : '',
    remarks: initial?.remarks ?? '',
    specification: initial?.specification ?? '',
  });
  // A saved line whose unit changes to one of the same category: the server converts its quantity and rates.
  const converts = !!initial && convertsTo(useUnits(), initial.unit, form.unit);
  const [errors, setErrors] = useState<ItemErrors>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'delete'>('');

  const set = (k: keyof ItemForm) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    setError('');
    const found = validateItemForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy('save');
    try {
      await onSave({
        serialNo: form.serialNo.trim(),
        itemCode: form.itemCode.trim(),
        specification: form.specification.trim(),
        description: form.description.trim(),
        unit: form.unit.trim(),
        quantity: parseNumber(form.quantity) ?? 0,
        // Q18: split projects send supply + installation; the server keeps rate = their sum.
        // Without price access no rate is sent, so a saved rate stays as it is.
        ...(!money ? {} : split
          ? { supplyRate: parseNumber(form.supplyRate) ?? 0, installationRate: parseNumber(form.installationRate) ?? 0 }
          : { rate: parseNumber(form.rate) ?? 0 }),
        remarks: form.remarks.trim(),
        ...(converts ? { convertUnit: true } : {}),
      });
    } catch (e) {
      if (e instanceof ApiError) {
        const fe: ItemErrors = {};
        e.details.forEach((d) => {
          fe[d.field as keyof ItemForm] = d.message;
        });
        setErrors(fe);
        setError(e.message);
      } else setError('Something went wrong');
      setBusy('');
    }
  };

  return { form, set, errors, error, setError, busy, setBusy, save, split, converts };
}
