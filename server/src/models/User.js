import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false
    },
    role: {
      type: String,
      enum: ['Customer', 'Provider', 'Admin'],
      default: 'Customer',
      required: true
    },
    phone: {
      type: String,
      trim: true,
      default: '0300-0000000'
    },
    area: {
      type: String,
      trim: true,
      default: 'Gulshan-e-Iqbal'
    },
    city: {
      type: String,
      trim: true,
      default: 'Karachi'
    },
    preferredLanguage: {
      type: String,
      enum: ['English', 'Urdu', 'Roman Urdu'],
      default: 'English'
    },
    walletBalance: {
      type: Number,
      default: 15000,
      min: 0
    },
    externalCustomerId: {
      type: String,
      index: true,
      sparse: true
    }
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    _id: this._id,
    fullName: this.fullName,
    email: this.email,
    role: this.role,
    phone: this.phone,
    area: this.area,
    city: this.city,
    preferredLanguage: this.preferredLanguage,
    walletBalance: this.walletBalance
  };
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
