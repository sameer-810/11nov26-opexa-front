import { api } from '../../../shared/api/apiClient';

export type OverviewProject = {
  id: string; code: string; name: string; clientName: string; status: string;
  boqValue: number; suppliedValue: number; installedValue: number; installedPct: number; localPurchaseValue: number;
  itemsPending: number; itemsOverBoq: number; lotsInTransit: number; lotsOverdue: number; openRequests: number;
};
export type Overview = {
  asOf: string;
  projects: { active: number; closing: number; closed: number };
  month: { purchaseValue: number; purchaseOrders: number; localPurchaseValue: number; localPurchases: number };
  material: { requestsAwaitingPo: number; requestsOverBoq: number; lotsInTransit: number; lotsLate: number; returnsPending: number; stockShortValue30d: number };
  totals: { boqValue: number; suppliedValue: number; installedValue: number };
  billing: {
    months: { month: string; billed: number; received: number }[];
    outstanding: number;
    recent: { id: string; number: string; date: string; client: string; project: string; total: number; status: 'paid' | 'part' | 'unpaid' }[];
  };
  projectRows: OverviewProject[];
  attention: { kind: string; title: string; link: string }[];
};

// P7: company cards and six-month series (limited to the person's projects when they do not see every project).
// billed is before GST; revenue is the same invoices with GST (an older server sends only that).
export type CompanyMonth = { month: string; billed?: number; expenses: number; purchases: number; revenue: number; subcontract: number; employee: number; stockIn: number; stockOut: number };
export type Company = {
  asOf: string; scope: 'company' | 'my-projects';
  cards: { projects: { total: number; active: number; closed: number }; clients: number; employees: number | null; subcontractors: number | null; pendingSubBills: { count: number; amount: number }; companyExpenses: number | null; projectExpenses: number; revenue: number; cost: number; profit: number; purchases?: { total: number }; approvals?: { pending: number; approved: number; rejected: number; sentBack: number }; vouchers?: { count: number; value: number } };
  months: CompanyMonth[];
  costComparison: { id: string; code: string; name: string; estimate: number; actual: number; contract: number; billed: number; overrun: boolean }[];
};

export const overviewApi = { get: () => api<Overview>('/dashboard/overview'), company: () => api<Company>('/dashboard/company') };
