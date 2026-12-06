import express from 'express';
import { Review } from '../models/Review.js';
import { Booking } from '../models/Booking.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { protect, authorize } from '../middleware/auth.js';
import { createAndEmitNotification } from '../services/notificationService.js';

const router = express.Router();

// POST /api/reviews (Customer only, Completed booking only)
router.post('/', protect, authorize('Customer'), async (req, res, next) => {
  try {
    const { bookingId, rating, comment = '' } = req.body;
    const numericRating = Number(rating);

    if (!bookingId || !numericRating || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'bookingId and a rating between 1 and 5 are required.' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (booking.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only review your own bookings.' });
    }
    if (booking.status !== 'Completed') {
      return res.status(400).json({ message: 'You can only review a Completed booking.' });
    }
    if (!booking.provider) {
      return res.status(400).json({ message: 'This booking has no assigned provider to review.' });
    }

    const existing = await Review.findOne({ booking: booking._id });
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this booking.' });
    }

    const review = await Review.create({
      booking: booking._id,
      customer: req.user._id,
      provider: booking.provider,
      rating: numericRating,
      comment: comment.trim()
    });

    // Recalculate provider rating aggregation
    const stats = await Review.aggregate([
      { $match: { provider: booking.provider } },
      {
        $group: {
          _id: '$provider',
          avgRating: { $avg: '$rating' },
          count: { $sum: 1 }
        }
      }
    ]);

    if (stats.length > 0) {
      const updatedProvider = await ProviderProfile.findByIdAndUpdate(
        booking.provider,
        {
          ratingAvg: Number(stats[0].avgRating.toFixed(2)),
          reviewCount: stats[0].count
        },
        { new: true }
      );

      if (updatedProvider?.user) {
        await createAndEmitNotification({
          recipient: updatedProvider.user,
          type: 'REVIEW_RECEIVED',
          title: `New ${numericRating}★ Review`,
          message: `${req.user.fullName} rated booking ${booking.trackingNumber} ${numericRating}/5.`,
          booking: booking._id,
          trackingNumber: booking.trackingNumber
        });
      }
    }

    return res.status(201).json({ review });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reviews/provider/:providerId
router.get('/provider/:providerId', async (req, res, next) => {
  try {
    const reviews = await Review.find({ provider: req.params.providerId })
      .populate('customer', 'fullName area')
      .sort({ reviewedAt: -1 })
      .limit(30)
      .lean();

    return res.json({ reviews });
  } catch (err) {
    return next(err);
  }
});

export default router;
