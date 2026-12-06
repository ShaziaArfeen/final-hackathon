import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    paymentId: {
      type: String,
      required: true,
      unique: true
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    amountPkr: {
      type: Number,
      required: true,
      min: 1
    },
    method: {
      type: String,
      enum: ['Sahulat Wallet', 'JazzCash', 'Easypaisa', 'Card', 'Raast', 'Cash'],
      default: 'Sahulat Wallet'
    },
    status: {
      type: String,
      enum: ['Paid', 'Refunded', 'Failed'],
      default: 'Paid'
    },
    idempotencyKey: {
      type: String,
      default: null
    },
    balanceBeforePkr: {
      type: Number,
      default: null
    },
    balanceAfterPkr: {
      type: Number,
      default: null
    },
    isFlaggedFraud: {
      type: Boolean,
      default: false
    },
    paidAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

// Prevent double-charge on retry for the same idempotencyKey + customer
paymentSchema.index(
  { customer: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } }
  }
);

// Prevent multiple Paid payments for the same booking
paymentSchema.index(
  { booking: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'Paid' }
  }
);

export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
