import { useEffect, useState } from 'react';
import { Download, MessageCircle, QrCode, Settings2, Share2 } from 'lucide-react';
import type { GymProfile, Member } from '../types';
import {
  buildFeeReminderMessage,
  buildWhatsAppUrl,
  downloadOrShareQrImage,
  formatINR,
  formatShortDate,
  getMemberHealth,
} from '../lib/utils';
import { Drawer, labelClass } from './ui/Primitives';

interface FeeReminderDrawerProps {
  member: Member | null;
  gym: GymProfile;
  onClose: () => void;
  onOpenPaymentSettings: () => void;
  onToast: (text: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function FeeReminderDrawer({
  member,
  gym,
  onClose,
  onOpenPaymentSettings,
  onToast,
}: FeeReminderDrawerProps) {
  const [message, setMessage] = useState('');
  const [sharingQr, setSharingQr] = useState(false);

  useEffect(() => {
    if (member) {
      setMessage(buildFeeReminderMessage(member, gym));
    }
  }, [gym, member]);

  if (!member) return null;

  const health = getMemberHealth(member);
  const waUrl = buildWhatsAppUrl(member.phone, message);
  const statusColor =
    health.status === 'expired'
      ? 'text-[#EF4444]'
      : health.status === 'overdue' || health.status === 'expiring'
        ? 'text-[#F59E0B]'
        : 'text-[#22C55E]';

  const handleQrAction = async () => {
    if (!gym.qrCodeUrl) return;
    setSharingQr(true);
    try {
      const result = await downloadOrShareQrImage(gym.qrCodeUrl, gym.gymName);
      onToast(
        result === 'shared'
          ? 'QR image ready to share.'
          : 'QR image saved! Attach it in WhatsApp.',
      );
    } catch {
      onToast('Could not save QR image right now.', 'error');
    } finally {
      setSharingQr(false);
    }
  };

  return (
    <Drawer
      open={Boolean(member)}
      onClose={onClose}
      title="Fee Reminder"
      subtitle={`${member.name} · +91 ${member.phone}`}
      footer={
        <div className="space-y-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Send Reminder on WhatsApp
          </a>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Member Due Summary */}
        <div className="bg-[#0F1115] border border-[#252A35] rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#252A35] text-[#A3E635] text-[11px] font-semibold">
              {member.plan}
            </span>
            <p className="text-xs mt-1.5 tabular-nums">
              <span className={`font-semibold ${statusColor}`}>{health.label}</span>
              <span className="text-zinc-500"> · </span>
              <span className="text-zinc-400">Exp {formatShortDate(member.expiryDate)}</span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-zinc-400">Pending Due</p>
            <p
              className={`font-mono text-lg font-bold tabular-nums ${
                health.pending > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
              }`}
            >
              {formatINR(health.pending > 0 ? health.pending : member.totalFee)}
            </p>
          </div>
        </div>

        {/* Payment Details & QR Code Preview */}
        {gym.qrCodeUrl ? (
          <div className="bg-[#0F1115] border border-[#252A35] rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-3.5">
              <div className="w-24 h-24 rounded-xl bg-white p-1.5 shrink-0 border border-white/15 flex items-center justify-center overflow-hidden">
                <img
                  src={gym.qrCodeUrl}
                  alt="Payment QR Code"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-xs font-bold text-[#F4F5F7]">Payment QR Ready</p>
                {gym.upiId && (
                  <p className="text-xs text-zinc-300 font-mono truncate">
                    UPI: <span className="text-[#A3E635]">{gym.upiId}</span>
                  </p>
                )}
                {gym.paymentPhone && (
                  <p className="text-xs text-zinc-300 font-mono tabular-nums">
                    PhonePe/GPay: +91 {gym.paymentPhone}
                  </p>
                )}
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Save or share the QR image to attach it alongside the WhatsApp text reminder.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={sharingQr}
              onClick={() => void handleQrAction()}
              className="w-full min-h-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] disabled:opacity-60 text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Share2 className="w-3.5 h-3.5 text-[#A3E635]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#A3E635]" />
              )}
              {sharingQr ? 'Preparing QR...' : 'Download / Share QR Image'}
            </button>
          </div>
        ) : (
          <div className="bg-[#0F1115] border border-[#252A35] rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#252A35] text-zinc-400 flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F4F5F7] truncate">
                  {gym.upiId || gym.paymentPhone
                    ? 'No QR image uploaded yet'
                    : 'Add UPI ID, Phone & QR Code'}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  {gym.upiId
                    ? `UPI: ${gym.upiId}`
                    : 'Include payment details automatically in reminders'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPaymentSettings();
              }}
              className="min-h-[36px] px-3 rounded-lg bg-[#252A35] hover:bg-[#2F3543] text-[#A3E635] text-[11px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Setup
            </button>
          </div>
        )}

        {/* WhatsApp Message Preview / Edit */}
        <div>
          <label className={labelClass} htmlFor="fee-reminder-msg">
            WhatsApp Message (includes UPI &amp; Phone)
          </label>
          <textarea
            id="fee-reminder-msg"
            rows={7}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl bg-[#0F1115] border border-[#2A2F3A] p-3 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-[#A3E635] resize-y"
          />
        </div>
      </div>
    </Drawer>
  );
}
