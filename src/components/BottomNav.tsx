'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { Home, Users, BellRing, Calculator, User } from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { Profile } from '@/types/database';

interface BottomNavProps {
  profile?: Profile | null;
  onOpenFriends: () => void;
  onOpenRemind: () => void;
  onOpenCalc: () => void;
  onOpenProfile: () => void;
  pendingCount?: number;
}

export function BottomNav({
  profile,
  onOpenFriends,
  onOpenRemind,
  onOpenCalc,
  onOpenProfile,
  pendingCount,
}: BottomNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { triggerHaptic } = useTheme();

  const isHome = pathname === '/';

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-auto">
      <div className="max-w-lg mx-auto bg-surface/95 backdrop-blur-2xl border-t border-x border-border shadow-[0_-8px_30px_rgba(0,0,0,0.35)] rounded-t-[28px] px-2.5 pt-2 pb-[max(1.75rem,calc(env(safe-area-inset-bottom,0px)+1rem))] transition-all">
        <div className="grid grid-cols-5 items-center justify-items-center">
          {/* 1. Home */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              if (!isHome) {
                router.push('/');
              }
            }}
            className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl transition-all active:scale-95 ${
              isHome
                ? 'text-accent font-extrabold scale-105'
                : 'text-muted hover:text-foreground font-semibold'
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-all ${
                isHome ? 'bg-accent/15' : 'bg-transparent'
              }`}
            >
              <Home className="w-5 h-5" />
            </div>
            <span className="text-xs mt-0.5 tracking-tight">Home</span>
          </button>

          {/* 2. Friends Directory */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onOpenFriends();
            }}
            className="flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl text-muted hover:text-foreground font-semibold transition-all active:scale-95 group"
          >
            <div className="p-1.5 rounded-xl group-hover:bg-accent/10 transition-colors">
              <Users className="w-5 h-5 group-hover:text-accent" />
            </div>
            <span className="text-xs mt-0.5 tracking-tight">Friends</span>
          </button>

          {/* 3. Dedicated Remind Section */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onOpenRemind();
            }}
            className="flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl text-muted hover:text-foreground font-semibold transition-all active:scale-95 group relative"
          >
            <div className="p-1.5 rounded-xl group-hover:bg-accent/10 transition-colors relative">
              <BellRing
                className={`w-5 h-5 group-hover:text-accent transition-colors ${
                  pendingCount && pendingCount > 0
                    ? 'text-amber-500 animate-[bounce_2s_infinite]'
                    : ''
                }`}
              />
              {pendingCount !== undefined && pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 min-w-[17px] h-[17px] text-[10px] font-black rounded-full bg-amber-500 text-black flex items-center justify-center ring-2 ring-surface shadow-md">
                  {pendingCount > 9 ? '9+' : pendingCount}
                </span>
              )}
            </div>
            <span
              className={`text-xs mt-0.5 tracking-tight ${
                pendingCount && pendingCount > 0 ? 'text-amber-500 font-bold' : ''
              }`}
            >
              Remind
            </span>
          </button>

          {/* 4. Quick Split Calculator */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onOpenCalc();
            }}
            className="flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl text-muted hover:text-foreground font-semibold transition-all active:scale-95 group"
          >
            <div className="p-1.5 rounded-xl group-hover:bg-accent/10 transition-colors">
              <Calculator className="w-5 h-5 group-hover:text-accent" />
            </div>
            <span className="text-xs mt-0.5 tracking-tight">Calc</span>
          </button>

          {/* 5. Profile (At Very End) */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onOpenProfile();
            }}
            className="flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl text-muted hover:text-foreground font-semibold transition-all active:scale-95 group"
          >
            <div className="p-1.5 rounded-xl group-hover:bg-accent/10 transition-colors relative">
              {profile?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt="Profile"
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-border"
                />
              ) : (
                <User className="w-5 h-5 group-hover:text-accent" />
              )}
              {profile?.profile_code && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent ring-2 ring-surface" />
              )}
            </div>
            <span className="text-xs mt-0.5 tracking-tight">Profile</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
