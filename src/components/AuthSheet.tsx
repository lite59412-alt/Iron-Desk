import { useState } from 'react';
import { Cloud, Mail, Smartphone } from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { GYM_HERO_BANNER_PATH } from '../types';
import { Drawer, inputClass, labelClass } from './ui/Primitives';

interface AuthSheetProps {
  open: boolean;
  onClose: () => void;
}

export function AuthSheet({ open, onClose }: AuthSheetProps) {
  const { signInWithEmail, signUpWithEmail, enterLocalMode, user } = useGym();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) return;
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Cloud Sync & Backup"
      subtitle="Sync your gym records across phones using Firebase"
    >
      <div className="relative rounded-2xl overflow-hidden border border-[#252A35] h-28 bg-[#0F1115]">
        <img
          src={GYM_HERO_BANNER_PATH}
          alt="Modern strength gym interior"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1115] via-[#0F1115]/50 to-transparent flex items-end p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F5F7]">
            <Cloud className="w-4 h-4 text-[#A3E635]" />
            <span>
              {user ? `Connected as ${user.email}` : 'Keep members, receipts & payroll backed up'}
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handleEmailSubmit} className="space-y-3">
        <div>
          <label className={labelClass} htmlFor="auth-email">
            Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@mygym.in"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="auth-pass">
            Password (min 6 characters)
          </label>
          <input
            id="auth-pass"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <Mail className="w-4 h-4" />
          {mode === 'login' ? 'Sign In with Email' : 'Create Account'}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
          className="w-full text-xs text-zinc-400 hover:text-[#A3E635] py-1"
        >
          {mode === 'login' ? 'New gym owner? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          enterLocalMode();
          onClose();
        }}
        className="w-full min-h-[42px] rounded-xl border border-[#2A2F3A] text-zinc-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2"
      >
        <Smartphone className="w-4 h-4" />
        Continue Offline (This Device Only)
      </button>
    </Drawer>
  );
}
