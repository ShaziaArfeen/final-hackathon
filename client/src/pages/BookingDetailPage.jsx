import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, QrCode } from 'lucide-react';
import api from '../api/axios.js';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { StatusTimeline } from '../components/StatusTimeline.jsx';

export function BookingDetailPage() {
  const { id } = useParams();
  const { socket, lastBookingEvent } = useSocket();
  const [booking, setBooking] = useState(null);
  const [payment, setPayment] = useState(null);
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadBooking = useCallback(async () => {
    try {
      const { data } = await api.get(`/bookings/${id}`);
      setBooking(data.booking);
      setPayment(data.payment);
      setReview(data.review);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load booking.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  useEffect(() => {
    if (socket && id) {
      socket.emit('booking:join', id);
      return () => {
        socket.emit('booking:leave', id);
      };
    }
  }, [socket, id]);

  useEffect(() => {
    if (lastBookingEvent && lastBookingEvent.bookingId === id) {
      loadBooking();
    }
  }, [lastBookingEvent, id, loadBooking]);

  if (loading) {
    return <div className="max-w-3xl mx-auto px-4 py-12 text-sm text-slate-500">Loading booking...</div>;
  }

  if (error || !booking) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-3">
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error || 'Booking not found'}
        </div>
        <Link to="/" className="text-sm text-emerald-700 font-semibold">
          ← Back Home
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to={-1}
          onClick={(e) => {
            e.preventDefault();
            window.history.back();
          }}
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
        <Link
          to={`/bookings/${booking._id}/receipt`}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
        >
          <QrCode className="w-4 h-4" /> Open Receipt & QR
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-mono text-slate-500">Tracking Number</p>
            <h1 className="text-2xl font-extrabold text-slate-900">{booking.trackingNumber}</h1>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={booking.status} />
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
              {booking.paymentStatus}
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 space-y-1">
            <p className="text-xs text-slate-500">Service & Price</p>
            <p className="font-bold text-slate-900">{booking.serviceName}</p>
            <p className="text-xs text-slate-600">{booking.category}</p>
            <p className="text-sm font-bold text-emerald-700 pt-1">
              PKR {booking.quotedPricePkr.toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 space-y-1">
            <p className="text-xs text-slate-500">Customer & Location</p>
            <p className="font-bold text-slate-900">{booking.customer?.fullName}</p>
            <p className="text-xs text-slate-600">{booking.address}</p>
            <p className="text-xs text-slate-500">
              {booking.scheduledDate} · {booking.scheduledSlot}
            </p>
          </div>
        </div>

        {booking.provider && (
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">Assigned Provider</p>
              <p className="font-bold text-slate-900">{booking.provider.providerName}</p>
            </div>
            <VerifiedBadge verified={booking.provider.verified} />
          </div>
        )}

        {payment && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
            <p className="font-bold text-emerald-900">Payment Verified ({payment.method})</p>
            <p className="text-emerald-800">
              Ref: <span className="font-mono">{payment.paymentId}</span> · Amount: PKR{' '}
              {payment.amountPkr.toLocaleString()}
            </p>
          </div>
        )}

        {review && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1">
            <p className="font-bold text-amber-900">Customer Rating: {review.rating} / 5 ★</p>
            {review.comment && <p className="text-amber-800">{review.comment}</p>}
          </div>
        )}

        <StatusTimeline history={booking.statusHistory} />
      </div>
    </div>
  );
}
