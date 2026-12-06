import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Briefcase,
  Calendar,
  FileUp,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { KARACHI_AREAS } from '../utils/i18n.js';

const NEXT_STATUS_ACTION = {
  Requested: { next: 'Accepted', label: 'Accept Job', color: 'bg-sky-600 hover:bg-sky-700' },
  Accepted: { next: 'On the way', label: 'On the way', color: 'bg-indigo-600 hover:bg-indigo-700' },
  'On the way': {
    next: 'In Progress',
    label: 'Start Work (In Progress)',
    color: 'bg-purple-600 hover:bg-purple-700'
  },
  'In Progress': {
    next: 'Completed',
    label: 'Mark Completed',
    color: 'bg-emerald-600 hover:bg-emerald-700'
  }
};

export function ProviderDashboard() {
  const { user } = useAuth();
  const { lastBookingEvent } = useSocket();
  const [profile, setProfile] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [openJobs, setOpenJobs] = useState([]);
  const [slotForm, setSlotForm] = useState({ date: '2026-12-08', slot: '10:00' });
  const [files, setFiles] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting }
  } = useForm();

  const loadData = useCallback(async () => {
    try {
      const [meRes, svcRes, bookRes] = await Promise.all([
        api.get('/providers/me'),
        api.get('/services'),
        api.get('/bookings')
      ]);
      const p = meRes.data.providerProfile;
      setProfile(p);
      setServices(svcRes.data.services || []);
      setBookings(bookRes.data.bookings || []);
      setOpenJobs(bookRes.data.openJobs || []);

      if (p) {
        reset({
          providerName: p.providerName,
          serviceId: p.serviceId,
          areasServed: p.areasServed?.join(', '),
          yearsExperience: p.yearsExperience,
          bio: p.bio
        });
      } else {
        reset({
          providerName: user?.fullName || '',
          serviceId: 'S001',
          areasServed: user?.area || 'Gulshan-e-Iqbal',
          yearsExperience: 2,
          bio: ''
        });
      }
    } catch {
      // Ignore
    }
  }, [reset, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastBookingEvent) {
      loadData();
    }
  }, [lastBookingEvent, loadData]);

  const onApplySubmit = async (values) => {
    setMsg({ type: '', text: '' });
    try {
      const formData = new FormData();
      formData.append('providerName', values.providerName);
      formData.append('serviceId', values.serviceId);
      formData.append('areasServed', values.areasServed);
      formData.append('yearsExperience', values.yearsExperience);
      formData.append('bio', values.bio || '');
      for (const f of files) {
        formData.append('documents', f);
      }

      const { data } = await api.post('/providers/apply', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setProfile(data.providerProfile);
      setFiles([]);
      setMsg({
        type: 'success',
        text: 'Application & verification documents uploaded! Pending admin approval.'
      });
      loadData();
    } catch (err) {
      setMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to upload provider application.'
      });
    }
  };

  const handleStatusUpdate = async (bookingId, nextStatus) => {
    setMsg({ type: '', text: '' });
    try {
      await api.patch(`/bookings/${bookingId}/status`, {
        status: nextStatus,
        note: `Updated by provider to ${nextStatus}`
      });
      setMsg({ type: 'success', text: `Booking updated to "${nextStatus}".` });
      loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Status update failed.' });
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      const { data } = await api.post('/providers/availability/slot', slotForm);
      setProfile((prev) => (prev ? { ...prev, availability: data.availability } : prev));
      setMsg({ type: 'success', text: 'Availability slot added.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Could not add slot.' });
    }
  };

  const handleDeleteSlot = async (slotId) => {
    try {
      const { data } = await api.delete(`/providers/availability/slot/${slotId}`);
      setProfile((prev) => (prev ? { ...prev, availability: data.availability } : prev));
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Could not remove slot.' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Provider Workspace
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            {profile?.providerName || user?.fullName}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {profile
              ? `${profile.serviceName} · ${profile.areasServed?.join(', ')} · ★ ${Number(
                  profile.ratingAvg || 0
                ).toFixed(1)} (${profile.reviewCount || 0} reviews)`
              : 'Complete your onboarding and upload ID/certificate documents to get verified.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {profile && (
            <VerifiedBadge verified={profile.verified} status={profile.verificationStatus} />
          )}
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {profile?.verificationStatus === 'rejected' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <strong>Verification Rejected:</strong>{' '}
          {profile.verificationNotes || 'Please upload clear documents and re-submit.'}
        </div>
      )}

      {msg.text && (
        <div
          className={`p-4 rounded-2xl border text-sm font-medium ${
            msg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Onboarding + Availability */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileUp className="w-5 h-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">
                {profile ? 'Profile & Verification Docs' : 'Provider Onboarding'}
              </h2>
            </div>

            <form onSubmit={handleSubmit(onApplySubmit)} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business / Display Name
                </label>
                <input
                  {...register('providerName', { required: true })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service</label>
                  <select
                    {...register('serviceId', { required: true })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {services.map((s) => (
                      <option key={s.serviceId} value={s.serviceId}>
                        {s.serviceName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Experience (Years)
                  </label>
                  <input
                    type="number"
                    min={0}
                    {...register('yearsExperience', { valueAsNumber: true })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Areas Served (comma-separated, e.g. {KARACHI_AREAS.slice(0, 3).join(', ')})
                </label>
                <input
                  {...register('areasServed', { required: true })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
                <textarea
                  rows={2}
                  {...register('bio')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Upload Documents (CNIC / Trade Certificate — JPG, PNG, PDF)
                </label>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold"
                />
                {profile?.documents?.length > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    {profile.documents.length} document(s) currently on file.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm"
              >
                {isSubmitting ? 'Uploading...' : profile ? 'Update & Re-Submit for Review' : 'Submit Application'}
              </button>
            </form>
          </div>

          {/* Availability Calendar */}
          {profile && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg font-bold text-slate-900">Availability Calendar</h2>
              </div>

              <form onSubmit={handleAddSlot} className="flex gap-2">
                <input
                  type="date"
                  value={slotForm.date}
                  onChange={(e) => setSlotForm((s) => ({ ...s, date: e.target.value }))}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <select
                  value={slotForm.slot}
                  onChange={(e) => setSlotForm((s) => ({ ...s, slot: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '18:00'].map(
                    (t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {(profile.availability || []).map((s) => (
                  <div
                    key={s._id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs border ${
                      s.isBooked
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <span>
                      <strong>{s.date}</strong> · {s.slot}
                    </span>
                    {s.isBooked ? (
                      <span className="font-semibold text-emerald-700">Booked</span>
                    ) : (
                      <button
                        onClick={() => handleDeleteSlot(s._id)}
                        className="text-slate-400 hover:text-rose-600"
                        title="Remove slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Open Job Alerts + Assigned Jobs */}
        <div className="lg:col-span-7 space-y-6">
          {openJobs.length > 0 && (
            <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-6 space-y-3">
              <h2 className="text-base font-bold text-amber-900 flex items-center gap-2">
                <Briefcase className="w-4 h-4" /> New Open Job Alerts ({openJobs.length})
              </h2>
              <div className="space-y-2.5">
                {openJobs.map((job) => (
                  <div
                    key={job._id}
                    className="bg-white rounded-xl border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-xs font-mono font-bold text-emerald-700">
                        {job.trackingNumber}
                      </span>
                      <p className="font-bold text-sm text-slate-900">
                        {job.serviceName} · {job.area}
                      </p>
                      <p className="text-xs text-slate-500">
                        {job.scheduledDate} at {job.scheduledSlot} · PKR{' '}
                        {job.quotedPricePkr.toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleStatusUpdate(job._id, 'Accepted')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Accept Job
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Assigned Jobs ({bookings.length})</h2>
            {bookings.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No assigned jobs yet. Once verified, incoming customer requests appear here in real time.
              </p>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => {
                  const action = NEXT_STATUS_ACTION[b.status];
                  return (
                    <div key={b._id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              {b.trackingNumber}
                            </span>
                            <StatusBadge status={b.status} />
                            <span className="text-xs font-semibold text-slate-500">
                              {b.paymentStatus}
                            </span>
                          </div>
                          <h3 className="font-bold text-slate-900 mt-1">
                            {b.serviceName} — {b.customer?.fullName}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {b.address} · {b.scheduledDate} {b.scheduledSlot}
                          </p>
                        </div>
                        <p className="font-extrabold text-slate-900">
                          PKR {b.quotedPricePkr.toLocaleString()}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <Link
                          to={`/bookings/${b._id}`}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
                        >
                          Details
                        </Link>
                        {action && profile?.verified && (
                          <button
                            onClick={() => handleStatusUpdate(b._id, action.next)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white ${action.color}`}
                          >
                            {action.label}
                          </button>
                        )}
                        {['Requested', 'Accepted'].includes(b.status) && (
                          <button
                            onClick={() => handleStatusUpdate(b._id, 'Cancelled')}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 ml-auto"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
