import type { Attachment } from '../requisition/types';

type Person = { id: string; name: string } | null;

export type ChallanLine = {
  id: string;
  requisitionLineId: string;
  serialNo: string;
  description: string;
  unit: string;
  specification: string;
  billable: boolean;
  qtyRequested: number;
  qtyApproved: number;
  deliveredBefore: number;
  qty: number;
  cumulative: number;
  pending: number;
  poQty: number;
  directQty: number;
  qtyRejected?: number;
  rejectReason?: string;
};

export type DeliveryChallan = {
  id: string;
  number: string;
  date: string;
  status: 'pending_confirmation' | 'active' | 'cancelled';
  projectId: string;
  projectName: string | null;
  projectCode: string | null;
  requisitionId: string;
  requisitionNumber: string | null;
  deliveryAddress: string;
  vendor: { id: string; name: string } | null;
  supplierName: string;
  vendorChallanNo: string;
  vehicleNo: string;
  remarks: string;
  challanType?: 'normal' | 'returnable';
  returnBy?: string | null;
  receivedByName: string;
  preparedBy: Person;
  confirmedBy: Person;
  confirmedAt: string | null;
  cancelledBy: Person;
  cancelledAt: string | null;
  cancelReason: string;
  createdAt: string;
  attachments: Attachment[];
  history: { action: 'created' | 'confirmed' | 'cancelled'; by: Person; at: string; comment: string }[];
  lines: ChallanLine[];
};

export type NewChallan = {
  requisitionId: string;
  vendorId?: string;
  supplierName?: string;
  vendorChallanNo?: string;
  vehicleNo?: string;
  remarks?: string;
  receivedByName?: string;
  challanType?: 'normal' | 'returnable';
  returnBy?: string;
  lines: { lineId: string; qty: number; rejectedQty?: number; rejectReason?: string }[];
};

export const CHALLAN_TYPES = [{ value: 'normal', label: 'Normal' }, { value: 'returnable', label: 'Returnable (goes back)' }];

// D4: a challan adds stock only once the store / PM confirms it.
export const CHALLAN_STATUS = {
  pending_confirmation: { label: 'Waiting for confirmation', tone: 'warning' },
  active: { label: 'Received', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
} as const;
