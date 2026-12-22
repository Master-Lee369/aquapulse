import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type InventoryCategory = 'raw_material' | 'packaging' | 'finished_goods' | 'spare_parts';
export type InventoryUnit = 'cases' | 'units' | 'kg' | 'liters' | 'rolls';

export interface IInventoryItem extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  skuCode: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  quantityOnHand: number;
  reorderLevel: number;
  lowStockAlertActive: boolean;
  unitCost: number;
  createdAt: Date;
  updatedAt: Date;
}

const inventoryItemSchema = new Schema<IInventoryItem>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    subBrandId: {
      type: Schema.Types.ObjectId,
      ref: 'SubBrand',
      default: null,
      index: true,
    },
    skuCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: ['raw_material', 'packaging', 'finished_goods', 'spare_parts'],
      required: true,
    },
    unit: {
      type: String,
      enum: ['cases', 'units', 'kg', 'liters', 'rolls'],
      required: true,
      default: 'units',
    },
    quantityOnHand: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    reorderLevel: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lowStockAlertActive: {
      type: Boolean,
      required: true,
      default: false,
    },
    unitCost: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

inventoryItemSchema.index({ companyId: 1, subBrandId: 1 });
inventoryItemSchema.index({ companyId: 1, skuCode: 1 }, { unique: true });
inventoryItemSchema.index({ companyId: 1, quantityOnHand: 1, reorderLevel: 1 });

export const InventoryItem =
  mongoose.models.InventoryItem || mongoose.model<IInventoryItem>('InventoryItem', inventoryItemSchema);
