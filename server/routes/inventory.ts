import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { InventoryItem, StockMovement, SubBrand } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';
import { handleLowStockCrossing } from '../utils/notifications.ts';

const router = Router();

class InventoryHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const VALID_CATEGORIES = new Set(['raw_material', 'packaging', 'finished_goods', 'spare_parts']);
const VALID_UNITS = new Set(['cases', 'units', 'kg', 'liters', 'rolls']);
const VALID_MOVEMENT_TYPES = new Set(['in', 'out', 'adjustment', 'dispatch']);

// All inventory routes are admin-only within the logged-in admin's company
router.use(requireAuth, requireRole(['admin']));

// GET /api/inventory — List all inventory items for company
router.get('/', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const items = await InventoryItem.find({ companyId: req.auth!.companyId }).sort({ name: 1, createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load inventory items.',
    });
  }
});

// GET /api/inventory/movements — List stock movement history for company
router.get('/movements', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const filter: Record<string, unknown> = { companyId: req.auth!.companyId };
    if (typeof req.query.inventoryItemId === 'string' && mongoose.Types.ObjectId.isValid(req.query.inventoryItemId)) {
      filter.inventoryItemId = req.query.inventoryItemId;
    }

    const movements = await StockMovement.find(filter)
      .sort({ createdAt: -1 })
      .limit(100);
    return res.status(200).json({ ok: true, items: movements.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load stock movements.',
    });
  }
});

// POST /api/inventory — Create inventory item (records initial stock movement in transaction if > 0)
router.post('/', requireCsrf, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;
    const companyId = req.auth!.companyId;
    const performedBy = req.auth!.userId;

    const skuCode = typeof body.skuCode === 'string' ? body.skuCode.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : 'packaging';
    const unit = typeof body.unit === 'string' ? body.unit.trim() : 'units';
    const quantityOnHand = Number(body.quantityOnHand ?? 0);
    const reorderLevel = Number(body.reorderLevel ?? 0);
    const unitCost = Number(body.unitCost ?? 0);
    const rawSubBrandId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';

    if (skuCode.length < 2 || name.length < 2) {
      return res.status(400).json({ ok: false, error: 'SKU code and item name are required.' });
    }
    if (!VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventory category.' });
    }
    if (!VALID_UNITS.has(unit)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventory unit.' });
    }
    if (!Number.isFinite(quantityOnHand) || quantityOnHand < 0) {
      return res.status(400).json({ ok: false, error: 'Initial stock cannot be negative.' });
    }
    if (!Number.isFinite(reorderLevel) || reorderLevel < 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      return res.status(400).json({ ok: false, error: 'Reorder level and unit cost must be non-negative.' });
    }
    if (rawSubBrandId && !mongoose.Types.ObjectId.isValid(rawSubBrandId)) {
      return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
    }

    let createdItem: ReturnType<InstanceType<typeof InventoryItem>['toJSON']> | null = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        if (rawSubBrandId) {
          const sb = await SubBrand.findOne({ _id: rawSubBrandId, companyId }).session(session);
          if (!sb) {
            throw new InventoryHttpError(404, 'Referenced sub-brand does not exist within your company.');
          }
        }

        const existingSku = await InventoryItem.findOne({ companyId, skuCode }).session(session);
        if (existingSku) {
          throw new InventoryHttpError(409, `An inventory item with SKU "${skuCode}" already exists.`);
        }

        const [item] = await InventoryItem.create(
          [
            {
              companyId,
              subBrandId: rawSubBrandId || null,
              skuCode,
              name,
              category,
              unit,
              quantityOnHand,
              reorderLevel,
              unitCost,
            },
          ],
          { session }
        );

        if (quantityOnHand > 0) {
          await StockMovement.create(
            [
              {
                companyId,
                subBrandId: item.subBrandId ?? null,
                inventoryItemId: item._id,
                performedBy,
                movementType: 'in',
                quantity: quantityOnHand,
                reason: 'Opening stock balance',
              },
            ],
            { session }
          );
        }

        await recordAuditLog(
          {
            companyId,
            subBrandId: item.subBrandId ?? null,
            actorId: performedBy,
            actorRole: req.auth!.role,
            action: 'inventory.created',
            resourceType: 'InventoryItem',
            resourceId: String(item._id),
            summary: `Created inventory item ${item.name} (${item.skuCode}) with stock ${item.quantityOnHand} ${item.unit}`,
            oldValues: null,
            newValues: {
              skuCode: item.skuCode,
              name: item.name,
              category: item.category,
              unit: item.unit,
              quantityOnHand: item.quantityOnHand,
              reorderLevel: item.reorderLevel,
              unitCost: item.unitCost,
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        createdItem = item.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({ ok: true, item: createdItem });
  } catch (err) {
    if (err instanceof InventoryHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create inventory item.',
    });
  }
});

