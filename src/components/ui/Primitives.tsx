import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { ToastMessage } from '../../contexts/GymContext';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backButtonManager';
import { useScrollLock } from '../../lib/scrollLock';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, children, footer }: DrawerProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useBackHandler(open, BACK_PRIORITY.DRAWER, () => {
    onClose();
    return true;
  });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center">
      <div
        className="fixed inset-0 bg-black/75 no-print"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 w-full md:max-w-lg max-h-[88dvh] bg-[#181B22] border border-[#2A2F3A] rounded-t-3xl md:rounded-2xl flex flex-col animate-sheet-up overflow-hidden shadow-2xl shadow-black/60"
      >
        <div className="w-10 h-1 rounded-full bg-zinc-600 mx-auto mt-3 md:hidden shrink-0 no-print" />
        <div className="flex items-start justify-between gap-4 px-5 pt-3 pb-3 border-b border-[#252A35] shrink-0 no-print">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#F4F5F7] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-zinc-400 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-w-[40px] min-h-[40px] rounded-xl text-zinc-400 hover:text-white hover:bg-[#252A35] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain touch-pan-y smooth-scroll px-5 py-4 space-y-4 flex-1 min-h-0">
          {children}
        </div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#252A35] bg-[#14171D] pb-safe shrink-0 no-print">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

interface FullPageProfileProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function FullPageProfile({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  children,
  footer,
}: FullPageProfileProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useBackHandler(open, BACK_PRIORITY.FULL_PAGE, () => {
    onClose();
    return true;
  });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] bg-[#0B0D11] flex flex-col animate-view-enter"
    >
      {/* Subtle atmospheric dark backdrop tint */}
      <div className="absolute inset-0 bg-gym-ambient opacity-70 pointer-events-none" aria-hidden="true" />
      <div className="absolute inset-0 bg-gym-grid opacity-30 pointer-events-none" aria-hidden="true" />

      {/* Clean Sticky Full-Page Header */}
      <header className="relative z-10 h-14 px-3 sm:px-6 bg-[#0B0D11]/95 border-b border-white/8 flex items-center justify-between gap-3 shrink-0 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Go back"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 hover:border-[#A3E635]/40 text-[#F4F5F7] flex items-center justify-center shrink-0 transition-colors active:scale-[0.96]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-[#F4F5F7] truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[11px] text-zinc-400 truncate tabular-nums">{subtitle}</p>
            )}
          </div>
        </div>
        {headerRight && <div className="flex items-center gap-1.5 shrink-0">{headerRight}</div>}
      </header>

      {/* Smooth Full-Page Scrollable Body */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y smooth-scroll">
        <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          {children}
        </div>
      </div>

      {/* Optional Sticky Action Footer */}
      {footer && (
        <div className="relative z-10 bg-[#101319]/96 border-t border-white/8 px-4 sm:px-6 py-3 pb-safe shrink-0 no-print">
          <div className="w-full max-w-2xl mx-auto">{footer}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}

interface ConfirmDeleteDrawerProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  targetName: string;
  description: string;
  confirmLabel?: string;
}

export function ConfirmDeleteDrawer({
  open,
  onClose,
  onConfirm,
  title,
  targetName,
  description,
  confirmLabel = 'Delete Permanently',
}: ConfirmDeleteDrawerProps) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useScrollLock(open);

  useEffect(() => {
    if (!open) {
      setConfirmText('');
      setDeleting(false);
    }
  }, [open]);

  useBackHandler(open, BACK_PRIORITY.CONFIRM_DIALOG, () => {
    if (!deleting) onClose();
    return true;
  });

  if (!open || typeof document === 'undefined') return null;

  const isConfirmed = confirmText.trim().toUpperCase() === 'DELETE';

  const handleConfirm = async () => {
    if (!isConfirmed || deleting) return;
    setDeleting(true);
    try {
      await onConfirm();
    } finally {
      setDeleting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="fixed inset-0 bg-black/80"
        onClick={() => {
          if (!deleting) onClose();
        }}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 w-full sm:max-w-sm bg-[#181B22] border border-[#EF4444]/35 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 animate-sheet-up shadow-2xl shadow-black/70"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[#EF4444] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-[#F4F5F7] leading-snug">{title}</h3>
            <p className="text-xs font-semibold text-[#EF4444] mt-0.5 truncate">{targetName}</p>
          </div>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">{description}</p>

        <div className="space-y-1.5">
          <label
            htmlFor="confirm-delete-input"
            className="block text-[11px] font-semibold text-zinc-400"
          >
            Type <span className="font-mono text-[#F4F5F7] tracking-wider">DELETE</span> to confirm
          </label>
          <input
            id="confirm-delete-input"
            type="text"
            autoComplete="off"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="w-full min-h-[46px] rounded-xl bg-[#0F1115] border border-[#2A2F3A] px-3.5 text-sm font-mono text-[#F4F5F7] placeholder:text-zinc-600 focus:outline-none focus:border-[#EF4444] transition-colors"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1 pb-safe">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="min-h-[46px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-100 text-sm font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!isConfirmed || deleting}
            onClick={() => void handleConfirm()}
            className="min-h-[46px] rounded-xl bg-[#EF4444] hover:bg-[#dc2626] disabled:bg-[#EF4444]/25 disabled:text-zinc-400 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap px-2"
          >
            {deleting ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0 || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[calc(100%-32px)] max-w-sm pointer-events-none no-print">
      {toasts.map((t) => {
        const toneColor =
          t.tone === 'error'
            ? 'text-[#EF4444]'
            : t.tone === 'warning'
              ? 'text-[#F59E0B]'
              : t.tone === 'info'
                ? 'text-zinc-400'
                : 'text-[#A3E635]';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto animate-toast-in bg-[#1F232C] border text-[#F4F5F7] rounded-xl px-4 py-3 flex items-start justify-between gap-3 shadow-xl shadow-black/40 ${
              t.tone === 'error'
                ? 'border-[#EF4444]/50'
                : t.tone === 'warning'
                  ? 'border-[#F59E0B]/40'
                  : 'border-[#2F3543]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {t.tone === 'success' ? (
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${toneColor}`} />
              ) : (
                <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${toneColor}`} />
              )}
              <span
                className={`font-medium min-w-0 ${
                  t.tone === 'error' || t.tone === 'warning'
                    ? 'text-xs sm:text-sm leading-snug break-words whitespace-pre-wrap'
                    : 'text-sm truncate'
                }`}
              >
                {t.text}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss message"
              className="text-zinc-500 hover:text-zinc-200 p-1 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

export function GymLogo({
  src,
  alt,
  size = 40,
}: {
  src: string;
  alt: string;
  size?: number;
}) {
  const [failed, setFailed] = React.useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-[#A3E635] text-[#0F1115] font-extrabold flex items-center justify-center shrink-0 select-none text-sm"
        aria-label={alt}
      >
        {(alt || 'G').slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="rounded-xl object-cover bg-[#0F1115] border border-[#2A2F3A] shrink-0"
    />
  );
}

export const inputClass =
  'w-full min-h-[46px] rounded-xl bg-[#0F1115] border border-[#2A2F3A] px-3.5 text-sm text-[#F4F5F7] placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635] transition-colors';

export const labelClass = 'block text-xs font-semibold text-zinc-300 mb-1.5';
