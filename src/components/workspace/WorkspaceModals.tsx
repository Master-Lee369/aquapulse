import React, { useState } from 'react';
import type { InvoiceStatus, SubBrand, SupplyType } from '../../types/aquapulse';
import { calculateGstBreakup, formatInr, GSTIN_REGEX } from '../../utils/gst';

interface ModalBackdropProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalBackdrop: React.FC<ModalBackdropProps> = ({ title, onClose, children }) => (
  <div
    className="fixed inset-0 z-50 bg-deep-teal-deepest/50 backdrop-blur-sm flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
  >
    <div className="w-full max-w-lg rounded-panel bg-surface border border-border-subtle shadow-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between bg-mist/60">
        <h2 className="font-headline text-lg font-semibold text-deep-teal">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="rounded-full p-1.5 text-muted hover:text-deep-teal hover:bg-mist transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl" aria-hidden="true">
            close
          </span>
        </button>
      </div>
      <div className="p-6">{children}</div>
    </div>
  </div>
);

interface AddSubBrandModalProps {
  onClose: () => void;
  onSubmit: (data: {
    brandName: string;
    partnerContact: string;
    gstin: string;
    primarySku: string;
    monthlyQuotaCases: number;
    ratePerCase: number;
  }) => Promise<void>;
}

