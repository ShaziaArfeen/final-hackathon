import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Printer } from 'lucide-react';
import api from '../api/axios.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';

export function ReceiptPage() {
  const { id } = useParams();
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/bookings/${id}/receipt`);
        setReceipt(data.receipt);
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load receipt.');
      }
    })();
  }, [id]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!receipt) {
    return <div className="max-w-2xl mx-auto px-4 py-12 text-sm text-slate-500">Loading receipt...</div>;
  }

  const { booking, payment, publicTrackPath } = receipt;
  const qrUrl = `${window.location.origin}${publicTrackPath}`;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <div className="flex items-center justify-between no-print">
        <Link
          to={`/bookings/${booking._id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-emerald-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Booking
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Printer className="w-4 h-4" /> Print Receipt
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center">
                S
              </div>
              <span className="text-xl font-extrabold text-slate-900">Sahulat Official Receipt</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">Karachi Everyday Services Marketplace</p>
            <p className="text-sm font-mono font-bold text-emerald-700 mt-2">
              Tracking: {booking.trackingNumber}
            </p>
          </div>

          <div className="text-center">
            <QRCodeSVG value={qrUrl} size={96} level="M" />
            <p className="text-[10px] text-slate-500 mt-1">Scan for Public Tracking</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <p className="text-slate-500">Customer</p>
            <p className="font-bold text-sm text-slate-900">{booking.customer?.fullName}</p>
            <p className="text-slate-600">{booking.address}</p>
            <p className="text-slate-500">{booking.customer?.phone}</p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500">Service & Provider</p>
            <p className="font-bold text-sm text-slate-900">{booking.serviceName}</p>
            <p className="text-slate-600">
              {booking.scheduledDate} at {booking.scheduledSlot}
            </p>
            {booking.provider && (
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="font-medium text-slate-700">{booking.provider.providerName}</span>
                <VerifiedBadge verified={booking.provider.verified} />
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Booking Status</span>
            <StatusBadge status={booking.status} />
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Payment Status</span>
            <span className="font-bold text-slate-900">{booking.paymentStatus}</span>
          </div>
          <div className="flex justify-between text-sm pt-2 border-t border-slate-200">
            <span className="font-bold text-slate-900">Total Amount</span>
            <span className="font-extrabold text-emerald-700">
              PKR {booking.quotedPricePkr.toLocaleString()}
            </span>
          </div>
        </div>

        {payment && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs space-y-1">
            <p className="font-bold text-emerald-900">Sahulat Wallet Transaction</p>
            <p className="text-emerald-800">
              Payment ID: <span className="font-mono">{payment.paymentId}</span>
            </p>
            {payment.idempotencyKey && (
              <p className="text-emerald-700">
                Idempotency Key: <span className="font-mono">{payment.idempotencyKey}</span>
              </p>
            )}
            <p className="text-emerald-700">
              Paid At: {new Date(payment.paidAt).toLocaleString()}
            </p>
          </div>
        )}

        <div className="text-[11px] text-slate-500 text-center pt-2 border-t border-slate-100">
          Public tracking link:{' '}
          <Link to={publicTrackPath} className="text-emerald-700 underline font-mono">
            {qrUrl}
          </Link>
        </div>
      </div>
    </div>
  );
}
