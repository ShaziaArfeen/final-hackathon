import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { Booking } from '../models/Booking.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { setSocketIO } from '../services/notificationService.js';

export function initSocketServer(httpServer, corsOrigin) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin || '*',
      methods: ['GET', 'POST', 'PATCH'],
      credentials: true
    }
  });

  // JWT-authenticated Socket.IO handshake middleware
  io.use(async (socket, next) => {
    try {
      const rawAuth =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization ||
        socket.handshake.query?.token;

      if (!rawAuth) {
        return next(new Error('Unauthorized: JWT token required'));
      }

      const token = String(rawAuth).startsWith('Bearer ')
        ? String(rawAuth).slice(7).trim()
        : String(rawAuth).trim();

      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id);
      if (!user) {
        return next(new Error('Unauthorized: user not found'));
      }

      socket.user = user;
      return next();
    } catch (_err) {
      return next(new Error('Unauthorized: invalid or expired JWT'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    socket.join(`role:${socket.user.role}`);

    socket.on('booking:join', async (bookingId) => {
      try {
        if (!bookingId) return;
        const booking = await Booking.findById(bookingId);
        if (!booking) return;

        let allowed = socket.user.role === 'Admin';
        if (booking.customer.toString() === userId) {
          allowed = true;
        }
        if (!allowed && socket.user.role === 'Provider' && booking.provider) {
          const profile = await ProviderProfile.findOne({ user: socket.user._id });
          if (profile && profile._id.toString() === booking.provider.toString()) {
            allowed = true;
          }
        }

        if (allowed) {
          socket.join(`booking:${booking._id.toString()}`);
          socket.emit('booking:joined', { bookingId: booking._id.toString() });
        }
      } catch (_err) {
        // Ignore malformed booking room join requests
      }
    });

    socket.on('booking:leave', (bookingId) => {
      if (bookingId) {
        socket.leave(`booking:${bookingId}`);
      }
    });
  });

  setSocketIO(io);
  return io;
}
