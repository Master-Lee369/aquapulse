import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import {
  GSTIN_PATTERN,
  InventoryItem,
  Purchase,
  StockMovement,
  SubBrand,
} from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';
import { handleLowStockCrossing } from '../utils/notifications.ts';

const router = Router();

class OpsHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

const VALID_CATEGORIES = new Set([
  'preforms',
  'caps',
  'labels',
  'shrink_film',
  'bottles',
  'cartons',
  'seals',
  'chemicals',
  'consumables',
  'other',
]);
const VALID_MODES = new Set(['upi', 'neft', 'rtgs', 'cheque', 'cash', 'card', 'razorpay']);
const VALID_STATUSES = new Set(['ordered', 'received', 'paid', 'cancelled']);

// All purchase routes are admin-only within the logged-in admin's company
router.use(requireAuth, requireRole(['admin']));

// GET /api/purchases
router.get('/', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const filter: Record<string, unknown> = { companyId: req.auth!.companyId };

    if (typeof req.query.status === 'string' && VALID_STATUSES.has(req.query.status)) {
      filter.status = req.query.status;
    }
    if (typeof req.query.category === 'string' && VALID_CATEGORIES.has(req.query.category)) {
      filter.itemCategory = req.query.category;
    }

    const items = await Purchase.find(filter).sort({ purchaseDate: -1, createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load purchases.',
    });
  }
});

