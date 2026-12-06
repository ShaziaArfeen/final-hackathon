import express from 'express';
import { User } from '../models/User.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { protect, signToken } from '../middleware/auth.js';

const router = express.Router();

const DEFAULT_ADMIN_INVITE = 'SAHULAT-ADMIN-2026';

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const {
      fullName,
      email,
      password,
      role = 'Customer',
      phone,
      area,
      city,
      preferredLanguage,
      inviteCode
    } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'Full name, email, and password are required.' });
    }

    if (!['Customer', 'Provider', 'Admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role selected.' });
    }

    if (role === 'Admin') {
      const expectedCode = process.env.ADMIN_INVITE_CODE?.trim() || DEFAULT_ADMIN_INVITE;
      if (!inviteCode || inviteCode.trim() !== expectedCode) {
        return res.status(403).json({
          message: 'Valid admin invite code is required for Admin registration.'
        });
      }
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      fullName: fullName.trim(),
      email: email.toLowerCase().trim(),
      password,
      role,
      phone: phone?.trim() || '0300-0000000',
      area: area?.trim() || 'Gulshan-e-Iqbal',
      city: city?.trim() || 'Karachi',
      preferredLanguage: preferredLanguage || 'English',
      walletBalance: role === 'Customer' ? 15000 : 0
    });

    const token = signToken(user);
    return res.status(201).json({
      token,
      user: user.toSafeJSON(),
      providerProfile: null
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const providerProfile =
      user.role === 'Provider' ? await ProviderProfile.findOne({ user: user._id }) : null;

    const token = signToken(user);
    return res.json({
      token,
      user: user.toSafeJSON(),
      providerProfile
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res, next) => {
  try {
    const providerProfile =
      req.user.role === 'Provider' ? await ProviderProfile.findOne({ user: req.user._id }) : null;
    return res.json({
      user: req.user.toSafeJSON(),
      providerProfile
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/auth/profile
router.patch('/profile', protect, async (req, res, next) => {
  try {
    const { fullName, phone, area, preferredLanguage } = req.body;
    if (fullName) req.user.fullName = fullName.trim();
    if (phone) req.user.phone = phone.trim();
    if (area) req.user.area = area.trim();
    if (preferredLanguage && ['English', 'Urdu', 'Roman Urdu'].includes(preferredLanguage)) {
      req.user.preferredLanguage = preferredLanguage;
    }
    await req.user.save();
    return res.json({ user: req.user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

export default router;
