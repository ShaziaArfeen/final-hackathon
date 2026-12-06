import express from 'express';
import { Booking } from '../models/Booking.js';
import { Payment } from '../models/Payment.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { User } from '../models/User.js';
import { protect, authorize } from '../middleware/auth.js';
import { createAndEmitNotification } from '../services/notificationService.js';

const router = express.Router();

// Every admin route requires JWT + Admin role
router.use(protect, authorize('Admin'));

function buildBookingFilter(query) {
  const { status, category, area, paymentStatus, search, source } = query;
  const filter = {};
  if (status && status !== 'All') filter.status = status;
  if (category && category !== 'All') filter.category = category;
  if (area && area !== 'All') filter.area = area;
  if (paymentStatus && paymentStatus !== 'All') filter.paymentStatus = paymentStatus;
  if (source === 'live') filter.isHistoricalSeed = false;
  if (search && search.trim()) {
    const q = search.trim();
    filter.$or = [
      { trackingNumber: { $regex: q, $options: 'i' } },
      { serviceName: { $regex: q, $options: 'i' } },
      { area: { $regex: q, $options: 'i' } },
      { category: { $regex: q, $options: 'i' } }
    ];
  }
  return filter;
}

// GET /api/admin/overview
router.get('/overview', async (_req, res, next) => {
  try {
    const [
      totalBookings,
      liveBookings,
      byStatus,
      byCategory,
      byArea,
      revenueStats,
      providerStats,
      customerCount
    ] = await Promise.all([
      Booking.countDocuments(),
      Booking.countDocuments({ isHistoricalSeed: false }),
      Booking.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, revenue: { $sum: '$quotedPricePkr' } } },
        { $sort: { count: -1 } }
      ]),
      Booking.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 }, revenue: { $sum: '$quotedPricePkr' } } },
        { $sort: { count: -1 } }
      ]),
      Booking.aggregate([
        { $group: { _id: '$area', count: { $sum: 1 }, revenue: { $sum: '$quotedPricePkr' } } },
        { $sort: { count: -1 } },
        { $limit: 12 }
      ]),
      Payment.aggregate([
        { $match: { status: 'Paid' } },
        {
          $group: {
            _id: null,
            totalRevenuePkr: { $sum: '$amountPkr' },
            totalTransactions: { $sum: 1 },
            flaggedFraudCount: {
              $sum: { $cond: ['$isFlaggedFraud', 1, 0] }
            }
          }
        }
      ]),
      ProviderProfile.aggregate([
        { $group: { _id: '$verificationStatus', count: { $sum: 1 } } }
      ]),
      User.countDocuments({ role: 'Customer' })
    ]);

    const rev = revenueStats[0] || {
      totalRevenuePkr: 0,
      totalTransactions: 0,
      flaggedFraudCount: 0
    };

    const providerCounts = {
      pending: 0,
      verified: 0,
      rejected: 0
    };
    for (const p of providerStats) {
      if (p._id in providerCounts) providerCounts[p._id] = p.count;
    }

    return res.json({
      summary: {
        totalBookings,
        liveBookings,
        customerCount,
        totalRevenuePkr: rev.totalRevenuePkr,
        totalTransactions: rev.totalTransactions,
        flaggedFraudCount: rev.flaggedFraudCount,
        providers: providerCounts
      },
      byStatus,
      byCategory,
      byArea
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/bookings
router.get('/bookings', async (req, res, next) => {
  try {
    const filter = buildBookingFilter(req.query);
    const limit = Math.min(Number(req.query.limit) || 80, 300);

    const bookings = await Booking.find(filter)
      .populate('customer', 'fullName email phone area')
      .populate('provider', 'providerName verified ratingAvg')
      .sort({ isHistoricalSeed: 1, createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({ bookings, totalMatched: await Booking.countDocuments(filter) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/export
router.get('/export', async (req, res, next) => {
  try {
    const filter = buildBookingFilter(req.query);
    const bookings = await Booking.find(filter)
      .populate('customer', 'fullName email area')
      .populate('provider', 'providerName verified')
      .sort({ isHistoricalSeed: 1, createdAt: -1 })
      .limit(500)
      .lean();

    const rows = bookings.map((b) => ({
      trackingNumber: b.trackingNumber,
      serviceName: b.serviceName,
      category: b.category,
      area: b.area,
      customerName: b.customer?.fullName || 'N/A',
      providerName: b.provider?.providerName || 'Unassigned',
      scheduledDate: b.scheduledDate,
      scheduledSlot: b.scheduledSlot,
      status: b.status,
      paymentStatus: b.paymentStatus,
      quotedPricePkr: b.quotedPricePkr
    }));

    return res.json({ rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/providers
router.get('/providers', async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== 'All') {
      filter.verificationStatus = status;
    }

    const providers = await ProviderProfile.find(filter)
      .populate('user', 'fullName email phone area')
      .sort({ verificationStatus: 1, createdAt: -1 })
      .limit(200)
      .lean();

    return res.json({ providers });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/admin/providers/:id/verify
router.patch('/providers/:id/verify', async (req, res, next) => {
  try {
    const { decision, notes = '' } = req.body;
    if (!['verified', 'rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be "verified" or "rejected".' });
    }

    const provider = await ProviderProfile.findById(req.params.id);
    if (!provider) {
      return res.status(404).json({ message: 'Provider profile not found.' });
    }

    provider.verificationStatus = decision;
    provider.verified = decision === 'verified';
    provider.verificationNotes = notes.trim();
    provider.reviewedBy = req.user._id;
    provider.reviewedAt = new Date();
    await provider.save();

    if (provider.user) {
      await createAndEmitNotification({
        recipient: provider.user,
        type: decision === 'verified' ? 'PROVIDER_VERIFIED' : 'PROVIDER_REJECTED',
        title:
          decision === 'verified'
            ? 'Provider Verification Approved!'
            : 'Provider Verification Rejected',
        message:
          decision === 'verified'
            ? 'Your profile is now Verified on Sahulat. You can accept live jobs!'
            : `Your verification was rejected. ${notes.trim() || 'Please re-upload valid documents.'}`
      });
    }

    return res.json({ provider });
  } catch (err) {
    return next(err);
  }
});

export default router;
