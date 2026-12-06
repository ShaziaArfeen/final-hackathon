import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

counterSchema.statics.getNextTrackingNumber = async function getNextTrackingNumber(prefix = 'SH-2026') {
  const doc = await this.findByIdAndUpdate(
    `booking_${prefix}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${String(doc.seq).padStart(4, '0')}`;
};

export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);
