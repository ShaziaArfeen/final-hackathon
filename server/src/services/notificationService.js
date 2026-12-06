import { Notification } from '../models/Notification.js';

let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export function getSocketIO() {
  return ioInstance;
}

export async function createAndEmitNotification({
  recipient,
  type,
  title,
  message,
  booking = null,
  trackingNumber = null
}) {
  if (!recipient) return null;

  const notification = await Notification.create({
    recipient,
    type,
    title,
    message,
    booking,
    trackingNumber
  });

  if (ioInstance) {
    const unreadCount = await Notification.countDocuments({ recipient, read: false });
    const room = `user:${recipient.toString()}`;
    ioInstance.to(room).emit('notification:new', {
      notification,
      unreadCount
    });
  }

  return notification;
}

export function emitBookingUpdate(booking, providerUserId = null) {
  if (!ioInstance || !booking) return;

  const payload = {
    bookingId: booking._id.toString(),
    trackingNumber: booking.trackingNumber,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    provider: booking.provider,
    statusHistory: booking.statusHistory,
    updatedAt: booking.updatedAt || new Date()
  };

  if (booking.customer) {
    const customerId = booking.customer._id
      ? booking.customer._id.toString()
      : booking.customer.toString();
    ioInstance.to(`user:${customerId}`).emit('booking:status_changed', payload);
  }

  if (providerUserId) {
    ioInstance.to(`user:${providerUserId.toString()}`).emit('booking:status_changed', payload);
  }

  ioInstance.to(`booking:${booking._id.toString()}`).emit('booking:status_changed', payload);
  ioInstance.to('role:Admin').emit('booking:status_changed', payload);
}

export function emitNewJobAlert(providerUserIds, booking) {
  if (!ioInstance || !booking) return;

  const payload = {
    bookingId: booking._id.toString(),
    trackingNumber: booking.trackingNumber,
    serviceName: booking.serviceName,
    category: booking.category,
    area: booking.area,
    scheduledDate: booking.scheduledDate,
    scheduledSlot: booking.scheduledSlot,
    quotedPricePkr: booking.quotedPricePkr
  };

  for (const uid of providerUserIds) {
    if (uid) {
      ioInstance.to(`user:${uid.toString()}`).emit('booking:new_job', payload);
    }
  }
}