// POST /api/purchases — Server computes totalAmount and balanceAmount; optionally receives & adds stock in transaction
router.post('/', requireCsrf, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;
    const companyId = req.auth!.companyId;
    const recordedBy = req.auth!.userId;

    const vendorName = typeof body.vendorName === 'string' ? body.vendorName.trim() : '';
    const vendorGstin = typeof body.vendorGstin === 'string' ? body.vendorGstin.trim().toUpperCase() : '';
    const invoiceNumber = typeof body.invoiceNumber === 'string' ? body.invoiceNumber.trim() : '';
    const itemCategory = typeof body.itemCategory === 'string' ? body.itemCategory.trim() : '';
    const quantity = Number(body.quantity);
    const unitPrice = Number(body.unitPrice);
    const gstAmount = roundCurrency(Number(body.gstAmount ?? 0));
    const paidAmount = roundCurrency(Number(body.paidAmount ?? 0));
    const paymentMode = typeof body.paymentMode === 'string' ? body.paymentMode.trim().toLowerCase() : 'upi';
    const purchaseDate = body.purchaseDate ? new Date(String(body.purchaseDate)) : new Date();
    const status = typeof body.status === 'string' ? body.status.trim() : 'ordered';
    const rawSubBrandId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';
    const rawInventoryItemId = typeof body.inventoryItemId === 'string' ? body.inventoryItemId.trim() : '';

    if (vendorName.length < 2 || invoiceNumber.length < 2) {
      return res.status(400).json({ ok: false, error: 'Supplier name and invoice number are required.' });
    }
    if (vendorGstin && !GSTIN_PATTERN.test(vendorGstin)) {
      return res.status(400).json({ ok: false, error: 'Invalid vendor GSTIN format.' });
    }
    if (!VALID_CATEGORIES.has(itemCategory)) {
      return res.status(400).json({ ok: false, error: 'Invalid item category.' });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ ok: false, error: 'Quantity must be greater than zero.' });
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(gstAmount) || gstAmount < 0) {
      return res.status(400).json({ ok: false, error: 'Unit cost and GST must be non-negative numbers.' });
    }
    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
      return res.status(400).json({ ok: false, error: 'Paid amount must be non-negative.' });
    }
    if (!VALID_MODES.has(paymentMode)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment mode.' });
    }
    if (!VALID_STATUSES.has(status) || status === 'cancelled') {
      return res.status(400).json({ ok: false, error: 'Invalid initial purchase status.' });
    }
    if (Number.isNaN(purchaseDate.getTime())) {
      return res.status(400).json({ ok: false, error: 'Invalid purchase date.' });
    }
    if (rawSubBrandId && !mongoose.Types.ObjectId.isValid(rawSubBrandId)) {
      return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
    }
    if (rawInventoryItemId && !mongoose.Types.ObjectId.isValid(rawInventoryItemId)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventoryItemId.' });
    }

    const totalAmount = roundCurrency(quantity * unitPrice + gstAmount);
    if (paidAmount > totalAmount) {
      return res.status(400).json({
        ok: false,
        error: `Paid amount (₹${paidAmount}) cannot exceed total (₹${totalAmount}).`,
      });
    }
    const balanceAmount = roundCurrency(totalAmount - paidAmount);

    let createdPurchase: ReturnType<InstanceType<typeof Purchase>['toJSON']> | null = null;
    let updatedItem: ReturnType<InstanceType<typeof InventoryItem>['toJSON']> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        if (rawSubBrandId) {
          const sb = await SubBrand.findOne({ _id: rawSubBrandId, companyId }).session(session);
          if (!sb) {
            throw new OpsHttpError(404, 'Referenced sub-brand does not exist within your company.');
          }
        }

        let linkedItem: InstanceType<typeof InventoryItem> | null = null;
        if (rawInventoryItemId) {
          linkedItem = await InventoryItem.findOne({ _id: rawInventoryItemId, companyId }).session(session);
          if (!linkedItem) {
            throw new OpsHttpError(404, 'Referenced inventory item does not exist within your company.');
          }
        }

        const shouldApplyStock = status === 'received' && Boolean(linkedItem);

        const [purchaseDoc] = await Purchase.create(
          [
            {
              companyId,
              subBrandId: rawSubBrandId || null,
              inventoryItemId: linkedItem ? linkedItem._id : null,
              stockApplied: shouldApplyStock,
              recordedBy,
              vendorName,
              vendorGstin,
              invoiceNumber,
              itemCategory,
              quantity,
              unitPrice,
              gstAmount,
              totalAmount,
              paidAmount,
              balanceAmount,
              paymentMode,
              purchaseDate,
              status,
            },
          ],
          { session }
        );

        if (shouldApplyStock && linkedItem) {
          const prevQty = Number(linkedItem.quantityOnHand);
          linkedItem.quantityOnHand = prevQty + quantity;
          await handleLowStockCrossing(linkedItem, session);
          await linkedItem.save({ session });

          await StockMovement.create(
            [
              {
                companyId,
                subBrandId: purchaseDoc.subBrandId ?? linkedItem.subBrandId ?? null,
                inventoryItemId: linkedItem._id,
                performedBy: recordedBy,
                movementType: 'in',
                quantity,
                reason: `Purchase received: ${invoiceNumber} (${vendorName})`,
              },
            ],
            { session }
          );
          updatedItem = linkedItem.toJSON();
        }

        await recordAuditLog(
          {
            companyId,
            subBrandId: purchaseDoc.subBrandId ?? null,
            actorId: recordedBy,
            actorRole: req.auth!.role,
            action: 'purchase.created',
            resourceType: 'Purchase',
            resourceId: String(purchaseDoc._id),
            summary: `Created purchase ${purchaseDoc.invoiceNumber} from ${purchaseDoc.vendorName} (₹${purchaseDoc.totalAmount})`,
            oldValues: null,
            newValues: {
              invoiceNumber: purchaseDoc.invoiceNumber,
              vendorName: purchaseDoc.vendorName,
              itemCategory: purchaseDoc.itemCategory,
              quantity: purchaseDoc.quantity,
              totalAmount: purchaseDoc.totalAmount,
              paidAmount: purchaseDoc.paidAmount,
              balanceAmount: purchaseDoc.balanceAmount,
              status: purchaseDoc.status,
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        createdPurchase = purchaseDoc.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({
      ok: true,
      item: createdPurchase,
      inventoryItem: updatedItem,
    });
  } catch (err) {
    if (err instanceof OpsHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create purchase.',
    });
  }
});

