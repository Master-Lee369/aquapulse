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

export type PurchaseCategory =
  | 'preforms'
  | 'caps'
  | 'labels'
  | 'shrink_film'
  | 'bottles'
  | 'cartons'
  | 'seals'
  | 'chemicals'
  | 'consumables'
  | 'other';

export type PurchaseStatus = 'ordered' | 'received' | 'paid' | 'cancelled';
export type PurchasePaymentMode = PaymentMode;

export interface PurchaseRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  inventoryItemId?: string | null;
  stockApplied: boolean;
  recordedBy: string;
  vendorName: string;
  vendorGstin?: string;
  invoiceNumber: string;
  itemCategory: PurchaseCategory;
  quantity: number;
  unitPrice: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentMode: PurchasePaymentMode;
  purchaseDate: string;
  status: PurchaseStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type InventoryCategory = 'raw_material' | 'packaging' | 'finished_goods' | 'spare_parts';
export type InventoryUnit = 'cases' | 'units' | 'kg' | 'liters' | 'rolls';

export interface InventoryItemRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  skuCode: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  quantityOnHand: number;
  reorderLevel: number;
  unitCost: number;
  createdAt?: string;
  updatedAt?: string;
}

export type StockMovementType = 'in' | 'out' | 'adjustment' | 'dispatch';

export interface StockMovementRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  inventoryItemId: string;
  batchId?: string | null;
  performedBy: string;
  movementType: StockMovementType;
  quantity: number;
  reason: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DashboardUnitBreakdown {
  unit: string;
  quantity: number;
  batches?: number;
  value?: number;
}

export interface DashboardData {
  scope: 'admin' | 'sub_brand_owner';
  timezone: 'Asia/Kolkata';
  cards: {
    todayProduction: {
      date: string;
      byUnit: DashboardUnitBreakdown[];
      batchCount: number;
      totalValue: number;
    };
    productionValue: {
      totalValue: number;
      batches: number;
      byUnit: DashboardUnitBreakdown[];
    };
    paymentsReceived: {
      totalAmount: number;
      count: number;
    };
    outstandingBalance: {
      totalAmount: number;
    };
    purchaseSpend: {
      totalSpend: number;
      paidSpend: number;
      balancePayable: number;
      count: number;
    } | null;
    lowStockCount: number | null;
  };
  charts: {
    productionTrend: Array<{
      date: string;
      totalValue: number;
      batches: number;
      bottles: number;
      cans: number;
      cases: number;
    }>;
    productWiseTotals: Array<{
      label: string;
      productType: string;
      unit: string;
      quantity: number;
      totalAmount: number;
      paidAmount: number;
      balanceAmount: number;
      batches: number;
    }>;
    subBrandComparison: Array<{
      subBrandId: string;
      name: string;
      totalAmount: number;
      paidAmount: number;
      balanceAmount: number;
      batches: number;
      bottles: number;
      cans: number;
      cases: number;
    }>;
    paymentTrend: Array<{
      date: string;
      amount: number;
      count: number;
    }>;
  };
}

export type ReportType = 'production' | 'payments' | 'purchases' | 'inventory' | 'statement';
export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';
export type ReportExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ReportColumn {
  key: string;
  label: string;
  format?: 'text' | 'currency' | 'number';
  align?: 'left' | 'right';
}

export interface ReportPayload {
  type: ReportType;
  title: string;
  companyName: string;
  companyGstin: string;
  timezone: 'Asia/Kolkata';
  period: ReportPeriod;
  startDateStr: string;
  endDateStr: string;
  subBrandId: string | null;
  subBrandName: string | null;
  filtersApplied: {
    status?: string;
    category?: string;
    search?: string;
    lowStockOnly?: boolean;
  };
  summary: Array<{
    label: string;
    value: string;
    numericValue?: number;
  }>;
  quantitiesByUnit: Array<{ unit: string; quantity: number }>;
  statementMeta?: {
    subBrandId: string;
    subBrandName: string;
    openingBalance: number;
    periodProductionValue: number;
    periodPaymentsReceived: number;
    closingBalance: number;
  };
  columns: ReportColumn[];
  rows: Array<Record<string, string | number>>;
}

export type NotificationType = 'payment_reminder' | 'low_stock' | 'payment_received';
export type NotificationSeverity = 'info' | 'warning' | 'error' | 'success';

export interface NotificationRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  userId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  relatedId?: string | null;
  read: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  companyId: string;
  subBrandId?: string | null;
  actorId?: string | null;
  actorRole: 'admin' | 'sub_brand_owner';
  actorName: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  ipAddress: string;
  createdAt: string;
}

export interface AuditLogUserOption {
  id: string;
  displayName: string;
  email: string;
  role: string;
}
