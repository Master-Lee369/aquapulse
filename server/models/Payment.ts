import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type PaymentMode = 'upi' | 'neft' | 'rtgs' | 'cheque' | 'cash' | 'razorpay' | 'card';
export type PaymentStatus = 'pending' | 'cleared' | 'failed' | 'refunded';

export interface IPayment extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  invoiceId?: Types.ObjectId | null;
  productionRecordId?: Types.ObjectId | null;
  recordedBy: Types.ObjectId;
  amount: number;
  mode: PaymentMode;
  referenceNumber: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: PaymentStatus;
  paidAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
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
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: 'GstInvoice',
      default: null,
    },
    productionRecordId: {
      type: Schema.Types.ObjectId,
      ref: 'ProductionRecord',
      default: null,
      index: true,
    },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    mode: {
      type: String,
      enum: ['upi', 'neft', 'rtgs', 'cheque', 'cash', 'razorpay', 'card'],
      required: true,
    },
    referenceNumber: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
    status: {
      type: String,
      enum: ['pending', 'cleared', 'failed', 'refunded'],
      required: true,
      default: 'cleared',
    },
    paidAt: {
      type: Date,
      required: true,
      default: Date.now,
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

paymentSchema.index({ companyId: 1, subBrandId: 1 });
paymentSchema.index({ companyId: 1, status: 1, paidAt: -1 });
paymentSchema.index({ companyId: 1, subBrandId: 1, status: 1, paidAt: -1 });
paymentSchema.index(
  { razorpayOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: { razorpayOrderId: { $type: 'string', $gt: '' } },
  }
);
paymentSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { razorpayPaymentId: { $type: 'string', $gt: '' } },
  }
);

export const Payment = mongoose.models.Payment || mongoose.model<IPayment>('Payment', paymentSchema);
