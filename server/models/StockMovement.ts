import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type StockMovementType = 'in' | 'out' | 'adjustment' | 'dispatch';

export interface IStockMovement extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  inventoryItemId: Types.ObjectId;
  batchId?: Types.ObjectId | null;
  performedBy: Types.ObjectId;
  movementType: StockMovementType;
  quantity: number;
  reason: string;
  createdAt: Date;
  updatedAt: Date;
}

const stockMovementSchema = new Schema<IStockMovement>(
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
    inventoryItemId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: 'ProductionRecord',
      default: null,
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    movementType: {
      type: String,
      enum: ['in', 'out', 'adjustment', 'dispatch'],
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 240,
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

stockMovementSchema.index({ companyId: 1, subBrandId: 1 });
stockMovementSchema.index({ companyId: 1, createdAt: -1 });

export const StockMovement =
  mongoose.models.StockMovement || mongoose.model<IStockMovement>('StockMovement', stockMovementSchema);
