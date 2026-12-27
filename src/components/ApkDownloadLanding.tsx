import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Check,
  Copy,
  Download,
  FileText,
  Gift,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import { normalizeApkUrl } from '../lib/subscriptionStore';
import { BACK_PRIORITY, useBackHandler } from '../lib/backButtonManager';
import { GymLogo } from './ui/Primitives';
import gymBgImg from '../assets/images/gym_app_background_1797948194329.jpg';

const HIGHLIGHTS = [
  {
    icon: BellRing,
    title: 'Auto Fee Reminders',
    subtitle: '1-tap WhatsApp reminders with your UPI QR code',
  },
  {
    icon: Wallet,
    title: 'PT & Staff Payroll',
    subtitle: 'Attendance calendar, commissions & salary payouts',
  },
  {
    icon: FileText,
    title: 'Branded PDF Receipts',
    subtitle: 'Instant gym-branded payment receipts & history',
  },
];

export function ApkDownloadLanding() {
  const { gymProfile, showToast } = useGym();
  const {
    appConfig,
    sellers,
    capturedReferralCode,
    dismissReferralLanding,
    trackApkDownloadClick,
  } = useSubscription();

  const [copied, setCopied] = useState(false);

  useBackHandler(true, BACK_PRIORITY.PANEL_ROOT, () => {
    dismissReferralLanding();
    return true;
  });

  const { safeApkUrl, appVersion } = useMemo(() => {
    let queryApk = '';
    let queryVersion = '';
    try {
      const params = new URLSearchParams(window.location.search);
      queryApk = params.get('apk') || '';
      queryVersion = params.get('v') || '';
    } catch {
      queryApk = '';
      queryVersion = '';
    }

    const fromConfig = normalizeApkUrl(appConfig.apkDownloadUrl);
    const fromQuery = normalizeApkUrl(queryApk);
    const resolvedUrl = fromConfig || fromQuery;
    const resolvedVersion = (appConfig.appVersion || queryVersion || 'v1.0').trim() || 'v1.0';

    return {
      safeApkUrl: resolvedUrl,
      appVersion: resolvedVersion,
    };
  }, [appConfig.apkDownloadUrl, appConfig.appVersion]);

  const refCode = capturedReferralCode.trim().toUpperCase();

  const matchedSeller = sellers.find(
    (s) =>
      s.referralCode.toUpperCase() === refCode ||
      s.sellerId.toUpperCase() === refCode,
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopied(true);
      showToast(`Referral code ${refCode} copied!`);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Copy failed — please copy the code manually.', 'warning');
    }
  };

  return (
    <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col justify-center px-4 py-8 overflow-x-clip">
      {/* Dark Gym Atmospheric Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={gymBgImg}
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.30]"
        />
        <div className="absolute inset-0 bg-gym-grid opacity-40" />
        <div className="absolute inset-0 bg-gym-ambient opacity-85" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/75 via-[#0B0D11]/60 to-[#0B0D11]/96" />
      </div>

      <main className="relative z-10 w-full max-w-md mx-auto space-y-4">
        {/* Hero Brand Header */}
        <header className="text-center space-y-2.5">
          <div className="flex justify-center">
            <GymLogo src={gymProfile.logoUrl} alt="IronDesk" size={68} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-3xl font-extrabold tracking-tight text-white">IronDesk</h1>
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#A3E635]/15 border border-[#A3E635]/35 font-mono text-[11px] font-bold text-[#A3E635]">
                <Smartphone className="w-3 h-3" />
                {appVersion} • Android APK
              </span>
            </div>
            <p className="text-sm text-zinc-300 font-medium">
              Smart Gym Management App for Indian Gym Owners
            </p>
          </div>
        </header>

        {/* Prominent Download Android APK Card */}
        <section className="gym-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl shadow-black/60 border border-[#A3E635]/30">
          {/* Primary Download APK Button (always visible) */}
          <div className="space-y-2.5">
            {safeApkUrl ? (
              <>
                <a
                  href={safeApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={trackApkDownloadClick}
                  className="w-full min-h-[56px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.99] text-[#0B0D11] text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-[#A3E635]/25 transition-all text-center"
                >
                  <Download className="w-5 h-5 shrink-0" />
                  <span>Download APK File (MediaFire)</span>
                </a>
                <p className="text-[11px] text-center text-[#22C55E] font-medium flex items-center justify-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Direct safe Android APK download</span>
                </p>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[56px] px-4 rounded-xl bg-white/10 border border-white/15 text-zinc-400 text-sm font-bold flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download APK File (MediaFire)</span>
                </button>
                <p className="text-[11px] text-center text-[#F59E0B] font-medium">
                  APK link not configured by Admin yet. Please use the Web Version below.
                </p>
              </>
            )}
          </div>

          {/* Referral Code Copy Box */}
          <div className="rounded-xl bg-[#0F1115] border border-[#A3E635]/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Gift className="w-4 h-4 text-[#A3E635] shrink-0" />
                <span className="text-xs font-bold text-zinc-200 truncate">
                  Referral Code
                </span>
              </div>
              {matchedSeller && (
                <span className="text-[11px] text-[#22C55E] font-semibold truncate">
                  {matchedSeller.name}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#181B22] border border-white/10 flex items-center">
                <code className="font-mono text-base font-extrabold text-[#A3E635] tracking-wider truncate">
                  {refCode}
                </code>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition-colors ${
                  copied
                    ? 'bg-[#22C55E] text-[#0B0D11]'
                    : 'bg-[#A3E635]/15 hover:bg-[#A3E635]/25 border border-[#A3E635]/40 text-[#A3E635]'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <p className="text-[11px] text-zinc-400 leading-snug">
              Use this code while registering inside the app to activate your{' '}
              <strong className="text-zinc-200">{appConfig.trialDays}-day free trial</strong>.
            </p>
          </div>

          {/* 3 Key Highlights */}
          <div className="space-y-2 pt-1 border-t border-white/8">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-center gap-3 rounded-xl bg-[#0F1115]/80 border border-white/6 px-3.5 py-2.5"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#A3E635]/12 text-[#A3E635] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-tight">{item.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate mt-0.5">{item.subtitle}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Secondary Web / Already Installed Action */}
        <div className="text-center pt-1">
          <button
            type="button"
            onClick={dismissReferralLanding}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/6 inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Already installed / Use Web Version? Login here</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#A3E635]" />
          </button>
        </div>
      </main>
    </div>
  );
}
