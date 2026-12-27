import { ArrowRight, Download, ShieldAlert, Sparkles } from 'lucide-react';
import {
  CURRENT_APP_VERSION,
  formatVersionBadge,
} from '../lib/appVersion';
import { normalizeApkUrl } from '../lib/subscriptionStore';
import { BACK_PRIORITY, useBackHandler } from '../lib/backButtonManager';
import { useScrollLock } from '../lib/scrollLock';

interface AppUpdateModalProps {
  open: boolean;
  latestVersion: string;
  updateMessage?: string;
  releaseNotes?: string;
  downloadUrl?: string;
  isForceUpdate: boolean;
  onLater: () => void;
}

export function AppUpdateModal({
  open,
  latestVersion,
  updateMessage,
  releaseNotes,
  downloadUrl,
  isForceUpdate,
  onLater,
}: AppUpdateModalProps) {
  useScrollLock(open);

  // If force update is ON, intercept hardware back button so the modal cannot be dismissed
  useBackHandler(open, BACK_PRIORITY.CONFIRM_DIALOG + 10, () => {
    if (!isForceUpdate) {
      onLater();
    }
    return true;
  });

  if (!open) return null;

  const safeUrl = normalizeApkUrl(downloadUrl);
  const currentBadge = formatVersionBadge(CURRENT_APP_VERSION);
  const latestBadge = formatVersionBadge(latestVersion);
  const notes = (releaseNotes || '').trim();
  const rawMessage = (updateMessage || '').trim();
  const resolvedMessage = rawMessage
    ? rawMessage
        .replace(/\{current\}|\{CURRENT\}|\{old\}|\{OLD\}/g, currentBadge)
        .replace(/\{latest\}|\{LATEST\}|\{new\}|\{NEW\}/g, latestBadge)
    : isForceUpdate
      ? `You are using ${currentBadge}. New version ${latestBadge} is required — please update now to continue.`
      : `You are using ${currentBadge}. New version ${latestBadge} is available — update now.`;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
      onClick={(e) => {
        if (!isForceUpdate && e.target === e.currentTarget) {
          onLater();
        }
      }}
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#181B22] border border-white/10 shadow-2xl overflow-hidden animate-view-enter">
        {/* Top Accent Strip */}
        <div
          className={`h-1.5 w-full ${
            isForceUpdate
              ? 'bg-gradient-to-r from-[#EF4444] via-[#F59E0B] to-[#A3E635]'
              : 'bg-gradient-to-r from-[#22C55E] to-[#A3E635]'
          }`}
        />

        <div className="p-6 space-y-5">
          {/* Icon & Heading */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
                isForceUpdate
                  ? 'bg-[#EF4444]/12 border-[#EF4444]/30 text-[#EF4444]'
                  : 'bg-[#A3E635]/12 border-[#A3E635]/30 text-[#A3E635]'
              }`}
            >
              {isForceUpdate ? (
                <ShieldAlert className="w-7 h-7" />
              ) : (
                <Sparkles className="w-7 h-7" />
              )}
            </div>

            <div className="space-y-1.5">
              <h2
                id="app-update-title"
                className="text-lg font-extrabold text-[#F4F5F7] tracking-tight"
              >
                {isForceUpdate ? 'Update Required' : 'New Update Available'}
              </h2>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {resolvedMessage}
              </p>
            </div>

            {/* Version Comparison Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0B0D11] border border-white/10 font-mono text-xs font-bold tabular-nums">
              <span className="text-zinc-400">{currentBadge}</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
              <span className="text-[#A3E635]">{latestBadge}</span>
            </div>
          </div>

          {/* Release Notes */}
          {notes && (
            <div className="rounded-2xl bg-[#0B0D11]/90 border border-white/8 p-3.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                What&apos;s New
              </p>
              <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto">
                {notes}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0B0D11] font-extrabold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#A3E635]/15"
              >
                <Download className="w-4 h-4" />
                Update Now
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[48px] px-4 rounded-xl bg-white/10 text-zinc-400 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                Download Link Not Set
              </button>
            )}

            {!isForceUpdate && (
              <button
                type="button"
                onClick={onLater}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-200 font-semibold text-sm transition-colors"
              >
                Later
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
