'use client';

import React, { useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  requestNotificationPermission,
  dispatchAppNotification,
} from '@/lib/notifications';
import { InAppNotificationPopup } from '@/components/InAppNotificationPopup';

export function NotificationWatcher({ currentUserId }: { currentUserId?: string | null }) {
  const permissionRequestedRef = useRef(false);

  // 1. Auto-request notification permission on mount
  useEffect(() => {
    if (permissionRequestedRef.current) return;
    permissionRequestedRef.current = true;

    // Small delay so app UI renders smoothly first
    const timer = setTimeout(() => {
      requestNotificationPermission().catch(console.warn);
    }, 1500);

    return () => clearTimeout(timer);
  }, []);

  // 2. Realtime listener for the 3 notification triggers
  useEffect(() => {
    const userId = currentUserId || (typeof window !== 'undefined' ? localStorage.getItem('splitpay_user_id') : null);
    if (!userId) return;

    const supabase = createClient();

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
        async (payload) => {
          const newReq = payload.new as any;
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
        (payload) => {
          const newNotif = payload.new as any;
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
        async (payload) => {
          const newMsg = payload.new as any;
          if (newMsg.user_id === userId) return; // Do not notify sender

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

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  return <InAppNotificationPopup />;
}

