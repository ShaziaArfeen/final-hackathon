import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  HeartPulse,
  MapPin,
  Receipt,
  Search,
  ShieldCheck,
  Star,
  Wrench
} from 'lucide-react';
import api from '../api/axios.js';
import { useAuth } from '../context/AuthContext.jsx';
import { VerifiedBadge } from '../components/VerifiedBadge.jsx';
import { KARACHI_AREAS } from '../utils/i18n.js';

const CATEGORIES = ['All', 'Home Services', 'Health', 'Bills & Top-ups', 'Education'];

const CATEGORY_ICON = {
  'Home Services': Wrench,
  Health: HeartPulse,
  'Bills & Top-ups': Receipt,
  Education: BookOpen
};

export function HomePage() {
  const { user, t } = useAuth();
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [providers, setProviders] = useState([]);
  const [policies, setPolicies] = useState('');
  const [category, setCategory] = useState('All');
  const [area, setArea] = useState('All');
  const [search, setSearch] = useState('');
  const [trackCode, setTrackCode] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [svcRes, provRes, polRes] = await Promise.all([
          api.get('/services'),
          api.get('/providers?verified=true&limit=12'),
          api.get('/services/policies')
        ]);
        if (!active) return;
        setServices(svcRes.data.services || []);
        setProviders(provRes.data.providers || []);
        setPolicies(polRes.data.markdown || '');
      } catch {
        // Ignore
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredServices = services.filter((s) => {
    const matchCat = category === 'All' || s.category === category;
    const matchSearch =
      !search.trim() ||
      s.serviceName.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const filteredProviders = providers.filter((p) => {
    const matchCat = category === 'All' || p.category === category;
    const matchArea = area === 'All' || p.areasServed?.includes(area);
    return matchCat && matchArea;
  });

  const handleBookClick = (serviceId) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role === 'Customer') {
      navigate(`/customer?serviceId=${serviceId}`);
    } else {
      navigate(user.role === 'Admin' ? '/admin' : '/provider');
    }
  };

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    if (trackCode.trim()) {
      navigate(`/track/${trackCode.trim().toUpperCase()}`);
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              FemHack 2026 · Sahulat Super App (Karachi)
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              {t.heroTitle}
            </h1>
            <p className="text-emerald-100/90 text-base sm:text-lg max-w-2xl">{t.heroSub}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              {user?.role === 'Customer' ? (
                <Link
                  to="/customer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-emerald-900 font-bold text-sm hover:bg-emerald-50 shadow-lg"
                >
                  Open Customer Hub <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-emerald-900 font-bold text-sm hover:bg-emerald-50 shadow-lg"
                >
                  Get Started <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-700/70 text-white font-semibold text-sm hover:bg-emerald-700 border border-emerald-500/40"
              >
                Demo Login (All Roles)
              </Link>
            </div>
          </div>

          {/* Quick Public Tracking Card */}
          <div className="lg:col-span-5 bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">Quick Order Tracker</h2>
            <p className="text-xs text-emerald-100">
              Enter your booking tracking number (e.g. <code className="bg-black/25 px-1.5 py-0.5 rounded">SH-2026-0001</code>) or scan a receipt QR code.
            </p>
            <form onSubmit={handleTrackSubmit} className="flex gap-2">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="SH-2026-0001"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold text-sm"
              >
                Track
              </button>
            </form>
            <div className="grid grid-cols-3 gap-3 pt-2 text-center border-t border-white/15">
              <div>
                <p className="text-xl font-extrabold">17</p>
                <p className="text-[11px] text-emerald-200">Services</p>
              </div>
              <div>
                <p className="text-xl font-extrabold">180+</p>
                <p className="text-[11px] text-emerald-200">Providers</p>
              </div>
              <div>
                <p className="text-xl font-extrabold">100%</p>
                <p className="text-[11px] text-emerald-200">Idempotent Pay</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Services Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t.browseServices}</h2>
            <p className="text-sm text-slate-500">Transparent PKR price ranges verified across Karachi</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search AC, Plumber, Tutor..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="All">All Karachi Areas</option>
              {KARACHI_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition ${
                category === cat
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-36 bg-slate-200/70 animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredServices.map((svc) => {
              const Icon = CATEGORY_ICON[svc.category] || Wrench;
              return (
                <div
                  key={svc._id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-300 hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                          {svc.category}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">{svc.serviceName}</h3>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-400">{svc.serviceId}</span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500">
                        PKR {svc.minPricePkr.toLocaleString()} – {svc.maxPricePkr.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-emerald-700 font-medium">
                        {svc.verifiedProviders || 0} verified pros
                      </p>
                    </div>
                    <button
                      onClick={() => handleBookClick(svc.serviceId)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      {t.bookNow}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Verified Providers Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Top Verified Providers</h2>
          <p className="text-sm text-slate-500">ID-checked & rated by Karachi households</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredProviders.slice(0, 8).map((p) => (
            <div key={p._id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{p.providerName}</h3>
                  <p className="text-xs text-slate-500">{p.serviceName}</p>
                </div>
                <VerifiedBadge verified={p.verified} status={p.verificationStatus} />
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {Number(p.ratingAvg || 0).toFixed(1)}
                </span>
                <span>{p.yearsExperience} yrs exp</span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                <MapPin className="w-3 h-3 shrink-0 text-emerald-600" />
                {p.areasServed?.slice(0, 3).join(', ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Policies FAQ */}
      {policies && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Sahulat Policies & Safety Guarantees</h2>
            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-600 leading-relaxed">
              {policies}
            </pre>
          </div>
        </section>
      )}
    </div>
  );
}
