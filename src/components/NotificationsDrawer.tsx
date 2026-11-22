'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { NotificationItem } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { X, Bell, Check, Clock, ShieldCheck, AlertCircle, ExternalLink, CheckCheck } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
}

export function NotificationsDrawer({
  isOpen,
  onClose,
  notifications,
  onNotificationRead,
  onMarkAllRead,
}: NotificationsDrawerProps) {
  const router = useRouter();
  const { triggerHaptic } = useTheme();

  if (!isOpen) return null;

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'REQUEST_RECEIVED':
        return (
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
        );
      case 'REQUEST_APPROVED':
        return (
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
            <Check className="w-4 h-4" />
          </div>
        );
      case 'REQUEST_DENIED':
        return (
          <div className="w-8 h-8 rounded-xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
            <AlertCircle className="w-4 h-4" />
          </div>
        );
      case 'PAYMENT_SETTLED':
        return (
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
        );
      case 'MANUAL_CLOSE_REQUESTED':
        return (
          <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
        );
    }
  };

  const handleItemClick = (notif: NotificationItem) => {
    triggerHaptic(ImpactStyle.Light);
    if (!notif.is_read) {
      onNotificationRead(notif.id);
    }
    if (notif.link_url) {
      onClose();
      const targetUrl = notif.link_url.startsWith('/channel/')
        ? notif.link_url.replace('/channel/', '/channel?id=')
        : notif.link_url;
      router.push(targetUrl);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-sm h-full bg-surface border-l border-border shadow-2xl flex flex-col transition-all">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-accent/10 text-accent">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">Notifications</h2>
              <span className="text-[11px] text-muted">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                onClick={() => {
                  triggerHaptic(ImpactStyle.Light);
                  onMarkAllRead();
                }}
                title="Mark all as read"
                className="p-2 rounded-lg text-muted hover:text-foreground text-xs flex items-center gap-1"
              >
                <CheckCheck className="w-4 h-4 text-accent" />
              </button>
            )}
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                onClose();
              }}
              className="p-2 rounded-full hover:bg-surface-subtle text-muted hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {notifications.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Bell className="w-8 h-8 text-muted mx-auto opacity-40" />
              <p className="text-xs text-muted">No notifications yet</p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleItemClick(notif)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                  notif.is_read
                    ? 'border-border/60 bg-surface-subtle/50 hover:bg-surface-subtle opacity-75'
                    : 'border-accent/40 bg-accent/5 hover:bg-accent/10 shadow-sm'
                }`}
              >
                {getNotificationIcon(notif.type)}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-xs font-bold text-foreground truncate">{notif.title}</span>
                    <span className="text-[10px] text-muted shrink-0 ml-1">
                      {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed line-clamp-2">{notif.message}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

