import { render, screen } from '@testing-library/react-native';
import { ApprovalDetails } from '../src/modules/approval/components/ApprovalDetails';
import type { ApprovalDetail } from '../src/modules/approval/api/approvalApi';

// The server leaves amounts out for people who may not see prices: no zero, NaN or money label in their place.
const details = [
  { kind: 'expense', category: 'Travel', employee: { id: 'e', name: 'Ravi' } },
  { kind: 'early_billing', slab: 'On delivery', reason: 'Client asked' },
  { kind: 'credit_note', party: 'Client', noteLines: [{ description: 'Duct', qty: 2 }] },
  { kind: 'supplier_selection', allocations: [{ description: 'Pipe', vendorName: 'Acme', qty: 3, unit: 'm', lowest: true }] },
  { kind: 'over_receipt', poNumber: 'PO-1', lotNo: 1, excess: [{ description: 'Valve', qty: 1, unit: 'nos', ordered: 4 }] },
  { kind: 'supplier_payment', vendor: { id: 'v', name: 'Acme' }, mode: 'neft', invoices: [{ supplierInvoiceId: 'i', invoiceNumber: 'B1', invoiceDate: null }] },
] as unknown as NonNullable<ApprovalDetail['details']>[];

test.each(details)('$kind shows no money when the amounts are left out', async (d) => {
  await render(<ApprovalDetails d={d} />);
  const out = JSON.stringify(screen.toJSON());
  expect(out).not.toMatch(/₹|NaN|undefined|Amount|Bill Now|Full Part|Before GST|Total/);
});
