import mongoose, { Schema, type Document, type Types } from 'mongoose';

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export interface ICompany extends Document {
  ownerId: Types.ObjectId;
  name: string;
  gstin: string;
  state: string;
  city: string;
  bisLicense: string;
  fssaiLicense: string;
  plantCode: string;
  createdAt: Date;
  updatedAt: Date;
}

const companySchema = new Schema<ICompany>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    gstin: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: GSTIN_PATTERN,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    bisLicense: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
      maxlength: 40,
    },
    fssaiLicense: {
      type: String,
      required: true,
      trim: true,
      minlength: 6,
      maxlength: 30,
    },
    plantCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 4,
      maxlength: 24,
      match: /^[A-Z0-9-]+$/,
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

export const Company = mongoose.models.Company || mongoose.model<ICompany>('Company', companySchema);
