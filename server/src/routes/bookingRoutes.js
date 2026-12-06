import express from 'express';
import { Booking, ALLOWED_TRANSITIONS } from '../models/Booking.js';
import { Counter } from '../models/Counter.js';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Payment } from '../models/Payment.js';
import { Review } from '../models/Review.js';
import { protect, authorize } from '../middleware/auth.js';
import {
  createAndEmitNotification,
  emitBookingUpdate,
  emitNewJobAlert
} from '../services/notificationService.js';

const router = express.Router();

// PUBLIC: Limited info tracking endpoint for Receipt QR codes
// GET /api/bookings/track/:trackingNumber
router.get('/track/:trackingNumber', async (req, res, next) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const booking = await Booking.findOne({ trackingNumber })
      .populate('provider', 'providerName verified ratingAvg category serviceName')
      .lean();

    if (!booking) {
      return res.status(404).json({ message: 'No booking found for this tracking number.' });
    }

    return res.json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        serviceName: booking.serviceName,
        category: booking.category,
        area: booking.area,
        scheduledDate: booking.scheduledDate,
        scheduledSlot: booking.scheduledSlot,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        provider: booking.provider
          ? {
              providerName: booking.provider.providerName,
              verified: booking.provider.verified,
              ratingAvg: booking.provider.ratingAvg
            }
          : null,
        statusHistory: (booking.statusHistory || []).map((entry) => ({
          status: entry.status,
          changedByRole: entry.changedByRole,
          note: entry.note,
          timestamp: entry.timestamp
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/bookings (Customer only)
router.post('/', protect, authorize('Customer'), async (req, res, next) => {
  try {
    const {
      serviceId,
      providerId,
      area,
      address,
      notes,
      scheduledDate,
      scheduledSlot = '10:00',
      quotedPricePkr,
      channel = 'Web'
    } = req.body;

    if (!serviceId || !area || !scheduledDate) {
      return res
        .status(400)
        .json({ message: 'serviceId, area, and scheduledDate are required.' });
    }

    const service = await Service.findOne({ serviceId });
    if (!service) {
      return res.status(404).json({ message: 'Service not found.' });
    }

    let price = Number(quotedPricePkr);
    if (!price || Number.isNaN(price)) {
      price = Math.round((service.minPricePkr + service.maxPricePkr) / 2);
    }
    if (price < service.minPricePkr || price > service.maxPricePkr) {
      return res.status(400).json({
        message: `Quoted price must be between PKR ${service.minPricePkr} and PKR ${service.maxPricePkr}.`
      });
    }

    let selectedProvider = null;
    if (providerId) {
      selectedProvider = await ProviderProfile.findById(providerId);
      if (!selectedProvider) {
        return res.status(404).json({ message: 'Selected provider not found.' });
      }
      if (!selectedProvider.verified) {
        return res.status(400).json({ message: 'Selected provider is not verified yet.' });
      }
      if (selectedProvider.serviceId !== service.serviceId) {
        return res.status(400).json({
          message: 'Selected provider does not offer this service.'
        });
      }

      // Check slot conflict in existing active bookings
      const conflictingBooking = await Booking.findOne({
        provider: selectedProvider._id,
        scheduledDate,
        scheduledSlot,
        status: { $ne: 'Cancelled' }
      });
      if (conflictingBooking) {
        return res.status(409).json({
          message: `Slot conflict: ${selectedProvider.providerName} is already booked on ${scheduledDate} at ${scheduledSlot}.`
        });
      }

      // Check provider's explicit availability calendar if slot exists
      const matchingSlot = selectedProvider.availability.find(
        (s) => s.date === scheduledDate && s.slot === scheduledSlot
      );
      if (matchingSlot && matchingSlot.isBooked) {
        return res.status(409).json({
          message: `Slot conflict: ${scheduledDate} ${scheduledSlot} is already marked booked.`
        });
      }
    }

    const trackingNumber = await Counter.getNextTrackingNumber('SH-2026');

    const booking = await Booking.create({
      trackingNumber,
      customer: req.user._id,
      provider: selectedProvider ? selectedProvider._id : null,
      service: service._id,
      serviceId: service.serviceId,
      serviceName: service.serviceName,
      category: service.category,
      area: area.trim(),
      address: address?.trim() || `${area.trim()}, Karachi`,
      notes: notes?.trim() || '',
      scheduledDate,
      scheduledSlot,
      quotedPricePkr: price,
      status: 'Requested',
      paymentStatus: 'Unpaid',
      channel,
      statusHistory: [
        {
          status: 'Requested',
          changedBy: req.user._id,
          changedByRole: 'Customer',
          note: `Booking requested for ${service.serviceName} in ${area.trim()}`,
          timestamp: new Date()
        }
      ]
    });

    if (selectedProvider) {
      const slotDoc = selectedProvider.availability.find(
        (s) => s.date === scheduledDate && s.slot === scheduledSlot
      );
      if (slotDoc) {
        slotDoc.isBooked = true;
        slotDoc.bookingId = booking._id;
      } else {
        selectedProvider.availability.push({
          date: scheduledDate,
          slot: scheduledSlot,
          isBooked: true,
          bookingId: booking._id
        });
      }
      await selectedProvider.save();

      if (selectedProvider.user) {
        await createAndEmitNotification({
          recipient: selectedProvider.user,
          type: 'NEW_JOB_ALERT',
          title: `New Job: ${trackingNumber}`,
          message: `${req.user.fullName} requested ${service.serviceName} in ${area} on ${scheduledDate} (${scheduledSlot}).`,
          booking: booking._id,
          trackingNumber
        });
        emitNewJobAlert([selectedProvider.user], booking);
      }
    } else {
      // Alert verified providers matching this serviceId (with linked user accounts)
      const matchingProviders = await ProviderProfile.find({
        serviceId: service.serviceId,
        verified: true,
        user: { $ne: null }
      }).select('user');

      const userIds = matchingProviders.map((p) => p.user);
      await Promise.all(
        userIds.map((uid) =>
          createAndEmitNotification({
            recipient: uid,
            type: 'NEW_JOB_ALERT',
            title: `Open Job Alert: ${trackingNumber}`,
            message: `New ${service.serviceName} request in ${area} (${scheduledDate} ${scheduledSlot}) - PKR ${price}.`,
            booking: booking._id,
            trackingNumber
          })
        )
      );
      emitNewJobAlert(userIds, booking);
    }

    await createAndEmitNotification({
      recipient: req.user._id,
      type: 'BOOKING_CREATED',
      title: `Booking Created: ${trackingNumber}`,
      message: `Your ${service.serviceName} request is submitted. Tracking: ${trackingNumber}.`,
      booking: booking._id,
      trackingNumber
    });

    const populated = await Booking.findById(booking._id)
      .populate('customer', 'fullName email phone area')
      .populate('provider', 'providerName verified ratingAvg serviceName user');

    emitBookingUpdate(populated, selectedProvider?.user || null);
    return res.status(201).json({ booking: populated });
  } catch (err) {
    return next(err);
  }
});

// GET /api/bookings (role-scoped)
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, limit = 50 } = req.query;
    let query = {};

    if (req.user.role === 'Customer') {
      query = { customer: req.user._id };
    } else if (req.user.role === 'Provider') {
      const profile = await ProviderProfile.findOne({ user: req.user._id });
      if (!profile) {
        return res.json({ bookings: [], openJobs: [] });
      }
      query = { provider: profile._id };
      if (status && status !== 'All') query.status = status;

      const [assignedBookings, openJobs] = await Promise.all([
        Booking.find(query)
          .populate('customer', 'fullName phone area')
          .populate('provider', 'providerName verified ratingAvg')
          .sort({ createdAt: -1 })
          .limit(Number(limit) || 50)
          .lean(),
        profile.verified
          ? Booking.find({
              provider: null,
              status: 'Requested',
              serviceId: profile.serviceId
            })
              .populate('customer', 'fullName area')
              .sort({ createdAt: -1 })
              .limit(20)
              .lean()
          : []
      ]);

      return res.json({ bookings: assignedBookings, openJobs });
    }

    if (status && status !== 'All') {
      query.status = status;
    }

    const bookings = await Booking.find(query)
      .populate('customer', 'fullName email phone area')
      .populate('provider', 'providerName verified ratingAvg serviceName')
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 50, 200))
      .lean();

    return res.json({ bookings });
  } catch (err) {
    return next(err);
  }
});

