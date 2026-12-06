import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { KARACHI_AREAS } from '../utils/i18n.js';

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting }
  } = useForm({
    defaultValues: {
      role: 'Customer',
      area: 'Gulshan-e-Iqbal',
      preferredLanguage: 'English'
    }
  });

  const selectedRole = watch('role');

  const onSubmit = async (values) => {
    setError('');
    try {
      const data = await registerUser(values);
      const role = data.user.role;
      navigate(role === 'Admin' ? '/admin' : role === 'Provider' ? '/provider' : '/customer');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1">
          <div className="w-11 h-11 mx-auto rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Create Sahulat Account</h1>
          <p className="text-xs text-slate-500">
            Customers receive PKR 15,000 starter Sahulat Wallet balance
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                {...register('fullName', { required: 'Full name is required', minLength: 2 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="Ali Raza"
              />
              {errors.fullName && (
                <p className="text-xs text-rose-600 mt-1">{errors.fullName.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                {...register('phone', { required: 'Phone is required' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="0300-1234567"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              {...register('email', { required: 'Email is required' })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              placeholder="ali.raza@example.pk"
            />
            {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                {...register('password', {
                  required: 'Password is required',
                  minLength: { value: 6, message: 'At least 6 characters' }
                })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="Min 6 characters"
              />
              {errors.password && (
                <p className="text-xs text-rose-600 mt-1">{errors.password.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Karachi Area</label>
              <select
                {...register('area')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {KARACHI_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select
                {...register('role')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Customer">Customer</option>
                <option value="Provider">Service Provider</option>
                <option value="Admin">Admin (Invite Code Required)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Language</label>
              <select
                {...register('preferredLanguage')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Roman Urdu">Roman Urdu</option>
              </select>
            </div>
          </div>

          {selectedRole === 'Admin' && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <label className="block text-xs font-semibold text-amber-900 mb-1">
                Admin Invite Code *
              </label>
              <input
                {...register('inviteCode', { required: 'Admin invite code is required' })}
                className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm"
                placeholder="Enter secret invite code (e.g. SAHULAT-ADMIN-2026)"
              />
              {errors.inviteCode && (
                <p className="text-xs text-rose-600 mt-1">{errors.inviteCode.message}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm"
          >
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          Already registered?{' '}
          <Link to="/login" className="text-emerald-700 font-semibold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