// PATCH /api/purchases/:id — Edit purchase details and recalculate server totals
router.patch('/:id', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid purchase ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    const body = (req.body || {}) as Record<string, unknown>;

    const purchase = await Purchase.findOne({ _id: id, companyId });
    if (!purchase) {
      return res.status(404).json({ ok: false, error: 'Purchase not found.' });
    }
    if (purchase.status === 'cancelled') {
      return res.status(409).json({ ok: false, error: 'Cancelled purchases cannot be edited.' });
    }

    const oldSnapshot = {
      vendorName: purchase.vendorName,
      invoiceNumber: purchase.invoiceNumber,
      quantity: purchase.quantity,
      unitPrice: purchase.unitPrice,
      gstAmount: purchase.gstAmount,
      totalAmount: purchase.totalAmount,
      paidAmount: purchase.paidAmount,
      balanceAmount: purchase.balanceAmount,
      status: purchase.status,
    };

    if (typeof body.vendorName === 'string') purchase.vendorName = body.vendorName.trim();
    if (typeof body.vendorGstin === 'string') {
      const gst = body.vendorGstin.trim().toUpperCase();
      if (gst && !GSTIN_PATTERN.test(gst)) {
        return res.status(400).json({ ok: false, error: 'Invalid vendor GSTIN format.' });
      }
      purchase.vendorGstin = gst;
    }
    if (typeof body.invoiceNumber === 'string') purchase.invoiceNumber = body.invoiceNumber.trim();
    if (typeof body.itemCategory === 'string') {
      if (!VALID_CATEGORIES.has(body.itemCategory)) {
        return res.status(400).json({ ok: false, error: 'Invalid item category.' });
      }
      purchase.itemCategory = body.itemCategory as typeof purchase.itemCategory;
    }
    if (body.quantity !== undefined) {
      const nextQty = Number(body.quantity);
      if (purchase.stockApplied && nextQty !== purchase.quantity) {
        return res.status(409).json({
          ok: false,
          error: 'Cancel the received purchase before changing quantity after stock was added.',
        });
      }
      purchase.quantity = nextQty;
    }
    if (body.unitPrice !== undefined) purchase.unitPrice = Number(body.unitPrice);
    if (body.gstAmount !== undefined) purchase.gstAmount = roundCurrency(Number(body.gstAmount));
    if (body.paidAmount !== undefined) purchase.paidAmount = roundCurrency(Number(body.paidAmount));
    if (typeof body.paymentMode === 'string') {
      const mode = body.paymentMode.trim().toLowerCase();
      if (!VALID_MODES.has(mode)) {
        return res.status(400).json({ ok: false, error: 'Invalid payment mode.' });
      }
      purchase.paymentMode = mode as typeof purchase.paymentMode;
    }
    if (body.purchaseDate !== undefined) {
      const dt = new Date(String(body.purchaseDate));
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid purchase date.' });
      }
      purchase.purchaseDate = dt;
    }
    if (body.subBrandId !== undefined) {
      const sbId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';
      if (sbId) {
        if (!mongoose.Types.ObjectId.isValid(sbId)) {
          return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
        }
        const sb = await SubBrand.findOne({ _id: sbId, companyId });
        if (!sb) {
          return res.status(404).json({ ok: false, error: 'Referenced sub-brand not found in your company.' });
        }
        purchase.subBrandId = sb._id;
      } else {
        purchase.subBrandId = null;
      }
    }
    if (typeof body.status === 'string') {
      if (body.status === 'cancelled' || body.status === 'received') {
        return res.status(400).json({
          ok: false,
          error: 'Use /receive or /cancel endpoints for stock-linked status transitions.',
        });
      }
      if (!VALID_STATUSES.has(body.status)) {
        return res.status(400).json({ ok: false, error: 'Invalid status.' });
      }
      purchase.status = body.status as typeof purchase.status;
    }

    const total = roundCurrency(
      Number(purchase.quantity) * Number(purchase.unitPrice) + Number(purchase.gstAmount)
    );
    if (purchase.paidAmount > total) {
      return res.status(400).json({
        ok: false,
        error: `Paid amount (₹${purchase.paidAmount}) cannot exceed total (₹${total}).`,
      });
    }
    purchase.totalAmount = total;
    purchase.balanceAmount = roundCurrency(total - purchase.paidAmount);

    await purchase.save();

    await recordAuditLog({
      companyId,
      subBrandId: purchase.subBrandId ?? null,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'purchase.updated',
      resourceType: 'Purchase',
      resourceId: String(purchase._id),
      summary: `Updated purchase ${purchase.invoiceNumber} (total ₹${oldSnapshot.totalAmount} → ₹${purchase.totalAmount})`,
      oldValues: oldSnapshot,
      newValues: {
        vendorName: purchase.vendorName,
        invoiceNumber: purchase.invoiceNumber,
        quantity: purchase.quantity,
        unitPrice: purchase.unitPrice,
        gstAmount: purchase.gstAmount,
        totalAmount: purchase.totalAmount,
        paidAmount: purchase.paidAmount,
        balanceAmount: purchase.balanceAmount,
        status: purchase.status,
      },
      ipAddress: extractClientIp(req),
    });

    return res.status(200).json({ ok: true, item: purchase.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update purchase.',
    });
  }
});

