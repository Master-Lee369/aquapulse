import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { GSTIN_PATTERN } from './Company.ts';

export interface ISubBrand extends Document {
  companyId: Types.ObjectId;
  ownerId: Types.ObjectId;
  brandName: string;
  partnerContact: string;
  gstin: string;
  primarySku: string;
  monthlyQuotaCases: number;
  ratePerCase: number;
  status: 'active' | 'paused';
  createdAt: Date;
  updatedAt: Date;
}

const subBrandSchema = new Schema<ISubBrand>(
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
      index: true,
    },
    brandName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    partnerContact: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    gstin: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: GSTIN_PATTERN,
    },
    primarySku: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    monthlyQuotaCases: {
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
    status: {
      type: String,
      enum: ['active', 'paused'],
      required: true,
      default: 'active',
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

export const SubBrand = mongoose.models.SubBrand || mongoose.model<ISubBrand>('SubBrand', subBrandSchema);
