import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AquaPulseLogo } from '../components/AquaPulseLogo';
import { AuditLogView } from '../components/workspace/AuditLogView';
import { DashboardOverview } from '../components/workspace/DashboardOverview';
import { InvoicePreviewModal } from '../components/workspace/InvoicePreviewModal';
import { NotificationsView } from '../components/workspace/NotificationsView';
import { ReportsView } from '../components/workspace/ReportsView';
import {
  AddBatchModal,
  AddInvoiceModal,
  AddSubBrandModal,
  AssignSubBrandOwnerModal,
  InventoryItemModal,
  PayNowModal,
  PurchaseModal,
  ReceivePurchaseModal,
  RecordPaymentModal,
  StockMovementModal,
} from '../components/workspace/WorkspaceModals';
import {
  cancelPurchaseApi,
  createGstInvoiceApi,
  createInventoryItemApi,
  createProductionRecordApi,
  createPurchaseApi,
  createSubBrandApi,
  createSubBrandOwnerApi,
  deleteInvoiceApi,
  deleteProductionRecordApi,
  fetchDashboardApi,
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  receivePurchaseApi,
  recordPaymentApi,
  recordStockMovementApi,
  reversePaymentApi,
  seedCompanySampleApi,
  toggleSubBrandStatusApi,
  updateCompanyApi,
  updateInventoryItemApi,
  updateInvoiceStatusApi,
  updateProductionStatusApi,
  updatePurchaseApi,
} from '../services/workspaceApi';
import type {
  BatchStatus,
  Company,
  DashboardData,
  GstInvoice,
  InventoryItemRecord,
  InvoiceStatus,
  NotificationRecord,
  PaymentRecord,
  ProductionBatch,
  PurchaseCategory,
  PurchaseRecord,
  PurchaseStatus,
  StockMovementRecord,
  SubBrand,
  UserProfile,
  UserRole,
} from '../types/aquapulse';
import { formatInr, formatNumber, GSTIN_REGEX, PACKAGED_WATER_HSN } from '../utils/gst';

type NavTab =
  | 'overview'
  | 'production'
  | 'subbrands'
  | 'invoices'
  | 'purchases'
  | 'inventory'
  | 'reports'
  | 'notifications'
  | 'auditlog'
  | 'settings';

interface WorkspacePageProps {
  currentUser: UserProfile | null;
  profile: UserProfile;
  company: Company;
  subBrands: SubBrand[];
  batches: ProductionBatch[];
  invoices: GstInvoice[];
  payments: PaymentRecord[];
  purchases?: PurchaseRecord[];
  inventoryItems?: InventoryItemRecord[];
  stockMovements?: StockMovementRecord[];
  dashboard?: DashboardData | null;
  notifications?: NotificationRecord[];
  unreadNotifications?: number;
  onNotificationsChange?: (items: NotificationRecord[], unreadCount: number) => void;
  loadingData?: boolean;
  loadError?: string | null;
  isDemoMode: boolean;
  onRefreshWorkspace?: () => Promise<void>;
  onExitDemo?: () => void;
  onLogout?: () => Promise<void> | void;
  onDemoMutate?: {
    seed: () => void;
    setRole: (role: UserRole) => void;
    addSubBrand: (sb: Omit<SubBrand, 'id' | 'companyId' | 'ownerId' | 'status'>) => void;
    toggleSubBrand: (id: string, status: 'active' | 'paused') => void;
    addBatch: (b: Omit<ProductionBatch, 'id' | 'companyId' | 'ownerId' | 'status'>) => void;
    setBatchStatus: (id: string, status: BatchStatus) => void;
    deleteBatch: (id: string) => void;
    addInvoice: (inv: {
      subBrandId: string;
      invoiceNumber: string;
      buyerName: string;
      buyerGstin: string;
      supplyType: 'intra_state' | 'inter_state';
      sku: string;
      cases: number;
      ratePerCase: number;
      status: InvoiceStatus;
    }) => void;
    setInvoiceStatus: (id: string, status: InvoiceStatus) => void;
    deleteInvoice: (id: string) => void;
    updateCompany: (data: Omit<Company, 'id' | 'ownerId'>) => void;
  };
  onCompanyChange?: (company: Company) => void;
  initialTab?: NavTab;
}

