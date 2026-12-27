import { Download, MessageCircle, Printer } from 'lucide-react';
import type { GymProfile, Payment } from '../types';
import {
  buildReceiptWhatsAppMessage,
  buildWhatsAppUrl,
  downloadReceiptPng,
  formatINR,
  formatShortDate,
} from '../lib/utils';
import { Drawer, GymLogo } from './ui/Primitives';

interface ReceiptDrawerProps {
  payment: Payment | null;
  gym: GymProfile;
  onClose: () => void;
  onDownloaded?: () => void;
}

export function ReceiptDrawer({ payment, gym, onClose, onDownloaded }: ReceiptDrawerProps) {
  if (!payment) return null;

  const waUrl = buildWhatsAppUrl(payment.memberPhone, buildReceiptWhatsAppMessage(payment, gym));

  const handleDownloadPng = async () => {
    await downloadReceiptPng(payment, gym);
    onDownloaded?.();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <Drawer
      open={Boolean(payment)}
      onClose={onClose}
      title="Digital Fee Receipt"
      subtitle={`${payment.receiptNo} · ${formatShortDate(payment.date)}`}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="min-h-[46px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#F4F5F7] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Save Image
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Share WhatsApp
          </a>
        </div>
      }
    >
      <div className="print-area bg-[#0F1115] border border-[#2A2F3A] rounded-2xl overflow-hidden">
        <div className="h-1.5 bg-[#A3E635]" />
        <div className="p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <GymLogo src={gym.logoUrl} alt={gym.gymName} size={44} />
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#F4F5F7] truncate">
                  {gym.gymName || 'My Fitness Club'}
                </h3>
                {gym.address && (
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{gym.address}</p>
                )}
                {gym.ownerPhone && (
                  <p className="text-xs font-mono text-zinc-400 mt-0.5 tabular-nums">
                    +91 {gym.ownerPhone}
                  </p>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold text-[#A3E635] tracking-wider">RECEIPT</p>
              <p className="text-xs font-mono font-bold text-[#F4F5F7] tabular-nums mt-0.5">
                {payment.receiptNo}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">{formatShortDate(payment.date)}</p>
            </div>
          </div>

          <div className="border-t border-[#252A35] pt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Member</span>
              <span className="font-semibold text-[#F4F5F7] text-right">{payment.memberName}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Phone</span>
              <span className="font-mono text-[#F4F5F7] tabular-nums">+91 {payment.memberPhone}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Plan</span>
              <span className="font-semibold text-[#A3E635] text-right">{payment.plan}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Valid Till</span>
              <span className="font-mono text-[#F4F5F7] tabular-nums">
                {formatShortDate(payment.expiryDate)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Payment Mode</span>
              <span className="font-medium text-[#F4F5F7]">{payment.paymentMode}</span>
            </div>
          </div>

          <div className="border-t border-[#252A35] pt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Total Fee</span>
              <span className="font-mono font-semibold text-[#F4F5F7] tabular-nums">
                {formatINR(payment.totalFee)}
              </span>
            </div>
            <div className="flex justify-between gap-3 items-baseline">
              <span className="text-zinc-300 font-semibold">Paid Now</span>
              <span className="font-mono text-lg font-bold text-[#A3E635] tabular-nums">
                {formatINR(payment.amountPaidNow)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-400">Remaining Balance</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  payment.remainingBalance > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                }`}
              >
                {formatINR(payment.remainingBalance)}
              </span>
            </div>
          </div>

          <div className="border-t border-[#252A35] pt-3.5 text-center">
            <p className="text-xs text-zinc-400">
              Powered by {gym.gymName || 'My Fitness Club'} — Stay Fit!
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handlePrint}
        className="w-full min-h-[44px] rounded-xl border border-[#2A2F3A] hover:bg-[#1F232C] text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors no-print"
      >
        <Printer className="w-4 h-4" />
        Print / Save PDF
      </button>
    </Drawer>
  );
}
