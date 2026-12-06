import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storageType: { type: String, enum: ['cloudinary', 'inline'], default: 'inline' },
    publicId: { type: String },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const availabilitySlotSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    slot: { type: String, required: true }, // HH:mm
    isBooked: { type: Boolean, default: false },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null }
  },
  { _id: true }
);

const providerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      sparse: true
    },
    providerCode: {
      type: String,
      unique: true,
      sparse: true
    },
    providerName: {
      type: String,
      required: true,
      trim: true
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
      required: true
    },
    areasServed: {
      type: [String],
      default: []
    },
    yearsExperience: {
      type: Number,
      default: 1,
      min: 0
    },
    bio: {
      type: String,
      default: ''
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending'
    },
    verified: {
      type: Boolean,
      default: false
    },
    verificationNotes: {
      type: String,
      default: ''
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    documents: {
      type: [documentSchema],
      default: []
    },
    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0
    },
    availability: {
      type: [availabilitySlotSchema],
      default: []
    }
  },
  { timestamps: true }
);

providerProfileSchema.index({ category: 1, verificationStatus: 1 });
providerProfileSchema.index({ serviceId: 1, areasServed: 1 });

export const ProviderProfile =
  mongoose.models.ProviderProfile || mongoose.model('ProviderProfile', providerProfileSchema);
