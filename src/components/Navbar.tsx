'use client';

import React, { useState, useEffect } from 'react';
import { Profile, NotificationItem } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { ThemeCustomizer } from '@/components/ThemeCustomizer';
import { NotificationsDrawer } from '@/components/NotificationsDrawer';
import { QuickCalculator } from '@/components/QuickCalculator';
import { BatmanLogo } from '@/components/BatmanLogo';
import { DoctorDoomLogo } from '@/components/DoctorDoomLogo';
import { createClient } from '@/lib/supabase/client';
import { Sparkles, Palette, Bell, Copy, Check, Calculator } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { useRouter } from 'next/navigation';

function getContrastTextColor(hex?: string): string {
  if (!hex || !hex.startsWith('#')) return '#FFFFFF';
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 155 ? '#000000' : '#FFFFFF';
}

export function Navbar({
  profile,
  unreadCount: externalUnreadCount,
  onNotificationsClick,
}: {
  profile?: Profile | null;
  unreadCount?: number;
  onNotificationsClick?: () => void;
}) {
  const router = useRouter();
  const { preferences, triggerHaptic } = useTheme();
  const logoTextColor = getContrastTextColor(preferences.accent);
  const [copiedCode, setCopiedCode] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const updateOnline = () => setIsOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    updateOnline();
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  // Fetch notifications
  useEffect(() => {
    if (!profile?.id) return;

    const fetchNotifs = () => {
      fetch(`/api/notifications`, {
        headers: { 'x-user-id': profile.id },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setNotifications(data.notifications || []);
          }
        })
        .catch(async () => {
          try {
            const supabase = createClient();
            const { data: directNotifs } = await supabase
              .from('notifications')
              .select('*')
              .eq('user_id', profile.id)
              .order('created_at', { ascending: false });
            if (directNotifs) setNotifications(directNotifs as any);
          } catch {}
        });
    };

    fetchNotifs();

    const supabase = createClient();
    const notifSub = supabase
      .channel(`notifs_${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        (payload: any) => {
          setNotifications((prev) => [payload.new as NotificationItem, ...prev]);
          triggerHaptic(ImpactStyle.Medium);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(notifSub);
    };
  }, [profile?.id, triggerHaptic]);

  const handleCopyProfileCode = () => {
    if (!profile?.profile_code) return;
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(profile.profile_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    if (!profile?.id) return;
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': profile.id },
      body: JSON.stringify({ notification_id: id }),
    }).catch(console.warn);
  };

  const handleMarkAllRead = async () => {
    if (!profile?.id) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': profile.id },
      body: JSON.stringify({ mark_all_read: true }),
    }).catch(console.warn);
  };

  const activeUnreadCount =
    externalUnreadCount !== undefined
      ? externalUnreadCount
      : notifications.filter((n) => !n.is_read).length;

  const renderBrandIcon = () => {
    if (preferences.theme === 'dark-knight') {
      return <BatmanLogo className="w-5.5 h-3.5" variant="oval" />;
    }
    if (preferences.theme === 'spider-verse') {
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07l14.14-14.14" opacity="0.35" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    }
    if (preferences.theme === 'voxel-craft') {
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2.5">
          <path d="M4 4h16v16H4zM4 12h16M12 4v16" />
        </svg>
      );
    }
    if (preferences.theme === 'calculator-core') {
      return <Calculator className="w-4.5 h-4.5" />;
    }
    if (preferences.theme === 'cred-luxury') {
      return (
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 fill-none stroke-current" strokeWidth="2.2">
          <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
        </svg>
      );
    }
    if (preferences.theme === 'doctor-doom') {
      return <DoctorDoomLogo className="w-5.5 h-5.5" />;
    }
    return <Sparkles className="w-4.5 h-4.5" />;
  };

  return (
    <>
      {/* Top Header Pill with Cross-Platform Safe-Area Insets (Clears Android Status Bar) */}
      <header className="sticky top-0 z-40 w-full pt-[max(2.5rem,calc(env(safe-area-inset-top,0px)+0.75rem))] sm:pt-4 pb-2 px-3 sm:px-6 pointer-events-none transition-all duration-300">
        <div className="max-w-6xl mx-auto rounded-2xl sm:rounded-full glass-panel border border-border shadow-elevation px-3.5 sm:px-5 h-14 sm:h-16 flex items-center justify-between pointer-events-auto backdrop-blur-xl transition-all">
          {/* Logo & Brand */}
          <div
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              router.push('/');
            }}
            className="flex items-center gap-2.5 cursor-pointer group select-none shrink-0"
          >
            <div
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shadow-md transition-transform group-hover:scale-105 active:scale-95"
              style={{
                backgroundColor: preferences.accent,
                color: logoTextColor,
              }}
            >
              {renderBrandIcon()}
            </div>
            <span className="font-black text-lg sm:text-xl tracking-tight text-foreground">SplitPay</span>
          </div>

          {/* Right Action Icons: Code Pill + Notifications */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Offline Local Backup Status Pill */}
            {isOffline && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center gap-1.5 shrink-0 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>Offline (Local Backup)</span>
              </span>
            )}

            {/* Constant Profile Code Pill with 1-tap Copy */}
            {profile?.profile_code && (
              <button
                onClick={handleCopyProfileCode}
                title="Your Constant Profile Code — Tap to Copy & Share"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent/10 hover:bg-accent/20 border border-accent/25 text-accent text-xs sm:text-sm font-mono font-bold transition-all active:scale-95 shadow-sm"
              >
                <span>{profile.profile_code}</span>
                {copiedCode ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 opacity-70" />}
              </button>
            )}

            {/* In-App Notifications Bell */}
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                if (onNotificationsClick) {
                  onNotificationsClick();
                } else {
                  setNotifOpen(true);
                }
              }}
              title="Notifications"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl hover:bg-surface-subtle text-foreground border border-border/60 relative flex items-center justify-center transition-all active:scale-95"
            >
              <Bell className="w-4.5 h-4.5 text-muted" />
              {activeUnreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-danger rounded-full ring-2 ring-surface animate-pulse" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* In-App Notifications Drawer */}
      <NotificationsDrawer
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        onNotificationRead={handleNotificationRead}
        onMarkAllRead={handleMarkAllRead}
      />
    </>
  );
}