export const AddSubBrandModal: React.FC<AddSubBrandModalProps> = ({ onClose, onSubmit }) => {
  const [brandName, setBrandName] = useState('');
  const [partnerContact, setPartnerContact] = useState('');
  const [gstin, setGstin] = useState('27AABCU9603R1ZM');
  const [primarySku, setPrimarySku] = useState('1L Mineral Bottle (12-pack)');
  const [monthlyQuotaCases, setMonthlyQuotaCases] = useState('10000');
  const [ratePerCase, setRatePerCase] = useState('155');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanGstin = gstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(cleanGstin)) {
      setError('Enter a valid 15-character GSTIN.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        brandName,
        partnerContact,
        gstin: cleanGstin,
        primarySku,
        monthlyQuotaCases: Number(monthlyQuotaCases),
        ratePerCase: Number(ratePerCase),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save sub-brand.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBackdrop title="Add OEM Sub-Brand" onClose={onClose}>
      <form onSubmit={handleForm} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Sub-Brand Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g., Nilgiri Spring OEM"
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Partner Contact</label>
            <input
              type="text"
              required
              minLength={2}
              value={partnerContact}
              onChange={(e) => setPartnerContact(e.target.value)}
              placeholder="Vikram Joshi"
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Partner GSTIN</label>
            <input
              type="text"
              required
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Primary Bottled SKU</label>
            <select
              value={primarySku}
              onChange={(e) => setPrimarySku(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
            >
              <option value="1L Mineral Bottle (12-pack)">1L Mineral Bottle (12-pack)</option>
              <option value="500ml Packaged Water (24-pack)">500ml Packaged Water (24-pack)</option>
              <option value="200ml Event Cup (48-pack)">200ml Event Cup (48-pack)</option>
              <option value="2L Family Pack (6-pack)">2L Family Pack (6-pack)</option>
              <option value="20L Dispenser Jar">20L Dispenser Jar</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Monthly Quota (Cases)</label>
            <input
              type="number"
              required
              min={1}
              max={1000000}
              value={monthlyQuotaCases}
              onChange={(e) => setMonthlyQuotaCases(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Rate / Case (INR)</label>
            <input
              type="number"
              required
              min={1}
              max={100000}
              value={ratePerCase}
              onChange={(e) => setRatePerCase(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
        </div>

        {error && <p className="text-xs text-error">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border-strong px-5 py-2 text-xs font-semibold text-deep-teal hover:bg-mist cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Sub-Brand'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
};

interface AddBatchModalProps {
  subBrands: SubBrand[];
  onClose: () => void;
  onSubmit: (data: {
    subBrandId: string;
    subBrandName: string;
    batchCode: string;
    sku: string;
    casesProduced: number;
    tdsPpm: number;
    phLevel: number;
  }) => Promise<void>;
}

export const AddBatchModal: React.FC<AddBatchModalProps> = ({ subBrands, onClose, onSubmit }) => {
  const [subBrandId, setSubBrandId] = useState(subBrands[0]?.id || '');
  const [batchCode, setBatchCode] = useState(`AP-${String(Date.now()).slice(-4)}-L1`);
  const [sku, setSku] = useState(subBrands[0]?.primarySku || '1L Mineral Bottle (12-pack)');
  const [casesProduced, setCasesProduced] = useState('800');
  const [tdsPpm, setTdsPpm] = useState('68');
  const [phLevel, setPhLevel] = useState('7.3');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosen = subBrands.find((s) => s.id === subBrandId);
    if (!chosen) {
      setError('Create a Sub-Brand first before logging a batch.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        subBrandId: chosen.id,
        subBrandName: chosen.brandName,
        batchCode,
        sku,
        casesProduced: Number(casesProduced),
        tdsPpm: Number(tdsPpm),
        phLevel: Number(phLevel),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log production batch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBackdrop title="Log Production Batch" onClose={onClose}>
      <form onSubmit={handleForm} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Sub-Brand Partner</label>
            <select
              value={subBrandId}
              onChange={(e) => {
                const next = subBrands.find((s) => s.id === e.target.value);
                setSubBrandId(e.target.value);
                if (next) setSku(next.primarySku);
              }}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
            >
              {subBrands.map((sb) => (
                <option key={sb.id} value={sb.id}>
                  {sb.brandName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Batch Code</label>
            <input
              type="text"
              required
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Cases Produced</label>
            <input
              type="number"
              required
              min={1}
              max={1000000}
              value={casesProduced}
              onChange={(e) => setCasesProduced(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Packaged SKU</label>
            <input
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">TDS Reading (ppm)</label>
            <input
              type="number"
              required
              min={0}
              max={2000}
              step="1"
              value={tdsPpm}
              onChange={(e) => setTdsPpm(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">pH Level</label>
            <input
              type="number"
              required
              min={0}
              max={14}
              step="0.1"
              value={phLevel}
              onChange={(e) => setPhLevel(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
        </div>

        {error && <p className="text-xs text-error">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border-strong px-5 py-2 text-xs font-semibold text-deep-teal hover:bg-mist cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Logging...' : 'Log Batch'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
};

interface AddInvoiceModalProps {
  subBrands: SubBrand[];
  onClose: () => void;
  onSubmit: (data: {
    subBrandId: string;
    invoiceNumber: string;
    buyerName: string;
    buyerGstin: string;
    supplyType: SupplyType;
    sku: string;
    cases: number;
    ratePerCase: number;
    status: InvoiceStatus;
  }) => Promise<void>;
}

export const AddInvoiceModal: React.FC<AddInvoiceModalProps> = ({
  subBrands,
  onClose,
  onSubmit,
}) => {
  const [subBrandId, setSubBrandId] = useState(subBrands[0]?.id || '');
  const [invoiceNumber, setInvoiceNumber] = useState(`AP/26-27/${String(Date.now()).slice(-4)}`);
  const [buyerName, setBuyerName] = useState('');
  const [buyerGstin, setBuyerGstin] = useState('27AAACW3910M1Z9');
  const [supplyType, setSupplyType] = useState<SupplyType>('intra_state');
  const [sku, setSku] = useState(subBrands[0]?.primarySku || '1L Mineral Bottle (12-pack)');
  const [cases, setCases] = useState('250');
  const [ratePerCase, setRatePerCase] = useState(String(subBrands[0]?.ratePerCase || 165));
  const [status, setStatus] = useState<InvoiceStatus>('issued');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = calculateGstBreakup(Number(cases), Number(ratePerCase), supplyType);

  const handleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!subBrandId) {
      setError('Create a Sub-Brand first before issuing an invoice.');
      return;
    }
    const cleanGstin = buyerGstin.trim().toUpperCase();
    if (!GSTIN_REGEX.test(cleanGstin)) {
      setError('Enter a valid 15-character Buyer GSTIN.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        subBrandId,
        invoiceNumber,
        buyerName,
        buyerGstin: cleanGstin,
        supplyType,
        sku,
        cases: Number(cases),
        ratePerCase: Number(ratePerCase),
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue invoice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalBackdrop title="New GST Tax Invoice (HSN 22011010)" onClose={onClose}>
      <form onSubmit={handleForm} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Invoice Number</label>
            <input
              type="text"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Sub-Brand</label>
            <select
              value={subBrandId}
              onChange={(e) => {
                const next = subBrands.find((s) => s.id === e.target.value);
                setSubBrandId(e.target.value);
                if (next) {
                  setSku(next.primarySku);
                  setRatePerCase(String(next.ratePerCase));
                }
              }}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
            >
              {subBrands.map((sb) => (
                <option key={sb.id} value={sb.id}>
                  {sb.brandName}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Buyer Legal Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="e.g., Western Ghats Distributors LLP"
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Buyer GSTIN</label>
            <input
              type="text"
              required
              maxLength={15}
              value={buyerGstin}
              onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm uppercase focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Supply Type</label>
            <select
              value={supplyType}
              onChange={(e) => setSupplyType(e.target.value as SupplyType)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
            >
              <option value="intra_state">Intra-State (CGST 9% + SGST 9%)</option>
              <option value="inter_state">Inter-State (IGST 18%)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">SKU Description</label>
            <input
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Cases</label>
            <input
              type="number"
              required
              min={1}
              max={1000000}
              value={cases}
              onChange={(e) => setCases(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-deep-teal mb-1">Rate / Case (INR)</label>
            <input
              type="number"
              required
              min={1}
              max={100000}
              value={ratePerCase}
              onChange={(e) => setRatePerCase(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 font-mono text-sm focus:border-deep-teal focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Initial Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-sm bg-surface focus:border-deep-teal focus:outline-none"
            >
              <option value="issued">Issued</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        {/* Live GST Breakup Summary */}
        <div className="rounded-card bg-mist p-4 space-y-1.5 text-xs">
          <div className="flex justify-between text-muted">
            <span>Taxable Value</span>
            <span className="font-mono tabular-nums text-on-surface">{formatInr(preview.taxableValue)}</span>
          </div>
          {supplyType === 'intra_state' ? (
            <div className="flex justify-between text-muted">
              <span>CGST (9%) + SGST (9%)</span>
              <span className="font-mono tabular-nums text-on-surface">
                {formatInr(preview.cgstAmount)} + {formatInr(preview.sgstAmount)}
              </span>
            </div>
          ) : (
            <div className="flex justify-between text-muted">
              <span>IGST (18%)</span>
              <span className="font-mono tabular-nums text-on-surface">{formatInr(preview.igstAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-border-subtle pt-1.5 font-semibold text-deep-teal text-sm">
            <span>Grand Total</span>
            <span className="font-mono tabular-nums">{formatInr(preview.totalAmount)}</span>
          </div>
        </div>

        {error && <p className="text-xs text-error">{error}</p>}

        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border-strong px-5 py-2 text-xs font-semibold text-deep-teal hover:bg-mist cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Issuing...' : 'Create Invoice'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  );
};
