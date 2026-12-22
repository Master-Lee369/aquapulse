import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { GSTIN_PATTERN } from './Company.ts';

export type SupplyType = 'intra_state' | 'inter_state';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface IGstInvoice extends Document {
  companyId: Types.ObjectId;
  ownerId: Types.ObjectId;
  subBrandId: Types.ObjectId;
  invoiceNumber: string;
  buyerName: string;
  buyerGstin: string;
  supplyType: SupplyType;
  hsnCode: string;
  sku: string;
  cases: number;
  ratePerCase: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  status: InvoiceStatus;
  createdAt: Date;
  updatedAt: Date;
}

const gstInvoiceSchema = new Schema<IGstInvoice>(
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
    invoiceNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 40,
      match: /^[A-Z0-9-/]+$/,
    },
    buyerName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    buyerGstin: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: GSTIN_PATTERN,
    },
    supplyType: {
      type: String,
      enum: ['intra_state', 'inter_state'],
      required: true,
    },
    hsnCode: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
      maxlength: 10,
      default: '22011010',
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    cases: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
    },
    ratePerCase: {
      type: Number,
      required: true,
      min: 0,
      max: 100000,
    },
    taxableValue: {
      type: Number,
      required: true,
      min: 0,
    },
    cgstAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    sgstAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    igstAmount: {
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
    status: {
      type: String,
      enum: ['draft', 'issued', 'paid', 'cancelled'],
      required: true,
      default: 'draft',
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

gstInvoiceSchema.index({ companyId: 1, subBrandId: 1 });
gstInvoiceSchema.index({ companyId: 1, subBrandId: 1, createdAt: -1 });
gstInvoiceSchema.index({ companyId: 1, status: 1 });

export const GstInvoice =
  mongoose.models.GstInvoice || mongoose.model<IGstInvoice>('GstInvoice', gstInvoiceSchema);