// POST /api/purchases/:id/receive — Marks purchase received, links optional inventoryItemId, increases stock ONCE in transaction
router.post('/:id/receive', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid purchase ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    const performedBy = req.auth!.userId;
    const body = (req.body || {}) as Record<string, unknown>;
    const requestedItemId =
      typeof body.inventoryItemId === 'string' ? body.inventoryItemId.trim() : '';

    if (requestedItemId && !mongoose.Types.ObjectId.isValid(requestedItemId)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventoryItemId.' });
    }

    let updatedPurchase: ReturnType<InstanceType<typeof Purchase>['toJSON']> | null = null;
    let updatedItem: ReturnType<InstanceType<typeof InventoryItem>['toJSON']> | null = null;
    let alreadyReceived = false;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const purchase = await Purchase.findOne({ _id: id, companyId }).session(session);
        if (!purchase) {
          throw new OpsHttpError(404, 'Purchase not found.');
        }
        if (purchase.status === 'cancelled') {
          throw new OpsHttpError(409, 'Cancelled purchase cannot be received.');
        }

        const targetItemId = requestedItemId || (purchase.inventoryItemId ? String(purchase.inventoryItemId) : '');
        let item: InstanceType<typeof InventoryItem> | null = null;
        if (targetItemId) {
          item = await InventoryItem.findOne({ _id: targetItemId, companyId }).session(session);
          if (!item) {
            throw new OpsHttpError(404, 'Linked inventory item not found within your company.');
          }
        }

        // Idempotent guard: if stock was already applied for this purchase, NEVER increase stock again
        if (purchase.stockApplied) {
          alreadyReceived = true;
          updatedPurchase = purchase.toJSON();
          updatedItem = item ? item.toJSON() : null;
          return;
        }

        const prevStatus = purchase.status;
        let prevItemQty: number | null = null;
        purchase.status = 'received';
        if (item) {
          purchase.inventoryItemId = item._id;
          purchase.stockApplied = true;
          prevItemQty = Number(item.quantityOnHand);
          item.quantityOnHand = prevItemQty + Number(purchase.quantity);
          await handleLowStockCrossing(item, session);
          await item.save({ session });

          await StockMovement.create(
            [
              {
                companyId,
                subBrandId: purchase.subBrandId ?? item.subBrandId ?? null,
                inventoryItemId: item._id,
                performedBy,
                movementType: 'in',
                quantity: purchase.quantity,
                reason: `Purchase received: ${purchase.invoiceNumber} (${purchase.vendorName})`,
              },
            ],
            { session }
          );

          updatedItem = item.toJSON();
        }

        await purchase.save({ session });

        await recordAuditLog(
          {
            companyId,
            subBrandId: purchase.subBrandId ?? null,
            actorId: performedBy,
            actorRole: req.auth!.role,
            action: 'purchase.received',
            resourceType: 'Purchase',
            resourceId: String(purchase._id),
            summary: `Received purchase ${purchase.invoiceNumber}${
              item ? ` (+${purchase.quantity} to ${item.name})` : ''
            }`,
            oldValues: {
              status: prevStatus,
              stockApplied: false,
              ...(prevItemQty !== null ? { inventoryQuantity: prevItemQty } : {}),
            },
            newValues: {
              status: 'received',
              stockApplied: purchase.stockApplied,
              ...(item ? { inventoryQuantity: item.quantityOnHand } : {}),
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        updatedPurchase = purchase.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({
      ok: true,
      alreadyReceived,
      item: updatedPurchase,
      inventoryItem: updatedItem,
    });
  } catch (err) {
    if (err instanceof OpsHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to receive purchase.',
    });
  }
});

