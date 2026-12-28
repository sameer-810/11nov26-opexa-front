export type Material = { id: string; code: string; name: string; unit: string; category: string | null; minStock: number; isActive: boolean; description?: string; specifications?: string; verification?: 'pending' | 'verified'; mergedInto?: string | null; conversions?: MaterialConversion[] };
// 1 of the material's own unit = factor of `unit`, for a unit of another category (a tile in Nos covering 2 Sqft).
export type MaterialConversion = { unit: string; factor: number };
export type MaterialInput = { name: string; unit: string; category?: string; minStock?: number; description?: string; specifications?: string; conversions?: MaterialConversion[] };
// Main store (Phase 4): store name + location name (what people pick), who manages it. label = "Location (Store name)".
export type Warehouse = { id: string; code: string; name: string; locationName: string; label: string; address: string; isCentral: boolean; managerIds: string[]; managers: { id: string; name: string }[]; isActive: boolean };
export type WarehouseInput = { name: string; locationName: string; code?: string; address?: string; managerIds?: string[]; isActive?: boolean };
// siteId: which site of the project, for site stock (Phase 3).
export type Location = { kind: 'warehouse' | 'site' | 'transit' | 'custody' | 'damaged'; id: string; siteId?: string | null; name: string };
// damaged: quantity in the warehouse's damaged holding area (Q16); never part of on hand or available.
export type StockRow = { materialId: string; code: string; name: string; unit: string; location: Location; onHand: number; reserved: number; available: number; damaged?: number; value?: number; avgRate?: number; minStock: number; reorderQty?: number; low: boolean; received?: number; issued?: number; consumed?: number; returned?: number; lastMovementAt?: string | null };
export type DamagedInput = { warehouseId: string; materialId: string; qty: number; reason: string; purchaseOrderId?: string };
export type LedgerRow = { id: string; txnNo: string; date: string; type: string; material: string | null; unit: string; qty: number; rate?: number; value?: number; location: Location; refType: string; refNo: string; refId?: string; projectId?: string | null; note: string };
export type TraceOrigin = { source: string; supplier: string; document: string; rate?: number | null; firstProject: string; qty: number };
export type TraceRow = { id: string; date: string; txnNo: string; type: string; projectId: string | null; project: string; location: Location; inQty: number; outQty: number; balance: number; rate?: number; value?: number; refType: string; refId: string; refNo: string; note: string; origins: TraceOrigin[] };
export type MaterialTrace = { material: { id: string; code: string; name: string; unit: string }; rows: TraceRow[]; projects: { id: string; name: string }[] };
export type AgeingRow = { materialId: string; warehouseId: string; material?: string; unit?: string; qty: number; d0_30: number; d31_90: number; d91_180: number; d180plus: number };
export type TransferLine = { id: string; materialId: string; name: string; unit: string; workOrderItemId: string | null; billable: boolean; qty: number; qtyDispatched: number; qtyReceived: number; qtyShort: number; qtyDamaged: number; qtyDisputed: number; qtyReturned: number; resolution: '' | Resolution; inTransit: number };
export type Resolution = 'site' | 'store' | 'write_off';
export type Receiver = { id: string; name: string; role: string; siteEngineer: boolean };
export type Transfer = { id: string; number: string; status: string; fromWarehouseId: string; to: { kind: 'warehouse' | 'site'; id: string }; reason: string; challanNo: string; gatePassNo: string; vehicleNo: string; dispatchedAt: string | null; createdAt: string; lines: TransferLine[]; issueNo: string; receiverId: string | null; discrepancy: { raisedAt: string; note: string; resolvedAt: string | null; remarks: string } | null };
// D2: an issue to an engineer waits for their acceptance; a rejected one is held until the store manager resolves it.
export type IssueStatus = 'pending_acceptance' | 'issued' | 'rejected' | 'closed';
export const ISSUE_STATUS = {
  pending_acceptance: { label: 'To Accept', tone: 'warning' },
  issued: { label: 'With Them', tone: 'info' },
  rejected: { label: 'Not Accepted', tone: 'danger' },
  closed: { label: 'Closed', tone: 'neutral' },
} as const;
export type Issue = { id: string; number: string; status: IssueStatus; from: { kind: string; id: string }; projectId: string | null; issuedTo: { kind: string; name: string; refId?: string | null; workOrderId?: string | null }; purpose: string; createdAt: string; rejectReason?: string; resolution?: string; lines: { id: string; name: string; unit: string; qty: number; qtyReturned: number; qtyConsumed: number; withHolder: number }[] };
export type Adjustment = { id: string; number: string; status: 'pending' | 'approved' | 'rejected'; location: { kind: string; id: string }; reason: string; createdAt: string; lines: { id: string; name: string; unit: string; bookQty: number; physicalQty: number; qty: number }[] };
export type ToolCondition = 'good' | 'fair' | 'needs_repair' | 'damaged' | 'missing' | 'scrapped';
export type Party = { kind: 'employee' | 'subcontractor' | 'other'; name: string; refId?: string };
export type Tool = {
  id: string; code: string; name: string; serialNo: string; category: string; condition: ToolCondition; status: 'available' | 'issued' | 'in_repair' | 'missing' | 'scrapped';
  nextServiceDue?: string | null; serviceDue?: boolean;
  holder: null | { kind: string; name: string; projectId: string | null; issuedAt: string; expectedReturn: string | null; returningAt?: string | null; conditionAtIssue?: string | null; overdue: boolean };
};
export type ProjectTools = { tools: Tool[]; returned: { id: string; code: string; name: string; person: string; date: string; condition: string }[] };
export type ToolMaintenance = { id: string; type: 'repair' | 'service' | 'calibration'; status: 'open' | 'done'; date: string; completedAt: string | null; vendor: string; cost: number; notes: string; nextDueDate: string | null; projectId: string | null; project: string | null; documentIds: string[] };
export type ToolHistory = Tool & {
  history: { action: string; holderName: string; condition: string; note: string; project: string | null; responsible: { kind: string; name: string } | null; recoveryAmount: number | null; by: string | null; date: string }[];
  maintenance: ToolMaintenance[];
};
// Physical verification (2F.4): system qty from the ledger at count start; variance = counted + damaged - system.
// rate = systemRate (location average, else the latest ledger rate), else the rate the counter entered (enteredRate).
export type CountLine = { id: string; materialId: string; code: string; name: string; unit: string; category: string; systemQty: number; rate: number; systemRate: number; enteredRate: number | null; countedQty: number | null; damagedQty: number; reason: string; variance: number | null; varianceValue: number | null; damagedValue: number };
export type StockCount = {
  id: string; number: string; status: 'open' | 'submitted' | 'approved' | 'rejected' | 'completed' | 'cancelled'; location: { kind: 'warehouse' | 'site'; id: string; name: string };
  countDate: string; countedBy: { id: string; name: string }; scope: { type: 'all' | 'category' | 'selected'; category: string; materialIds: string[] }; note: string; adjustmentId: string | null; createdAt: string;
  lines: CountLine[]; totals: { lines: number; counted: number; withVariance: number; shortValue: number; excessValue: number; netValue: number; damagedValue: number };
};
export type StockLevel = { id: string; materialId: string; location: { kind: 'warehouse' | 'site'; id: string }; minQty: number | null; reorderQty: number };
// Phase 9 product history (GET /inventory/materials/:id/history). Rates and values are absent for people who may not see money.
export type HistoryPo = { purchaseOrderId: string; number: string; date: string; status: string; projectId: string; project: string; supplier: { id: string; name: string; phone: string; email: string; gstin: string } | null; ordered: number; received: number; damaged: number; onTheWay: number; pending: number; rate?: number; value?: number };
export type HistoryLot = { lotId: string; projectId: string; lotNo: number; challanNo: string; dispatchDate: string; receivedAt: string | null; purchaseOrder: string; project: string; qty: number; qtyReceived: number | null; qtyDamaged: number | null };
export type HistoryChallan = { id: string; number: string; date: string; project: string; supplier: string; supplierChallanNo: string; qty: number; rate?: number; value?: number };
export type HistoryLp = { id: string; number: string; status: string; date: string; project: string; siteId: string | null; supplier: string; supplierContact: string; billNo: string; qty: number; qtyReceived: number | null; rate?: number; value?: number; paymentStatus: string; documents: number };
export type MaterialPrices = { material: { id: string; code: string; name: string; unit: string; brand: string; model: string }; rows: import('../procurement/types').PriceRow[]; similar: import('../procurement/types').PriceRow[]; summary: import('../procurement/types').PriceSummary };
export type MaterialHistory = {
  material: { id: string; code: string; name: string; unit: string; category: string; verification: string; boqItems: { id: string; project: string; serialNo: string; description: string }[] };
  totals: { orderedOnPo: number; receivedOnPo: number; purchasedLocally: number; receivedOnChallan: number; totalPurchased: number; pendingDeliveries: number; consumed: number; returned: number; damaged: number; transferredBetweenStores: number; onHand: number; available: number };
  stock: StockRow[]; purchaseOrders: HistoryPo[]; lots: HistoryLot[]; challans: HistoryChallan[]; localPurchases: HistoryLp[];
  usage: { where: string; qty: number }[]; transfers: { to: string; qty: number }[]; ledger: (Omit<LedgerRow, 'rate' | 'value'> & { rate?: number; value?: number })[];
};
