import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { fetchCurrentSession, logoutSession } from './services/authApi';

const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegistrationPage = lazy(() =>
  import('./pages/RegistrationPage').then((m) => ({ default: m.RegistrationPage }))
);
const WorkspacePage = lazy(() =>
  import('./pages/WorkspacePage').then((m) => ({ default: m.WorkspacePage }))
);
import {
  fetchAdminOpsData,
  fetchDashboardApi,
  fetchNotificationsApi,
  fetchWorkspaceData,
} from './services/workspaceApi';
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
  PurchaseRecord,
  StockMovementRecord,
  SubBrand,
  UserProfile,
  UserRole,
} from './types/aquapulse';
import { calculateGstBreakup, PACKAGED_WATER_HSN, sanitizeId } from './utils/gst';

const INITIAL_DEMO_COMPANY: Company = {
  id: 'demo_sahyadri',
  ownerId: 'demo_uid',
  name: 'Sahyadri Waters Pvt. Ltd.',
  gstin: '27AABCS1429B1Z5',
  city: 'Pune',
  state: 'Maharashtra',
  bisLicense: 'CM/L-7800145210',
  fssaiLicense: '11523036000412',
  plantCode: 'SAH-PUNE-01',
};

const INITIAL_DEMO_PROFILE: UserProfile = {
  uid: 'demo_uid',
  displayName: 'Rajesh Kulkarni',
  role: 'plant_admin',
  companyId: 'demo_sahyadri',
  subBrandId: 'demo_sb_1',
};

const INITIAL_DEMO_SUBBRANDS: SubBrand[] = [
  {
    id: 'demo_sb_1',
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    brandName: 'Sahyadri Pure',
    partnerContact: 'Rajesh Kulkarni',
    gstin: '27AABCS1429B1Z5',
    primarySku: '1L Mineral Bottle (12-pack)',
    monthlyQuotaCases: 18000,
    ratePerCase: 165,
    status: 'active',
  },
  {
    id: 'demo_sb_2',
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    brandName: 'Deccan Mist OEM',
    partnerContact: 'Ananya Deshmukh',
    gstin: '29AABCD4418K1Z2',
    primarySku: '500ml Packaged Water (24-pack)',
    monthlyQuotaCases: 12000,
    ratePerCase: 142,
    status: 'active',
  },
];

const INITIAL_DEMO_BATCHES: ProductionBatch[] = [
  {
    id: 'demo_bat_1',
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    subBrandId: 'demo_sb_1',
    subBrandName: 'Sahyadri Pure',
    batchCode: 'SP-2612-A1',
    sku: '1L Mineral Bottle (12-pack)',
    casesProduced: 1450,
    tdsPpm: 68,
    phLevel: 7.3,
    status: 'dispatched',
  },
  {
    id: 'demo_bat_2',
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    subBrandId: 'demo_sb_2',
    subBrandName: 'Deccan Mist OEM',
    batchCode: 'DM-2612-B4',
    sku: '500ml Packaged Water (24-pack)',
    casesProduced: 980,
    tdsPpm: 74,
    phLevel: 7.2,
    status: 'approved',
  },
  {
    id: 'demo_bat_3',
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    subBrandId: 'demo_sb_1',
    subBrandName: 'Sahyadri Pure',
    batchCode: 'SP-2612-A2',
    sku: '20L Dispenser Jar',
    casesProduced: 620,
    tdsPpm: 64,
    phLevel: 7.4,
    status: 'qc_pending',
  },
];

function buildDemoInvoice(
  id: string,
  subBrandId: string,
  invoiceNumber: string,
  buyerName: string,
  buyerGstin: string,
  supplyType: 'intra_state' | 'inter_state',
  sku: string,
  cases: number,
  ratePerCase: number,
  status: InvoiceStatus
): GstInvoice {
  const b = calculateGstBreakup(cases, ratePerCase, supplyType);
  return {
    id,
    companyId: 'demo_sahyadri',
    ownerId: 'demo_uid',
    subBrandId,
    invoiceNumber,
    buyerName,
    buyerGstin,
    supplyType,
    hsnCode: PACKAGED_WATER_HSN,
    sku,
    cases,
    ratePerCase,
    taxableValue: b.taxableValue,
    cgstAmount: b.cgstAmount,
    sgstAmount: b.sgstAmount,
    igstAmount: b.igstAmount,
    totalAmount: b.totalAmount,
    status,
  };
}

