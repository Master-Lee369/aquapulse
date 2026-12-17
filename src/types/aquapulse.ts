export type UserRole = 'plant_admin' | 'sub_brand_owner';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  companyId: string;
  subBrandId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  gstin: string;
  state: string;
  city: string;
  bisLicense: string;
  fssaiLicense: string;
  plantCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubBrand {
  id: string;
  companyId: string;
  ownerId: string;
  brandName: string;
  partnerContact: string;
  gstin: string;
  primarySku: string;
  monthlyQuotaCases: number;
  ratePerCase: number;
  status: 'active' | 'paused';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BatchStatus = 'qc_pending' | 'approved' | 'dispatched';

export interface ProductionBatch {
  id: string;
  companyId: string;
  ownerId: string;
  subBrandId: string;
  subBrandName: string;
  batchCode: string;
  sku: string;
  casesProduced: number;
  tdsPpm: number;
  phLevel: number;
  status: BatchStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupplyType = 'intra_state' | 'inter_state';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface GstInvoice {
  id: string;
  companyId: string;
  ownerId: string;
  subBrandId: string;
  invoiceNumber: string;
  buyerName: string;
  buyerGstin: string;
  supplyType: SupplyType;
  hsnCode: string;
  sku: string;
  cases: number;
  ratePerCase: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  status: InvoiceStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}
