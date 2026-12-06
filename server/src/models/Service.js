import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    serviceId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    category: {
      type: String,
      required: true,
      enum: ['Home Services', 'Health', 'Bills & Top-ups', 'Education']
    },
    serviceName: {
      type: String,
      required: true,
      trim: true
    },
    minPricePkr: {
      type: Number,
      required: true,
      min: 0
    },
    maxPricePkr: {
      type: Number,
      required: true,
      min: 0
    },
    description: {
      type: String,
      default: ''
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
