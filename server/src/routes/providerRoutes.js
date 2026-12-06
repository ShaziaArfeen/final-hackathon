import express from 'express';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { protect, authorize } from '../middleware/auth.js';
import { uploadProviderDocs } from '../middleware/upload.js';
import { uploadDocumentBuffer } from '../config/cloudinary.js';
import { createAndEmitNotification } from '../services/notificationService.js';

const router = express.Router();

// GET /api/providers
router.get('/', async (req, res, next) => {
  try {
    const { category, serviceId, area, verified, search, limit = 60 } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (serviceId) filter.serviceId = serviceId;
    if (area && area !== 'All') filter.areasServed = area;
    if (verified === 'true') filter.verified = true;
    if (verified === 'false') filter.verified = false;
    if (search) {
      filter.$or = [
        { providerName: { $regex: search, $options: 'i' } },
        { serviceName: { $regex: search, $options: 'i' } }
      ];
    }

    const providers = await ProviderProfile.find(filter)
      .select('-documents.url')
      .sort({ verified: -1, ratingAvg: -1, yearsExperience: -1 })
      .limit(Math.min(Number(limit) || 60, 200))
      .lean();

    return res.json({ providers });
  } catch (err) {
    return next(err);
  }
});

// GET /api/providers/me (Provider only)
router.get('/me', protect, authorize('Provider'), async (req, res, next) => {
  try {
    const profile = await ProviderProfile.findOne({ user: req.user._id });
    return res.json({ providerProfile: profile });
  } catch (err) {
    return next(err);
  }
});

// POST /api/providers/apply (Provider only, multipart Multer upload)
router.post(
  '/apply',
  protect,
  authorize('Provider'),
  uploadProviderDocs.array('documents', 5),
  async (req, res, next) => {
    try {
      const { serviceId, areasServed, yearsExperience, bio, providerName } = req.body;
      if (!serviceId) {
        return res.status(400).json({ message: 'Please select a service specialization.' });
      }

      const service = await Service.findOne({ serviceId });
      if (!service) {
        return res.status(404).json({ message: 'Selected service not found.' });
      }

      const parsedAreas = Array.isArray(areasServed)
        ? areasServed
        : String(areasServed || '')
            .split(/[,;]/)
            .map((a) => a.trim())
            .filter(Boolean);

      if (parsedAreas.length === 0) {
        return res.status(400).json({ message: 'Please specify at least one area served.' });
      }

      const existingProfile = await ProviderProfile.findOne({ user: req.user._id });
      const files = req.files || [];

      if (!existingProfile && files.length === 0) {
        return res.status(400).json({
          message: 'Please upload at least one verification document (CNIC / Certificate).'
        });
      }

      const uploadedDocs = [];
      for (const file of files) {
        const doc = await uploadDocumentBuffer(file);
        uploadedDocs.push(doc);
      }

      let profile;
      if (existingProfile) {
        existingProfile.providerName = providerName?.trim() || req.user.fullName;
        existingProfile.service = service._id;
        existingProfile.serviceId = service.serviceId;
        existingProfile.serviceName = service.serviceName;
        existingProfile.category = service.category;
        existingProfile.areasServed = parsedAreas;
        existingProfile.yearsExperience = Number(yearsExperience) || existingProfile.yearsExperience;
        existingProfile.bio = bio?.trim() ?? existingProfile.bio;
        if (uploadedDocs.length > 0) {
          existingProfile.documents.push(...uploadedDocs);
        }
        // Re-submitting moves back to pending admin verification
        existingProfile.verificationStatus = 'pending';
        existingProfile.verified = false;
        existingProfile.verificationNotes = '';
        profile = await existingProfile.save();
      } else {
        const defaultDates = ['2026-12-06', '2026-12-07', '2026-12-08'];
        const defaultTimes = ['09:00', '11:00', '14:00', '16:00'];
        const defaultSlots = [];
        for (const d of defaultDates) {
          for (const t of defaultTimes) {
            defaultSlots.push({ date: d, slot: t, isBooked: false });
          }
        }

        profile = await ProviderProfile.create({
          user: req.user._id,
          providerCode: `P${String(Date.now()).slice(-5)}`,
          providerName: providerName?.trim() || req.user.fullName,
          service: service._id,
          serviceId: service.serviceId,
          serviceName: service.serviceName,
          category: service.category,
          areasServed: parsedAreas,
          yearsExperience: Number(yearsExperience) || 1,
          bio: bio?.trim() || '',
          verificationStatus: 'pending',
          verified: false,
          documents: uploadedDocs,
          availability: defaultSlots
        });
      }

      // Notify Admins of new provider application
      const admins = await User.find({ role: 'Admin' }).select('_id');
      await Promise.all(
        admins.map((admin) =>
          createAndEmitNotification({
            recipient: admin._id,
            type: 'PROVIDER_VERIFIED',
            title: 'New Provider Verification Request',
            message: `${profile.providerName} applied for ${profile.serviceName} verification.`
          })
        )
      );

      return res.status(201).json({ providerProfile: profile });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/providers/availability/slot (Provider only - add a slot)
router.post('/availability/slot', protect, authorize('Provider'), async (req, res, next) => {
  try {
    const { date, slot } = req.body;
    if (!date || !slot) {
      return res.status(400).json({ message: 'Date (YYYY-MM-DD) and slot (HH:mm) are required.' });
    }

    const profile = await ProviderProfile.findOne({ user: req.user._id });
    if (!profile) {
      return res.status(404).json({ message: 'Submit your provider application first.' });
    }

    const exists = profile.availability.some((s) => s.date === date && s.slot === slot);
    if (exists) {
      return res.status(409).json({ message: 'This availability slot already exists.' });
    }

    profile.availability.push({ date, slot, isBooked: false });
    profile.availability.sort((a, b) => `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`));
    await profile.save();

    return res.status(201).json({ availability: profile.availability });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/providers/availability/slot/:slotId (Provider only - remove unbooked slot)
router.delete(
  '/availability/slot/:slotId',
  protect,
  authorize('Provider'),
  async (req, res, next) => {
    try {
      const profile = await ProviderProfile.findOne({ user: req.user._id });
      if (!profile) {
        return res.status(404).json({ message: 'Provider profile not found.' });
      }

      const target = profile.availability.id(req.params.slotId);
      if (!target) {
        return res.status(404).json({ message: 'Slot not found.' });
      }
      if (target.isBooked) {
        return res.status(409).json({ message: 'Cannot remove a slot that already has a booking.' });
      }

      target.deleteOne();
      await profile.save();
      return res.json({ availability: profile.availability });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/providers/:id
router.get('/:id', async (req, res, next) => {
  try {
    const provider = await ProviderProfile.findById(req.params.id).select('-documents.url').lean();
    if (!provider) {
      return res.status(404).json({ message: 'Provider not found.' });
    }
    const reviews = await Review.find({ provider: provider._id })
      .populate('customer', 'fullName area')
      .sort({ reviewedAt: -1 })
      .limit(20)
      .lean();

    return res.json({ provider, reviews });
  } catch (err) {
    return next(err);
  }
});

export default router;
