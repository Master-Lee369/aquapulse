import type mongoose from 'mongoose';
import { Notification, type IInventoryItem } from '../models/index.ts';

function formatInr(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Fires at most ONE low-stock notification per crossing into or below reorderLevel.
 * Mutates item.lowStockAlertActive in-memory; caller must save item (or saves inside same transaction).
 */
export async function handleLowStockCrossing(
  item: IInventoryItem,
  session?: mongoose.ClientSession
): Promise<boolean> {
  const isLow = Number(item.quantityOnHand) <= Number(item.reorderLevel);

  if (isLow) {
    if (item.lowStockAlertActive) {
      return false;
    }
    item.lowStockAlertActive = true;
    await Notification.create(
      [
        {
          companyId: item.companyId,
          // Keep low_stock company/admin-scoped (never exposed to sub-brand owners)
          subBrandId: null,
          type: 'low_stock',
          title: `Low Stock Alert · ${item.name}`,
          message: `${item.name} (${item.skuCode}) dropped to ${item.quantityOnHand} ${item.unit}, at or below reorder level ${item.reorderLevel} ${item.unit}.`,
          severity: 'warning',
          relatedId: String(item._id),
          read: false,
        },
      ],
      session ? { session } : undefined
    );
    return true;
  }

  if (item.lowStockAlertActive) {
    item.lowStockAlertActive = false;
  }
  return false;
}

export async function createPaymentReceivedNotification(
  params: {
    companyId: mongoose.Types.ObjectId | string;
    subBrandId: mongoose.Types.ObjectId | string | null;
    paymentId: mongoose.Types.ObjectId | string;
    amount: number;
    mode: string;
    referenceNumber: string;
    subBrandName?: string;
    balanceAmount?: number;
  },
  session?: mongoose.ClientSession
): Promise<void> {
  const brandLabel = params.subBrandName ? ` for ${params.subBrandName}` : '';
  const balText =
    typeof params.balanceAmount === 'number'
      ? ` Remaining balance: ${formatInr(params.balanceAmount)}.`
      : '';

  await Notification.create(
    [
      {
        companyId: params.companyId,
        subBrandId: params.subBrandId || null,
        type: 'payment_received',
        title: `Payment Received · ${formatInr(params.amount)}`,
        message: `Recorded ${formatInr(params.amount)} via ${params.mode.toUpperCase()} (Ref: ${params.referenceNumber})${brandLabel}.${balText}`,
        severity: 'success',
        relatedId: String(params.paymentId),
        read: false,
      },
    ],
    session ? { session } : undefined
  );
}
