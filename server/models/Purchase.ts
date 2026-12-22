import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { GSTIN_PATTERN } from './Company.ts';

export type PurchaseCategory =
  | 'preforms'
  | 'caps'
  | 'labels'
  | 'shrink_film'
  | 'bottles'
  | 'cartons'
  | 'seals'
  | 'chemicals'
  | 'consumables'
  | 'other';

export type PurchaseStatus = 'ordered' | 'received' | 'paid' | 'cancelled';
export type PurchasePaymentMode = 'upi' | 'neft' | 'rtgs' | 'cheque' | 'cash' | 'card' | 'razorpay';

export interface IPurchase extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  inventoryItemId?: Types.ObjectId | null;
  stockApplied: boolean;
  recordedBy: Types.ObjectId;
  vendorName: string;
  vendorGstin?: string;
  invoiceNumber: string;
  itemCategory: PurchaseCategory;
  quantity: number;
  unitPrice: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentMode: PurchasePaymentMode;
  purchaseDate: Date;
  status: PurchaseStatus;
  createdAt: Date;
  updatedAt: Date;
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

const purchaseSchema = new Schema<IPurchase>(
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
      default: null,
      index: true,
    },
    stockApplied: {
      type: Boolean,
      required: true,
      default: false,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    vendorName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    vendorGstin: {
      type: String,
      uppercase: true,
      trim: true,
      validate: {
        validator: (v: string) => !v || GSTIN_PATTERN.test(v),
        message: 'Invalid vendor GSTIN format.',
      },
      default: '',
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    itemCategory: {
      type: String,
      enum: [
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
      ],
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    gstAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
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
    paymentMode: {
      type: String,
      enum: ['upi', 'neft', 'rtgs', 'cheque', 'cash', 'card', 'razorpay'],
      required: true,
      default: 'upi',
    },
    purchaseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['ordered', 'received', 'paid', 'cancelled'],
      required: true,
      default: 'ordered',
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

purchaseSchema.pre('validate', function () {
  const total = roundCurrency(
    this.totalAmount !== undefined
      ? Number(this.totalAmount)
      : Number(this.quantity ?? 0) * Number(this.unitPrice ?? 0) + Number(this.gstAmount ?? 0)
  );
  const paid = roundCurrency(Number(this.paidAmount ?? 0));
  if (paid > total) {
    this.invalidate('paidAmount', `paidAmount (${paid}) cannot exceed totalAmount (${total}).`);
    return;
  }
  this.totalAmount = total;
  this.balanceAmount = roundCurrency(total - paid);
});

purchaseSchema.index({ companyId: 1, subBrandId: 1 });
purchaseSchema.index({ companyId: 1, status: 1, purchaseDate: -1 });
purchaseSchema.index({ companyId: 1, subBrandId: 1, purchaseDate: -1 });

export const Purchase = mongoose.models.Purchase || mongoose.model<IPurchase>('Purchase', purchaseSchema);
