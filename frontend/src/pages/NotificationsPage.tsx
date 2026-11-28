import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLiveEvents } from '../context/LiveUpdatesContext';
import { NotificationItem } from '../types';
import { AppleCard } from '../components/ui/AppleCard';
import { AppleButton } from '../components/ui/AppleButton';
import { AppleBadge } from '../components/ui/AppleBadge';
import { AppleSegmentedControl } from '../components/ui/AppleSegmentedControl';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingSpinner, EmptyState } from '../components/ui/LoadingSpinner';
import { SendNotificationModal } from '../components/ui/SendNotificationModal';
import {
  Bell,
  CheckCheck,
  Check,
  ArrowRight,
  Clock,
  Send,
  ShieldCheck,
} from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const { isAdmin, isDeptAdmin, isFaculty } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterUnread, setFilterUnread] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const { showToast } = useToast();

  useLiveEvents(['notification:changed'], () => {
    void loadNotifications();
  }, 400);
  const navigate = useNavigate();

  const canSend = isAdmin || isDeptAdmin || isFaculty;

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await api.notifications.list({ unread: filterUnread || undefined, limit: 50 });
      setNotifications(res.data);
    } catch (err: any) {
      showToast('error', 'Notification error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterUnread]);

  const handleMarkRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.notifications.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n))
      );
    } catch (err: any) {
      showToast('error', 'Could not mark as read', err.message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      showToast('success', 'All caught up', 'Every notification is marked as read.');
    } catch (err: any) {
      showToast('error', 'Could not mark all as read', err.message);
    }
  };

  const handleNotificationClick = (n: NotificationItem) => {
    if (!n.is_read) {
      api.notifications.markRead(n.notification_id).catch(() => {});
      setNotifications((prev) =>
        prev.map((item) => (item.notification_id === n.notification_id ? { ...item, is_read: true } : item))
      );
    }

    if (n.related_resource_type === 'document' && n.related_resource_id) {
      navigate(`/documents?highlight=${n.related_resource_id}`);
    }
  };

  const getPriorityBadge = (priority?: string) => {
    switch (priority) {
      case 'URGENT':
        return <AppleBadge variant="red" size="sm">Urgent</AppleBadge>;
      case 'IMPORTANT':
        return <AppleBadge variant="orange" size="sm">Important</AppleBadge>;
      case 'ANNOUNCEMENT':
        return <AppleBadge variant="purple" size="sm">Announcement</AppleBadge>;
      default:
        return null;
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-apple-fade-in">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Real-time status updates on processing and official signed university notices."
        actions={
          <>
            {canSend && (
              <AppleButton size="sm" icon={<Send className="h-4 w-4" />} onClick={() => setIsSendModalOpen(true)}>
                Send notification
              </AppleButton>
            )}
            <AppleButton
              variant="secondary"
              size="sm"
              icon={<CheckCheck className="h-4 w-4" />}
              onClick={handleMarkAllRead}
              disabled={notifications.length === 0 || unreadCount === 0}
            >
              Mark all read
            </AppleButton>
          </>
        }
      />

      <div className="flex items-center justify-between gap-3">
        <AppleSegmentedControl
          options={[
            { value: 'all', label: 'All', count: notifications.length },
            { value: 'unread', label: 'Unread', count: unreadCount },
          ]}
          value={filterUnread ? 'unread' : 'all'}
          onChange={(value) => setFilterUnread(value === 'unread')}
          size="sm"
        />
        <span className="num hidden text-[11px] text-[color:var(--label-tertiary)] sm:block">
          {unreadCount} unread
        </span>
      </div>

      <AppleCard className="overflow-hidden p-0">
        {loading ? (
          <div className="p-12">
            <LoadingSpinner message="Retrieving alerts and announcements..." />
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title={filterUnread ? 'No unread notifications' : 'Your inbox is clear'}
              description={filterUnread ? 'Switch to All to review earlier messages.' : 'Workflow updates and official notices will appear here.'}
              icon={<Bell className="h-5 w-5" />}
            />
          </div>
        ) : (
          <div className="divide-y divide-[color:var(--separator)]">
            {notifications.map((n) => (
              <div
                key={n.notification_id}
                onClick={() => handleNotificationClick(n)}
                className={`flex cursor-pointer items-start justify-between gap-4 p-4 transition-colors sm:p-5 ${
                  !n.is_read ? 'bg-apple-blue/[0.05] hover:bg-apple-blue/[0.08]' : 'hover:bg-[color:var(--fill)]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span
                    className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${
                      !n.is_read ? 'bg-apple-blue' : 'bg-transparent'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className={`text-[13px] ${!n.is_read ? 'font-semibold text-[color:var(--label-primary)]' : 'font-medium text-[color:var(--label-secondary)]'}`}>
                        {n.title}
                      </h4>
                      {getPriorityBadge(n.priority)}
                      {n.related_resource_type && (
                        <AppleBadge variant="gray" size="sm">
                          {n.related_resource_type.replace(/_/g, ' ')}
                        </AppleBadge>
                      )}
                      {!n.is_read && <span className="sr-only">Unread</span>}
                    </div>

                    <p className="whitespace-pre-line break-words text-[12px] leading-relaxed text-[color:var(--label-secondary)]">
                      {n.message}
                    </p>

                    {n.sender_name && (
                      <div className="mt-2.5 flex flex-col justify-between gap-2 rounded-xl border border-[color:var(--separator)] bg-[color:var(--fill)] p-2.5 text-[11px] sm:flex-row sm:items-center">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-apple-blue/10 text-[10px] font-semibold text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
                            {n.sender_avatar_url ? (
                              <img src={n.sender_avatar_url} alt={n.sender_name} className="h-full w-full object-cover" />
                            ) : (
                              <span>{n.sender_name.charAt(0).toUpperCase()}</span>
                            )}
                          </span>
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-[color:var(--label-primary)]">{n.sender_name}</span>
                            <span className="ml-1.5 text-[10px] text-[color:var(--label-tertiary)]">
                              {n.sender_role?.replace(/_/g, ' ')} · {n.sender_department_name}
                            </span>
                          </div>
                        </div>

                        {n.sender_signature && (
                          <div className="flex flex-shrink-0 items-center gap-1.5 rounded-md bg-apple-blue/10 px-2 py-1 font-mono text-[10px] text-apple-blue dark:bg-[#0A84FF]/20 dark:text-[#6BB6FF]">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Signed: {n.sender_signature}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <p className="num flex items-center gap-1 text-[10px] text-[color:var(--label-tertiary)]">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(n.created_at).toLocaleString()}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-shrink-0 items-center gap-1 pt-1">
                  {!n.is_read && (
                    <AppleButton
                      variant="ghost"
                      size="sm"
                      icon={<Check className="h-4 w-4" />}
                      onClick={(e) => handleMarkRead(n.notification_id, e)}
                      title="Mark as read"
                    >
                      Read
                    </AppleButton>
                  )}
                  <ArrowRight className="h-4 w-4 text-[color:var(--label-tertiary)]" />
                </div>
              </div>
            ))}
          </div>
        )}
      </AppleCard>

      <SendNotificationModal
        isOpen={isSendModalOpen}
        onClose={() => setIsSendModalOpen(false)}
        onSuccess={loadNotifications}
      />
    </div>
  );
};
