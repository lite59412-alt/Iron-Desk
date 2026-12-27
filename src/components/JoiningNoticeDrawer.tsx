import { useEffect, useState } from 'react';
import { MessageCircle, Receipt } from 'lucide-react';
import type { GymProfile, Member, Payment } from '../types';
import {
  buildJoiningNoticeMessage,
  buildWhatsAppUrl,
  formatINR,
  formatShortDate,
  getMemberPending,
} from '../lib/utils';
import { Drawer, labelClass } from './ui/Primitives';

interface JoiningNoticeDrawerProps {
  member: Member | null;
  payment?: Payment | null;
  gym: GymProfile;
  isNewJoin?: boolean;
  onClose: () => void;
  onViewReceipt?: (payment: Payment) => void;
}

export function JoiningNoticeDrawer({
  member,
  payment,
  gym,
  isNewJoin = false,
  onClose,
  onViewReceipt,
}: JoiningNoticeDrawerProps) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (member) {
      setMessage(buildJoiningNoticeMessage(member, gym));
    }
  }, [gym, member]);

  if (!member) return null;

  const pending = getMemberPending(member);
  const waUrl = buildWhatsAppUrl(member.phone, message);

  return (
    <Drawer
      open={Boolean(member)}
      onClose={onClose}
      title={isNewJoin ? 'Member Added — Joining Notice' : 'Joining Notice'}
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
            Send Joining Notice on WhatsApp
          </a>
          {payment && onViewReceipt && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewReceipt(payment);
              }}
              className="w-full min-h-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Receipt className="w-4 h-4 text-[#A3E635]" />
              View Digital Fee Receipt ({payment.receiptNo})
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="bg-[#0F1115] border border-[#252A35] rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#252A35]">
            <span className="text-zinc-400">Selected Plan</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#252A35] text-[#A3E635] font-semibold">
              {member.plan}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <p className="text-zinc-400">Joining Date</p>
              <p className="font-semibold text-[#F4F5F7] mt-0.5">{formatShortDate(member.startDate)}</p>
            </div>
            <div className="text-right">
              <p className="text-zinc-400">Expiry Date</p>
              <p className="font-semibold text-[#F4F5F7] mt-0.5">{formatShortDate(member.expiryDate)}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#252A35] tabular-nums">
            <div>
              <p className="text-zinc-400">Total Fee</p>
              <p className="font-mono font-bold text-[#F4F5F7] mt-0.5">{formatINR(member.totalFee)}</p>
            </div>
            <div className="text-center">
              <p className="text-zinc-400">Paid</p>
              <p className="font-mono font-bold text-[#22C55E] mt-0.5">{formatINR(member.amountPaid)}</p>
            </div>
            <div className="text-right">
              <p className="text-zinc-400">Pending</p>
              <p
                className={`font-mono font-bold mt-0.5 ${
                  pending > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                }`}
              >
                {formatINR(pending)}
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="joining-notice-msg">
            WhatsApp Welcome Message
          </label>
          <textarea
            id="joining-notice-msg"
            rows={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl bg-[#0F1115] border border-[#2A2F3A] p-3 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-[#A3E635] resize-y"
          />
        </div>
      </div>
    </Drawer>
  );
}
