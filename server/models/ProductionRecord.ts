import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type BatchStatus = 'qc_pending' | 'approved' | 'dispatched';
export type ProductType = '300ml' | '500ml' | '1L' | '20L';
export type ProductionUnit = 'bottles' | 'cans' | 'cases';

export interface IProductionRecord extends Document {
  companyId: Types.ObjectId;
  ownerId: Types.ObjectId;
  subBrandId: Types.ObjectId;
  subBrandName: string;
  batchCode: string;
  productType: ProductType;
  sku: string;
  quantity: number;
  casesProduced: number; // Virtual alias mapped to quantity (single source of truth)
  unit: ProductionUnit;
  unitPrice: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  productionDate: Date;
  productionTime: string;
  notes: string;
  tdsPpm: number;
  phLevel: number;
  status: BatchStatus;
  createdAt: Date;
  updatedAt: Date;
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

const productionRecordSchema = new Schema<IProductionRecord>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    subBrandId: {
      type: Schema.Types.ObjectId,
      ref: 'SubBrand',
      required: true,
      index: true,
    },
    subBrandName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    batchCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 40,
      match: /^[A-Z0-9-]+$/,
    },
    productType: {
      type: String,
      enum: ['300ml', '500ml', '1L', '20L'],
      required: true,
      default: '1L',
    },
    sku: {
      type: String,
      trim: true,
      minlength: 2,
      maxlength: 60,
      default: function (this: IProductionRecord) {
        return `${this.productType || '1L'} (${this.unit || 'cases'})`;
      },
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      max: 10000000,
    },
    unit: {
      type: String,
      enum: ['bottles', 'cans', 'cases'],
      required: true,
      default: 'cases',
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    paidAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    balanceAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    productionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    productionTime: {
      type: String,
      trim: true,
      maxlength: 20,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    tdsPpm: {
      type: Number,
      required: true,
      min: 0,
      max: 2000,
      default: 65,
    },
    phLevel: {
      type: Number,
      required: true,
      min: 0,
      max: 14,
      default: 7.2,
    },
    status: {
      type: String,
      enum: ['qc_pending', 'approved', 'dispatched'],
      required: true,
      default: 'qc_pending',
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
    toObject: {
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

// Single source of truth: casesProduced aliases quantity without storing a duplicate column
productionRecordSchema
  .virtual('casesProduced')
  .get(function (this: IProductionRecord) {
    return this.quantity;
  })
  .set(function (this: IProductionRecord, val: number) {
    this.quantity = val;
  });

productionRecordSchema.pre('validate', function () {
  const qty = Number(this.quantity ?? 0);
  const price = Number(this.unitPrice ?? 0);
  const paid = Number(this.paidAmount ?? 0);

  if (!Number.isFinite(qty) || qty < 0) {
    this.invalidate('quantity', 'quantity must be a non-negative number.');
    return;
  }
  if (!Number.isFinite(price) || price < 0) {
    this.invalidate('unitPrice', 'unitPrice must be a non-negative number.');
    return;
  }
  if (!Number.isFinite(paid) || paid < 0) {
    this.invalidate('paidAmount', 'paidAmount must be a non-negative number.');
    return;
  }

  const total = roundCurrency(qty * price);
  if (paid > total) {
    this.invalidate('paidAmount', `paidAmount (${paid}) cannot exceed totalAmount (${total}).`);
    return;
  }

  this.totalAmount = total;
  this.balanceAmount = roundCurrency(total - paid);
  if (!this.sku) {
    this.sku = `${this.productType || '1L'} (${this.unit || 'cases'})`;
  }
});

async function recomputeOnUpdate(this: mongoose.Query<unknown, IProductionRecord>) {
  const rawUpdate = (this.getUpdate() || {}) as Record<string, unknown>;
  const setObj = ((rawUpdate.$set as Record<string, unknown>) || {}) as Record<string, unknown>;

  // Map casesProduced alias to quantity if provided in update payload
  if ('casesProduced' in rawUpdate && !('quantity' in rawUpdate)) {
    rawUpdate.quantity = rawUpdate.casesProduced;
    delete rawUpdate.casesProduced;
  }
  if ('casesProduced' in setObj && !('quantity' in setObj)) {
    setObj.quantity = setObj.casesProduced;
    delete setObj.casesProduced;
  }

  const session = this.getOptions().session ?? null;
  const existingDoc = await this.model
    .findOne(this.getFilter())
    .session(session)
    .lean<IProductionRecord | null>();
  if (!existingDoc) {
    return;
  }

  const incomingQty = setObj.quantity ?? rawUpdate.quantity;
  const incomingPrice = setObj.unitPrice ?? rawUpdate.unitPrice;
  const incomingPaid = setObj.paidAmount ?? rawUpdate.paidAmount;

  const nextQty = incomingQty !== undefined ? Number(incomingQty) : Number(existingDoc.quantity);
  const nextPrice = incomingPrice !== undefined ? Number(incomingPrice) : Number(existingDoc.unitPrice);
  const nextPaid = incomingPaid !== undefined ? Number(incomingPaid) : Number(existingDoc.paidAmount);

  if (!Number.isFinite(nextQty) || nextQty < 0) {
    throw new mongoose.Error.ValidationError(new Error('quantity must be a non-negative number.'));
  }
  if (!Number.isFinite(nextPrice) || nextPrice < 0) {
    throw new mongoose.Error.ValidationError(new Error('unitPrice must be a non-negative number.'));
  }
  if (!Number.isFinite(nextPaid) || nextPaid < 0) {
    throw new mongoose.Error.ValidationError(new Error('paidAmount must be a non-negative number.'));
  }

  const total = roundCurrency(nextQty * nextPrice);
  if (nextPaid > total) {
    throw new mongoose.Error.ValidationError(
      new Error(`paidAmount (${nextPaid}) cannot exceed totalAmount (${total}).`)
    );
  }

  const balance = roundCurrency(total - nextPaid);
  if (!rawUpdate.$set) {
    rawUpdate.$set = setObj;
  }
  setObj.totalAmount = total;
  setObj.balanceAmount = balance;
  delete rawUpdate.totalAmount;
  delete rawUpdate.balanceAmount;
  this.setUpdate(rawUpdate);
}

productionRecordSchema.pre('findOneAndUpdate', recomputeOnUpdate);
productionRecordSchema.pre('updateOne', recomputeOnUpdate);

productionRecordSchema.index({ companyId: 1, subBrandId: 1 });
productionRecordSchema.index({ companyId: 1, productionDate: -1 });
productionRecordSchema.index({ companyId: 1, subBrandId: 1, productionDate: -1 });

export const ProductionRecord =
  mongoose.models.ProductionRecord ||
  mongoose.model<IProductionRecord>('ProductionRecord', productionRecordSchema);
