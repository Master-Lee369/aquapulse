import React from 'react';
import type { Company, GstInvoice } from '../../types/aquapulse';
import { formatInr, formatNumber } from '../../utils/gst';

interface InvoicePreviewModalProps {
  invoice: GstInvoice | null;
  company: Company;
  onClose: () => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  invoice,
  company,
  onClose,
}) => {
  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-deep-teal-deepest/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-preview-title"
    >
      <div className="w-full max-w-2xl rounded-panel bg-surface border border-border-subtle shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-4 bg-mist/60">
          <div>
            <h2 id="invoice-preview-title" className="font-headline text-lg font-semibold text-deep-teal">
              Tax Invoice {invoice.invoiceNumber}
            </h2>
            <p className="text-xs text-muted">
              HSN {invoice.hsnCode} · {invoice.supplyType === 'intra_state' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full border border-border-strong bg-surface px-4 py-1.5 text-xs font-semibold text-deep-teal hover:bg-mist transition-colors cursor-pointer"
            >
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="rounded-full p-1.5 text-muted hover:text-deep-teal hover:bg-mist transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-b border-border-subtle pb-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted uppercase tracking-wide">Supplier</p>
              <p className="font-headline font-semibold text-deep-teal">{company.name}</p>
              <p className="font-mono text-xs text-on-surface">GSTIN: {company.gstin}</p>
              <p className="text-xs text-muted">
                {company.city}, {company.state}
              </p>
              <p className="font-mono text-xs text-muted">
                BIS {company.bisLicense} · FSSAI {company.fssaiLicense}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted uppercase tracking-wide">Bill To</p>
              <p className="font-headline font-semibold text-deep-teal">{invoice.buyerName}</p>
              <p className="font-mono text-xs text-on-surface">GSTIN: {invoice.buyerGstin}</p>
              <p className="text-xs text-muted capitalize">Status: {invoice.status}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">SKU Description</th>
                  <th className="py-2 px-3 font-medium">HSN</th>
                  <th className="py-2 px-3 font-medium text-right">Cases</th>
                  <th className="py-2 px-3 font-medium text-right">Rate</th>
                  <th className="py-2 pl-3 font-medium text-right">Taxable Value</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border-subtle text-sm">
                  <td className="py-3 pr-3 font-medium text-deep-teal">{invoice.sku}</td>
                  <td className="py-3 px-3 font-mono text-xs text-muted">{invoice.hsnCode}</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right">{formatNumber(invoice.cases)}</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right">{formatInr(invoice.ratePerCase)}</td>
                  <td className="py-3 pl-3 font-mono tabular-nums text-right font-medium">
                    {formatInr(invoice.taxableValue)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full max-w-xs space-y-2 text-xs">
              <div className="flex justify-between text-muted">
                <span>Taxable Subtotal</span>
                <span className="font-mono tabular-nums text-on-surface">{formatInr(invoice.taxableValue)}</span>
              </div>
              {invoice.supplyType === 'intra_state' ? (
                <>
                  <div className="flex justify-between text-muted">
                    <span>CGST (9%)</span>
                    <span className="font-mono tabular-nums text-on-surface">{formatInr(invoice.cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>SGST (9%)</span>
                    <span className="font-mono tabular-nums text-on-surface">{formatInr(invoice.sgstAmount)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-muted">
                  <span>IGST (18%)</span>
                  <span className="font-mono tabular-nums text-on-surface">{formatInr(invoice.igstAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border-subtle pt-2 text-sm font-semibold text-deep-teal">
                <span>Invoice Total</span>
                <span className="font-mono tabular-nums">{formatInr(invoice.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
