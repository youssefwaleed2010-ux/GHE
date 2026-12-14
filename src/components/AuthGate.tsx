import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types';

interface AuthGateProps {
  supabaseConnected: boolean;
  onAuthenticated: (user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  supabaseConnected,
  onAuthenticated,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md bg-white border border-[#DFE3DF] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-4 pb-6 border-b border-[#ECEEEB]">
            <img
              src="/assets/aistudio/GHE_9e3deda9.jpeg"
              alt="Green Heights Egypt American Schools"
              className="w-16 h-16 object-contain rounded-full shrink-0"
            />
            <div dir="ltr" className="text-left flex-1">
              <h1 className="text-base font-bold text-[#14452F] leading-snug">
                Green Heights Egypt American Schools
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Administration &amp; Control Portal
              </p>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-xl font-bold text-[#14241C]">تسجيل الدخول</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              أدخل اسم المستخدم وكلمة المرور للوصول إلى البوابة.
            </p>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                اسم المستخدم
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  dir="ltr"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  className="w-full pr-10 pl-3 py-2.5 text-sm bg-white border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F] text-left font-mono-num"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#14452F] mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  dir="ltr"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pr-10 pl-10 py-2.5 text-sm bg-white border border-[#D4D9D4] rounded-lg focus:outline-none focus:border-[#14452F] text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 bg-[#14452F] hover:bg-[#0E3322] text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {busy ? 'جاري التحقق...' : 'دخول'}
            </button>
          </form>
        </div>

        <div className="mt-6 pt-4 border-t border-[#ECEEEB] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#14452F]" />
            <span>حماية الصلاحيات حسب الدور (RBAC)</span>
          </span>
          <span>
            {supabaseConnected ? 'متصل بـ Supabase' : 'قاعدة بيانات محلية مفعّلة'}
          </span>
        </div>
      </div>
    </div>
  );
};
