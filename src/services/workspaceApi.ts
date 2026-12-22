import type {
  AuditLogRecord,
  AuditLogUserOption,
  BatchStatus,
  Company,
  DashboardData,
  GstInvoice,
  InventoryCategory,
  InventoryItemRecord,
  InventoryUnit,
  InvoiceStatus,
  NotificationRecord,
  NotificationType,
  PaymentMode,
  PaymentRecord,
  ProductType,
  ProductionBatch,
  ProductionUnit,
  PurchaseCategory,
  PurchasePaymentMode,
  PurchaseRecord,
  PurchaseStatus,
  ReportExportFormat,
  ReportPayload,
  ReportPeriod,
  ReportType,
  StockMovementRecord,
  StockMovementType,
  SubBrand,
  SupplyType,
  UserProfile,
} from '../types/aquapulse';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

interface ApiListResponse<T> {
  ok: boolean;
  items: T[];
  error?: string;
}

interface ApiItemResponse<T> {
  ok: boolean;
  item: T;
  error?: string;
}

async function parseJsonOrThrow<T extends { ok?: boolean; error?: string }>(res: Response): Promise<T> {
  let payload: T;
  try {
    payload = (await res.json()) as T;
  } catch {
    throw new Error(`Server returned an unexpected response (${res.status}).`);
  }
  if (!res.ok || payload.ok === false) {
    throw new Error(payload.error || `Request failed with status ${res.status}.`);
  }
  return payload;
}

async function timedFetch(url: string, init?: RequestInit): Promise<Response> {
  const startedAt = performance.now();
  const res = await fetch(url, init);
  const elapsed = Math.round((performance.now() - startedAt) * 10) / 10;
  console.info(`[DashboardTiming] ${url} -> ${res.status} (${elapsed}ms)`);
  return res;
}

export async function fetchWorkspaceData(): Promise<{
  subBrands: SubBrand[];
  batches: ProductionBatch[];
  invoices: GstInvoice[];
  payments: PaymentRecord[];
}> {
  const [sbRes, prodRes, invRes, payRes] = await Promise.all([
    timedFetch('/api/sub-brands', { credentials: 'include' }),
    timedFetch('/api/production-records', { credentials: 'include' }),
    timedFetch('/api/invoices', { credentials: 'include' }),
    timedFetch('/api/payments', { credentials: 'include' }),
  ]);

  const [sbData, prodData, invData, payData] = await Promise.all([
    parseJsonOrThrow<ApiListResponse<SubBrand>>(sbRes),
    parseJsonOrThrow<ApiListResponse<ProductionBatch>>(prodRes),
    parseJsonOrThrow<ApiListResponse<GstInvoice>>(invRes),
    parseJsonOrThrow<ApiListResponse<PaymentRecord>>(payRes),
  ]);

  return {
    subBrands: sbData.items,
    batches: prodData.items,
    invoices: invData.items,
    payments: payData.items,
  };
}

