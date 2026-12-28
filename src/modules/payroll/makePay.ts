import { useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { errText } from '../inventory/ui';
import { payrollApi, type RunSummary } from './payrollApi';

const monthOf = (back: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
// Last month until its pay is made and finished, then this month.
export const monthToPay = (runs: RunSummary[]) => (runs.some((r) => r.month === monthOf(1) && r.status === 'finalized') ? monthOf(0) : monthOf(1));

// Makes the pay of a month from attendance, or opens the one that is already there.
export function useMakePay(navigation: Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>, runs: RunSummary[]) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const make = async (month: string) => {
    setError('');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return setError('Choose the month');
    setBusy(true);
    try {
      const id = runs.find((r) => r.month === month)?.id ?? (await payrollApi.createRun(month)).id;
      navigation.navigate('PayrollRun', { id });
    } catch (e) {
      setError(errText(e));
    }
    setBusy(false);
  };
  return { make, busy, error };
}
