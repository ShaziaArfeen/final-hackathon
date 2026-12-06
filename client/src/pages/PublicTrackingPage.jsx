import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MapPin, Search, ShieldCheck } from 'lucide-react';
import api from '../api/axios.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { StatusTimeline } from '../components/StatusTimeline.jsx';

export function PublicTrackingPage() {
  const { trackingNumber } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(trackingNumber || '');
  const [tracking, setTracking] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!trackingNumber) {
      setTracking(null);
      setError('');
      return;
    }
    setCode(trackingNumber);
    (async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(`/bookings/track/${encodeURIComponent(trackingNumber)}`);
        setTracking(data.tracking);
      } catch (err) {
        setTracking(null);
        setError(err.response?.data?.message || 'Booking not found.');
      } finally {
        setLoading(false);
      }
    })();
  }, [trackingNumber]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (code.trim()) {
      navigate(`/track/${code.trim().toUpperCase()}`);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2 text-emerald-700">
          <ShieldCheck className="w-5 h-5" />
          <h1 className="text-xl font-bold text-slate-900">Public Booking Tracking</h1>
        </div>
        <p className="text-xs text-slate-500">
          Privacy-safe live tracking view (sensitive customer details and wallet info are hidden).
        </p>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter tracking number (e.g. SH-2026-0001)"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm"
          >
            Track
          </button>
        </form>
      </div>

      {loading && <div className="text-center text-sm text-slate-500">Loading tracking info...</div>}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tracking && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-mono text-slate-500">Tracking Number</p>
              <h2 className="text-2xl font-extrabold text-slate-900">{tracking.trackingNumber}</h2>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={tracking.status} />
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  tracking.paymentStatus === 'Paid'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tracking.paymentStatus}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50">
              <p className="text-xs text-slate-500">Service</p>
              <p className="font-bold text-slate-900">{tracking.serviceName}</p>
              <p className="text-xs text-emerald-700">{tracking.category}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50">
              <p className="text-xs text-slate-500">Area & Schedule</p>
              <p className="font-semibold text-slate-900 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" /> {tracking.area}
              </p>
              <p className="text-xs text-slate-600">
                {tracking.scheduledDate} at {tracking.scheduledSlot}
              </p>
            </div>
          </div>

          {tracking.provider && (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">Assigned Provider</p>
                <p className="font-bold text-sm text-slate-900">{tracking.provider.providerName}</p>
              </div>
              <VerifiedBadge verified={tracking.provider.verified} />
            </div>
          )}

          <StatusTimeline history={tracking.statusHistory} />
        </div>
      )}
    </div>
  );
}
