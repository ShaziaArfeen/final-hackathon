import mongoose from 'mongoose';

export const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled'
];

export const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: []
};

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
      immutable: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true
    },
    changedByRole: {
      type: String,
      enum: ['Customer', 'Provider', 'Admin', 'System'],
      required: true,
      immutable: true
    },
    note: {
      type: String,
      default: '',
      immutable: true
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  { _id: true }
);

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    externalBookingId: {
      type: String,
      index: true,
      sparse: true
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProviderProfile',
      default: null,
      index: true
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true
    },
    serviceId: {
      type: String,
      required: true
    },
    serviceName: {
      type: String,
      required: true
    },
    category: {
      type: String,
      required: true,
      index: true
    },
    area: {
      type: String,
      required: true,
      index: true
    },
    address: {
      type: String,
      default: 'Karachi'
    },
    notes: {
      type: String,
      default: ''
    },
    scheduledDate: {
      type: String,
      required: true
    },
    scheduledSlot: {
      type: String,
      default: '10:00'
    },
    quotedPricePkr: {
      type: Number,
      required: true,
      min: 0
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Requested',
      index: true
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Paid'],
      default: 'Unpaid'
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: []
    },
    channel: {
      type: String,
      enum: ['App', 'Web', 'AI Assistant'],
      default: 'Web'
    },
    isHistoricalSeed: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

// Enforce append-only immutability on statusHistory
bookingSchema.pre('save', function enforceImmutableHistory(next) {
  if (!this.isNew && this.isModified('statusHistory')) {
    const original = this.$locals?.originalHistoryLength;
    if (typeof original === 'number' && this.statusHistory.length < original) {
      return next(new Error('Booking status history cannot be deleted or shortened'));
    }
  }
  return next();
});

bookingSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function blockHistoryOverwrite(next) {
  const update = this.getUpdate() || {};
  if (update.statusHistory || update.$set?.statusHistory) {
    return next(new Error('Direct modification of statusHistory is prohibited; append only'));
  }
  return next();
});

export const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