const INITIAL_DEMO_INVOICES: GstInvoice[] = [
  buildDemoInvoice(
    'demo_inv_1',
    'demo_sb_1',
    'AP/26-27/0412',
    'Western Ghats Distributors LLP',
    '27AAACW3910M1Z9',
    'intra_state',
    '1L Mineral Bottle (12-pack)',
    850,
    165,
    'paid'
  ),
  buildDemoInvoice(
    'demo_inv_2',
    'demo_sb_2',
    'AP/26-27/0413',
    'Kaveri Hospitality Supplies',
    '29AAACK8821D1Z4',
    'inter_state',
    '500ml Packaged Water (24-pack)',
    640,
    142,
    'issued'
  ),
  buildDemoInvoice(
    'demo_inv_3',
    'demo_sb_1',
    'AP/26-27/0414',
    'Konkan Metro Retail Pvt Ltd',
    '27AAACK5521R1Z1',
    'intra_state',
    '20L Dispenser Jar',
    400,
    88,
    'draft'
  ),
];

function AppRoutes() {
  const navigate = useNavigate();
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [subBrands, setSubBrands] = useState<SubBrand[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [invoices, setInvoices] = useState<GstInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItemRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  // Demo preview state when user isn't signed in yet (separate from MongoDB API state)
  const [demoMode, setDemoMode] = useState(false);
  const [demoProfile, setDemoProfile] = useState<UserProfile>(INITIAL_DEMO_PROFILE);
  const [demoCompany, setDemoCompany] = useState<Company>(INITIAL_DEMO_COMPANY);
  const [demoSubBrands, setDemoSubBrands] = useState<SubBrand[]>(INITIAL_DEMO_SUBBRANDS);
  const [demoBatches, setDemoBatches] = useState<ProductionBatch[]>(INITIAL_DEMO_BATCHES);
  const [demoInvoices, setDemoInvoices] = useState<GstInvoice[]>(INITIAL_DEMO_INVOICES);

  useEffect(() => {
    let active = true;
    fetchCurrentSession()
      .then((res) => {
        if (!active) return;
        setCurrentUser(res.user);
        setProfile(res.user);
        setCompany(res.company);
      })
      .catch(() => {
        if (!active) return;
        setCurrentUser(null);
        setProfile(null);
        setCompany(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const uid = currentUser?.uid;
  const userRole = currentUser?.role;
  const companyId = company?.id;

  const refreshWorkspace = useCallback(async () => {
    if (!uid || !companyId) return;
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const isAdmin = userRole === 'admin' || userRole === 'plant_admin';
      const [data, adminData, dashData, notifData] = await Promise.all([
        fetchWorkspaceData(),
        isAdmin
          ? fetchAdminOpsData()
          : Promise.resolve({ purchases: [], inventoryItems: [], stockMovements: [] }),
        fetchDashboardApi(),
        fetchNotificationsApi(),
      ]);
      setSubBrands(data.subBrands);
      setBatches(data.batches);
      setInvoices(data.invoices);
      setPayments(data.payments);
      setPurchases(adminData.purchases);
      setInventoryItems(adminData.inventoryItems);
      setStockMovements(adminData.stockMovements);
      setDashboard(dashData);
      setNotifications(notifData.items);
      setUnreadNotifications(notifData.unreadCount);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to load workspace data from server.'
      );
    } finally {
      setWorkspaceLoading(false);
    }
  }, [uid, userRole, companyId]);

  useEffect(() => {
    if (!authReady || !uid || !companyId) return;
    void refreshWorkspace();
  }, [authReady, uid, companyId, refreshWorkspace]);

  const handleNotificationsChange = useCallback(
    (items: NotificationRecord[], unread: number) => {
      setNotifications(items);
      setUnreadNotifications(unread);
    },
    []
  );

  const handleAuthSuccess = (user: UserProfile, comp: Company) => {
    setDemoMode(false);
    setWorkspaceError(null);
    setCurrentUser(user);
    setProfile(user);
    setCompany(comp);
  };

  const handleLogout = async () => {
    await logoutSession();
    setCurrentUser(null);
    setProfile(null);
    setCompany(null);
    setSubBrands([]);
    setBatches([]);
    setInvoices([]);
    setPayments([]);
    setPurchases([]);
    setInventoryItems([]);
    setStockMovements([]);
    setDashboard(null);
    setNotifications([]);
    setUnreadNotifications(0);
    setWorkspaceError(null);
    navigate('/');
  };

  const enterDemo = () => {
    setDemoMode(true);
    navigate('/workspace');
  };

  const exitDemo = () => {
    setDemoMode(false);
    navigate('/');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-deep-teal via-deep-teal-dark to-vibrant-aqua flex items-center justify-center p-6">
        <div className="rounded-panel bg-surface/96 px-8 py-6 text-center space-y-2 shadow-xl">
          <p className="font-headline text-lg font-semibold text-deep-teal">AquaPulse</p>
          <p className="text-xs text-muted">Loading bottling plant workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#E6EFEF] flex items-center justify-center p-6">
          <div className="w-8 h-8 rounded-full border-2 border-[#C6ECEB] border-t-[#005453] animate-spin" aria-label="Loading" />
        </div>
      }
    >
      <Routes>
      <Route
        path="/"
        element={
          currentUser ? (
            company && profile ? (
              <Navigate to="/workspace" replace />
            ) : (
              <Navigate to="/register" replace />
            )
          ) : (
            <LoginPage onAuthSuccess={handleAuthSuccess} onEnterDemo={enterDemo} />
          )
        }
      />
      <Route
        path="/landing"
        element={
          <LandingPage
            isAuthenticated={Boolean(currentUser && company && profile)}
            onEnterDemo={!currentUser ? enterDemo : undefined}
          />
        }
      />
      <Route
        path="/register"
        element={
          currentUser && company && profile ? (
            <Navigate to="/workspace" replace />
          ) : (
            <RegistrationPage onRegistered={handleAuthSuccess} />
          )
        }
      />
      <Route
        path="/workspace"
        element={
          currentUser && company && profile ? (
            <WorkspacePage
              currentUser={currentUser}
              profile={profile}
              company={company}
              subBrands={subBrands}
              batches={batches}
              invoices={invoices}
              payments={payments}
              purchases={purchases}
              inventoryItems={inventoryItems}
              stockMovements={stockMovements}
              dashboard={dashboard}
              notifications={notifications}
              unreadNotifications={unreadNotifications}
              onNotificationsChange={handleNotificationsChange}
              loadingData={workspaceLoading}
              loadError={workspaceError}
              isDemoMode={false}
              onRefreshWorkspace={refreshWorkspace}
              onLogout={handleLogout}
              onCompanyChange={setCompany}
            />
          ) : demoMode ? (
            <WorkspacePage
              currentUser={null}
              profile={demoProfile}
              company={demoCompany}
              subBrands={demoSubBrands}
              batches={demoBatches}
              invoices={demoInvoices}
              payments={[]}
              loadingData={false}
              loadError={null}
              isDemoMode
              onExitDemo={exitDemo}
              onDemoMutate={{
                seed: () => {
                  setDemoSubBrands(INITIAL_DEMO_SUBBRANDS);
                  setDemoBatches(INITIAL_DEMO_BATCHES);
                  setDemoInvoices(INITIAL_DEMO_INVOICES);
                },
                setRole: (role: UserRole) =>
                  setDemoProfile((prev) => ({
                    ...prev,
                    role,
                    subBrandId: demoSubBrands[0]?.id || '',
                  })),
                addSubBrand: (sb) =>
                  setDemoSubBrands((prev) => [
                    ...prev,
                    {
                      ...sb,
                      id: sanitizeId('demo_sb'),
                      companyId: demoCompany.id,
                      ownerId: demoProfile.uid,
                      status: 'active',
                    },
                  ]),
                toggleSubBrand: (id, status) =>
                  setDemoSubBrands((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, status } : s))
                  ),
                addBatch: (b) =>
                  setDemoBatches((prev) => [
                    {
                      ...b,
                      id: sanitizeId('demo_bat'),
                      companyId: demoCompany.id,
                      ownerId: demoProfile.uid,
                      status: 'qc_pending',
                    },
                    ...prev,
                  ]),
                setBatchStatus: (id, status: BatchStatus) =>
                  setDemoBatches((prev) =>
                    prev.map((b) => (b.id === id ? { ...b, status } : b))
                  ),
                deleteBatch: (id) =>
                  setDemoBatches((prev) => prev.filter((b) => b.id !== id)),
                addInvoice: (inv) =>
                  setDemoInvoices((prev) => [
                    buildDemoInvoice(
                      sanitizeId('demo_inv'),
                      inv.subBrandId,
                      inv.invoiceNumber,
                      inv.buyerName,
                      inv.buyerGstin,
                      inv.supplyType,
                      inv.sku,
                      inv.cases,
                      inv.ratePerCase,
                      inv.status
                    ),
                    ...prev,
                  ]),
                setInvoiceStatus: (id, status: InvoiceStatus) =>
                  setDemoInvoices((prev) =>
                    prev.map((i) => (i.id === id ? { ...i, status } : i))
                  ),
                deleteInvoice: (id) =>
                  setDemoInvoices((prev) => prev.filter((i) => i.id !== id)),
                updateCompany: (data) =>
                  setDemoCompany((prev) => ({ ...prev, ...data })),
              }}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
