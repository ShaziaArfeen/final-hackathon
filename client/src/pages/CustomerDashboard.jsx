import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  PlusCircle,
  QrCode,
  RefreshCw,
  Star,
  Wallet
} from 'lucide-react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { KARACHI_AREAS } from '../utils/i18n.js';

export function CustomerDashboard() {
  const { user, setUser } = useAuth();
  const { lastBookingEvent, pushToast } = useSocket();
  const [searchParams] = useSearchParams();

  const [services, setServices] = useState([]);
  const [providers, setProviders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [lastPaymentAttempt, setLastPaymentAttempt] = useState(null);
  const [reviewForm, setReviewForm] = useState({ bookingId: null, rating: 5, comment: '' });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { isSubmitting }
  } = useForm({
    defaultValues: {
      serviceId: searchParams.get('serviceId') || 'S001',
      area: user?.area || 'Gulshan-e-Iqbal',
      providerId: '',
      scheduledDate: '2026-12-06',
      scheduledSlot: '10:00',
      quotedPricePkr: 3500,
      address: `${user?.area || 'Gulshan-e-Iqbal'}, Karachi`,
      notes: ''
    }
  });

  const watchedServiceId = watch('serviceId');
  const watchedProviderId = watch('providerId');

  const selectedService = services.find((s) => s.serviceId === watchedServiceId);
  const selectedProvider = providers.find((p) => p._id === watchedProviderId);

  const loadData = useCallback(async () => {
    try {
      const [svcRes, provRes, bookRes, walRes] = await Promise.all([
        api.get('/services'),
        api.get('/providers?verified=true&limit=100'),
        api.get('/bookings'),
        api.get('/payments/wallet')
      ]);
      setServices(svcRes.data.services || []);
      setProviders(provRes.data.providers || []);
      setBookings(bookRes.data.bookings || []);
      setPayments(walRes.data.payments || []);
      if (typeof walRes.data.walletBalance === 'number') {
        setUser((prev) => (prev ? { ...prev, walletBalance: walRes.data.walletBalance } : prev));
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastBookingEvent) {
      loadData();
    }
  }, [lastBookingEvent, loadData]);

  useEffect(() => {
    if (selectedService) {
      const mid = Math.round((selectedService.minPricePkr + selectedService.maxPricePkr) / 2);
      setValue('quotedPricePkr', mid);
    }
  }, [watchedServiceId, selectedService, setValue]);

  const matchingProviders = providers.filter((p) => p.serviceId === watchedServiceId);

  const onCreateBooking = async (values) => {
    setMessage({ type: '', text: '' });
    try {
      const { data } = await api.post('/bookings', values);
      setMessage({
        type: 'success',
        text: `Booking created! Tracking Number: ${data.booking.trackingNumber}`
      });
      pushToast({
        title: `Booked: ${data.booking.trackingNumber}`,
        message: `${data.booking.serviceName} scheduled for ${data.booking.scheduledDate}.`
      });
      reset({
        ...values,
        notes: ''
      });
      loadData();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Could not create booking.'
      });
    }
  };

  const handleWalletPay = async (booking, forcedKey = null) => {
    setMessage({ type: '', text: '' });
    const storageKey = `sahulat_idem_${booking._id}`;
    let idemKey = forcedKey || localStorage.getItem(storageKey);
    if (!idemKey) {
      idemKey = `pay-${booking._id}-${Date.now()}`;
      localStorage.setItem(storageKey, idemKey);
    }

    try {
      const { data } = await api.post(
        '/payments/pay',
        { bookingId: booking._id, idempotencyKey: idemKey },
        { headers: { 'Idempotency-Key': idemKey } }
      );
      setUser((prev) => (prev ? { ...prev, walletBalance: data.walletBalance } : prev));
      setLastPaymentAttempt({ bookingId: booking._id, idempotencyKey: idemKey });
      setMessage({
        type: 'success',
        text: data.idempotentReplay
          ? `Idempotent Replay Verified: ${data.payment.paymentId} returned with PKR 0 extra charge!`
          : `Payment successful! Ref ${data.payment.paymentId}. Remaining wallet: PKR ${data.walletBalance.toLocaleString()}`
      });
      loadData();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Payment failed.'
      });
    }
  };

  const handleTopup = async (amountPkr) => {
    try {
      const { data } = await api.post('/payments/wallet/topup', { amountPkr });
      setUser((prev) => (prev ? { ...prev, walletBalance: data.walletBalance } : prev));
      setMessage({ type: 'success', text: data.message });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Top-up failed.' });
    }
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      await api.patch(`/bookings/${bookingId}/status`, {
        status: 'Cancelled',
        note: 'Cancelled by customer'
      });
      loadData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Cancel failed.' });
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    try {
      await api.post('/reviews', reviewForm);
      setMessage({ type: 'success', text: 'Thank you! Your review updated provider rating.' });
      setReviewForm({ bookingId: null, rating: 5, comment: '' });
      loadData();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Review failed.' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header + Wallet Summary */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Customer Portal
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              Assalam-o-Alaikum, {user?.fullName}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Book verified professionals, monitor real-time job updates, and pay safely with idempotency.
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-600 pt-2 border-t border-slate-100">
            <span>Area: <strong>{user?.area}</strong></span>
            <span>Total Bookings: <strong>{bookings.length}</strong></span>
            <span>Completed: <strong>{bookings.filter((b) => b.status === 'Completed').length}</strong></span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-700 to-teal-800 text-white rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
              Sahulat Wallet
            </span>
            <Wallet className="w-5 h-5 text-emerald-200" />
          </div>
          <p className="text-3xl font-extrabold">
            PKR {Number(user?.walletBalance || 0).toLocaleString()}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => handleTopup(2000)}
              className="flex-1 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              + PKR 2,000
            </button>
            <button
              onClick={() => handleTopup(5000)}
              className="flex-1 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              + PKR 5,000
            </button>
          </div>
        </div>
      </div>

      {message.text && (
        <div
          className={`p-4 rounded-2xl border text-sm font-medium ${
            message.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Main Grid: Book a Service + Bookings List */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Booking Form */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">Book a Service</h2>
          </div>

          <form onSubmit={handleSubmit(onCreateBooking)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service</label>
              <select
                {...register('serviceId', { required: true })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {services.map((s) => (
                  <option key={s.serviceId} value={s.serviceId}>
                    {s.serviceName} ({s.category}) — PKR {s.minPricePkr}-{s.maxPricePkr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Area</label>
                <select
                  {...register('area', { required: true })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {KARACHI_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quote (PKR)
                </label>
                <input
                  type="number"
                  {...register('quotedPricePkr', { required: true, valueAsNumber: true })}
                  min={selectedService?.minPricePkr || 100}
                  max={selectedService?.maxPricePkr || 50000}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Verified Provider (optional — or leave open for instant job alert)
              </label>
              <select
                {...register('providerId')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Any Available Verified Provider</option>
                {matchingProviders.map((p) => (
                  <option key={p._id} value={p._id}>
                    ✓ {p.providerName} ({Number(p.ratingAvg || 0).toFixed(1)}★ · {p.yearsExperience}y)
                  </option>
                ))}
              </select>
            </div>

            {/* Show selected provider availability calendar slots */}
            {selectedProvider?.availability?.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  Provider Slots (click to pick, booked slots locked):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProvider.availability.slice(0, 10).map((slot) => (
                    <button
                      key={slot._id || `${slot.date}-${slot.slot}`}
                      type="button"
                      disabled={slot.isBooked}
                      onClick={() => {
                        setValue('scheduledDate', slot.date);
                        setValue('scheduledSlot', slot.slot);
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                        slot.isBooked
                          ? 'bg-rose-50 text-rose-400 border-rose-200 line-through cursor-not-allowed'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-500'
                      }`}
                    >
                      {slot.date.slice(5)} · {slot.slot}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  {...register('scheduledDate', { required: true })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot</label>
                <select
                  {...register('scheduledSlot')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '18:00'].map(
                    (t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
              <input
                {...register('address')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="House / Street / Block"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                {...register('notes')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="Any specific instructions..."
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm"
            >
              {isSubmitting ? 'Creating Booking...' : 'Confirm Booking'}
            </button>
          </form>
        </div>

        {/* My Bookings & Wallet History */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">My Bookings</h2>
              <button
                onClick={loadData}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-emerald-700"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {loading ? (
              <p className="text-sm text-slate-500">Loading bookings...</p>
            ) : bookings.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No bookings yet. Use the form to create your first booking (`SH-2026-0001`)!
              </p>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => (
                  <div
                    key={b._id}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 hover:border-emerald-200 transition"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            {b.trackingNumber}
                          </span>
                          <StatusBadge status={b.status} />
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              b.paymentStatus === 'Paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {b.paymentStatus}
                          </span>
                        </div>
                        <h3 className="font-bold text-slate-900 mt-1.5">
                          {b.serviceName}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            · {b.area} · {b.scheduledDate} {b.scheduledSlot}
                          </span>
                        </h3>
                        {b.provider && (
                          <div className="flex items-center gap-2 mt-1 text-xs text-slate-600">
                            <span>Provider: {b.provider.providerName}</span>
                            <VerifiedBadge verified={b.provider.verified} />
                          </div>
                        )}
                      </div>
                      <p className="text-base font-extrabold text-slate-900">
                        PKR {b.quotedPricePkr.toLocaleString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <Link
                        to={`/bookings/${b._id}`}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                      >
                        Live Status
                      </Link>
                      <Link
                        to={`/bookings/${b._id}/receipt`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Receipt & QR
                      </Link>

                      {b.paymentStatus !== 'Paid' && b.status !== 'Cancelled' && (
                        <button
                          onClick={() => handleWalletPay(b)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> Pay with Wallet
                        </button>
                      )}

                      {lastPaymentAttempt?.bookingId === b._id && b.paymentStatus === 'Paid' && (
                        <button
                          onClick={() => handleWalletPay(b, lastPaymentAttempt.idempotencyKey)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Test Idempotent Retry
                        </button>
                      )}

                      {['Requested', 'Accepted'].includes(b.status) && (
                        <button
                          onClick={() => handleCancelBooking(b._id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 ml-auto"
                        >
                          Cancel
                        </button>
                      )}

                      {b.status === 'Completed' && b.provider && (
                        <button
                          onClick={() =>
                            setReviewForm({ bookingId: b._id, rating: 5, comment: '' })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white ml-auto"
                        >
                          <Star className="w-3.5 h-3.5" /> Rate Provider
                        </button>
                      )}
                    </div>

                    {reviewForm.bookingId === b._id && (
                      <form
                        onSubmit={handleSubmitReview}
                        className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <label className="text-xs font-semibold text-slate-700">Rating:</label>
                          <select
                            value={reviewForm.rating}
                            onChange={(e) =>
                              setReviewForm((r) => ({ ...r, rating: Number(e.target.value) }))
                            }
                            className="px-2 py-1 rounded-lg border border-amber-300 bg-white text-xs"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} ★
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          value={reviewForm.comment}
                          onChange={(e) =>
                            setReviewForm((r) => ({ ...r, comment: e.target.value }))
                          }
                          placeholder="Share your feedback (English or Roman Urdu)..."
                          className="w-full px-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                          >
                            Submit Review
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewForm({ bookingId: null, rating: 5, comment: '' })}
                            className="px-3 py-1 rounded-lg text-xs text-slate-600"
                          >
                            Close
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Wallet Payments Table */}
          {payments.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Wallet Payment History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2">Payment ID</th>
                      <th className="py-2">Tracking</th>
                      <th className="py-2">Amount</th>
                      <th className="py-2">Method</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p._id}>
                        <td className="py-2 font-mono">{p.paymentId}</td>
                        <td className="py-2 font-semibold">{p.booking?.trackingNumber || '-'}</td>
                        <td className="py-2 font-bold">PKR {p.amountPkr.toLocaleString()}</td>
                        <td className="py-2">{p.method}</td>
                        <td className="py-2 text-slate-500">
                          {new Date(p.paidAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
