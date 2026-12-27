import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Gift,
  Handshake,
  Loader2,
  Lock,
  Mail,
  Phone,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import { sanitizePhone } from '../lib/utils';
import { GymLogo, inputClass, labelClass } from './ui/Primitives';
import gymBgImg from '../assets/images/gym_app_background_1797948194329.jpg';

type AuthMode = 'login' | 'signup' | 'forgot';

export function OwnerLoginScreen() {
  const { gymProfile } = useGym();
  const {
    sellers,
    capturedReferralCode,
    loginWithPhoneOrSeller,
    registerOwnerAccount,
    resetOwnerPassword,
    openSellerLogin,
  } = useSubscription();

  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Login fields (Gmail OR Phone Number OR Seller ID + Password)
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Create Account fields (Gmail + Phone + Password + Confirm Password + Referral)
  const [gmail, setGmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(capturedReferralCode || '');

  useEffect(() => {
    if (capturedReferralCode) {
      setReferralCode((prev) => prev || capturedReferralCode);
    }
  }, [capturedReferralCode]);

  const cleanTypedRef = referralCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const matchedSeller = cleanTypedRef
    ? sellers.find(
        (s) =>
          s.referralCode.toUpperCase() === cleanTypedRef ||
          s.sellerId.toUpperCase() === cleanTypedRef,
      )
    : undefined;

  // Forgot Password field (Firebase Auth reset email)
  const [fpGmail, setFpGmail] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setSuccessMsg('');
    setShowPassword(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await loginWithPhoneOrSeller(loginId, loginPassword);
      if (!res.ok) {
        setError(res.error || 'Login failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await registerOwnerAccount(gmail, phone, password, referralCode);
      if (!res.ok) {
        setError(res.error || 'Could not create account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await resetOwnerPassword(fpGmail);
      if (!res.ok) {
        setError(res.error || 'Could not send reset email.');
        return;
      }
      setSuccessMsg('Password reset link sent to your Gmail. Check inbox/spam.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col justify-center px-4 py-8 overflow-x-clip">
      {/* Dark Gym Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={gymBgImg}
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.30]"
        />
        <div className="absolute inset-0 bg-gym-grid opacity-40" />
        <div className="absolute inset-0 bg-gym-ambient opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/72 via-[#0B0D11]/58 to-[#0B0D11]/92" />
      </div>

      <div className="relative z-10 w-full max-w-sm mx-auto space-y-4">
        {/* Compact Brand Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <GymLogo src={gymProfile.logoUrl} alt="IronDesk" size={56} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">IronDesk</h1>
        </div>

        {/* Referral Attribution Badge (only when ?ref=CODE is present) */}
        {capturedReferralCode && (
          <div className="px-3.5 py-2 rounded-xl bg-[#A3E635]/12 border border-[#A3E635]/35 flex items-center justify-center gap-2 text-xs text-[#A3E635] font-semibold">
            <Gift className="w-3.5 h-3.5 shrink-0" />
            <span>
              Referral: <span className="font-mono font-extrabold">{capturedReferralCode}</span>
            </span>
          </div>
        )}

        {/* Main Clean Auth Card */}
        <div className="gym-card rounded-2xl p-5 space-y-4 shadow-2xl shadow-black/55">
          {/* Login / Create Account Switcher */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1 bg-[#0F1115] border border-white/10 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#A3E635] text-[#0B0D11]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#A3E635] text-[#0B0D11]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 pb-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>
              <span className="text-xs font-extrabold text-[#A3E635]">Reset Password</span>
            </div>
          )}

          {successMsg && (
            <p className="text-xs text-[#22C55E] font-semibold bg-[#22C55E]/10 border border-[#22C55E]/25 rounded-lg px-3 py-2">
              {successMsg}
            </p>
          )}

          {error && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {/* MODE 1: UNIFIED LOGIN (Gmail OR Phone Number OR Seller ID + Password) */}
          {mode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-3.5">
              <div>
                <label className={labelClass} htmlFor="auth-login-id">
                  Gmail / Phone / Seller ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-login-id"
                    type="text"
                    required
                    autoComplete="username"
                    value={loginId}
                    onChange={(e) => {
                      setLoginId(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="you@gmail.com, 9876501234 or SLR101"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-zinc-300" htmlFor="auth-login-pw">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-[11px] font-semibold text-[#A3E635] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-login-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter password"
                    className={`${inputClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="w-8 h-8 text-zinc-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 active:scale-[0.99] text-[#0B0D11] text-sm font-extrabold flex items-center justify-center gap-2 transition-all"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 2: CREATE ACCOUNT (Gmail + Phone + Password + Confirm Password + Referral) */}
          {mode === 'signup' && (
            <form onSubmit={(e) => void handleSignupSubmit(e)} className="space-y-3">
              <div>
                <label className={labelClass} htmlFor="signup-gmail">
                  Gmail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-gmail"
                    type="email"
                    required
                    autoComplete="email"
                    value={gmail}
                    onChange={(e) => {
                      setGmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="yourgym@gmail.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="signup-phone">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(sanitizePhone(e.target.value));
                      if (error) setError('');
                    }}
                    placeholder="10-digit mobile number"
                    className={`${inputClass} pl-10 font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="signup-pw">
                  Password (min 6 chars)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Create password"
                    className={`${inputClass} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="w-8 h-8 text-zinc-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="signup-cpw">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-cpw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Re-enter password"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="signup-ref">
                  Partner / Referral Code <span className="text-zinc-500 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Gift className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-ref"
                    type="text"
                    maxLength={24}
                    autoComplete="off"
                    value={referralCode}
                    onChange={(e) => {
                      setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''));
                      if (error) setError('');
                    }}
                    placeholder="e.g., SLR101"
                    className={`${inputClass} pl-10 font-mono uppercase`}
                  />
                </div>
                {cleanTypedRef && (
                  <p
                    className={`text-[11px] font-semibold mt-1 ${
                      matchedSeller ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                    }`}
                  >
                    {matchedSeller
                      ? `Partner verified: ${matchedSeller.name}`
                      : 'Code not found — please check or leave blank'}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 active:scale-[0.99] text-[#0B0D11] text-sm font-extrabold flex items-center justify-center gap-2 transition-all"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 3: FORGOT PASSWORD (Firebase Auth reset link) */}
          {mode === 'forgot' && (
            <form onSubmit={(e) => void handleForgotSubmit(e)} className="space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Enter your registered Gmail address and we&apos;ll send a secure Firebase password reset link.
              </p>
              <div>
                <label className={labelClass} htmlFor="fp-gmail">
                  Registered Gmail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="fp-gmail"
                    type="email"
                    required
                    value={fpGmail}
                    onChange={(e) => {
                      setFpGmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="yourgym@gmail.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0B0D11] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send Reset Link'}
              </button>
            </form>
          )}

        </div>

        {/* Subtle Seller Partner Login entry */}
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={openSellerLogin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-400 hover:text-[#A3E635] transition-colors"
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Partner / Seller Login</span>
          </button>
        </div>
      </div>
    </div>
  );
}
