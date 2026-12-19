import type mongoose from 'mongoose';
import { GstInvoice, Payment, ProductionRecord } from '../models/index.ts';

export class PaymentHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

export async function syncTargetBalances(
  session: mongoose.ClientSession,
  companyId: string,
  targets: {
    productionRecordId?: mongoose.Types.ObjectId | string | null;
    invoiceId?: mongoose.Types.ObjectId | string | null;
  }
) {
  let updatedProduction: ReturnType<InstanceType<typeof ProductionRecord>['toJSON']> | null = null;
  let updatedInvoice: ReturnType<InstanceType<typeof GstInvoice>['toJSON']> | null = null;
  let oldProductionSnapshot: { paidAmount: number; balanceAmount: number; subBrandName: string } | null = null;

  if (targets.productionRecordId) {
    const prod = await ProductionRecord.findOne({
      _id: targets.productionRecordId,
      companyId,
    }).session(session);
    if (!prod) {
      throw new PaymentHttpError(404, 'Referenced production record does not exist in your company.');
    }

    oldProductionSnapshot = {
      paidAmount: Number(prod.paidAmount || 0),
      balanceAmount: Number(prod.balanceAmount ?? Math.max(0, prod.totalAmount - prod.paidAmount)),
      subBrandName: prod.subBrandName || '',
    };

    const clearedPayments = await Payment.find({
      companyId,
      productionRecordId: prod._id,
      status: 'cleared',
    }).session(session);

    const sumPaid = roundCurrency(clearedPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0));
    if (sumPaid > prod.totalAmount) {
      throw new PaymentHttpError(
        400,
        `Overpayment rejected: total paid (₹${sumPaid}) exceeds production total (₹${prod.totalAmount}). Remaining balance is ₹${roundCurrency(prod.totalAmount - prod.paidAmount)}.`
      );
    }

    prod.paidAmount = sumPaid;
    prod.balanceAmount = roundCurrency(prod.totalAmount - sumPaid);
    await prod.save({ session });
    updatedProduction = prod.toJSON();
  }

  if (targets.invoiceId) {
    const inv = await GstInvoice.findOne({
      _id: targets.invoiceId,
      companyId,
    }).session(session);
    if (!inv) {
      throw new PaymentHttpError(404, 'Referenced GST invoice does not exist in your company.');
    }

    const clearedInvPayments = await Payment.find({
      companyId,
      invoiceId: inv._id,
      status: 'cleared',
    }).session(session);

    const sumInvPaid = roundCurrency(clearedInvPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0));
    if (sumInvPaid > inv.totalAmount) {
      throw new PaymentHttpError(
        400,
        `Overpayment rejected: total paid (₹${sumInvPaid}) exceeds invoice total (₹${inv.totalAmount}).`
      );
    }

    if (inv.status !== 'cancelled') {
      if (sumInvPaid >= inv.totalAmount && inv.totalAmount > 0) {
        inv.status = 'paid';
      } else if (inv.status === 'paid' && sumInvPaid < inv.totalAmount) {
        inv.status = 'issued';
      }
      await inv.save({ session });
    }
    updatedInvoice = inv.toJSON();
  }

  return { updatedProduction, updatedInvoice, oldProductionSnapshot };
}
