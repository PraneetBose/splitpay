'use client';

import { LocalNotifications } from '@capacitor/local-notifications';
import { createClient } from '@/lib/supabase/client';

export type SplitPayNotificationType =
  | 'REQUEST_RECEIVED'
  | 'PAYMENT_REMINDER'
  | 'CHAT_MESSAGE'
  | 'REQUEST_APPROVED'
  | 'PAYMENT_SETTLED';

export interface InAppPopupPayload {
  id: string;
  title: string;
  message: string;
  type: SplitPayNotificationType;
  linkUrl?: string;
  amount?: number | string;
  senderName?: string;
}

/**
 * 1. Play the Custom Notification Audio Chime (mixkit-software-interface-start-2574.wav)
 */
export function playNotificationSound() {
  try {
    const audio = new Audio('/notification.wav');
    audio.volume = 0.95;
    audio.play().catch((err) => {
      // Audio playback might be restricted before first user interaction
      console.warn('[Audio Playback]', err);
    });
  } catch (err) {
    console.warn('[Audio Error]', err);
  }
}

/**
 * 2. Request Notification Permission across Web & Native Android/iOS
 */
export async function requestNotificationPermission(): Promise<boolean> {
  let granted = false;

  // A. Native Capacitor Local Notifications Permission & Channel Setup
  try {
    const permStatus = await LocalNotifications.checkPermissions();
    if (permStatus.display === 'granted') {
      granted = true;
    } else {
      const req = await LocalNotifications.requestPermissions();
      if (req.display === 'granted') granted = true;
    }

    // Configure High-Priority Android Notification Channel (heads-up banner + lock screen visibility)
    try {
      await LocalNotifications.createChannel({
        id: 'splitpay-alerts',
        name: 'SplitPay Instant Alerts',
        description: 'Instant settlement, money request, and group chat notifications',
        importance: 5, // Android IMPORTANCE_HIGH (makes sound, vibrates, shows heads-up banner)
        visibility: 1, // Android VISIBILITY_PUBLIC (shows full notification content on lock screen)
        sound: 'notification.wav',
        vibration: true,
        lights: true,
        lightColor: '#FFB800',
      });
    } catch (chanErr) {
      console.warn('[NotificationChannel Setup]', chanErr);
    }
  } catch {
    // Not running inside native Capacitor bridge
  }

  // B. Standard Web Browser / WebView Notification API
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      if (Notification.permission === 'granted') {
        granted = true;
      } else if (Notification.permission !== 'denied') {
        const res = await Notification.requestPermission();
        if (res === 'granted') granted = true;
      }
    } catch {
      // Browser blocked or unsupported
    }
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem('splitpay_notif_permission', granted ? 'granted' : 'denied');
  }

  return granted;
}

/**
 * 3. Schedule or Display Notification on Device + In-App Pop-up
 */
export async function dispatchAppNotification({
  title,
  message,
  type = 'REQUEST_RECEIVED',
  linkUrl,
  amount,
  senderName,
}: {
  title: string;
  message: string;
  type: SplitPayNotificationType;
  linkUrl?: string;
  amount?: number | string;
  senderName?: string;
}) {
  // Always play the custom chime
  playNotificationSound();

  const id = Math.floor(Math.random() * 1000000);

  // A. Trigger System Notification via Capacitor LocalNotifications
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body: message,
          channelId: 'splitpay-alerts',
          sound: 'notification.wav',
          extra: { linkUrl, type },
          schedule: { at: new Date(Date.now() + 50) },
        },
      ],
    });
  } catch {
    // Fallback to Web Notification if supported
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body: message,
          icon: '/icon.png',
          badge: '/icon.png',
        });
      } catch {}
    }
  }

  // B. Dispatch Event for In-App Pop-Up Banner
  if (typeof window !== 'undefined') {
    const payload: InAppPopupPayload = {
      id: String(id),
      title,
      message,
      type,
      linkUrl,
      amount,
      senderName,
    };
    window.dispatchEvent(new CustomEvent('splitpay:popup-notification', { detail: payload }));
  }
}

/**
 * 4. Send Payment Reminder Mutation to Payer
 */
export async function sendPaymentReminderMutation({
  requestId,
  payerId,
  requesterName,
  amount,
  note,
}: {
  requestId: string;
  payerId: string;
  requesterName: string;
  amount: number | string;
  note?: string;
}): Promise<{ success: boolean; error?: string }> {
  const title = `🔔 Payment Reminder from ${requesterName}`;
  const message = `Please settle ₹${Number(amount).toFixed(2)}${note ? ` for "${note}"` : ''}. Tap to pay via UPI.`;

  // 1. Try local API
  try {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: payerId,
        title,
        message,
        type: 'PAYMENT_REMINDER',
        link_url: `/channel?requestId=${requestId}`,
      }),
    });
    const data = await res.json();
    if (data.success) return { success: true };
  } catch {}

  // 2. Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    const { error } = await supabase.from('notifications').insert({
      user_id: payerId,
      title,
      message,
      type: 'PAYMENT_REMINDER',
      link_url: `/channel?requestId=${requestId}`,
      is_read: false,
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

