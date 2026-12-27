import { Bell, Check, CheckCheck, Megaphone } from 'lucide-react';
import { useSubscription } from '../contexts/SubscriptionContext';
import { Drawer } from './ui/Primitives';

function formatNoticeDate(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function NoticesDrawer() {
  const {
    notices,
    unreadNoticesCount,
    noticesDrawerOpen,
    closeNoticesDrawer,
    markNoticeAsRead,
    markAllNoticesRead,
  } = useSubscription();

  return (
    <Drawer
      open={noticesDrawerOpen}
      onClose={closeNoticesDrawer}
      title="Notices & Messages"
      subtitle={
        unreadNoticesCount > 0
          ? `${unreadNoticesCount} unread from admin`
          : 'All caught up'
      }
      footer={
        unreadNoticesCount > 0 ? (
          <button
            type="button"
            onClick={markAllNoticesRead}
            className="w-full min-h-[44px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#A3E635] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All as Read
          </button>
        ) : undefined
      }
    >
      {notices.length === 0 ? (
        <div className="py-10 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#F4F5F7]">No notices yet</p>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            Announcements, renewal alerts, and direct messages from the admin team will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notices.map((notice) => {
            const accent =
              notice.tone === 'warning'
                ? 'border-[#F59E0B]/35 bg-[#F59E0B]/8'
                : notice.tone === 'success'
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/8'
                  : 'border-[#2A2F3A] bg-[#0F1115]';

            const dotColor =
              notice.tone === 'warning'
                ? 'bg-[#F59E0B]'
                : notice.tone === 'success'
                  ? 'bg-[#22C55E]'
                  : 'bg-[#A3E635]';

            return (
              <article
                key={notice.id}
                className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${accent} ${
                  notice.read ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {!notice.read && (
                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                      )}
                      {notice.isBroadcast && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#252A35] text-[10px] font-bold text-[#A3E635] uppercase tracking-wide shrink-0">
                          <Megaphone className="w-2.5 h-2.5" />
                          All Gyms
                        </span>
                      )}
                      <h3 className="text-sm font-bold text-[#F4F5F7] truncate">
                        {notice.title}
                      </h3>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                      {formatNoticeDate(notice.createdAt)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-line">
                  {notice.message}
                </p>

                {!notice.read && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => markNoticeAsRead(notice.id)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#252A35] hover:bg-[#2F3543] text-[#22C55E] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark as Read
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}