export async function createSubBrandApi(data: {
  brandName: string;
  partnerContact: string;
  gstin: string;
  primarySku: string;
  monthlyQuotaCases: number;
  ratePerCase: number;
}): Promise<SubBrand> {
  const res = await fetch('/api/sub-brands', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<SubBrand>>(res);
  return payload.item;
}

export async function toggleSubBrandStatusApi(
  subBrandId: string,
  status: 'active' | 'paused'
): Promise<SubBrand> {
  const res = await fetch(`/api/sub-brands/${encodeURIComponent(subBrandId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({ status }),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<SubBrand>>(res);
  return payload.item;
}

export async function createSubBrandOwnerApi(data: {
  subBrandId: string;
  displayName: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/sub-brand-owners', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<{ ok: boolean; user: UserProfile; error?: string }>(res);
  return payload.user;
}

export async function createProductionRecordApi(data: {
  subBrandId: string;
  batchCode: string;
  productType: ProductType;
  sku: string;
  quantity: number;
  unit: ProductionUnit;
  unitPrice: number;
  notes?: string;
  tdsPpm: number;
  phLevel: number;
}): Promise<ProductionBatch> {
  const res = await fetch('/api/production-records', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<ProductionBatch>>(res);
  return payload.item;
}

export async function updateProductionStatusApi(
  recordId: string,
  status: BatchStatus
): Promise<ProductionBatch> {
  const res = await fetch(`/api/production-records/${encodeURIComponent(recordId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({ status }),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<ProductionBatch>>(res);
  return payload.item;
}

export async function deleteProductionRecordApi(recordId: string): Promise<void> {
  const res = await fetch(`/api/production-records/${encodeURIComponent(recordId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: JSON_HEADERS,
  });
  await parseJsonOrThrow<{ ok: boolean; error?: string }>(res);
}

export async function createGstInvoiceApi(data: {
  subBrandId: string;
  invoiceNumber: string;
  buyerName: string;
  buyerGstin: string;
  supplyType: SupplyType;
  sku: string;
  cases: number;
  ratePerCase: number;
  status: InvoiceStatus;
}): Promise<GstInvoice> {
  const res = await fetch('/api/invoices', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<GstInvoice>>(res);
  return payload.item;
}

export async function updateInvoiceStatusApi(
  invoiceId: string,
  status: InvoiceStatus
): Promise<GstInvoice> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({ status }),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<GstInvoice>>(res);
  return payload.item;
}

export async function deleteInvoiceApi(invoiceId: string): Promise<void> {
  const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: JSON_HEADERS,
  });
  await parseJsonOrThrow<{ ok: boolean; error?: string }>(res);
}

export async function recordPaymentApi(data: {
  productionRecordId?: string;
  invoiceId?: string;
  subBrandId?: string;
  amount: number;
  mode: PaymentMode;
  referenceNumber: string;
  razorpayPaymentId?: string;
}): Promise<PaymentRecord> {
  const res = await fetch('/api/payments', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PaymentRecord>>(res);
  return payload.item;
}

export async function reversePaymentApi(paymentId: string): Promise<PaymentRecord> {
  const res = await fetch(`/api/payments/${encodeURIComponent(paymentId)}/reverse`, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({}),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PaymentRecord>>(res);
  return payload.item;
}

export async function updateCompanyApi(data: {
  name: string;
  gstin: string;
  state: string;
  city: string;
  bisLicense: string;
  fssaiLicense: string;
  plantCode: string;
}): Promise<Company> {
  const res = await fetch('/api/company', {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<{ ok: boolean; company: Company; error?: string }>(res);
  return payload.company;
}

export async function seedCompanySampleApi(): Promise<void> {
  const res = await fetch('/api/company/seed', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({}),
  });
  await parseJsonOrThrow<{ ok: boolean; error?: string }>(res);
}

export async function fetchAdminOpsData(): Promise<{
  purchases: PurchaseRecord[];
  inventoryItems: InventoryItemRecord[];
  stockMovements: StockMovementRecord[];
}> {
  const [purRes, invItemsRes, movRes] = await Promise.all([
    timedFetch('/api/purchases', { credentials: 'include' }),
    timedFetch('/api/inventory', { credentials: 'include' }),
    timedFetch('/api/inventory/movements', { credentials: 'include' }),
  ]);

  const [purData, invItemsData, movData] = await Promise.all([
    parseJsonOrThrow<ApiListResponse<PurchaseRecord>>(purRes),
    parseJsonOrThrow<ApiListResponse<InventoryItemRecord>>(invItemsRes),
    parseJsonOrThrow<ApiListResponse<StockMovementRecord>>(movRes),
  ]);

  return {
    purchases: purData.items,
    inventoryItems: invItemsData.items,
    stockMovements: movData.items,
  };
}

export async function createPurchaseApi(data: {
  vendorName: string;
  vendorGstin?: string;
  invoiceNumber: string;
  itemCategory: PurchaseCategory;
  quantity: number;
  unitPrice: number;
  gstAmount: number;
  paidAmount: number;
  paymentMode: PurchasePaymentMode;
  purchaseDate: string;
  subBrandId?: string;
  status?: PurchaseStatus;
  inventoryItemId?: string;
}): Promise<PurchaseRecord> {
  const res = await fetch('/api/purchases', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PurchaseRecord>>(res);
  return payload.item;
}

export async function updatePurchaseApi(
  purchaseId: string,
  data: {
    vendorName?: string;
    vendorGstin?: string;
    invoiceNumber?: string;
    itemCategory?: PurchaseCategory;
    quantity?: number;
    unitPrice?: number;
    gstAmount?: number;
    paidAmount?: number;
    paymentMode?: PurchasePaymentMode;
    purchaseDate?: string;
    subBrandId?: string;
    status?: 'ordered' | 'paid';
  }
): Promise<PurchaseRecord> {
  const res = await fetch(`/api/purchases/${encodeURIComponent(purchaseId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PurchaseRecord>>(res);
  return payload.item;
}

export async function receivePurchaseApi(
  purchaseId: string,
  inventoryItemId?: string
): Promise<{ item: PurchaseRecord; alreadyReceived: boolean }> {
  const res = await fetch(`/api/purchases/${encodeURIComponent(purchaseId)}/receive`, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(inventoryItemId ? { inventoryItemId } : {}),
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    alreadyReceived: boolean;
    item: PurchaseRecord;
    error?: string;
  }>(res);
  return { item: payload.item, alreadyReceived: Boolean(payload.alreadyReceived) };
}

export async function cancelPurchaseApi(purchaseId: string): Promise<PurchaseRecord> {
  const res = await fetch(`/api/purchases/${encodeURIComponent(purchaseId)}/cancel`, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({}),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PurchaseRecord>>(res);
  return payload.item;
}

export async function createInventoryItemApi(data: {
  skuCode: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  quantityOnHand: number;
  reorderLevel: number;
  unitCost: number;
  subBrandId?: string;
}): Promise<InventoryItemRecord> {
  const res = await fetch('/api/inventory', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<InventoryItemRecord>>(res);
  return payload.item;
}

export async function updateInventoryItemApi(
  itemId: string,
  data: {
    skuCode?: string;
    name?: string;
    category?: InventoryCategory;
    unit?: InventoryUnit;
    reorderLevel?: number;
    unitCost?: number;
    subBrandId?: string;
  }
): Promise<InventoryItemRecord> {
  const res = await fetch(`/api/inventory/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<InventoryItemRecord>>(res);
  return payload.item;
}

export async function recordStockMovementApi(
  itemId: string,
  data: {
    movementType: StockMovementType;
    quantity: number;
    reason: string;
  }
): Promise<{ item: InventoryItemRecord; movement: StockMovementRecord }> {
  const res = await fetch(`/api/inventory/${encodeURIComponent(itemId)}/movements`, {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    item: InventoryItemRecord;
    movement: StockMovementRecord;
    error?: string;
  }>(res);
  return { item: payload.item, movement: payload.movement };
}

export async function fetchDashboardApi(subBrandId?: string | null): Promise<DashboardData> {
  const qs = subBrandId ? `?subBrandId=${encodeURIComponent(subBrandId)}` : '';
  const res = await timedFetch(`/api/dashboard${qs}`, { credentials: 'include' });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    scope: 'admin' | 'sub_brand_owner';
    timezone: 'Asia/Kolkata';
    cards: DashboardData['cards'];
    charts: DashboardData['charts'];
    error?: string;
  }>(res);
  return {
    scope: payload.scope,
    timezone: payload.timezone,
    cards: payload.cards,
    charts: payload.charts,
  };
}

export interface ReportQueryParams {
  type: ReportType;
  period: ReportPeriod;
  startDate?: string;
  endDate?: string;
  subBrandId?: string;
  status?: string;
  category?: string;
  search?: string;
  lowStockOnly?: boolean;
}

function buildReportSearchParams(params: ReportQueryParams): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set('type', params.type);
  sp.set('period', params.period);
  if (params.period === 'custom') {
    if (params.startDate) sp.set('startDate', params.startDate);
    if (params.endDate) sp.set('endDate', params.endDate);
  }
  if (params.subBrandId) sp.set('subBrandId', params.subBrandId);
  if (params.status && params.status !== 'all') sp.set('status', params.status);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.lowStockOnly) sp.set('lowStockOnly', 'true');
  return sp;
}

export async function fetchReportApi(params: ReportQueryParams): Promise<ReportPayload> {
  const sp = buildReportSearchParams(params);
  const res = await fetch(`/api/reports?${sp.toString()}`, { credentials: 'include' });
  const payload = await parseJsonOrThrow<{ ok: boolean; report: ReportPayload; error?: string }>(res);
  return payload.report;
}

export async function downloadReportExportApi(
  params: ReportQueryParams,
  format: ReportExportFormat
): Promise<void> {
  const sp = buildReportSearchParams(params);
  sp.set('format', format);
  const res = await fetch(`/api/reports/export?${sp.toString()}`, { credentials: 'include' });
  if (!res.ok) {
    let message = `Export failed with status ${res.status}.`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) message = json.error;
    } catch {
      // Keep status message
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const cd = res.headers.get('content-disposition') || '';
  const match = /filename="([^"]+)"/.exec(cd);
  link.download = match ? match[1] : `AquaPulse_${params.type}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function fetchNotificationsApi(params?: {
  type?: NotificationType | 'all';
  unreadOnly?: boolean;
}): Promise<{ items: NotificationRecord[]; unreadCount: number }> {
  const sp = new URLSearchParams();
  if (params?.type && params.type !== 'all') sp.set('type', params.type);
  if (params?.unreadOnly) sp.set('unreadOnly', 'true');
  const qs = sp.toString();
  const res = await timedFetch(`/api/notifications${qs ? `?${qs}` : ''}`, {
    credentials: 'include',
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    items: NotificationRecord[];
    unreadCount: number;
    error?: string;
  }>(res);
  return { items: payload.items, unreadCount: payload.unreadCount };
}

export async function sendPaymentReminderApi(input: {
  productionRecordId: string;
  message?: string;
}): Promise<NotificationRecord> {
  const res = await fetch('/api/notifications/payment-reminders', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<NotificationRecord>>(res);
  return payload.item;
}

export async function markNotificationReadApi(
  id: string
): Promise<{ item: NotificationRecord; unreadCount: number }> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({}),
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    item: NotificationRecord;
    unreadCount: number;
    error?: string;
  }>(res);
  return { item: payload.item, unreadCount: payload.unreadCount };
}

export async function markAllNotificationsReadApi(
  type?: NotificationType | 'all'
): Promise<{ modifiedCount: number; unreadCount: number }> {
  const res = await fetch('/api/notifications/read-all', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify({ type: type || 'all' }),
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    modifiedCount: number;
    unreadCount: number;
    error?: string;
  }>(res);
  return { modifiedCount: payload.modifiedCount, unreadCount: payload.unreadCount };
}

export async function fetchAuditLogsApi(params?: {
  search?: string;
  actorId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ items: AuditLogRecord[]; users: AuditLogUserOption[] }> {
  const sp = new URLSearchParams();
  if (params?.search?.trim()) sp.set('search', params.search.trim());
  if (params?.actorId && params.actorId !== 'all') sp.set('actorId', params.actorId);
  if (params?.action && params.action !== 'all') sp.set('action', params.action);
  if (params?.startDate) sp.set('startDate', params.startDate);
  if (params?.endDate) sp.set('endDate', params.endDate);
  const qs = sp.toString();
  const res = await fetch(`/api/audit-logs${qs ? `?${qs}` : ''}`, {
    credentials: 'include',
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    items: AuditLogRecord[];
    users: AuditLogUserOption[];
    error?: string;
  }>(res);
  return { items: payload.items, users: payload.users };
}

export interface RazorpayConfigStatus {
  configured: boolean;
  keyId?: string;
  testMode: boolean;
  message?: string;
}

export interface RazorpayOrderPayload {
  configured: boolean;
  testMode: boolean;
  keyId: string;
  orderId: string;
  amountPaise: number;
  amountInr: number;
  currency: string;
  companyName: string;
  batchCode: string;
  subBrandName: string;
  prefill: {
    name: string;
    email: string;
  };
  item: PaymentRecord | null;
}

export async function fetchRazorpayConfigApi(): Promise<RazorpayConfigStatus> {
  const res = await fetch('/api/payments/razorpay/config', {
    credentials: 'include',
  });
  const payload = await parseJsonOrThrow<{
    ok: boolean;
    configured: boolean;
    keyId?: string;
    testMode: boolean;
    message?: string;
    error?: string;
  }>(res);
  return {
    configured: Boolean(payload.configured),
    keyId: payload.keyId,
    testMode: Boolean(payload.testMode),
    message: payload.message,
  };
}

export async function createRazorpayOrderApi(
  productionRecordId: string,
  amount?: number
): Promise<RazorpayOrderPayload> {
  const res = await fetch('/api/payments/razorpay/order', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(
      typeof amount === 'number' && Number.isFinite(amount)
        ? { productionRecordId, amount }
        : { productionRecordId }
    ),
  });
  return parseJsonOrThrow<RazorpayOrderPayload & { ok: boolean; error?: string }>(res);
}

export async function verifyRazorpayPaymentApi(data: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{
  item: PaymentRecord;
  productionRecord: ProductionBatch | null;
  idempotent: boolean;
  message: string;
}> {
  const res = await fetch('/api/payments/razorpay/verify', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  return parseJsonOrThrow<{
    ok: boolean;
    item: PaymentRecord;
    productionRecord: ProductionBatch | null;
    idempotent: boolean;
    message: string;
    error?: string;
  }>(res);
}

export async function markRazorpayPaymentFailedApi(data: {
  razorpay_order_id: string;
  reason?: string;
}): Promise<PaymentRecord> {
  const res = await fetch('/api/payments/razorpay/fail', {
    method: 'POST',
    credentials: 'include',
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
  const payload = await parseJsonOrThrow<ApiItemResponse<PaymentRecord>>(res);
  return payload.item;
}

