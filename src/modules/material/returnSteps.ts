import type { StripStep } from '../inventory/blocks';

const STEPS = [
  { label: 'Site Engineer Collects', sub: 'Tools and material left at site' }, { label: 'Return Challan Is Made', sub: 'By the project store' },
  { label: 'Main Store Counts', sub: 'The receiver marks what came' }, { label: 'Both Quantities Match', sub: 'Stock is added, history is kept' },
];
// How a return goes, with the step it is on now (-1: only shown as a guide).
export const returnSteps = (now = -1): StripStep[] => STEPS.map((s, i) => ({ ...s, state: i < now ? 'done' : i === now ? 'now' : 'later' }));