async function assertBookingAccess(booking, user) {
  if (user.role === 'Admin') return { allowed: true, providerProfile: null };
  if (booking.customer.toString() === user._id.toString()) {
    return { allowed: true, providerProfile: null };
  }
  if (user.role === 'Provider') {
    const profile = await ProviderProfile.findOne({ user: user._id });
    if (profile) {
      if (booking.provider && booking.provider.toString() === profile._id.toString()) {
        return { allowed: true, providerProfile: profile };
      }
      if (
        !booking.provider &&
        booking.status === 'Requested' &&
        profile.verified &&
        profile.serviceId === booking.serviceId
      ) {
        return { allowed: true, providerProfile: profile };
      }
    }
  }
  return { allowed: false, providerProfile: null };
}

// GET /api/bookings/:id (ownership checked)
router.get('/:id', protect, async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const { allowed } = await assertBookingAccess(booking, req.user);
    if (!allowed) {
      return res.status(403).json({ message: 'You do not have permission to view this booking.' });
    }

    const [populated, payment, review] = await Promise.all([
      Booking.findById(booking._id)
        .populate('customer', 'fullName email phone area')
        .populate('provider', 'providerName verified ratingAvg serviceName user')
        .lean(),
      Payment.findOne({ booking: booking._id, status: 'Paid' }).lean(),
      Review.findOne({ booking: booking._id }).lean()
    ]);

    return res.json({ booking: populated, payment, review });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/bookings/:id/status (strict RBAC + ownership + state machine + immutable history)
router.patch('/:id/status', protect, async (req, res, next) => {
  try {
    const { status: nextStatus, note = '' } = req.body;
    if (!nextStatus) {
      return res.status(400).json({ message: 'Next status is required.' });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const allowedNext = ALLOWED_TRANSITIONS[booking.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      return res.status(400).json({
        message: `Invalid status transition from "${booking.status}" to "${nextStatus}".`
      });
    }

    let providerProfile = null;
    if (req.user.role === 'Customer') {
      if (booking.customer.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'You can only update your own bookings.' });
      }
      if (nextStatus !== 'Cancelled' || !['Requested', 'Accepted'].includes(booking.status)) {
        return res.status(403).json({
          message: 'Customers can only cancel Requested or Accepted bookings.'
        });
      }
    } else if (req.user.role === 'Provider') {
      providerProfile = await ProviderProfile.findOne({ user: req.user._id });
      if (!providerProfile) {
        return res.status(403).json({ message: 'Provider profile required.' });
      }
      if (!providerProfile.verified) {
        return res.status(403).json({ message: 'Only verified providers can manage jobs.' });
      }

      if (nextStatus === 'Accepted' && !booking.provider) {
        if (providerProfile.serviceId !== booking.serviceId) {
          return res.status(403).json({ message: 'This job does not match your service.' });
        }
        const conflict = await Booking.findOne({
          provider: providerProfile._id,
          scheduledDate: booking.scheduledDate,
          scheduledSlot: booking.scheduledSlot,
          status: { $ne: 'Cancelled' },
          _id: { $ne: booking._id }
        });
        if (conflict) {
          return res.status(409).json({
            message: `Slot conflict: you already have a booking on ${booking.scheduledDate} at ${booking.scheduledSlot}.`
          });
        }
        booking.provider = providerProfile._id;
        const slotDoc = providerProfile.availability.find(
          (s) => s.date === booking.scheduledDate && s.slot === booking.scheduledSlot
        );
        if (slotDoc) {
          slotDoc.isBooked = true;
          slotDoc.bookingId = booking._id;
          await providerProfile.save();
        }
      } else if (
        !booking.provider ||
        booking.provider.toString() !== providerProfile._id.toString()
      ) {
        return res.status(403).json({ message: 'You are not assigned to this booking.' });
      }
    } else if (req.user.role !== 'Admin') {
      return res.status(403).json({ message: 'Unauthorized role.' });
    }

    // Track original length so pre-save hook confirms append-only history
    booking.$locals.originalHistoryLength = booking.statusHistory.length;
    booking.status = nextStatus;
    booking.statusHistory.push({
      status: nextStatus,
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: note.trim() || `Status updated to ${nextStatus}`,
      timestamp: new Date()
    });

    await booking.save();

    // Release availability slot on cancellation
    if (nextStatus === 'Cancelled' && booking.provider) {
      const assignedProvider =
        providerProfile || (await ProviderProfile.findById(booking.provider));
      if (assignedProvider) {
        const slotDoc = assignedProvider.availability.find(
          (s) => s.bookingId && s.bookingId.toString() === booking._id.toString()
        );
        if (slotDoc) {
          slotDoc.isBooked = false;
          slotDoc.bookingId = null;
          await assignedProvider.save();
        }
      }
    }

    // Notify counterparty
    const assignedProviderDoc = booking.provider
      ? await ProviderProfile.findById(booking.provider).select('user providerName')
      : null;

    if (req.user._id.toString() !== booking.customer.toString()) {
      await createAndEmitNotification({
        recipient: booking.customer,
        type: 'STATUS_CHANGED',
        title: `${booking.trackingNumber}: ${nextStatus}`,
        message: `Your ${booking.serviceName} booking is now "${nextStatus}".`,
        booking: booking._id,
        trackingNumber: booking.trackingNumber
      });
    }

    if (
      assignedProviderDoc?.user &&
      req.user._id.toString() !== assignedProviderDoc.user.toString()
    ) {
      await createAndEmitNotification({
        recipient: assignedProviderDoc.user,
        type: 'STATUS_CHANGED',
        title: `${booking.trackingNumber}: ${nextStatus}`,
        message: `Booking ${booking.trackingNumber} updated to "${nextStatus}".`,
        booking: booking._id,
        trackingNumber: booking.trackingNumber
      });
    }

    const populated = await Booking.findById(booking._id)
      .populate('customer', 'fullName email phone area')
      .populate('provider', 'providerName verified ratingAvg serviceName user');

    emitBookingUpdate(populated, assignedProviderDoc?.user || null);

    return res.json({ booking: populated });
  } catch (err) {
    return next(err);
  }
});

// GET /api/bookings/:id/receipt (ownership checked)
router.get('/:id/receipt', protect, async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const { allowed } = await assertBookingAccess(booking, req.user);
    if (!allowed) {
      return res.status(403).json({ message: 'You do not have permission to view this receipt.' });
    }

    const [populatedBooking, payment] = await Promise.all([
      Booking.findById(booking._id)
        .populate('customer', 'fullName email phone area city')
        .populate('provider', 'providerName verified ratingAvg serviceName category')
        .lean(),
      Payment.findOne({ booking: booking._id, status: 'Paid' }).lean()
    ]);

    return res.json({
      receipt: {
        booking: populatedBooking,
        payment,
        publicTrackPath: `/track/${populatedBooking.trackingNumber}`
      }
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