// POST /api/purchases/:id/cancel — Cancels purchase and safely reverses stock inside a transaction
router.post('/:id/cancel', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid purchase ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    const performedBy = req.auth!.userId;

    let updatedPurchase: ReturnType<InstanceType<typeof Purchase>['toJSON']> | null = null;
    let updatedItem: ReturnType<InstanceType<typeof InventoryItem>['toJSON']> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const purchase = await Purchase.findOne({ _id: id, companyId }).session(session);
        if (!purchase) {
          throw new OpsHttpError(404, 'Purchase not found.');
        }
        if (purchase.status === 'cancelled') {
          throw new OpsHttpError(409, 'Purchase is already cancelled.');
        }

        const prevStatus = purchase.status;
        let prevItemQty: number | null = null;
        let nextItemQty: number | null = null;

        if (purchase.stockApplied && purchase.inventoryItemId) {
          const item = await InventoryItem.findOne({
            _id: purchase.inventoryItemId,
            companyId,
          }).session(session);

          if (!item) {
            throw new OpsHttpError(404, 'Linked inventory item not found to reverse stock.');
          }

          prevItemQty = Number(item.quantityOnHand);
          if (prevItemQty < Number(purchase.quantity)) {
            throw new OpsHttpError(
              409,
              `Cannot cancel received purchase: available stock (${item.quantityOnHand}) is less than purchase quantity (${purchase.quantity}).`
            );
          }

          nextItemQty = prevItemQty - Number(purchase.quantity);
          item.quantityOnHand = nextItemQty;
          await handleLowStockCrossing(item, session);
          await item.save({ session });

          await StockMovement.create(
            [
              {
                companyId,
                subBrandId: purchase.subBrandId ?? item.subBrandId ?? null,
                inventoryItemId: item._id,
                performedBy,
                movementType: 'adjustment',
                quantity: purchase.quantity,
                reason: `Purchase cancelled reversal: ${purchase.invoiceNumber}`,
              },
            ],
            { session }
          );

          purchase.stockApplied = false;
          updatedItem = item.toJSON();
        }

        purchase.status = 'cancelled';
        await purchase.save({ session });

        await recordAuditLog(
          {
            companyId,
            subBrandId: purchase.subBrandId ?? null,
            actorId: performedBy,
            actorRole: req.auth!.role,
            action: 'purchase.cancelled',
            resourceType: 'Purchase',
            resourceId: String(purchase._id),
            summary: `Cancelled purchase ${purchase.invoiceNumber}`,
            oldValues: {
              status: prevStatus,
              ...(prevItemQty !== null ? { inventoryQuantity: prevItemQty } : {}),
            },
            newValues: {
              status: 'cancelled',
              ...(nextItemQty !== null ? { inventoryQuantity: nextItemQty } : {}),
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        updatedPurchase = purchase.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({
      ok: true,
      item: updatedPurchase,
      inventoryItem: updatedItem,
    });
  } catch (err) {
    if (err instanceof OpsHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to cancel purchase.',
    });
  }
});

export default router;
