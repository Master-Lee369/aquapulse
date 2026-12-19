import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type NotificationSeverity = 'info' | 'warning' | 'error' | 'success';
export type NotificationType = 'payment_reminder' | 'low_stock' | 'payment_received';

export interface INotification extends Document {
  companyId: Types.ObjectId;
  subBrandId?: Types.ObjectId | null;
  userId?: Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  relatedId?: string | null;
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
    type: {
      type: String,
      enum: ['payment_reminder', 'low_stock', 'payment_received'],
      required: true,
      default: 'payment_received',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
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
    relatedId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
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

notificationSchema.index({ companyId: 1, subBrandId: 1, createdAt: -1 });
notificationSchema.index({ companyId: 1, type: 1, read: 1 });

export const Notification =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', notificationSchema);
