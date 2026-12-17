import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type NotificationSeverity = 'info' | 'warning' | 'error' | 'success';

export interface INotification extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  userId?: Types.ObjectId | null;
  title: string;
  message: string;
  severity: NotificationSeverity;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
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
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 500,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'error', 'success'],
      required: true,
      default: 'info',
    },
    read: {
      type: Boolean,
      required: true,
      default: false,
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

notificationSchema.index({ companyId: 1, subBrandId: 1 });

export const Notification =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', notificationSchema);