// PATCH /api/inventory/:id — Edit item metadata (name, category, unit, reorderLevel, unitCost, optional subBrandId)
router.patch('/:id', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventory item ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    const item = await InventoryItem.findOne({ _id: id, companyId });
    if (!item) {
      return res.status(404).json({ ok: false, error: 'Inventory item not found.' });
    }

    const oldSnapshot = {
      name: item.name,
      skuCode: item.skuCode,
      category: item.category,
      unit: item.unit,
      reorderLevel: item.reorderLevel,
      unitCost: item.unitCost,
      quantityOnHand: item.quantityOnHand,
    };

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.name === 'string') item.name = body.name.trim();
    if (typeof body.skuCode === 'string') item.skuCode = body.skuCode.trim().toUpperCase();
    if (typeof body.category === 'string') {
      if (!VALID_CATEGORIES.has(body.category)) {
        return res.status(400).json({ ok: false, error: 'Invalid inventory category.' });
      }
      item.category = body.category as typeof item.category;
    }
    if (typeof body.unit === 'string') {
      if (!VALID_UNITS.has(body.unit)) {
        return res.status(400).json({ ok: false, error: 'Invalid unit.' });
      }
      item.unit = body.unit as typeof item.unit;
    }
    if (body.reorderLevel !== undefined) item.reorderLevel = Number(body.reorderLevel);
    if (body.unitCost !== undefined) item.unitCost = Number(body.unitCost);
    if (body.subBrandId !== undefined) {
      const sbId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';
      if (sbId) {
        if (!mongoose.Types.ObjectId.isValid(sbId)) {
          return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
        }
        const sb = await SubBrand.findOne({ _id: sbId, companyId });
        if (!sb) {
          return res.status(404).json({ ok: false, error: 'Referenced sub-brand not found.' });
        }
        item.subBrandId = sb._id;
      } else {
        item.subBrandId = null;
      }
    }

    await handleLowStockCrossing(item);
    await item.save();

    await recordAuditLog({
      companyId,
      subBrandId: item.subBrandId ?? null,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'inventory.updated',
      resourceType: 'InventoryItem',
      resourceId: String(item._id),
      summary: `Updated inventory item ${item.name} (${item.skuCode})`,
      oldValues: oldSnapshot,
      newValues: {
        name: item.name,
        skuCode: item.skuCode,
        category: item.category,
        unit: item.unit,
        reorderLevel: item.reorderLevel,
        unitCost: item.unitCost,
        quantityOnHand: item.quantityOnHand,
      },
      ipAddress: extractClientIp(req),
    });

    return res.status(200).json({ ok: true, item: item.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update inventory item.',
    });
  }
});

// POST /api/inventory/:id/movements — Record stock in or usage/out in a MongoDB transaction; blocks negative stock
router.post('/:id/movements', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid inventory item ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    const performedBy = req.auth!.userId;
    const body = (req.body || {}) as Record<string, unknown>;

    const movementType = typeof body.movementType === 'string' ? body.movementType.trim() : '';
    const quantity = Number(body.quantity);
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (!VALID_MOVEMENT_TYPES.has(movementType)) {
      return res.status(400).json({ ok: false, error: 'Invalid movement type.' });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ ok: false, error: 'Movement quantity must be greater than zero.' });
    }
    if (reason.length < 2) {
      return res.status(400).json({ ok: false, error: 'Movement reason is required (min 2 chars).' });
    }

    let updatedItem: ReturnType<InstanceType<typeof InventoryItem>['toJSON']> | null = null;
    let createdMovement: ReturnType<InstanceType<typeof StockMovement>['toJSON']> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const item = await InventoryItem.findOne({ _id: id, companyId }).session(session);
        if (!item) {
          throw new InventoryHttpError(404, 'Inventory item not found.');
        }

        const prevQty = Number(item.quantityOnHand);
        const isDeduction = movementType === 'out' || movementType === 'dispatch';
        const nextQty = isDeduction ? prevQty - quantity : prevQty + quantity;

        if (nextQty < 0) {
          throw new InventoryHttpError(
            400,
            `Insufficient stock: cannot deduct ${quantity} ${item.unit} when only ${item.quantityOnHand} ${item.unit} are on hand.`
          );
        }

        item.quantityOnHand = nextQty;
        await handleLowStockCrossing(item, session);
        await item.save({ session });

        const [movement] = await StockMovement.create(
          [
            {
              companyId,
              subBrandId: item.subBrandId ?? null,
              inventoryItemId: item._id,
              performedBy,
              movementType,
              quantity,
              reason,
            },
          ],
          { session }
        );

        await recordAuditLog(
          {
            companyId,
            subBrandId: item.subBrandId ?? null,
            actorId: performedBy,
            actorRole: req.auth!.role,
            action: 'inventory.stock_changed',
            resourceType: 'InventoryItem',
            resourceId: String(item._id),
            summary: `${item.name} stock ${movementType}: ${prevQty} → ${nextQty} ${item.unit} (${reason})`,
            oldValues: { quantityOnHand: prevQty },
            newValues: { quantityOnHand: nextQty, movementType, quantity, reason },
            ipAddress: extractClientIp(req),
          },
          session
        );

        updatedItem = item.toJSON();
        createdMovement = movement.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({
      ok: true,
      item: updatedItem,
      movement: createdMovement,
    });
  } catch (err) {
    if (err instanceof InventoryHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to record stock movement.',
    });
  }
});

export default router;
