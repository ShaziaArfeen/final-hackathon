import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CheckCircle,
  Download,
  FileText,
  Filter,
  Search,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import api from '../api/axios.js';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { KARACHI_AREAS } from '../utils/i18n.js';

const STATUSES = ['All', 'Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'];
const CATEGORIES = ['All', 'Home Services', 'Health', 'Bills & Top-ups', 'Education'];

export function AdminDashboard() {
  const { lastBookingEvent } = useSocket();
  const [overview, setOverview] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [providers, setProviders] = useState([]);
  const [filters, setFilters] = useState({
    status: 'All',
    category: 'All',
    area: 'All',
    search: '',
    source: 'all'
  });
  const [providerFilter, setProviderFilter] = useState('All');
  const [msg, setMsg] = useState('');

  const loadOverviewAndProviders = useCallback(async () => {
    try {
      const [ovRes, provRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get(`/admin/providers?status=${providerFilter}`)
      ]);
      setOverview(ovRes.data);
      setProviders(provRes.data.providers || []);
    } catch {
      // Ignore
    }
  }, [providerFilter]);

  const loadBookings = useCallback(async () => {
    try {
      const params = new URLSearchParams(filters);
      const { data } = await api.get(`/admin/bookings?${params.toString()}`);
      setBookings(data.bookings || []);
    } catch {
      // Ignore
    }
  }, [filters]);

  useEffect(() => {
    loadOverviewAndProviders();
  }, [loadOverviewAndProviders]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (lastBookingEvent) {
      loadOverviewAndProviders();
      loadBookings();
    }
  }, [lastBookingEvent, loadOverviewAndProviders, loadBookings]);

  const handleVerifyProvider = async (providerId, decision) => {
    const notes =
      decision === 'rejected'
        ? window.prompt('Optional rejection reason:', 'Unclear CNIC image') || ''
        : 'Approved by Admin';
    try {
      await api.patch(`/admin/providers/${providerId}/verify`, { decision, notes });
      setMsg(`Provider marked as ${decision}.`);
      loadOverviewAndProviders();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Action failed.');
    }
  };

  const handleExportCsv = async () => {
    const params = new URLSearchParams(filters);
    const { data } = await api.get(`/admin/export?${params.toString()}`);
    const rows = data.rows || [];
    if (rows.length === 0) return;

    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sahulat-bookings-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    const params = new URLSearchParams(filters);
    const { data } = await api.get(`/admin/export?${params.toString()}`);
    const rows = data.rows || [];

    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(15);
    doc.text('Sahulat Marketplace — Bookings & Revenue Report', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} · Rows: ${rows.length}`, 14, 22);

    autoTable(doc, {
      startY: 27,
      head: [['Tracking', 'Service', 'Category', 'Area', 'Customer', 'Provider', 'Date', 'Status', 'Pay', 'PKR']],
      body: rows.map((r) => [
        r.trackingNumber,
        r.serviceName,
        r.category,
        r.area,
        r.customerName,
        r.providerName,
        r.scheduledDate,
        r.status,
        r.paymentStatus,
        r.quotedPricePkr
      ]),
      styles: { fontSize: 8 }
    });
    doc.save(`sahulat-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const summary = overview?.summary;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Admin Marketplace Console
          </span>
          <h1 className="text-2xl font-bold text-slate-900">Sahulat Operations & Analytics</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-4 h-4 text-emerald-600" /> Export CSV
          </button>
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {/* KPI Cards */}
      {summary && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Total Bookings</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalBookings}</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">
              {summary.liveBookings} live 2026 orders
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Simulated Revenue</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              PKR {Number(summary.totalRevenuePkr || 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {summary.totalTransactions} paid txns
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Verified Providers</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {summary.providers?.verified || 0}
            </p>
            <p className="text-[11px] text-amber-600 mt-0.5">
              {summary.providers?.pending || 0} pending review
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">Customers</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.customerCount}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Karachi households</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-500" /> Fraud Flagged
            </p>
            <p className="text-2xl font-extrabold text-rose-600 mt-1">
              {summary.flaggedFraudCount || 0}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Synthetic anomaly flags</p>
          </div>
        </div>
      )}

      {/* Breakdowns: Status, Category, Area */}
      {overview && (
        <div className="grid lg:grid-cols-3 gap-6">
          {[
            { title: 'Bookings by Status', rows: overview.byStatus },
            { title: 'Bookings by Category', rows: overview.byCategory },
            { title: 'Top Karachi Areas', rows: overview.byArea?.slice(0, 6) }
          ].map((panel) => {
            const maxCount = Math.max(1, ...(panel.rows || []).map((r) => r.count));
            return (
              <div key={panel.title} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">{panel.title}</h3>
                <div className="space-y-2.5">
                  {(panel.rows || []).map((r) => (
                    <div key={r._id || 'unknown'} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">{r._id || 'Other'}</span>
                        <span className="text-slate-500">
                          {r.count} · PKR {Number(r.revenue || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${Math.round((r.count / maxCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Provider Verification Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Provider Verification Queue</h2>
          <div className="flex gap-1.5">
            {['All', 'pending', 'verified', 'rejected'].map((st) => (
              <button
                key={st}
                onClick={() => setProviderFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                  providerFilter === st
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {providers.slice(0, 12).map((p) => (
            <div
              key={p._id}
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{p.providerName}</h3>
                  <p className="text-xs text-slate-500">
                    {p.serviceName} · {p.category} · {p.yearsExperience} yrs
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Areas: {p.areasServed?.join(', ')}
                  </p>
                </div>
                <VerifiedBadge verified={p.verified} status={p.verificationStatus} />
              </div>

              {p.documents?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {p.documents.map((d, idx) => (
                    <a
                      key={d._id || idx}
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 text-emerald-700 hover:bg-emerald-50 font-medium underline"
                    >
                      📄 {d.name}
                    </a>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => handleVerifyProvider(p._id, 'verified')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <CheckCircle className="w-3.5 h-3.5" /> Verify
                </button>
                <button
                  onClick={() => handleVerifyProvider(p._id, 'rejected')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bookings Search & Filter Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-600" /> Bookings Explorer
          </h2>

          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                placeholder="Tracking # or service..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <select
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  Status: {s}
                </option>
              ))}
            </select>
            <select
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={filters.area}
              onChange={(e) => setFilters((f) => ({ ...f, area: e.target.value }))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="All">All Areas</option>
              {KARACHI_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="all">All Data</option>
              <option value="live">Live 2026 Only</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Tracking</th>
                <th className="py-2.5 px-3">Service</th>
                <th className="py-2.5 px-3">Area</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Provider</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Pay</th>
                <th className="py-2.5 px-3 text-right">PKR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                    <Link to={`/bookings/${b._id}`} className="hover:underline">
                      {b.trackingNumber}
                    </Link>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{b.serviceName}</td>
                  <td className="py-2.5 px-3">{b.area}</td>
                  <td className="py-2.5 px-3">{b.customer?.fullName || '-'}</td>
                  <td className="py-2.5 px-3">{b.provider?.providerName || 'Unassigned'}</td>
                  <td className="py-2.5 px-3">
                    <StatusBadge status={b.status} />
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{b.paymentStatus}</td>
                  <td className="py-2.5 px-3 text-right font-bold">
                    {b.quotedPricePkr.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
