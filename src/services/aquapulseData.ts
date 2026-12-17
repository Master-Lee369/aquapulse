import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BatchStatus,
  Company,
  GstInvoice,
  InvoiceStatus,
  ProductionBatch,
  SubBrand,
  SupplyType,
  UserProfile,
  UserRole,
} from '../types/aquapulse';
import { calculateGstBreakup, PACKAGED_WATER_HSN, sanitizeId } from '../utils/gst';

export async function loadUserAndCompany(uid: string): Promise<{
  profile: UserProfile | null;
  company: Company | null;
}> {
  const userPath = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) {
      return { profile: null, company: null };
    }
    const profile = userSnap.data() as UserProfile;
    const companyPath = `companies/${profile.companyId}`;
    try {
      const compSnap = await getDoc(doc(db, 'companies', profile.companyId));
      if (!compSnap.exists()) {
        return { profile, company: null };
      }
      return {
        profile,
        company: { id: compSnap.id, ...(compSnap.data() as Omit<Company, 'id'>) },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, companyPath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export interface RegisterPlantInput {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  companyName: string;
  gstin: string;
  state: string;
  city: string;
  bisLicense: string;
  fssaiLicense: string;
  plantCode: string;
}

export async function registerPlantWorkspace(input: RegisterPlantInput): Promise<{
  profile: UserProfile;
  company: Company;
}> {
  const companyId = sanitizeId('plant');
  const batch = writeBatch(db);

  const companyRef = doc(db, 'companies', companyId);
  const userRef = doc(db, 'users', input.uid);
  const privateRef = doc(db, 'users', input.uid, 'private', 'contact');

  const cleanPlantCode = input.plantCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'PLANT-01';
  const cleanGstin = input.gstin.trim().toUpperCase();

  batch.set(companyRef, {
    ownerId: input.uid,
    name: input.companyName.trim().slice(0, 120),
    gstin: cleanGstin,
    state: input.state.trim().slice(0, 60),
    city: input.city.trim().slice(0, 60),
    bisLicense: input.bisLicense.trim().slice(0, 40),
    fssaiLicense: input.fssaiLicense.trim().slice(0, 30),
    plantCode: cleanPlantCode.slice(0, 24),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(userRef, {
    uid: input.uid,
    displayName: input.displayName.trim().slice(0, 100) || 'Plant Operator',
    role: input.role,
    companyId,
    subBrandId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(privateRef, {
    uid: input.uid,
    email: input.email.trim().slice(0, 180),
    phone: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `companies/${companyId}`);
  }

  return {
    profile: {
      uid: input.uid,
      displayName: input.displayName.trim().slice(0, 100) || 'Plant Operator',
      role: input.role,
      companyId,
      subBrandId: '',
    },
    company: {
      id: companyId,
      ownerId: input.uid,
      name: input.companyName.trim().slice(0, 120),
      gstin: cleanGstin,
      state: input.state.trim().slice(0, 60),
      city: input.city.trim().slice(0, 60),
      bisLicense: input.bisLicense.trim().slice(0, 40),
      fssaiLicense: input.fssaiLicense.trim().slice(0, 30),
      plantCode: cleanPlantCode.slice(0, 24),
    },
  };
}

export async function seedSamplePlantRecords(companyId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);

  const sb1Id = sanitizeId('sb');
  const sb2Id = sanitizeId('sb');

  batch.set(doc(db, 'companies', companyId, 'subBrands', sb1Id), {
    companyId,
    ownerId: uid,
    brandName: 'Sahyadri Pure',
    partnerContact: 'Rajesh Kulkarni',
    gstin: '27AABCS1429B1Z5',
    primarySku: '1L Mineral Bottle (12-pack)',
    monthlyQuotaCases: 18000,
    ratePerCase: 165,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'companies', companyId, 'subBrands', sb2Id), {
    companyId,
    ownerId: uid,
    brandName: 'Deccan Mist OEM',
    partnerContact: 'Ananya Deshmukh',
    gstin: '29AABCD4418K1Z2',
    primarySku: '500ml Packaged Water (24-pack)',
    monthlyQuotaCases: 12000,
    ratePerCase: 142,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const sampleBatches = [
    {
      id: sanitizeId('bat'),
      subBrandId: sb1Id,
      subBrandName: 'Sahyadri Pure',
      batchCode: 'SP-2612-A1',
      sku: '1L Mineral Bottle (12-pack)',
      casesProduced: 1450,
      tdsPpm: 68,
      phLevel: 7.3,
      status: 'dispatched',
    },
    {
      id: sanitizeId('bat'),
      subBrandId: sb2Id,
      subBrandName: 'Deccan Mist OEM',
      batchCode: 'DM-2612-B4',
      sku: '500ml Packaged Water (24-pack)',
      casesProduced: 980,
      tdsPpm: 74,
      phLevel: 7.2,
      status: 'approved',
    },
    {
      id: sanitizeId('bat'),
      subBrandId: sb1Id,
      subBrandName: 'Sahyadri Pure',
      batchCode: 'SP-2612-A2',
      sku: '20L Dispenser Jar',
      casesProduced: 620,
      tdsPpm: 64,
      phLevel: 7.4,
      status: 'qc_pending',
    },
    {
      id: sanitizeId('bat'),
      subBrandId: sb2Id,
      subBrandName: 'Deccan Mist OEM',
      batchCode: 'DM-2612-B5',
      sku: '200ml Event Cup (48-pack)',
      casesProduced: 1120,
      tdsPpm: 71,
      phLevel: 7.3,
      status: 'dispatched',
    },
  ];

  for (const item of sampleBatches) {
    batch.set(doc(db, 'companies', companyId, 'batches', item.id), {
      companyId,
      ownerId: uid,
      subBrandId: item.subBrandId,
      subBrandName: item.subBrandName,
      batchCode: item.batchCode,
      sku: item.sku,
      casesProduced: item.casesProduced,
      tdsPpm: item.tdsPpm,
      phLevel: item.phLevel,
      status: item.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleInvoices: Array<{
    id: string;
    subBrandId: string;
    invoiceNumber: string;
    buyerName: string;
    buyerGstin: string;
    supplyType: SupplyType;
    sku: string;
    cases: number;
    ratePerCase: number;
    status: InvoiceStatus;
  }> = [
    {
      id: sanitizeId('inv'),
      subBrandId: sb1Id,
      invoiceNumber: 'AP/26-27/0412',
      buyerName: 'Western Ghats Distributors LLP',
      buyerGstin: '27AAACW3910M1Z9',
      supplyType: 'intra_state',
      sku: '1L Mineral Bottle (12-pack)',
      cases: 850,
      ratePerCase: 165,
      status: 'paid',
    },
    {
      id: sanitizeId('inv'),
      subBrandId: sb2Id,
      invoiceNumber: 'AP/26-27/0413',
      buyerName: 'Kaveri Hospitality Supplies',
      buyerGstin: '29AAACK8821D1Z4',
      supplyType: 'inter_state',
      sku: '500ml Packaged Water (24-pack)',
      cases: 640,
      ratePerCase: 142,
      status: 'issued',
    },
    {
      id: sanitizeId('inv'),
      subBrandId: sb1Id,
      invoiceNumber: 'AP/26-27/0414',
      buyerName: 'Konkan Metro Retail Pvt Ltd',
      buyerGstin: '27AAACK5521R1Z1',
      supplyType: 'intra_state',
      sku: '20L Dispenser Jar',
      cases: 400,
      ratePerCase: 88,
      status: 'paid',
    },
    {
      id: sanitizeId('inv'),
      subBrandId: sb2Id,
      invoiceNumber: 'AP/26-27/0415',
      buyerName: 'Deccan Transit Catering Co',
      buyerGstin: '29AAACD1190F1Z7',
      supplyType: 'inter_state',
      sku: '200ml Event Cup (48-pack)',
      cases: 520,
      ratePerCase: 128,
      status: 'draft',
    },
  ];

  for (const inv of sampleInvoices) {
    const breakup = calculateGstBreakup(inv.cases, inv.ratePerCase, inv.supplyType);
    batch.set(doc(db, 'companies', companyId, 'invoices', inv.id), {
      companyId,
      ownerId: uid,
      subBrandId: inv.subBrandId,
      invoiceNumber: inv.invoiceNumber,
      buyerName: inv.buyerName,
      buyerGstin: inv.buyerGstin,
      supplyType: inv.supplyType,
      hsnCode: PACKAGED_WATER_HSN,
      sku: inv.sku,
      cases: inv.cases,
      ratePerCase: inv.ratePerCase,
      taxableValue: breakup.taxableValue,
      cgstAmount: breakup.cgstAmount,
      sgstAmount: breakup.sgstAmount,
      igstAmount: breakup.igstAmount,
      totalAmount: breakup.totalAmount,
      status: inv.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `companies/${companyId}/subBrands`);
  }
}

export function subscribeSubBrands(
  companyId: string,
  uid: string,
  onData: (items: SubBrand[]) => void
): Unsubscribe {
  const path = `companies/${companyId}/subBrands`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubBrand, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeBatches(
  companyId: string,
  uid: string,
  onData: (items: ProductionBatch[]) => void
): Unsubscribe {
  const path = `companies/${companyId}/batches`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductionBatch, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeInvoices(
  companyId: string,
  uid: string,
  onData: (items: GstInvoice[]) => void
): Unsubscribe {
  const path = `companies/${companyId}/invoices`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GstInvoice, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createSubBrandRecord(
  companyId: string,
  uid: string,
  data: {
    brandName: string;
    partnerContact: string;
    gstin: string;
    primarySku: string;
    monthlyQuotaCases: number;
    ratePerCase: number;
  }
) {
  const id = sanitizeId('sb');
  const path = `companies/${companyId}/subBrands/${id}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', companyId, 'subBrands', id), {
    companyId,
    ownerId: uid,
    brandName: data.brandName.trim().slice(0, 100),
    partnerContact: data.partnerContact.trim().slice(0, 100),
    gstin: data.gstin.trim().toUpperCase(),
    primarySku: data.primarySku.trim().slice(0, 60),
    monthlyQuotaCases: Number(data.monthlyQuotaCases),
    ratePerCase: Number(data.ratePerCase),
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleSubBrandStatus(
  companyId: string,
  subBrandId: string,
  status: 'active' | 'paused'
) {
  const path = `companies/${companyId}/subBrands/${subBrandId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId, 'subBrands', subBrandId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createBatchRecord(
  companyId: string,
  uid: string,
  data: {
    subBrandId: string;
    subBrandName: string;
    batchCode: string;
    sku: string;
    casesProduced: number;
    tdsPpm: number;
    phLevel: number;
  }
) {
  const id = sanitizeId('bat');
  const path = `companies/${companyId}/batches/${id}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', companyId, 'batches', id), {
    companyId,
    ownerId: uid,
    subBrandId: data.subBrandId,
    subBrandName: data.subBrandName.trim().slice(0, 100),
    batchCode: data.batchCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40),
    sku: data.sku.trim().slice(0, 60),
    casesProduced: Number(data.casesProduced),
    tdsPpm: Number(data.tdsPpm),
    phLevel: Number(data.phLevel),
    status: 'qc_pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBatchStatus(
  companyId: string,
  batchId: string,
  status: BatchStatus
) {
  const path = `companies/${companyId}/batches/${batchId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId, 'batches', batchId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBatchRecord(companyId: string, batchId: string) {
  const path = `companies/${companyId}/batches/${batchId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'batches', batchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createGstInvoiceRecord(
  companyId: string,
  uid: string,
  data: {
    subBrandId: string;
    invoiceNumber: string;
    buyerName: string;
    buyerGstin: string;
    supplyType: SupplyType;
    sku: string;
    cases: number;
    ratePerCase: number;
    status: InvoiceStatus;
  }
) {
  const id = sanitizeId('inv');
  const path = `companies/${companyId}/invoices/${id}`;
  const breakup = calculateGstBreakup(data.cases, data.ratePerCase, data.supplyType);
  const batch = writeBatch(db);
  batch.set(doc(db, 'companies', companyId, 'invoices', id), {
    companyId,
    ownerId: uid,
    subBrandId: data.subBrandId,
    invoiceNumber: data.invoiceNumber.trim().toUpperCase().replace(/[^A-Z0-9-/]/g, '').slice(0, 40),
    buyerName: data.buyerName.trim().slice(0, 120),
    buyerGstin: data.buyerGstin.trim().toUpperCase(),
    supplyType: data.supplyType,
    hsnCode: PACKAGED_WATER_HSN,
    sku: data.sku.trim().slice(0, 60),
    cases: Number(data.cases),
    ratePerCase: Number(data.ratePerCase),
    taxableValue: breakup.taxableValue,
    cgstAmount: breakup.cgstAmount,
    sgstAmount: breakup.sgstAmount,
    igstAmount: breakup.igstAmount,
    totalAmount: breakup.totalAmount,
    status: data.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInvoiceStatus(
  companyId: string,
  invoiceId: string,
  status: InvoiceStatus
) {
  const path = `companies/${companyId}/invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId, 'invoices', invoiceId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvoiceRecord(companyId: string, invoiceId: string) {
  const path = `companies/${companyId}/invoices/${invoiceId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'invoices', invoiceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateUserRole(uid: string, role: UserRole, subBrandId = '') {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      subBrandId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCompanyDetails(
  companyId: string,
  data: {
    name: string;
    gstin: string;
    state: string;
    city: string;
    bisLicense: string;
    fssaiLicense: string;
    plantCode: string;
  }
) {
  const path = `companies/${companyId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId), {
      name: data.name.trim().slice(0, 120),
      gstin: data.gstin.trim().toUpperCase(),
      state: data.state.trim().slice(0, 60),
      city: data.city.trim().slice(0, 60),
      bisLicense: data.bisLicense.trim().slice(0, 40),
      fssaiLicense: data.fssaiLicense.trim().slice(0, 30),
      plantCode: data.plantCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
