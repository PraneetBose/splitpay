'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { User, AtSign, CreditCard, Shield, Camera, ArrowRight, Check, AlertCircle, QrCode, Sparkles, CheckCircle2, Smartphone, Phone } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ImpactStyle } from '@capacitor/haptics';
import { decodeUpiQrFromImage } from '@/lib/qr-decoder';
import { getApiBaseUrl, getAuthClient } from '@/lib/client-auth';

export default function OnboardingPage() {
  const router = useRouter();
  const { triggerHaptic } = useTheme();

  const [userId, setUserId] = useState<string>('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [primaryUpi, setPrimaryUpi] = useState('');
  const [phone, setPhone] = useState('');
  const [backupUpi, setBackupUpi] = useState('');
  const [bankNickname, setBankNickname] = useState('');
  const [bio, setBio] = useState('');
  const [hidePhone, setHidePhone] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [upiQrPreview, setUpiQrPreview] = useState<string | null>(null);
  const [isDecodingQr, setIsDecodingQr] = useState(false);
  const [qrDecodedSuccess, setQrDecodedSuccess] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const storedId = localStorage.getItem('splitpay_user_id');
    if (!storedId) {
      router.push('/login');
      return;
    }
    setUserId(storedId);

    // If profile already exists, prefill (with direct Supabase fallback)
    fetch(`${getApiBaseUrl()}/api/profile?userId=${storedId}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.profile) {
          const p = res.profile;
          setFullName(p.full_name || '');
          setUsername(p.username || '');
          setPrimaryUpi(p.primary_upi_id || '');
          setPhone(p.phone || '');
          setBackupUpi(p.backup_upi_id || '');
          setBankNickname(p.bank_nickname || '');
          setBio(p.bio || '');
          setHidePhone(p.hide_phone ?? true);
          setAvatarUrl(p.avatar_url || '');
          const qr = p.theme_preferences?.upi_qr_url || localStorage.getItem(`splitpay_upi_qr_${storedId}`);
          if (qr) setUpiQrPreview(qr);
        }
      })
      .catch(async () => {
        try {
          const supabase = createClient();
          const { data: p } = await supabase.from('profiles').select('*').eq('id', storedId).maybeSingle();
          if (p) {
            setFullName(p.full_name || '');
            setUsername(p.username || '');
            setPrimaryUpi(p.primary_upi_id || '');
            setPhone(p.phone || '');
            setBackupUpi(p.backup_upi_id || '');
            setBankNickname(p.bank_nickname || '');
            setBio(p.bio || '');
            setHidePhone(p.hide_phone ?? true);
            setAvatarUrl(p.avatar_url || '');
            const qr = (p.theme_preferences as any)?.upi_qr_url || localStorage.getItem(`splitpay_upi_qr_${storedId}`);
            if (qr) setUpiQrPreview(qr);
          }
        } catch { }
      });
  }, [router]);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsDecodingQr(true);
    setErrorMsg(null);
    setQrDecodedSuccess(null);

    try {
      const result = await decodeUpiQrFromImage(file);
      if (result) {
        if (result.qrDataUrl) {
          setUpiQrPreview(result.qrDataUrl);
          if (userId) {
            localStorage.setItem(`splitpay_upi_qr_${userId}`, result.qrDataUrl);
          }
        }
        if (result.upiId) {
          setPrimaryUpi(result.upiId);
          triggerHaptic(ImpactStyle.Heavy);
          setQrDecodedSuccess(`Auto-filled: ${result.upiId}`);
          if (result.name && !fullName.trim()) {
            setFullName(result.name);
          }
        } else {
          setQrDecodedSuccess('Official QR attached! Please type or verify your UPI ID below.');
        }
      } else {
        setErrorMsg('Could not read image. Please enter your UPI ID manually below.');
      }
    } catch {
      setErrorMsg('Failed to process QR image.');
    } finally {
      setIsDecodingQr(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(ImpactStyle.Medium);
    setErrorMsg(null);

    // Validate UPI
    const upiRegex = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
    if (!upiRegex.test(primaryUpi.trim())) {
      setErrorMsg('Invalid Primary UPI ID format. Examples: name@okaxis, 9876543210@paytm');
      triggerHaptic(ImpactStyle.Heavy);
      return;
    }

    if (backupUpi.trim() && !upiRegex.test(backupUpi.trim())) {
      setErrorMsg('Invalid Backup UPI ID format.');
      triggerHaptic(ImpactStyle.Heavy);
      return;
    }

    setIsLoading(true);

    try {
      let savedProfile: any = null;

      try {
        const res = await fetch(`${getApiBaseUrl()}/api/profile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': userId,
          },
          body: JSON.stringify({
            userId,
            full_name: fullName.trim(),
            username: username.trim() || null,
            primary_upi_id: primaryUpi.trim(),
            phone: phone.trim() || null,
            backup_upi_id: backupUpi.trim() || null,
            bank_nickname: bankNickname.trim() || null,
            bio: bio.trim() || null,
            hide_phone: hidePhone,
            avatar_url: avatarUrl || null,
            theme_preferences: {
              theme: 'material-you',
              mode: 'system',
              accent: '#6750A4',
              radius: 'pill',
              glass: 'subtle',
              font: 'sans',
              density: 'comfortable',
              haptics: true,
              upi_qr_url: upiQrPreview || undefined,
            },
          }),
        });

        const data = await res.json();
        if (data.success && data.profile) {
          savedProfile = data.profile;
        }
      } catch {
        // Direct Supabase fallback (Mobile standalone)
      }

      if (!savedProfile) {
        const supabase = getAuthClient();
        const profilePayload = {
          id: userId,
          full_name: fullName.trim(),
          username: username.trim() || null,
          primary_upi_id: primaryUpi.trim(),
          phone: phone.trim() || null,
          backup_upi_id: backupUpi.trim() || null,
          bank_nickname: bankNickname.trim() || null,
          bio: bio.trim() || null,
          hide_phone: hidePhone,
          avatar_url: avatarUrl || null,
          theme_preferences: {
            theme: 'material-you',
            mode: 'system',
            accent: '#6750A4',
            radius: 'pill',
            glass: 'subtle',
            font: 'sans',
            density: 'comfortable',
            haptics: true,
            upi_qr_url: upiQrPreview || undefined,
          },
          updated_at: new Date().toISOString(),
        };

        const { data: upserted, error: upsertErr } = await supabase
          .from('profiles')
          .upsert(profilePayload, { onConflict: 'id' })
          .select()
          .maybeSingle();

        if (upsertErr) {
          console.warn('[Onboarding Direct Upsert Warning]', upsertErr);
          const { data: updated } = await supabase
            .from('profiles')
            .update(profilePayload)
            .eq('id', userId)
            .select()
            .maybeSingle();
          savedProfile = updated || profilePayload;
        } else {
          savedProfile = upserted || profilePayload;
        }
      }

      triggerHaptic(ImpactStyle.Heavy);
      if (upiQrPreview) {
        localStorage.setItem(`splitpay_upi_qr_${savedProfile.id}`, upiQrPreview);
      }
      localStorage.setItem('splitpay_user_profile', JSON.stringify(savedProfile));
      localStorage.setItem('splitpay_user_id', savedProfile.id);
      localStorage.setItem('splitpay_remember_me', 'true');
      router.push('/');
    } catch (err: any) {
      setErrorMsg(err.message || 'Profile setup failed. Please try again.');
      triggerHaptic(ImpactStyle.Heavy);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-background">
      <div className="w-full max-w-lg rounded-3xl bg-surface border border-border shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-accent/15 text-accent uppercase tracking-wider">
            Step 2 of 2
          </span>
          <h1 className="text-2xl font-black text-foreground">Complete Your Profile</h1>
          <p className="text-xs text-muted">
            Configure your settlement UPI handles and Constant Profile Code identity.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-danger-muted text-danger border border-danger/30 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar & Initial Preview */}
          <div className="flex items-center gap-4 p-3 rounded-2xl bg-surface-subtle border border-border">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-accent to-purple-600 flex items-center justify-center text-white font-black text-xl shadow-md">
              {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="flex-1">
              <span className="text-xs font-semibold text-foreground block">Avatar URL (Optional)</span>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full text-xs bg-transparent border-0 text-muted focus:text-foreground focus:outline-none"
              />
            </div>
          </div>

          {/* Full Name & Username */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Full Name</label>
              <div className="flex items-center px-3 py-2.5 rounded-xl border border-border bg-surface-subtle focus-within:ring-2 focus-within:ring-accent">
                <User className="w-4 h-4 text-muted mr-2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Alex Sharma"
                  className="w-full text-xs font-semibold bg-transparent border-0 focus:outline-none text-foreground"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Username</label>
              <div className="flex items-center px-3 py-2.5 rounded-xl border border-border bg-surface-subtle focus-within:ring-2 focus-within:ring-accent">
                <AtSign className="w-4 h-4 text-muted mr-2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="alex_sharma"
                  className="w-full text-xs font-semibold bg-transparent border-0 focus:outline-none text-foreground"
                />
              </div>
            </div>
          </div>

          {/* Primary & Backup UPI IDs with QR Upload */}
          <div className="space-y-3 pt-2 border-t border-border">
            {/* Option 1: Upload / Scan Official UPI QR */}
            <div className="p-4 rounded-2xl bg-accent/5 border border-accent/25 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-accent/15 text-accent">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-foreground block">
                      Upload UPI QR (Auto-Fills Details & Saves QR)
                    </span>
                    <span className="text-[10px] text-muted block">
                      Screenshot from Google Pay, PhonePe, or Paytm
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  Recommended
                </span>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex-1 cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrUpload}
                    className="hidden"
                  />
                  <div className="py-2.5 px-3 rounded-xl border border-dashed border-accent/40 bg-surface hover:bg-surface-elevated text-center transition-all flex items-center justify-center gap-2 text-xs font-bold text-accent active:scale-95 shadow-sm">
                    {isDecodingQr ? (
                      <>
                        <Sparkles className="w-4 h-4 animate-spin" />
                        <span>Reading QR Code...</span>
                      </>
                    ) : upiQrPreview ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span>QR Attached! Tap to Change</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>Choose / Scan QR Screenshot</span>
                      </>
                    )}
                  </div>
                </label>

                {upiQrPreview && (
                  <div className="w-12 h-12 rounded-xl overflow-hidden border border-border shrink-0 bg-white p-0.5 shadow-sm">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={upiQrPreview}
                      alt="QR Preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}
              </div>

              {qrDecodedSuccess && (
                <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 p-2 rounded-xl">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{qrDecodedSuccess}</span>
                </div>
              )}
            </div>

            {/* Option 2: Verify or Type UPI ID */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-accent" />
                  Or Type / Verify Primary UPI ID
                </label>
                <span className="text-[10px] text-accent font-semibold">Strictly Validated</span>
              </div>
              <input
                type="text"
                required
                value={primaryUpi}
                onChange={(e) => setPrimaryUpi(e.target.value.toLowerCase().trim())}
                placeholder="e.g. yourname@okhdfcbank or 9876543210@paytm"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            {/* UPI-Linked Mobile Number */}
            <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-500" />
                  UPI-Linked Mobile Number (Direct Pay Fallback)
                </label>
                <span className="text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                  Recommended
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-2.5 rounded-xl border border-border bg-surface text-foreground text-xs font-mono font-bold">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit number linked to GPay/Paytm"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <p className="text-[10px] text-muted leading-tight">
                Used if UPI deep links get flagged by bank safety limits so friends can pay directly to your number without stoppage.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">
                Backup UPI ID (Optional fallback)
              </label>
              <input
                type="text"
                value={backupUpi}
                onChange={(e) => setBackupUpi(e.target.value.toLowerCase().trim())}
                placeholder="e.g. yourname@okaxis"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-mono focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          {/* Bank Nickname & Bio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Bank Nickname</label>
              <input
                type="text"
                value={bankNickname}
                onChange={(e) => setBankNickname(e.target.value)}
                placeholder="HDFC / SBI / ICICI"
                className="w-full px-3 py-2 rounded-xl border border-border bg-surface-subtle text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-foreground mb-1 block">Bio / Campus Status</label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Hostel Room 302"
                className="w-full px-3 py-2 rounded-xl border border-border bg-surface-subtle text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          {/* Privacy Toggle: Hide Phone Number */}
          <div className="p-3 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              <div>
                <span className="text-xs font-semibold text-foreground block">Privacy Guard</span>
                <span className="text-[11px] text-muted block">
                  Hide phone from non-admins; only Constant Profile Code and UPI remain visible.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                setHidePhone(!hidePhone);
              }}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${hidePhone ? 'bg-accent' : 'bg-surface-elevated border border-border'
                }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform ${hidePhone ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
              />
            </button>
          </div>

          {/* Save Button */}
          <button
            type="submit"
            disabled={isLoading || !fullName.trim() || !primaryUpi.trim()}
            className="w-full py-3.5 rounded-2xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <span>Saving Profile & Issuing Constant Code...</span>
            ) : (
              <>
                Finish Setup & Enter SplitPay <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}