export const WorkspacePage: React.FC<WorkspacePageProps> = ({
  currentUser,
  profile,
  company,
  subBrands,
  batches,
  invoices,
  payments,
  purchases = [],
  inventoryItems = [],
  stockMovements = [],
  dashboard = null,
  notifications = [],
  unreadNotifications = 0,
  onNotificationsChange,
  loadingData = false,
  loadError = null,
  isDemoMode,
  onRefreshWorkspace,
  onExitDemo,
  onLogout,
  onDemoMutate,
  onCompanyChange,
  initialTab = 'overview',
}) => {
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  // Filters
  const [batchSearch, setBatchSearch] = useState('');
  const [batchStatusFilter, setBatchStatusFilter] = useState<'all' | BatchStatus>('all');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [purchaseSearch, setPurchaseSearch] = useState('');
  const [purchaseStatusFilter, setPurchaseStatusFilter] = useState<'all' | PurchaseStatus>('all');
  const [purchaseCategoryFilter, setPurchaseCategoryFilter] = useState<'all' | PurchaseCategory>('all');
  const [inventorySearch, setInventorySearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Modals & operation feedback
  const [showAddSubBrand, setShowAddSubBrand] = useState(false);
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [paymentBatch, setPaymentBatch] = useState<ProductionBatch | null>(null);
  const [payNowBatch, setPayNowBatch] = useState<ProductionBatch | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [ownerSubBrandId, setOwnerSubBrandId] = useState<string | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<GstInvoice | null>(null);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseRecord | null>(null);
  const [receivingPurchase, setReceivingPurchase] = useState<PurchaseRecord | null>(null);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [editingInventoryItem, setEditingInventoryItem] = useState<InventoryItemRecord | null>(null);
  const [movementItem, setMovementItem] = useState<InventoryItemRecord | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ownerNotice, setOwnerNotice] = useState<string | null>(null);

  // Settings form state
  const [settingsName, setSettingsName] = useState(company.name);
  const [settingsGstin, setSettingsGstin] = useState(company.gstin);
  const [settingsCity, setSettingsCity] = useState(company.city);
  const [settingsState, setSettingsState] = useState(company.state);
  const [settingsBis, setSettingsBis] = useState(company.bisLicense);
  const [settingsFssai, setSettingsFssai] = useState(company.fssaiLicense);
  const [settingsPlantCode, setSettingsPlantCode] = useState(company.plantCode);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [previewAsSubBrand, setPreviewAsSubBrand] = useState(false);

  const sessionRole = isDemoMode ? profile.role : (currentUser?.role ?? profile.role);
  const isAccountAdmin = sessionRole === 'admin' || sessionRole === 'plant_admin';
  const isSubBrandView = isDemoMode
    ? profile.role === 'sub_brand_owner'
    : !isAccountAdmin || previewAsSubBrand;
  const canEdit = isDemoMode ? !isSubBrandView : isAccountAdmin && !isSubBrandView;
  const isOwnerSession = !isDemoMode && currentUser?.role === 'sub_brand_owner';

  useEffect(() => {
    if (!isDemoMode && !isAccountAdmin && previewAsSubBrand) {
      setPreviewAsSubBrand(false);
    }
  }, [isDemoMode, isAccountAdmin, previewAsSubBrand]);

  const activeSubBrandId = useMemo(() => {
    if (!isSubBrandView) return null;
    const ownerSubBrand = !isDemoMode && currentUser ? currentUser.subBrandId : profile.subBrandId;
    if (ownerSubBrand && subBrands.some((s) => s.id === ownerSubBrand)) {
      return ownerSubBrand;
    }
    return subBrands[0]?.id || null;
  }, [isSubBrandView, isDemoMode, currentUser, profile.subBrandId, subBrands]);

  const scopedBatches = useMemo(() => {
    if (!activeSubBrandId) return batches;
    return batches.filter((b) => b.subBrandId === activeSubBrandId);
  }, [batches, activeSubBrandId]);

  const scopedInvoices = useMemo(() => {
    if (!activeSubBrandId) return invoices;
    return invoices.filter((inv) => inv.subBrandId === activeSubBrandId);
  }, [invoices, activeSubBrandId]);

  const scopedSubBrands = useMemo(() => {
    if (!activeSubBrandId) return subBrands;
    return subBrands.filter((s) => s.id === activeSubBrandId);
  }, [subBrands, activeSubBrandId]);

  const [previewDashboard, setPreviewDashboard] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (!previewAsSubBrand || !isAccountAdmin || isDemoMode || !activeSubBrandId) {
      setPreviewDashboard(null);
      return;
    }
    let active = true;
    fetchDashboardApi(activeSubBrandId)
      .then((d) => {
        if (active) setPreviewDashboard(d);
      })
      .catch(() => {
        if (active) setPreviewDashboard(null);
      });
    return () => {
      active = false;
    };
  }, [previewAsSubBrand, isAccountAdmin, isDemoMode, activeSubBrandId]);

  const effectiveDashboard = previewAsSubBrand && previewDashboard ? previewDashboard : dashboard;

  const filteredBatches = useMemo(() => {
    return scopedBatches.filter((b) => {
      const matchesStatus = batchStatusFilter === 'all' || b.status === batchStatusFilter;
      const q = batchSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        b.batchCode.toLowerCase().includes(q) ||
        b.subBrandName.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [scopedBatches, batchStatusFilter, batchSearch]);

  const filteredInvoices = useMemo(() => {
    return scopedInvoices.filter((inv) => {
      const matchesStatus = invoiceStatusFilter === 'all' || inv.status === invoiceStatusFilter;
      const q = invoiceSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.buyerName.toLowerCase().includes(q) ||
        inv.buyerGstin.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [scopedInvoices, invoiceStatusFilter, invoiceSearch]);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      const matchesStatus = purchaseStatusFilter === 'all' || p.status === purchaseStatusFilter;
      const matchesCategory =
        purchaseCategoryFilter === 'all' || p.itemCategory === purchaseCategoryFilter;
      const q = purchaseSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.vendorName.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q) ||
        (p.vendorGstin || '').toLowerCase().includes(q);
      return matchesStatus && matchesCategory && matchesQuery;
    });
  }, [purchases, purchaseStatusFilter, purchaseCategoryFilter, purchaseSearch]);

  const lowStockCount = useMemo(
    () => inventoryItems.filter((item) => item.quantityOnHand <= item.reorderLevel).length,
    [inventoryItems]
  );

  const filteredInventory = useMemo(() => {
    return inventoryItems.filter((item) => {
      const isLow = item.quantityOnHand <= item.reorderLevel;
      if (lowStockOnly && !isLow) return false;
      const q = inventorySearch.trim().toLowerCase();
      return (
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.skuCode.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventoryItems, lowStockOnly, inventorySearch]);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryItemRecord>();
    for (const item of inventoryItems) {
      map.set(item.id, item);
    }
    return map;
  }, [inventoryItems]);

  const subBrandNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sb of subBrands) {
      map.set(sb.id, sb.brandName);
    }
    return map;
  }, [subBrands]);

  const runMutation = async (fn: () => Promise<void>) => {
    setActionError(null);
    try {
      await fn();
      await onRefreshWorkspace?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation failed. Please try again.');
    }
  };

  const handleSeedData = async () => {
    setSeeding(true);
    setActionError(null);
    try {
      if (isDemoMode && onDemoMutate) {
        onDemoMutate.seed();
      } else if (currentUser) {
        await seedCompanySampleApi();
        await onRefreshWorkspace?.();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to seed sample plant records.');
    } finally {
      setSeeding(false);
    }
  };

  const handleRoleSwitch = (nextRole: UserRole) => {
    if (isDemoMode && onDemoMutate) {
      onDemoMutate.setRole(nextRole);
    } else if (isAccountAdmin) {
      setPreviewAsSubBrand(nextRole === 'sub_brand_owner');
    }
    if (
      nextRole === 'sub_brand_owner' &&
      (activeTab === 'settings' ||
        activeTab === 'purchases' ||
        activeTab === 'inventory' ||
        activeTab === 'auditlog')
    ) {
      setActiveTab('overview');
    }
  };

  const scopedBellNotifications = useMemo(() => {
    if (!isSubBrandView) return notifications;
    return notifications.filter(
      (n) => n.type !== 'low_stock' && (!activeSubBrandId || n.subBrandId === activeSubBrandId)
    );
  }, [notifications, isSubBrandView, activeSubBrandId]);

  const effectiveUnreadCount = useMemo(() => {
    if (!isSubBrandView) return unreadNotifications;
    return scopedBellNotifications.filter((n) => !n.read).length;
  }, [isSubBrandView, unreadNotifications, scopedBellNotifications]);

  const handleBellMarkRead = async (id: string) => {
    try {
      await markNotificationReadApi(id);
      const refreshed = await fetchNotificationsApi();
      onNotificationsChange?.(refreshed.items, refreshed.unreadCount);
    } catch {
      // Ignore transient bell popover errors; full feedback shows in NotificationsView
    }
  };

  const handleBellMarkAllRead = async () => {
    try {
      await markAllNotificationsReadApi();
      const refreshed = await fetchNotificationsApi();
      onNotificationsChange?.(refreshed.items, refreshed.unreadCount);
    } catch {
      // Ignore transient bell popover errors
    }
  };

  const exportGstr1Csv = () => {
    const headers = [
      'Invoice Number',
      'Buyer Name',
      'Buyer GSTIN',
      'HSN',
      'Supply Type',
      'Cases',
      'Taxable Value (INR)',
      'CGST (INR)',
      'SGST (INR)',
      'IGST (INR)',
      'Total (INR)',
      'Status',
    ];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      `"${inv.buyerName.replace(/"/g, '""')}"`,
      inv.buyerGstin,
      inv.hsnCode,
      inv.supplyType,
      inv.cases,
      inv.taxableValue,
      inv.cgstAmount,
      inv.sgstAmount,
      inv.igstAmount,
      inv.totalAmount,
      inv.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${company.plantCode}_GSTR1_Invoices.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsNotice(null);
    const cleanGstin = settingsGstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(cleanGstin)) {
      setSettingsNotice('Please enter a valid 15-character GSTIN.');
      return;
    }
    const payload = {
      name: settingsName,
      gstin: cleanGstin,
      city: settingsCity,
      state: settingsState,
      bisLicense: settingsBis,
      fssaiLicense: settingsFssai,
      plantCode: settingsPlantCode,
    };
    if (isDemoMode && onDemoMutate) {
      onDemoMutate.updateCompany(payload);
      setSettingsNotice('Plant settings updated in preview workspace.');
    } else {
      try {
        const updated = await updateCompanyApi(payload);
        onCompanyChange?.(updated);
        setSettingsNotice('Plant settings saved to MongoDB Atlas.');
      } catch (err) {
        setSettingsNotice(err instanceof Error ? err.message : 'Failed to update plant settings.');
      }
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: string }> = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'production', label: 'Production & QC', icon: 'precision_manufacturing' },
    { id: 'subbrands', label: 'Sub-Brands', icon: 'water_bottle' },
    { id: 'invoices', label: 'GST Invoices', icon: 'receipt_long' },
    ...(canEdit
      ? [
          { id: 'purchases' as NavTab, label: 'Purchases', icon: 'shopping_cart' },
          { id: 'inventory' as NavTab, label: 'Inventory', icon: 'inventory_2' },
        ]
      : []),
    { id: 'reports', label: 'Reports', icon: 'analytics' },
    { id: 'notifications', label: 'Notifications', icon: 'notifications' },
    ...(canEdit ? [{ id: 'auditlog' as NavTab, label: 'Audit Log', icon: 'history' }] : []),
    ...(!isSubBrandView ? [{ id: 'settings' as NavTab, label: 'Plant Settings', icon: 'tune' }] : []),
  ];

  const activeSectionTitle = navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-mist text-on-surface flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-surface border-r border-border-subtle justify-between">
        <div>
          <div className="px-6 py-5 border-b border-border-subtle">
            <Link to="/landing" className="inline-flex">
              <AquaPulseLogo size="sm" />
            </Link>
            <div className="mt-4 space-y-0.5">
              <p className="text-sm font-semibold text-deep-teal truncate">{company.name}</p>
              <p className="font-mono text-xs text-muted">{company.gstin}</p>
            </div>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-light-aqua/60 text-deep-teal font-semibold'
                      : 'text-muted hover:bg-mist hover:text-deep-teal'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.id === 'notifications' && effectiveUnreadCount > 0 && (
                    <span className="ml-auto rounded-full bg-deep-teal text-on-deep-teal px-2 py-0.5 text-[10px] font-mono font-semibold tabular-nums">
                      {effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-border-subtle space-y-3">
          {(isDemoMode || (isAccountAdmin && currentUser?.role !== 'sub_brand_owner')) && (
            <div className="rounded-card bg-mist p-3 space-y-2">
              <p className="text-xs font-semibold text-deep-teal">Preview as sub-brand</p>
              <div className="grid grid-cols-2 gap-1 bg-surface p-1 rounded-md border border-border-subtle">
                <button
                  type="button"
                  onClick={() => handleRoleSwitch(isDemoMode ? 'plant_admin' : 'admin')}
                  className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    !isSubBrandView
                      ? 'bg-deep-teal text-on-deep-teal'
                      : 'text-muted hover:text-deep-teal'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('sub_brand_owner')}
                  className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSubBrandView
                      ? 'bg-deep-teal text-on-deep-teal'
                      : 'text-muted hover:text-deep-teal'
                  }`}
                >
                  Sub-Brand
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-deep-teal truncate">{profile.displayName}</p>
              <p className="text-[11px] text-muted truncate">
                {isDemoMode ? 'Demo Mode (Not Saved)' : 'MongoDB Synced'}
              </p>
            </div>
            {isDemoMode && onExitDemo ? (
              <button
                type="button"
                onClick={onExitDemo}
                className="text-xs font-semibold text-deep-teal hover:underline shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onLogout?.()}
                className="text-xs font-semibold text-deep-teal hover:underline shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-deep-teal-deepest/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-surface h-full flex flex-col justify-between p-4 border-r border-border-subtle">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <AquaPulseLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1 text-muted hover:text-deep-teal"
                  aria-label="Close menu"
                >
                  <span className="material-symbols-outlined text-xl">close</span>
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium ${
                      activeTab === item.id ? 'bg-light-aqua/60 text-deep-teal font-semibold' : 'text-muted'
                    }`}
                  >
                    <span className="material-symbols-outlined text-lg">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="border-t border-border-subtle pt-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-deep-teal">{profile.displayName}</span>
              <button
                type="button"
                onClick={() => (isDemoMode && onExitDemo ? onExitDemo() : void onLogout?.())}
                className="text-xs font-semibold text-deep-teal underline"
              >
                {isDemoMode ? 'Sign In' : 'Sign Out'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-surface border-b border-border-subtle px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md border border-border-subtle text-deep-teal"
            >
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                menu
              </span>
            </button>
            <div className="min-w-0">
              <p className="text-xs text-muted truncate">
                {company.name} / {isSubBrandView ? 'Sub-Brand Owner Portal (Read-Only)' : 'Plant Admin Console'}
                {isDemoMode ? ' · Demo Mode' : ''}
              </p>
              <h1 className="font-headline text-xl font-semibold text-deep-teal truncate">
                {activeSectionTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isDemoMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((prev) => !prev)}
                  aria-label="Notifications"
                  aria-expanded={bellOpen}
                  className="relative p-2 rounded-full border border-border-subtle bg-surface text-deep-teal hover:bg-mist cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg block" aria-hidden="true">
                    notifications
                  </span>
                  {effectiveUnreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-deep-teal text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                      {effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-panel bg-surface border border-border-subtle shadow-xl z-40 overflow-hidden">
                    <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2">
                      <div>
                        <p className="font-headline text-xs font-semibold text-deep-teal">
                          Notifications
                        </p>
                        <p className="text-[11px] text-muted">{effectiveUnreadCount} unread</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {effectiveUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleBellMarkAllRead()}
                            className="text-[11px] font-semibold text-deep-teal hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            setActiveTab('notifications');
                          }}
                          className="text-[11px] font-semibold text-deep-teal hover:underline cursor-pointer"
                        >
                          View all
                        </button>
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
                      {scopedBellNotifications.slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 space-y-1 ${n.read ? 'bg-surface' : 'bg-light-aqua/20'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-deep-teal truncate">{n.title}</p>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => void handleBellMarkRead(n.id)}
                                className="text-[11px] font-semibold text-deep-teal hover:underline shrink-0 cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-on-surface line-clamp-2">{n.message}</p>
                        </div>
                      ))}
                      {scopedBellNotifications.length === 0 && (
                        <p className="px-4 py-6 text-center text-xs text-muted">
                          No notifications yet.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {canEdit && activeTab === 'production' && (
              <button
                type="button"
                onClick={() => setShowAddBatch(true)}
                disabled={subBrands.length === 0}
                className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                + Log Batch
              </button>
            )}
            {canEdit && activeTab === 'subbrands' && (
              <button
                type="button"
                onClick={() => setShowAddSubBrand(true)}
                className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
              >
                + Add Sub-Brand
              </button>
            )}
            {canEdit && (activeTab === 'overview' || activeTab === 'invoices') && (
              <button
                type="button"
                onClick={() => setShowAddInvoice(true)}
                disabled={subBrands.length === 0}
                className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                + New GST Invoice
              </button>
            )}
            {canEdit && !isDemoMode && activeTab === 'purchases' && (
              <button
                type="button"
                onClick={() => {
                  setEditingPurchase(null);
                  setShowPurchaseModal(true);
                }}
                className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
              >
                + New Purchase
              </button>
            )}
            {canEdit && !isDemoMode && activeTab === 'inventory' && (
              <button
                type="button"
                onClick={() => {
                  setEditingInventoryItem(null);
                  setShowInventoryModal(true);
                }}
                className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
              >
                + Add Inventory Item
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
          {isDemoMode && (
            <div className="rounded-card bg-surface border border-border-subtle px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-deep-teal font-medium">
                Sample Plant Demo Mode — changes stay in browser memory only and are not written to MongoDB Atlas.
              </span>
              {onExitDemo && (
                <button
                  type="button"
                  onClick={onExitDemo}
                  className="font-semibold text-deep-teal underline cursor-pointer"
                >
                  Exit Demo &amp; Sign In
                </button>
              )}
            </div>
          )}

          {loadError && (
            <div
              className="rounded-card bg-error/10 border border-error/30 px-5 py-3.5 flex items-center justify-between gap-4 text-xs text-error"
              role="alert"
            >
              <span>{loadError}</span>
              {onRefreshWorkspace && (
                <button
                  type="button"
                  onClick={() => void onRefreshWorkspace()}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {actionError && (
            <div
              className="rounded-card bg-error/10 border border-error/30 px-5 py-3 flex items-center justify-between gap-4 text-xs text-error"
              role="alert"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {ownerNotice && (
            <div
              className="rounded-card bg-mist border border-border-subtle px-5 py-3 flex items-center justify-between gap-4 text-xs text-deep-teal"
              role="status"
            >
              <span>{ownerNotice}</span>
              <button
                type="button"
                onClick={() => setOwnerNotice(null)}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {checkoutNotice && (
            <div
              className={`rounded-card border px-5 py-3 flex items-center justify-between gap-4 text-xs font-medium ${
                checkoutNotice.kind === 'success'
                  ? 'bg-success/10 border-success/30 text-success'
                  : 'bg-error/10 border-error/30 text-error'
              }`}
              role="status"
            >
              <span>{checkoutNotice.text}</span>
              <button
                type="button"
                onClick={() => setCheckoutNotice(null)}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingData && subBrands.length === 0 && batches.length === 0 && invoices.length === 0 && (
            <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
              Loading bottling plant records from MongoDB Atlas...
            </div>
          )}

          {/* Empty Onboarding Banner when no sub-brands/batches exist */}
          {!loadingData && !loadError && subBrands.length === 0 && (
            <div className="rounded-panel bg-surface border border-border-subtle p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <h2 className="font-headline text-xl font-semibold text-deep-teal">
                  Your bottling plant workspace is ready
                </h2>
                <p className="text-sm text-muted max-w-xl">
                  {canEdit
                    ? `Add your first OEM sub-brand partner to start logging batches and issuing HSN ${PACKAGED_WATER_HSN} GST invoices, or load sample Sahyadri Waters records.`
                    : 'No records are assigned to your sub-brand yet. Ask your Plant Admin to log production or assign your sub-brand.'}
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSeedData()}
                    disabled={seeding}
                    className="rounded-full bg-deep-teal text-on-deep-teal px-5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer hover:bg-deep-teal-dark transition-colors disabled:opacity-60"
                  >
                    {seeding ? 'Loading records...' : 'Load Sample Plant Data'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddSubBrand(true)}
                    className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer hover:opacity-90"
                  >
                    + Add Sub-Brand
                  </button>
                </div>
              )}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <DashboardOverview
              dashboard={effectiveDashboard}
              loading={loadingData}
              error={loadError}
              onRetry={onRefreshWorkspace}
              scopedBatches={scopedBatches}
              onViewProduction={() => setActiveTab('production')}
              onViewInventory={canEdit ? () => setActiveTab('inventory') : undefined}
              showAdminOpsCards={canEdit}
              isDemoMode={isDemoMode}
            />
          )}

          {/* PRODUCTION & QC TAB */}
          {activeTab === 'production' && (
            <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
              <div className="p-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="search"
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  placeholder="Search batch code, sub-brand, or SKU..."
                  className="w-full sm:w-72 rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                />
                <div className="flex items-center gap-1 p-1 bg-mist rounded-lg overflow-x-auto">
                  {(['all', 'qc_pending', 'approved', 'dispatched'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setBatchStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                        batchStatusFilter === status
                          ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                          : 'text-muted hover:text-deep-teal'
                      }`}
                    >
                      {status === 'all'
                        ? 'All'
                        : status === 'qc_pending'
                        ? 'QC Pending'
                        : status === 'approved'
                        ? 'Approved'
                        : 'Dispatched'}
                    </button>
                  ))}
                </div>
              </div>

              {filteredBatches.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle text-xs text-muted bg-mist/40">
                        <th className="py-3 px-4 font-medium">Batch Code</th>
                        <th className="py-3 px-4 font-medium">Sub-Brand / SKU</th>
                        <th className="py-3 px-4 font-medium text-right">Quantity</th>
                        <th className="py-3 px-4 font-medium text-right">Total</th>
                        <th className="py-3 px-4 font-medium text-right">Paid</th>
                        <th className="py-3 px-4 font-medium text-right">Balance</th>
                        <th className="py-3 px-4 font-medium text-right">TDS / pH</th>
                        <th className="py-3 px-4 font-medium">QC State</th>
                        {(canEdit || isOwnerSession) && (
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle text-sm">
                      {filteredBatches.map((b) => {
                        const qty = b.quantity ?? b.casesProduced;
                        const totalAmt = b.totalAmount ?? 0;
                        const paidAmt = b.paidAmount ?? 0;
                        const balanceAmt = b.balanceAmount ?? Math.max(0, totalAmt - paidAmt);
                        return (
                          <tr key={b.id} className="hover:bg-mist/30 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-deep-teal whitespace-nowrap">
                              {b.batchCode}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-on-surface">{b.subBrandName}</p>
                              <p className="text-xs text-muted">
                                {b.sku}
                                {b.productType ? ` · ${b.productType}` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                              {formatNumber(qty)} {b.unit || 'cases'}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                              {formatInr(totalAmt)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap text-success">
                              {formatInr(paidAmt)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap font-semibold text-deep-teal">
                              {formatInr(balanceAmt)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                              {b.tdsPpm} · {b.phLevel}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  b.status === 'dispatched'
                                    ? 'text-success'
                                    : b.status === 'approved'
                                    ? 'text-deep-teal'
                                    : 'text-warning'
                                }`}
                              >
                                <span className="material-symbols-outlined text-base" aria-hidden="true">
                                  {b.status === 'dispatched'
                                    ? 'local_shipping'
                                    : b.status === 'approved'
                                    ? 'verified'
                                    : 'science'}
                                </span>
                                <span>
                                  {b.status === 'qc_pending'
                                    ? 'QC Pending'
                                    : b.status === 'approved'
                                    ? 'Approved'
                                    : 'Dispatched'}
                                </span>
                              </span>
                            </td>
                            {(canEdit || isOwnerSession) && (
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                                {isOwnerSession && totalAmt > 0 && balanceAmt > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCheckoutNotice(null);
                                      setPayNowBatch(b);
                                    }}
                                    className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-3.5 py-1 text-xs font-semibold hover:opacity-90 cursor-pointer"
                                  >
                                    Pay now
                                  </button>
                                )}
                                {canEdit && !isDemoMode && totalAmt > 0 && balanceAmt > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setPaymentBatch(b)}
                                    className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                  >
                                    Record Payment
                                  </button>
                                )}
                                {canEdit && b.status === 'qc_pending' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isDemoMode && onDemoMutate
                                        ? onDemoMutate.setBatchStatus(b.id, 'approved')
                                        : void runMutation(() => updateProductionStatusApi(b.id, 'approved').then(() => undefined))
                                    }
                                    className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                  >
                                    Approve QC
                                  </button>
                                )}
                                {canEdit && b.status === 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isDemoMode && onDemoMutate
                                        ? onDemoMutate.setBatchStatus(b.id, 'dispatched')
                                        : void runMutation(() => updateProductionStatusApi(b.id, 'dispatched').then(() => undefined))
                                    }
                                    className="text-xs font-semibold text-success hover:underline cursor-pointer"
                                  >
                                    Dispatch
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isDemoMode && onDemoMutate
                                        ? onDemoMutate.deleteBatch(b.id)
                                        : void runMutation(() => deleteProductionRecordApi(b.id))
                                    }
                                    className="text-xs font-medium text-error hover:underline cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12 text-center space-y-3">
                  <p className="text-sm text-muted">No production batches match your current filter.</p>
                  {canEdit && subBrands.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddBatch(true)}
                      className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Log First Batch
                    </button>
                  )}
                </div>
              )}

              {!isDemoMode && payments.length > 0 && (
                <div className="border-t border-border-subtle">
                  <div className="px-4 py-3 bg-mist/40 flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-deep-teal">Recorded Payments</h3>
                    <span className="text-xs text-muted">{payments.length} entries</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border-subtle text-xs text-muted">
                          <th className="py-2.5 px-4 font-medium">Reference</th>
                          <th className="py-2.5 px-4 font-medium">Mode</th>
                          <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                          {canEdit && <th className="py-2.5 px-4 font-medium text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle text-xs">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 px-4 font-mono text-deep-teal">{p.referenceNumber}</td>
                            <td className="py-2.5 px-4 uppercase text-muted">{p.mode}</td>
                            <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                              {formatInr(p.amount)}
                            </td>
                            <td className="py-2.5 px-4 capitalize font-semibold">
                              <span
                                className={
                                  p.status === 'cleared'
                                    ? 'text-success'
                                    : p.status === 'pending'
                                    ? 'text-warning'
                                    : 'text-error'
                                }
                              >
                                {p.status}
                              </span>
                            </td>
                            {canEdit && (
                              <td className="py-2.5 px-4 text-right">
                                {p.status === 'cleared' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runMutation(() => reversePaymentApi(p.id).then(() => undefined))
                                    }
                                    className="text-xs font-medium text-error hover:underline cursor-pointer"
                                  >
                                    Reverse
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-BRANDS TAB */}
          {activeTab === 'subbrands' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scopedSubBrands.length > 0 ? (
                scopedSubBrands.map((sb) => {
                  const produced = scopedBatches
                    .filter((b) => b.subBrandId === sb.id)
                    .reduce((acc, b) => acc + (b.quantity ?? b.casesProduced), 0);
                  const pct = Math.min(100, Math.round((produced / sb.monthlyQuotaCases) * 100));
                  return (
                    <div
                      key={sb.id}
                      className="rounded-panel bg-surface border border-border-subtle p-6 flex flex-col justify-between space-y-5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h2 className="font-headline text-lg font-semibold text-deep-teal">
                            {sb.brandName}
                          </h2>
                          <p className="text-xs text-muted mt-0.5">
                            {sb.partnerContact} · {sb.primarySku}
                          </p>
                          <p className="font-mono text-xs text-muted mt-1">GSTIN: {sb.gstin}</p>
                        </div>
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => {
                              const nextStatus = sb.status === 'active' ? 'paused' : 'active';
                              if (isDemoMode && onDemoMutate) {
                                onDemoMutate.toggleSubBrand(sb.id, nextStatus);
                              } else {
                                void runMutation(() =>
                                  toggleSubBrandStatusApi(sb.id, nextStatus).then(() => undefined)
                                );
                              }
                            }}
                            className={`text-xs font-semibold px-3 py-1 rounded-md border cursor-pointer whitespace-nowrap ${
                              sb.status === 'active'
                                ? 'border-success/30 text-success bg-success/5'
                                : 'border-warning/30 text-warning bg-warning/5'
                            }`}
                          >
                            {sb.status === 'active' ? 'Active' : 'Paused'}
                          </button>
                        ) : (
                          <span
                            className={`text-xs font-semibold px-3 py-1 rounded-md border whitespace-nowrap ${
                              sb.status === 'active'
                                ? 'border-success/30 text-success bg-success/5'
                                : 'border-warning/30 text-warning bg-warning/5'
                            }`}
                          >
                            {sb.status === 'active' ? 'Active' : 'Paused'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted">Monthly Quota Utilization</span>
                          <span className="font-mono tabular-nums font-medium text-deep-teal">
                            {formatNumber(produced)} / {formatNumber(sb.monthlyQuotaCases)} cases ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-mist overflow-hidden">
                          <div
                            className="h-full bg-vibrant-aqua transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-xs gap-3">
                        <div>
                          <span className="text-muted">Rate: </span>
                          <span className="font-mono tabular-nums font-semibold text-deep-teal">
                            {formatInr(sb.ratePerCase)} / case
                          </span>
                        </div>
                        {!isDemoMode && canEdit && (
                          <button
                            type="button"
                            onClick={() => setOwnerSubBrandId(sb.id)}
                            className="text-xs font-semibold text-deep-teal hover:underline whitespace-nowrap cursor-pointer"
                          >
                            + Create Owner Login
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="md:col-span-2 rounded-panel bg-surface border border-border-subtle p-12 text-center space-y-3">
                  <p className="text-sm text-muted">No OEM sub-brands registered under this plant yet.</p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowAddSubBrand(true)}
                      className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      + Add First Sub-Brand
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* GST INVOICES TAB */}
          {activeTab === 'invoices' && (
            <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
              <div className="p-4 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="search"
                    value={invoiceSearch}
                    onChange={(e) => setInvoiceSearch(e.target.value)}
                    placeholder="Search invoice no, buyer, or GSTIN..."
                    className="w-full sm:w-72 rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                  />
                  <div className="flex items-center gap-1 p-1 bg-mist rounded-lg overflow-x-auto">
                    {(['all', 'draft', 'issued', 'paid', 'cancelled'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setInvoiceStatusFilter(status)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                          invoiceStatusFilter === status
                            ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                            : 'text-muted hover:text-deep-teal'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={exportGstr1Csv}
                  disabled={filteredInvoices.length === 0}
                  className="rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-deep-teal hover:bg-mist transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  Export GSTR-1 CSV
                </button>
              </div>

              {filteredInvoices.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle text-xs text-muted bg-mist/40">
                        <th className="py-3 px-4 font-medium">Invoice #</th>
                        <th className="py-3 px-4 font-medium">Buyer &amp; GSTIN</th>
                        <th className="py-3 px-4 font-medium">Supply</th>
                        <th className="py-3 px-4 font-medium text-right">Taxable</th>
                        <th className="py-3 px-4 font-medium text-right">GST (18%)</th>
                        <th className="py-3 px-4 font-medium text-right">Total</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle text-sm">
                      {filteredInvoices.map((inv) => {
                        const gstTotal = inv.cgstAmount + inv.sgstAmount + inv.igstAmount;
                        return (
                          <tr key={inv.id} className="hover:bg-mist/30 transition-colors">
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-deep-teal whitespace-nowrap">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-on-surface">{inv.buyerName}</p>
                              <p className="font-mono text-xs text-muted">{inv.buyerGstin}</p>
                            </td>
                            <td className="py-3 px-4 text-xs text-muted whitespace-nowrap">
                              {inv.supplyType === 'intra_state' ? 'CGST + SGST' : 'IGST'}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                              {formatInr(inv.taxableValue)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                              {formatInr(gstTotal)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-deep-teal whitespace-nowrap">
                              {formatInr(inv.totalAmount)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                                  inv.status === 'paid'
                                    ? 'text-success'
                                    : inv.status === 'cancelled'
                                    ? 'text-error'
                                    : inv.status === 'issued'
                                    ? 'text-deep-teal'
                                    : 'text-warning'
                                }`}
                              >
                                <span className="material-symbols-outlined text-base" aria-hidden="true">
                                  {inv.status === 'paid'
                                    ? 'check_circle'
                                    : inv.status === 'cancelled'
                                    ? 'cancel'
                                    : 'description'}
                                </span>
                                <span>{inv.status}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(inv)}
                                className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                              >
                                Preview
                              </button>
                              {canEdit && inv.status === 'draft' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isDemoMode && onDemoMutate
                                      ? onDemoMutate.setInvoiceStatus(inv.id, 'issued')
                                      : void runMutation(() => updateInvoiceStatusApi(inv.id, 'issued').then(() => undefined))
                                  }
                                  className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                >
                                  Issue
                                </button>
                              )}
                              {canEdit && inv.status === 'issued' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isDemoMode && onDemoMutate
                                      ? onDemoMutate.setInvoiceStatus(inv.id, 'paid')
                                      : void runMutation(() => updateInvoiceStatusApi(inv.id, 'paid').then(() => undefined))
                                  }
                                  className="text-xs font-semibold text-success hover:underline cursor-pointer"
                                >
                                  Mark Paid
                                </button>
                              )}
                              {canEdit && inv.status !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isDemoMode && onDemoMutate
                                      ? onDemoMutate.deleteInvoice(inv.id)
                                      : void runMutation(() => deleteInvoiceApi(inv.id))
                                  }
                                  className="text-xs font-medium text-error hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12 text-center space-y-3">
                  <p className="text-sm text-muted">No GST invoices found for the selected filter.</p>
                  {canEdit && subBrands.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddInvoice(true)}
                      className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Create First GST Invoice
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PURCHASES TAB (ADMIN ONLY) */}
          {activeTab === 'purchases' && canEdit && (
            <div className="space-y-6">
              {isDemoMode ? (
                <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
                  Sign in as a Plant Admin to record supplier purchases and receive inventory in MongoDB Atlas.
                </div>
              ) : (
                <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
                  <div className="p-4 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        type="search"
                        value={purchaseSearch}
                        onChange={(e) => setPurchaseSearch(e.target.value)}
                        placeholder="Search supplier, bill #, or GSTIN..."
                        className="w-full sm:w-64 rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                      />
                      <select
                        value={purchaseCategoryFilter}
                        onChange={(e) =>
                          setPurchaseCategoryFilter(e.target.value as 'all' | PurchaseCategory)
                        }
                        aria-label="Filter purchases by category"
                        className="rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
                      >
                        <option value="all">All Categories</option>
                        <option value="preforms">Preforms</option>
                        <option value="caps">Caps</option>
                        <option value="labels">Labels</option>
                        <option value="shrink_film">Shrink Film</option>
                        <option value="bottles">Bottles</option>
                        <option value="cartons">Cartons</option>
                        <option value="seals">Seals</option>
                        <option value="chemicals">Chemicals</option>
                        <option value="consumables">Consumables</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-mist rounded-lg overflow-x-auto">
                      {(['all', 'ordered', 'received', 'paid', 'cancelled'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setPurchaseStatusFilter(status)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize whitespace-nowrap cursor-pointer ${
                            purchaseStatusFilter === status
                              ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                              : 'text-muted hover:text-deep-teal'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredPurchases.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-border-subtle text-xs text-muted bg-mist/40">
                            <th className="py-3 px-4 font-medium">Date / Bill #</th>
                            <th className="py-3 px-4 font-medium">Supplier</th>
                            <th className="py-3 px-4 font-medium">Category</th>
                            <th className="py-3 px-4 font-medium text-right">Qty / Rate</th>
                            <th className="py-3 px-4 font-medium text-right">GST</th>
                            <th className="py-3 px-4 font-medium text-right">Total</th>
                            <th className="py-3 px-4 font-medium text-right">Paid</th>
                            <th className="py-3 px-4 font-medium text-right">Balance</th>
                            <th className="py-3 px-4 font-medium">Mode</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle text-sm">
                          {filteredPurchases.map((p) => {
                            const linkedItem = p.inventoryItemId
                              ? inventoryMap.get(p.inventoryItemId)
                              : undefined;
                            return (
                              <tr key={p.id} className="hover:bg-mist/30 transition-colors">
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <p className="font-mono text-xs font-semibold text-deep-teal">
                                    {p.invoiceNumber}
                                  </p>
                                  <p className="text-xs text-muted">
                                    {p.purchaseDate
                                      ? new Date(p.purchaseDate).toLocaleDateString('en-IN')
                                      : '-'}
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-medium text-on-surface">{p.vendorName}</p>
                                  <p className="font-mono text-xs text-muted">
                                    {p.vendorGstin || (p.subBrandId ? subBrandNameMap.get(p.subBrandId) : 'Company-wide')}
                                  </p>
                                </td>
                                <td className="py-3 px-4 capitalize text-xs text-muted whitespace-nowrap">
                                  {p.itemCategory.replace('_', ' ')}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                                  <p>{formatNumber(p.quantity)}</p>
                                  <p className="text-xs text-muted">@ {formatInr(p.unitPrice)}</p>
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                                  {formatInr(p.gstAmount)}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap font-semibold text-deep-teal">
                                  {formatInr(p.totalAmount)}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap text-success">
                                  {formatInr(p.paidAmount)}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap font-semibold">
                                  {formatInr(p.balanceAmount)}
                                </td>
                                <td className="py-3 px-4 uppercase text-xs text-muted whitespace-nowrap">
                                  {p.paymentMode}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                                      p.status === 'paid' || p.status === 'received'
                                        ? 'text-success'
                                        : p.status === 'cancelled'
                                        ? 'text-error'
                                        : 'text-deep-teal'
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                  {p.stockApplied && (
                                    <p className="text-[11px] text-muted">
                                      Stock +{p.quantity}
                                      {linkedItem ? ` (${linkedItem.skuCode})` : ''}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                                  {!p.stockApplied && p.status !== 'cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() => setReceivingPurchase(p)}
                                      className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                    >
                                      Receive
                                    </button>
                                  )}
                                  {p.status !== 'cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPurchase(p);
                                        setShowPurchaseModal(true);
                                      }}
                                      className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  {p.status !== 'cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void runMutation(() =>
                                          cancelPurchaseApi(p.id).then(() => undefined)
                                        )
                                      }
                                      className="text-xs font-medium text-error hover:underline cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-12 text-center space-y-3">
                      <p className="text-sm text-muted">No supplier purchases match your filter.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPurchase(null);
                          setShowPurchaseModal(true);
                        }}
                        className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold cursor-pointer"
                      >
                        + Add First Purchase
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* INVENTORY TAB (ADMIN ONLY) */}
          {activeTab === 'inventory' && canEdit && (
            <div className="space-y-6">
              {isDemoMode ? (
                <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
                  Sign in as a Plant Admin to manage raw materials, stock movements, and reorder alerts in MongoDB Atlas.
                </div>
              ) : (
                <>
                  <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
                    <div className="p-4 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <input
                        type="search"
                        value={inventorySearch}
                        onChange={(e) => setInventorySearch(e.target.value)}
                        placeholder="Search SKU code, item name, or category..."
                        className="w-full sm:w-72 rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setLowStockOnly((prev) => !prev)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          lowStockOnly
                            ? 'bg-error/10 text-error border-error/40'
                            : 'bg-mist text-deep-teal border-border-subtle hover:bg-surface'
                        }`}
                      >
                        Low Stock Only ({lowStockCount})
                      </button>
                    </div>

                    {filteredInventory.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-border-subtle text-xs text-muted bg-mist/40">
                              <th className="py-3 px-4 font-medium">SKU</th>
                              <th className="py-3 px-4 font-medium">Item Name</th>
                              <th className="py-3 px-4 font-medium">Category</th>
                              <th className="py-3 px-4 font-medium text-right">Stock On Hand</th>
                              <th className="py-3 px-4 font-medium text-right">Reorder Level</th>
                              <th className="py-3 px-4 font-medium">Status</th>
                              <th className="py-3 px-4 font-medium text-right">Unit Cost</th>
                              <th className="py-3 px-4 font-medium text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-subtle text-sm">
                            {filteredInventory.map((item) => {
                              const isLowStock = item.quantityOnHand <= item.reorderLevel;
                              return (
                                <tr key={item.id} className="hover:bg-mist/30 transition-colors">
                                  <td className="py-3 px-4 font-mono text-xs font-semibold text-deep-teal whitespace-nowrap">
                                    {item.skuCode}
                                  </td>
                                  <td className="py-3 px-4">
                                    <p className="font-medium text-on-surface">{item.name}</p>
                                    <p className="text-xs text-muted">
                                      {item.subBrandId
                                        ? subBrandNameMap.get(item.subBrandId) || 'Sub-brand scoped'
                                        : 'Company-wide'}
                                    </p>
                                  </td>
                                  <td className="py-3 px-4 capitalize text-xs text-muted whitespace-nowrap">
                                    {item.category.replace('_', ' ')}
                                  </td>
                                  <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap font-semibold text-deep-teal">
                                    {formatNumber(item.quantityOnHand)} {item.unit}
                                  </td>
                                  <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap text-muted">
                                    {formatNumber(item.reorderLevel)} {item.unit}
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    {isLowStock ? (
                                      <span className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold bg-error/10 text-error border border-error/30">
                                        Low Stock
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold bg-success/10 text-success border border-success/30">
                                        In Stock
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 font-mono tabular-nums text-right whitespace-nowrap">
                                    {formatInr(item.unitCost)}
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setMovementItem(item)}
                                      className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                    >
                                      Stock In / Usage
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingInventoryItem(item);
                                        setShowInventoryModal(true);
                                      }}
                                      className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-12 text-center space-y-3">
                        <p className="text-sm text-muted">No inventory items match your filter.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInventoryItem(null);
                            setShowInventoryModal(true);
                          }}
                          className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2 text-xs font-semibold cursor-pointer"
                        >
                          + Add First Inventory Item
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Stock Movement History */}
                  <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
                    <div className="px-4 py-3 border-b border-border-subtle bg-mist/40 flex items-center justify-between">
                      <h2 className="font-headline text-sm font-semibold text-deep-teal">
                        Stock Movement History
                      </h2>
                      <span className="text-xs text-muted">{stockMovements.length} entries</span>
                    </div>
                    {stockMovements.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-border-subtle text-xs text-muted">
                              <th className="py-2.5 px-4 font-medium">Item</th>
                              <th className="py-2.5 px-4 font-medium">Type</th>
                              <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                              <th className="py-2.5 px-4 font-medium">Reason</th>
                              <th className="py-2.5 px-4 font-medium text-right">Recorded</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-subtle text-xs">
                            {stockMovements.map((m) => {
                              const inv = inventoryMap.get(m.inventoryItemId);
                              const isOut = m.movementType === 'out' || m.movementType === 'dispatch';
                              return (
                                <tr key={m.id}>
                                  <td className="py-2.5 px-4 font-medium text-deep-teal whitespace-nowrap">
                                    {inv ? `${inv.name} (${inv.skuCode})` : m.inventoryItemId}
                                  </td>
                                  <td className="py-2.5 px-4 capitalize font-semibold whitespace-nowrap">
                                    <span className={isOut ? 'text-warning' : 'text-success'}>
                                      {m.movementType}
                                    </span>
                                  </td>
                                  <td
                                    className={`py-2.5 px-4 font-mono tabular-nums text-right whitespace-nowrap font-semibold ${
                                      isOut ? 'text-error' : 'text-success'
                                    }`}
                                  >
                                    {isOut ? '-' : '+'}
                                    {formatNumber(m.quantity)}
                                    {inv ? ` ${inv.unit}` : ''}
                                  </td>
                                  <td className="py-2.5 px-4 text-on-surface">{m.reason}</td>
                                  <td className="py-2.5 px-4 text-right text-muted whitespace-nowrap">
                                    {m.createdAt
                                      ? new Date(m.createdAt).toLocaleString('en-IN')
                                      : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="p-8 text-center text-xs text-muted">
                        No stock movements logged yet. Receive a purchase or record stock in/usage above.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* REPORTS TAB */}
          {activeTab === 'reports' && (
            <ReportsView
              isAccountAdmin={isAccountAdmin}
              isSubBrandView={isSubBrandView}
              ownerSubBrandId={activeSubBrandId || profile.subBrandId || null}
              subBrands={scopedSubBrands}
              isDemoMode={isDemoMode}
            />
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <NotificationsView
              isAccountAdmin={isAccountAdmin}
              isSubBrandView={isSubBrandView}
              batches={scopedBatches}
              isDemoMode={isDemoMode}
              onNotificationsChanged={onNotificationsChange}
            />
          )}

          {/* AUDIT LOG TAB (Admin Only) */}
          {activeTab === 'auditlog' && canEdit && <AuditLogView isDemoMode={isDemoMode} />}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && !isSubBrandView && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-2xl rounded-panel bg-surface border border-border-subtle p-6 lg:p-8 space-y-5"
            >
              <div>
                <h2 className="font-headline text-lg font-semibold text-deep-teal">
                  Bottling Plant &amp; Statutory Profile
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  These credentials appear on your HSN {PACKAGED_WATER_HSN} GST tax invoices and GSTR-1 exports.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-deep-teal mb-1">Company Legal Name</label>
                  <input
                    type="text"
                    required
                    value={settingsName}
                    onChange={(e) => setSettingsName(e.target.value)}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">GSTIN</label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={settingsGstin}
                    onChange={(e) => setSettingsGstin(e.target.value.toUpperCase())}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">Plant Code</label>
                  <input
                    type="text"
                    required
                    value={settingsPlantCode}
                    onChange={(e) => setSettingsPlantCode(e.target.value.toUpperCase())}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={settingsCity}
                    onChange={(e) => setSettingsCity(e.target.value)}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">State</label>
                  <input
                    type="text"
                    required
                    value={settingsState}
                    onChange={(e) => setSettingsState(e.target.value)}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 text-sm focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">BIS License</label>
                  <input
                    type="text"
                    required
                    value={settingsBis}
                    onChange={(e) => setSettingsBis(e.target.value)}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-deep-teal mb-1">FSSAI License</label>
                  <input
                    type="text"
                    required
                    value={settingsFssai}
                    onChange={(e) => setSettingsFssai(e.target.value)}
                    className="w-full rounded-md border border-border-strong px-3.5 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
                  />
                </div>
              </div>

              {settingsNotice && (
                <div className="rounded-md bg-mist px-4 py-2.5 text-xs text-deep-teal" role="status">
                  {settingsNotice}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-2.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Save Plant Details
                </button>
              </div>
            </form>
          )}
        </main>
      </div>

      {/* Modals */}
      {showAddSubBrand && (
        <AddSubBrandModal
          onClose={() => setShowAddSubBrand(false)}
          onSubmit={async (data) => {
            if (isDemoMode && onDemoMutate) {
              onDemoMutate.addSubBrand(data);
            } else if (currentUser) {
              await createSubBrandApi(data);
              await onRefreshWorkspace?.();
            }
          }}
        />
      )}

      {showAddBatch && (
        <AddBatchModal
          subBrands={subBrands}
          onClose={() => setShowAddBatch(false)}
          onSubmit={async (data) => {
            if (isDemoMode && onDemoMutate) {
              onDemoMutate.addBatch(data);
            } else if (currentUser) {
              await createProductionRecordApi({
                subBrandId: data.subBrandId,
                batchCode: data.batchCode,
                productType: data.productType,
                sku: data.sku,
                quantity: data.casesProduced,
                unit: data.unit,
                unitPrice: data.unitPrice,
                notes: data.notes,
                tdsPpm: data.tdsPpm,
                phLevel: data.phLevel,
              });
              await onRefreshWorkspace?.();
            }
          }}
        />
      )}

      {showAddInvoice && (
        <AddInvoiceModal
          subBrands={subBrands}
          onClose={() => setShowAddInvoice(false)}
          onSubmit={async (data) => {
            if (isDemoMode && onDemoMutate) {
              onDemoMutate.addInvoice(data);
            } else if (currentUser) {
              await createGstInvoiceApi(data);
              await onRefreshWorkspace?.();
            }
          }}
        />
      )}

      {paymentBatch && (
        <RecordPaymentModal
          batch={paymentBatch}
          onClose={() => setPaymentBatch(null)}
          onSubmit={async (data) => {
            await recordPaymentApi(data);
            await onRefreshWorkspace?.();
          }}
        />
      )}

      {payNowBatch && isOwnerSession && (
        <PayNowModal
          batch={payNowBatch}
          onClose={() => setPayNowBatch(null)}
          onSuccess={async (message) => {
            setCheckoutNotice({ kind: 'success', text: message });
            await onRefreshWorkspace?.();
          }}
          onFailure={async (message) => {
            setCheckoutNotice({ kind: 'error', text: message });
            await onRefreshWorkspace?.();
          }}
        />
      )}

      {ownerSubBrandId && (
        <AssignSubBrandOwnerModal
          subBrands={subBrands}
          initialSubBrandId={ownerSubBrandId}
          onClose={() => setOwnerSubBrandId(null)}
          onSubmit={async (data) => {
            const created = await createSubBrandOwnerApi(data);
            setOwnerNotice(
              `Created sub_brand_owner account for ${created.email || created.displayName}.`
            );
          }}
        />
      )}

      <InvoicePreviewModal
        invoice={previewInvoice}
        company={company}
        onClose={() => setPreviewInvoice(null)}
      />

      {showPurchaseModal && (
        <PurchaseModal
          initialPurchase={editingPurchase}
          subBrands={subBrands}
          inventoryItems={inventoryItems}
          onClose={() => {
            setShowPurchaseModal(false);
            setEditingPurchase(null);
          }}
          onSubmit={async (data) => {
            if (editingPurchase) {
              await updatePurchaseApi(editingPurchase.id, {
                vendorName: data.vendorName,
                vendorGstin: data.vendorGstin,
                invoiceNumber: data.invoiceNumber,
                itemCategory: data.itemCategory,
                quantity: data.quantity,
                unitPrice: data.unitPrice,
                gstAmount: data.gstAmount,
                paidAmount: data.paidAmount,
                paymentMode: data.paymentMode,
                purchaseDate: data.purchaseDate,
                subBrandId: data.subBrandId,
                status:
                  data.status === 'ordered' || data.status === 'paid' ? data.status : undefined,
              });
            } else {
              await createPurchaseApi(data);
            }
            await onRefreshWorkspace?.();
          }}
        />
      )}

      {receivingPurchase && (
        <ReceivePurchaseModal
          purchase={receivingPurchase}
          inventoryItems={inventoryItems}
          onClose={() => setReceivingPurchase(null)}
          onSubmit={async (inventoryItemId) => {
            await receivePurchaseApi(receivingPurchase.id, inventoryItemId);
            await onRefreshWorkspace?.();
          }}
        />
      )}

      {showInventoryModal && (
        <InventoryItemModal
          initialItem={editingInventoryItem}
          subBrands={subBrands}
          onClose={() => {
            setShowInventoryModal(false);
            setEditingInventoryItem(null);
          }}
          onSubmit={async (data) => {
            if (editingInventoryItem) {
              await updateInventoryItemApi(editingInventoryItem.id, {
                skuCode: data.skuCode,
                name: data.name,
                category: data.category,
                unit: data.unit,
                reorderLevel: data.reorderLevel,
                unitCost: data.unitCost,
                subBrandId: data.subBrandId,
              });
            } else {
              await createInventoryItemApi(data);
            }
            await onRefreshWorkspace?.();
          }}
        />
      )}

      {movementItem && (
        <StockMovementModal
          item={movementItem}
          onClose={() => setMovementItem(null)}
          onSubmit={async (data) => {
            await recordStockMovementApi(movementItem.id, data);
            await onRefreshWorkspace?.();
          }}
        />
      )}
    </div>
  );
};
