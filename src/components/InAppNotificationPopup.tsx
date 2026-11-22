'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { InAppPopupPayload } from '@/lib/notifications';
import { Bell, MessageSquare, Zap, X, ChevronRight, ShieldAlert } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';

export function InAppNotificationPopup() {
  const router = useRouter();
  const { preferences, triggerHaptic } = useTheme();
  const [activePopup, setActivePopup] = useState<InAppPopupPayload | null>(null);

  useEffect(() => {
    const handlePopupEvent = (e: Event) => {
      const customEvt = e as CustomEvent<InAppPopupPayload>;
      if (customEvt.detail) {
        setActivePopup(customEvt.detail);
        triggerHaptic(ImpactStyle.Medium);

        // Auto-dismiss after 6.5 seconds
        const timer = setTimeout(() => {
          setActivePopup(null);
        }, 6500);

        return () => clearTimeout(timer);
      }
    };

    window.addEventListener('splitpay:popup-notification', handlePopupEvent);
    return () => {
      window.removeEventListener('splitpay:popup-notification', handlePopupEvent);
    };
  }, [triggerHaptic]);

  if (!activePopup) return null;

  const getIcon = () => {
    switch (activePopup.type) {
      case 'PAYMENT_REMINDER':
        return <Bell className="w-5 h-5 text-amber-500 animate-bounce" />;
      case 'REQUEST_RECEIVED':
        return <Zap className="w-5 h-5 text-emerald-500" />;
      case 'CHAT_MESSAGE':
        return <MessageSquare className="w-5 h-5 text-blue-500" />;
      default:
        return <Bell className="w-5 h-5 text-accent" />;
    }
  };

  const handleAction = () => {
    triggerHaptic(ImpactStyle.Light);
    if (activePopup.linkUrl) {
      router.push(activePopup.linkUrl);
    }
    setActivePopup(null);
  };

  return (
    <div className="fixed top-4 left-3 right-3 sm:left-auto sm:right-6 sm:w-96 z-50 animate-slide-down pointer-events-auto">
      <div
        className="p-3.5 sm:p-4 rounded-3xl bg-surface/95 backdrop-blur-2xl border shadow-2xl transition-all flex items-start gap-3"
        style={{
          borderColor: preferences.accent,
          boxShadow: `0 12px 36px rgba(0, 0, 0, 0.4), 0 0 20px ${preferences.accent}33`,
        }}
      >
        <div
          className="p-2.5 rounded-2xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: `${preferences.accent}1A`,
          }}
        >
          {getIcon()}
        </div>

        <div className="flex-1 min-w-0" onClick={handleAction} role="button">
          <div className="flex items-center gap-1.5">
            <h4 className="font-extrabold text-xs sm:text-sm text-foreground truncate">
              {activePopup.title}
            </h4>
            <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-accent/20 text-accent">
              NOW
            </span>
          </div>
          <p className="text-xs text-muted line-clamp-2 mt-0.5 font-medium leading-relaxed">
            {activePopup.message}
          </p>

          <div className="mt-2 flex items-center gap-1 text-[11px] font-bold text-accent hover:underline">
            <span>View Details & Take Action</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(ImpactStyle.Light);
            setActivePopup(null);
          }}
          className="p-1 rounded-full hover:bg-surface-subtle text-muted hover:text-foreground shrink-0 transition-colors"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

