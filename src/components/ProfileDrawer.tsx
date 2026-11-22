'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Profile } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { createClient } from '@/lib/supabase/client';
import {
  X,
  User,
  Copy,
  Check,
  Palette,
  LogOut,
  Edit3,
  QrCode,
  ShieldCheck,
  Camera,
  Smartphone,
  Sparkles,
  Phone,
  Share2,
  MessageCircle,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { decodeUpiQrFromImage } from '@/lib/qr-decoder';

interface ProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: Profile | null;
  onOpenTheme: () => void;
  onOpenCalc?: () => void;
  onProfileUpdated?: (updated: Profile) => void;
}

export function ProfileDrawer({
  isOpen,
  onClose,
  profile,
  onOpenTheme,
  onOpenCalc,
  onProfileUpdated,
}: ProfileDrawerProps) {
  const router = useRouter();
  const { preferences, triggerHaptic } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const [isUpdatingQr, setIsUpdatingQr] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<string | null>(() => {
    if (!profile?.id) return null;
    return typeof window !== 'undefined'
      ? localStorage.getItem(`splitpay_avatar_${profile.id}`) || profile.avatar_url || null
      : profile.avatar_url || null;
  });
  const [localQr, setLocalQr] = useState<string | null>(() => {
    if (!profile?.id) return null;
    return typeof window !== 'undefined'
      ? (profile.theme_preferences as any)?.upi_qr_url ||
          localStorage.getItem(`splitpay_upi_qr_${profile.id}`) ||
          null
      : (profile.theme_preferences as any)?.upi_qr_url || null;
  });

  const [phoneInput, setPhoneInput] = useState(profile?.phone || '');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [isSavingPhone, setIsSavingPhone] = useState(false);
  const [phoneSaved, setPhoneSaved] = useState(false);

  const handleSavePhone = async () => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsSavingPhone(true);
    const cleaned = phoneInput.replace(/\D/g, '').slice(0, 10);
    const updatedProfile: Profile = {
      ...profile,
      phone: cleaned || null,
    };

    localStorage.setItem('splitpay_user_profile', JSON.stringify(updatedProfile));
    onProfileUpdated?.(updatedProfile);

    try {
      await fetch('/api/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': profile.id,
        },
        body: JSON.stringify({
          userId: profile.id,
          full_name: profile.full_name,
          primary_upi_id: profile.primary_upi_id,
          phone: cleaned || null,
        }),
      });
    } catch {}

    try {
      const supabase = createClient();
      await supabase.from('profiles').update({ phone: cleaned || null }).eq('id', profile.id);
    } catch {}

    setIsSavingPhone(false);
    setIsEditingPhone(false);
    setPhoneSaved(true);
    setTimeout(() => setPhoneSaved(false), 2000);
  };

  const handleInviteWhatsApp = () => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);

    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const apkUrl = `${baseUrl}/SplitPay.apk`;
    const inviteMessage = `Hey! Join me on SplitPay to split expenses and settle UPI instantly with 0 transaction limits! 🚀\n\n📲 Download the Android App (APK):\n${apkUrl}\n\n🔑 My Friend Code: ${profile.profile_code || ''}\n\nAdd me once installed to start splitting bills!`;

    // 1. Native Android APK File Sharing (Shares the real .apk directly to WhatsApp)
    if (typeof window !== 'undefined' && (window as any).AndroidNative?.shareAppApk) {
      try {
        (window as any).AndroidNative.shareAppApk(inviteMessage);
        return;
      } catch (err) {
        console.warn('Native APK share error, falling back', err);
      }
    }

    // 2. Web browser fallback
    const encoded = encodeURIComponent(inviteMessage);
    const whatsappUrl = `https://api.whatsapp.com/send?text=${encoded}`;

    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      (navigator as any).share({
        title: 'Join me on SplitPay',
        text: inviteMessage,
        url: apkUrl,
      }).catch(() => {
        window.open(whatsappUrl, '_blank');
      });
    } else {
      window.open(whatsappUrl, '_blank');
    }
  };

  if (!isOpen || !profile) return null;

  const displayAvatar = localAvatar || profile.avatar_url;

  const handleCopyCode = () => {
    if (!profile.profile_code) return;
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(profile.profile_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyUpi = () => {
    if (!profile.primary_upi_id) return;
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(profile.primary_upi_id);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsUpdatingAvatar(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 256;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const minDim = Math.min(img.width, img.height);
            const sx = (img.width - minDim) / 2;
            const sy = (img.height - minDim) / 2;
            ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);

            // 1. Store in device memory / localStorage for instant offline access
            localStorage.setItem(`splitpay_avatar_${profile.id}`, compressedBase64);

            const updatedProfile: Profile = { ...profile, avatar_url: compressedBase64 };
            localStorage.setItem('splitpay_user_profile', JSON.stringify(updatedProfile));
            setLocalAvatar(compressedBase64);
            onProfileUpdated?.(updatedProfile);

            // 2. Sync online to database
            const supabase = createClient();
            await supabase
              .from('profiles')
              .update({ avatar_url: compressedBase64 })
              .eq('id', profile.id);

            triggerHaptic(ImpactStyle.Heavy);
          }
        } catch (err) {
          console.warn('Avatar saved locally, online sync will retry', err);
        } finally {
          setIsUpdatingAvatar(false);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleQrSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsUpdatingQr(true);

    try {
      const result = await decodeUpiQrFromImage(file);
      if (result && result.qrDataUrl) {
        localStorage.setItem(`splitpay_upi_qr_${profile.id}`, result.qrDataUrl);
        setLocalQr(result.qrDataUrl);

        const currentPrefs = profile.theme_preferences || {
          theme: 'material-you',
          mode: 'system',
          accent: '#6750A4',
          radius: 'pill',
          glass: 'subtle',
          font: 'sans',
          density: 'comfortable',
          haptics: true,
        };
        const updatedPrefs = { ...currentPrefs, upi_qr_url: result.qrDataUrl };
        const updatedProfile: Profile = {
          ...profile,
          theme_preferences: updatedPrefs,
          ...(result.upiId ? { primary_upi_id: result.upiId } : {}),
        };

        localStorage.setItem('splitpay_user_profile', JSON.stringify(updatedProfile));
        onProfileUpdated?.(updatedProfile);

        // 1. Sync via Server API (admin bypasses RLS)
        try {
          await fetch('/api/profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-user-id': profile.id,
            },
            body: JSON.stringify({
              userId: profile.id,
              full_name: profile.full_name,
              primary_upi_id: result.upiId || profile.primary_upi_id,
              theme_preferences: updatedPrefs,
            }),
          });
        } catch {}

        // 2. Direct Supabase client sync fallback
        try {
          const supabase = createClient();
          await supabase
            .from('profiles')
            .update({
              theme_preferences: updatedPrefs,
              ...(result.upiId ? { primary_upi_id: result.upiId } : {}),
            })
            .eq('id', profile.id);
        } catch {}

        triggerHaptic(ImpactStyle.Heavy);
      }
    } catch (err) {
      console.warn('QR update error', err);
    } finally {
      setIsUpdatingQr(false);
    }
  };

  const handleLogout = () => {
    triggerHaptic(ImpactStyle.Heavy);
    localStorage.removeItem('splitpay_user_id');
    localStorage.removeItem('splitpay_user_email');
    localStorage.removeItem('splitpay_user_profile');
    localStorage.removeItem('splitpay_user_groups');
    onClose();
    router.push('/login');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-surface border border-border shadow-2xl p-5 sm:p-6 transition-all flex flex-col space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-accent/15 text-accent flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-foreground">My Profile</h2>
              <p className="text-xs text-muted font-medium">Account & Personal Preferences</p>
            </div>
          </div>
          <button
            onClick={() => {
              triggerHaptic();
              onClose();
            }}
            className="p-2 rounded-full hover:bg-surface-subtle text-muted hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Identity Card with Device & Online Avatar Photo */}
        <div className="p-4 rounded-2xl bg-surface-subtle border border-border flex items-center gap-3.5">
          <div className="relative group shrink-0">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-accent to-purple-600 flex items-center justify-center text-white font-black text-2xl shadow-md border-2 border-border overflow-hidden">
              {displayAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayAvatar}
                  alt={profile.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                profile.full_name?.charAt(0).toUpperCase() || 'U'
              )}
            </div>
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                fileInputRef.current?.click();
              }}
              disabled={isUpdatingAvatar}
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-xl bg-accent text-white flex items-center justify-center shadow-lg border-2 border-surface hover:scale-110 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
              title="Set Profile Photo (Stored on Device, Synced Online)"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePhotoSelect}
            />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold text-foreground text-base sm:text-lg truncate">
              {profile.full_name}
            </h3>
            <p className="text-xs text-muted truncate">{profile.email}</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" /> Verified Member
              </span>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="text-[10px] text-accent hover:underline font-bold"
              >
                {displayAvatar ? 'Change Photo' : '+ Set Photo'}
              </button>
            </div>
          </div>
        </div>

        {/* Profile Code & UPI ID Copy Badges */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={handleCopyCode}
            className="flex items-center justify-between p-3 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-xs transition-colors"
          >
            <div className="truncate text-left mr-1">
              <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                My Profile Code
              </span>
              <span className="font-mono font-bold text-accent text-sm truncate block">
                {profile.profile_code || 'Not set'}
              </span>
            </div>
            {copiedCode ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 text-muted shrink-0" />}
          </button>

          <button
            onClick={handleCopyUpi}
            className="flex items-center justify-between p-3 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-xs transition-colors"
          >
            <div className="truncate text-left mr-1">
              <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                Settlement UPI ID
              </span>
              <span className="font-mono font-bold text-foreground text-xs sm:text-sm truncate block">
                {profile.primary_upi_id || 'Not set'}
              </span>
            </div>
            {copiedUpi ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 text-muted shrink-0" />}
          </button>

          {/* Official Bank QR Code Card */}
          <div className="p-3 rounded-2xl border border-border bg-surface-subtle flex items-center justify-between gap-3">
            <input
              type="file"
              ref={qrInputRef}
              accept="image/*"
              onChange={handleQrSelect}
              className="hidden"
            />
            <div className="flex items-center gap-2.5 min-w-0">
              {localQr ? (
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-border bg-white p-0.5 shrink-0 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={localQr}
                    alt="Official QR"
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
              )}
              <div className="truncate">
                <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                  Official Bank QR
                </span>
                <span className="text-xs font-bold text-foreground truncate block">
                  {localQr ? 'Attached & Active ✓' : 'Not attached yet'}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                qrInputRef.current?.click();
              }}
              disabled={isUpdatingQr}
              className="px-2.5 py-1.5 rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 text-accent font-bold text-[11px] transition-colors shrink-0 flex items-center gap-1 active:scale-95 disabled:opacity-50"
            >
              {isUpdatingQr ? (
                <>
                  <Sparkles className="w-3 h-3 animate-spin" />
                  <span>Reading...</span>
                </>
              ) : (
                <span>{localQr ? 'Change' : '+ Upload'}</span>
              )}
            </button>
          </div>

          {/* UPI-Linked Mobile Number Card (Direct Pay Fallback) */}
          <div className="p-3 rounded-2xl border border-border bg-surface-subtle space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">
                    UPI Direct Mobile
                  </span>
                  <span className="font-mono font-bold text-foreground text-xs sm:text-sm block">
                    {profile.phone ? `+91 ${profile.phone}` : 'Not set yet'}
                  </span>
                </div>
              </div>

              {!isEditingPhone ? (
                <button
                  onClick={() => {
                    triggerHaptic(ImpactStyle.Light);
                    setIsEditingPhone(true);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-surface border border-border text-foreground hover:bg-surface-elevated font-bold text-xs"
                >
                  {profile.phone ? 'Edit' : '+ Add'}
                </button>
              ) : (
                <button
                  onClick={handleSavePhone}
                  disabled={isSavingPhone}
                  className="px-3 py-1 rounded-xl bg-accent text-accent-foreground font-bold text-xs shadow disabled:opacity-50 flex items-center gap-1"
                >
                  {isSavingPhone ? <Sparkles className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                  <span>Save</span>
                </button>
              )}
            </div>

            {isEditingPhone && (
              <div className="flex items-center gap-2 pt-1 animate-fade-in">
                <span className="text-xs font-mono font-bold text-muted">+91</span>
                <input
                  type="tel"
                  maxLength={10}
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit number"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-foreground font-mono font-bold text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            )}

            {phoneSaved && (
              <p className="text-[10px] text-emerald-500 font-bold flex items-center gap-1">
                <Check className="w-3 h-3" /> Mobile number updated for direct pay!
              </p>
            )}
          </div>
        </div>

        {/* Actions Menu */}
        <div className="space-y-2 pt-2 border-t border-border">
          {/* WhatsApp Invite Friends Button */}
          <button
            onClick={handleInviteWhatsApp}
            className="w-full py-3 px-3.5 rounded-2xl bg-[#25D366] hover:brightness-105 active:scale-98 text-white text-sm font-extrabold flex items-center justify-between transition-all shadow-md shadow-[#25D366]/20"
          >
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-xl bg-white/20 text-white">
                <Share2 className="w-4 h-4" />
              </div>
              <span>Invite Friends via WhatsApp</span>
            </div>
            <span className="text-xs bg-white/25 px-2.5 py-0.5 rounded-full font-bold">Share APK →</span>
          </button>
          {/* Edit Details */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onClose();
              router.push('/onboarding');
            }}
            className="w-full py-3 px-3.5 rounded-2xl border border-border bg-surface hover:bg-surface-elevated text-foreground text-sm font-bold flex items-center justify-between transition-colors shadow-sm"
          >
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-xl bg-accent/10 text-accent">
                <Edit3 className="w-4 h-4" />
              </div>
              <span>Edit Profile & UPI Handle</span>
            </div>
            <span className="text-xs text-muted font-normal">Edit →</span>
          </button>

          {/* Theme Studio Button */}
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              onOpenTheme();
            }}
            className="w-full py-3 px-3.5 rounded-2xl border border-border bg-surface hover:bg-surface-elevated text-foreground text-sm font-bold flex items-center justify-between transition-colors shadow-sm"
          >
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-xl bg-purple-500/10 text-purple-500">
                <Palette className="w-4 h-4" />
              </div>
              <span>Theme & Appearance Studio</span>
            </div>
            <span
              className="text-xs font-bold px-2 py-0.5 rounded-full capitalize"
              style={{ backgroundColor: `${preferences.accent}20`, color: preferences.accent }}
            >
              {preferences.theme.replace('-', ' ')}
            </span>
          </button>

          {/* Sign Out */}
          <button
            onClick={handleLogout}
            className="w-full py-3 px-3.5 rounded-2xl border border-danger/30 bg-danger-muted hover:bg-danger/20 text-danger text-sm font-bold flex items-center justify-center gap-2 transition-colors mt-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

