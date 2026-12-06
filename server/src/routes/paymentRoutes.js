import express from 'express';
import { Payment } from '../models/Payment.js';
import { Booking } from '../models/Booking.js';
import { User } from '../models/User.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { protect, authorize } from '../middleware/auth.js';
import { createAndEmitNotification, emitBookingUpdate } from '../services/notificationService.js';

const router = express.Router();

// GET /api/payments/wallet (Customer only)
router.get('/wallet', protect, authorize('Customer'), async (req, res, next) => {
  try {
    const payments = await Payment.find({ customer: req.user._id })
      .populate('booking', 'trackingNumber serviceName category scheduledDate status')
      .sort({ paidAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      walletBalance: req.user.walletBalance,
      payments
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/payments/wallet/topup (Customer simulated wallet top-up)
router.post('/wallet/topup', protect, authorize('Customer'), async (req, res, next) => {
  try {
    const amount = Number(req.body.amountPkr);
    if (!amount || Number.isNaN(amount) || amount < 100 || amount > 50000) {
      return res.status(400).json({
        message: 'Top-up amount must be between PKR 100 and PKR 50,000.'
      });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { walletBalance: amount } },
      { new: true }
    );

    return res.json({
      walletBalance: updated.walletBalance,
      message: `Added PKR ${amount.toLocaleString()} to Sahulat Wallet.`
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/payments/pay (Customer pays from Sahulat Wallet with strict idempotency)
router.post('/pay', protect, authorize('Customer'), async (req, res, next) => {
  try {
    const { bookingId } = req.body;
    const idempotencyKey = (
      req.headers['idempotency-key'] ||
      req.body.idempotencyKey ||
      ''
    )
      .toString()
      .trim();

    if (!bookingId) {
      return res.status(400).json({ message: 'bookingId is required.' });
    }
    if (!idempotencyKey) {
      return res.status(400).json({
        message: 'Idempotency-Key header (or idempotencyKey) is required to prevent double charges.'
      });
    }

    // 1. Idempotency replay check BEFORE any balance deduction
    const existingByKey = await Payment.findOne({
      customer: req.user._id,
      idempotencyKey
    }).lean();

    if (existingByKey) {
      const [booking, freshUser] = await Promise.all([
        Booking.findById(existingByKey.booking)
          .populate('provider', 'providerName verified ratingAvg')
          .lean(),
        User.findById(req.user._id).select('walletBalance').lean()
      ]);

      return res.status(200).json({
        payment: existingByKey,
        booking,
        walletBalance: freshUser.walletBalance,
        idempotentReplay: true,
        message: 'Idempotent replay: original payment returned without double charge.'
      });
    }

    // 2. Ownership & booking state validation
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (booking.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only pay for your own bookings.' });
    }
    if (booking.status === 'Cancelled') {
      return res.status(400).json({ message: 'Cannot pay for a cancelled booking.' });
    }
    if (booking.paymentStatus === 'Paid') {
      return res.status(409).json({ message: 'This booking has already been paid.' });
    }

    const amount = booking.quotedPricePkr;

    // 3. Atomic wallet deduction (fails safely if insufficient funds)
    const debitedUser = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: amount } },
      { $inc: { walletBalance: -amount } },
      { new: true }
    );

    if (!debitedUser) {
      return res.status(400).json({
        message: `Insufficient Sahulat Wallet balance. Required: PKR ${amount}. Available: PKR ${req.user.walletBalance}.`
      });
    }

    const balanceAfter = debitedUser.walletBalance;
    const balanceBefore = balanceAfter + amount;

    let payment;
    try {
      payment = await Payment.create({
        paymentId: `PAY-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        booking: booking._id,
        customer: req.user._id,
        amountPkr: amount,
        method: 'Sahulat Wallet',
        status: 'Paid',
        idempotencyKey,
        balanceBeforePkr: balanceBefore,
        balanceAfterPkr: balanceAfter,
        paidAt: new Date()
      });
    } catch (createErr) {
      // Roll back wallet debit if concurrent duplicate idempotencyKey or duplicate booking payment raced
      await User.findByIdAndUpdate(req.user._id, { $inc: { walletBalance: amount } });

      if (createErr.code === 11000) {
        const replayed = await Payment.findOne({
          customer: req.user._id,
          idempotencyKey
        }).lean();
        if (replayed) {
          const freshUser = await User.findById(req.user._id).select('walletBalance').lean();
          return res.status(200).json({
            payment: replayed,
            booking,
            walletBalance: freshUser.walletBalance,
            idempotentReplay: true,
            message: 'Idempotent replay: concurrent retry safely returned original payment.'
          });
        }
        return res.status(409).json({ message: 'Booking payment already recorded.' });
      }
      throw createErr;
    }

    booking.paymentStatus = 'Paid';
    await booking.save();

    await createAndEmitNotification({
      recipient: req.user._id,
      type: 'PAYMENT_CONFIRMED',
      title: `Payment Confirmed: ${booking.trackingNumber}`,
      message: `PKR ${amount.toLocaleString()} paid via Sahulat Wallet. Ref: ${payment.paymentId}.`,
      booking: booking._id,
      trackingNumber: booking.trackingNumber
    });

    const providerDoc = booking.provider
      ? await ProviderProfile.findById(booking.provider).select('user')
      : null;

    if (providerDoc?.user) {
      await createAndEmitNotification({
        recipient: providerDoc.user,
        type: 'PAYMENT_CONFIRMED',
        title: `Customer Paid: ${booking.trackingNumber}`,
        message: `Customer completed payment of PKR ${amount.toLocaleString()} for ${booking.serviceName}.`,
        booking: booking._id,
        trackingNumber: booking.trackingNumber
      });
    }

    const populated = await Booking.findById(booking._id)
      .populate('customer', 'fullName email phone area')
      .populate('provider', 'providerName verified ratingAvg serviceName user');

    emitBookingUpdate(populated, providerDoc?.user || null);

    return res.status(201).json({
      payment,
      booking: populated,
      walletBalance: balanceAfter,
      idempotentReplay: false
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
