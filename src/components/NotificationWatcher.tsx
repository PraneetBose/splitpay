'use client';

import React, { useEffect, useRef } from 'react';
import { App } from '@capacitor/app';
import { createClient } from '@/lib/supabase/client';
import {
  requestNotificationPermission,
  dispatchAppNotification,
} from '@/lib/notifications';
import { InAppNotificationPopup } from '@/components/InAppNotificationPopup';

export function NotificationWatcher({ currentUserId }: { currentUserId?: string | null }) {
  const permissionRequestedRef = useRef(false);
  const seenNotificationIds = useRef<Set<string>>(new Set());

  // 1. Auto-request notification permission on mount and setup channel
  useEffect(() => {
    if (permissionRequestedRef.current) return;
    permissionRequestedRef.current = true;

    // Small delay so app UI renders smoothly first
    const timer = setTimeout(() => {
      requestNotificationPermission().catch(console.warn);
    }, 1500);

    return () => clearTimeout(timer);
  }, []);

  // 2. Realtime listener & background/lockscreen resume polling
  useEffect(() => {
    const userId = currentUserId || (typeof window !== 'undefined' ? localStorage.getItem('splitpay_user_id') : null);
    if (!userId) return;

    const supabase = createClient();

    // Catch notifications created while phone was locked or app was in background
    const syncUnreadNotifications = async () => {
      try {
        const { data: unreadList } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', userId)
          .eq('is_read', false)
          .order('created_at', { ascending: false })
          .limit(5);

        if (unreadList && unreadList.length > 0) {
          for (const item of unreadList) {
            if (!seenNotificationIds.current.has(item.id)) {
              seenNotificationIds.current.add(item.id);
              dispatchAppNotification({
                title: item.title,
                message: item.message,
                type: item.type || 'PAYMENT_REMINDER',
                linkUrl: item.link_url || undefined,
              });
            }
          }
        }
      } catch (err) {
        console.warn('[Unread check error]', err);
      }
    };

    // Run initial check
    syncUnreadNotifications();

    // Trigger 1 & 2: Listen for Money Requests & Reminders
    const channel = supabase
      .channel(`realtime-notifications-${userId}`)
      // 1. When anyone asks for money where you are the payer
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'money_requests',
          filter: `payer_id=eq.${userId}`,
        },
        async (payload: any) => {
          const newReq = payload.new as any;
          if (seenNotificationIds.current.has(newReq.id)) return;
          seenNotificationIds.current.add(newReq.id);

          let requesterName = 'A group member';
          try {
            const { data: p } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', newReq.requester_id)
              .maybeSingle();
            if (p?.full_name) requesterName = p.full_name;
          } catch {}

          dispatchAppNotification({
            title: `💸 Payment Request from ${requesterName}`,
            message: `${requesterName} asked ₹${Number(newReq.amount).toFixed(2)} for "${newReq.note || newReq.category || 'Expense'}"`,
            type: 'REQUEST_RECEIVED',
            amount: newReq.amount,
            senderName: requesterName,
            linkUrl: `/channel?id=${newReq.sub_channel_id}&requestId=${newReq.id}`,
          });
        }
      )
      // 2. When a Payment Reminder or In-App Notification is sent to you
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload: any) => {
          const newNotif = payload.new as any;
          if (seenNotificationIds.current.has(newNotif.id)) return;
          seenNotificationIds.current.add(newNotif.id);

          dispatchAppNotification({
            title: newNotif.title,
            message: newNotif.message,
            type: newNotif.type || 'PAYMENT_REMINDER',
            linkUrl: newNotif.link_url || undefined,
          });
        }
      )
      // 3. When any new Group Chat message arrives
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'channel_messages',
        },
        async (payload: any) => {
          const newMsg = payload.new as any;
          if (newMsg.user_id === userId) return; // Do not notify sender
          if (seenNotificationIds.current.has(newMsg.id)) return;
          seenNotificationIds.current.add(newMsg.id);

          let senderName = 'Group Member';
          try {
            const { data: p } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', newMsg.user_id)
              .maybeSingle();
            if (p?.full_name) senderName = p.full_name;
          } catch {}

          dispatchAppNotification({
            title: `💬 ${senderName} in Chat`,
            message: newMsg.content || 'Sent an activity update',
            type: 'CHAT_MESSAGE',
            linkUrl: `/channel?id=${newMsg.sub_channel_id}`,
          });
        }
      )
      .subscribe();

    // Listen to Capacitor App state change (e.g. phone unlocks or user returns to SplitPay)
    let appStateListener: any;
    try {
      appStateListener = App.addListener('appStateChange', (state) => {
        if (state.isActive) {
          syncUnreadNotifications();
        }
      });
    } catch {}

    // Polling fallback every 15 seconds to catch notifications even on background/sleep recovery
    const pollTimer = setInterval(syncUnreadNotifications, 15000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollTimer);
      if (appStateListener && typeof appStateListener.then === 'function') {
        appStateListener.then((h: any) => h.remove?.()).catch(() => {});
      }
    };
  }, [currentUserId]);

  return <InAppNotificationPopup />;
}

