export type UserRole = 'admin' | 'plant_admin' | 'sub_brand_owner';

export interface UserProfile {
  id?: string;
  uid: string;
  email?: string;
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
export type ProductType = '300ml' | '500ml' | '1L' | '20L';
export type ProductionUnit = 'bottles' | 'cans' | 'cases';

export interface ProductionBatch {
  id: string;
  companyId: string;
  ownerId: string;
  subBrandId: string;
  subBrandName: string;
  batchCode: string;
  productType?: ProductType;
  sku: string;
  quantity?: number;
  casesProduced: number;
  unit?: ProductionUnit;
  unitPrice?: number;
  totalAmount?: number;
  paidAmount?: number;
  balanceAmount?: number;
  productionDate?: string;
  productionTime?: string;
  notes?: string;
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

export type PaymentMode = 'upi' | 'neft' | 'rtgs' | 'cheque' | 'cash' | 'razorpay' | 'card';
export type PaymentStatus = 'pending' | 'cleared' | 'failed' | 'refunded';

export interface PaymentRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  invoiceId?: string | null;
  productionRecordId?: string | null;
  recordedBy: string;
  amount: number;
  mode: PaymentMode;
  referenceNumber: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: PaymentStatus;
  paidAt: string;
  createdAt?: unknown;
}
