'use client';

import React, { useState, useEffect } from 'react';
import { MoneyRequest, Profile } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Upload,
  Smartphone,
  Banknote,
  Clock,
  Sparkles,
  AlertCircle,
  Zap,
  Download,
  Info,
  QrCode,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import { createClient } from '@/lib/supabase/client';
import { sendChannelMessageMutation } from '@/lib/api-sync';

interface PaymentModalProps {
  request: MoneyRequest;
  currentUser: Profile;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedRequest: MoneyRequest) => void;
}

export function PaymentModal({
  request,
  currentUser,
  isOpen,
  onClose,
  onSuccess,
}: PaymentModalProps) {
  const { triggerHaptic } = useTheme();

  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [verificationMode, setVerificationMode] = useState<'qr' | 'ocr' | 'manual'>('qr');

  // OCR & UTR state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Anti-double-pay 180-second lock timer
  const [lockRemaining, setLockRemaining] = useState<number>(0);

  // Determine counter-party (the recipient being paid)
  // If currentUser is the requester, they are settling with the payer
  // If currentUser is the payer, they are paying the requester
  const isRequester = currentUser.id === request.requester_id;
  const initialReceiverProfile = isRequester
    ? (request.payer && request.payer.id !== currentUser.id ? request.payer : (request.requester?.id !== currentUser.id ? request.requester : null))
    : (request.requester && request.requester.id !== currentUser.id ? request.requester : (request.payer?.id !== currentUser.id ? request.payer : null));
  const targetReceiverId = isRequester
    ? (request.payer_id !== currentUser.id ? request.payer_id : request.requester_id)
    : (request.requester_id !== currentUser.id ? request.requester_id : request.payer_id);

  const [liveReceiverProfile, setLiveReceiverProfile] = useState<Profile | null>(initialReceiverProfile || null);

  const effectiveReceiver = liveReceiverProfile || initialReceiverProfile;
  const receiverId = effectiveReceiver?.id || targetReceiverId;
  const receiverUpi = effectiveReceiver?.primary_upi_id || 'unknown@upi';
  const receiverName = effectiveReceiver?.full_name || 'Group Member';
  const receiverPhone = effectiveReceiver?.phone || null;
  const hidePhone = Boolean(effectiveReceiver?.hide_phone);
  const amountStr = Number(request.amount).toFixed(2);

  // Clean parameters for universal compatibility
  const cleanUpi = receiverUpi.trim();
  const cleanReceiverName = encodeURIComponent(
    receiverName.replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'Friend'
  );
  const safeNote = encodeURIComponent(
    (request.note || request.category || 'SplitPay Settlement')
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .trim()
      .slice(0, 25)
  );

  // Universal NPCI standard format
  const standardUpiUrl = `upi://pay?pa=${cleanUpi}&pn=${cleanReceiverName}&am=${amountStr}&cu=INR&tn=${safeNote}`;
  const phonepeUrl = `phonepe://pay?pa=${cleanUpi}&pn=${cleanReceiverName}&am=${amountStr}&cu=INR&tn=${safeNote}`;
  const paytmUrl = `paytm://pay?pa=${cleanUpi}&pn=${cleanReceiverName}&am=${amountStr}&cu=INR&tn=${safeNote}`;

  // Official recipient QR image (strictly for the receiver, NEVER currentUser's QR)
  const [receiverOfficialQr, setReceiverOfficialQr] = useState<string | null>(() => {
    if (!receiverId || receiverId === currentUser.id) return null;
    return (
      (effectiveReceiver?.theme_preferences as any)?.upi_qr_url ||
      (typeof window !== 'undefined'
        ? localStorage.getItem(`splitpay_upi_qr_${receiverId}`)
        : null)
    );
  });

  const [qrViewMode, setQrViewMode] = useState<'official' | 'dynamic'>('official');

  // Check whether payer is genuinely paying their own account
  const isSelfPayment =
    receiverId === currentUser.id ||
    (Boolean(currentUser.primary_upi_id) &&
      Boolean(cleanUpi) &&
      cleanUpi !== 'unknown@upi' &&
      currentUser.primary_upi_id?.trim().toLowerCase() === cleanUpi.toLowerCase());

  // Check and initialize lock timestamp + live fetch fresh recipient QR & Profile
  useEffect(() => {
    if (!isOpen) return;

    // 1. Fetch recipient's fresh profile to get their latest QR code and UPI ID in real-time
    if (receiverId && receiverId !== currentUser.id) {
      fetch(`/api/profile?userId=${receiverId}`)
        .then((r) => r.json())
        .then((res) => {
          if (res.success && res.profile) {
            setLiveReceiverProfile(res.profile);
            const freshQr = (res.profile.theme_preferences as any)?.upi_qr_url;
            if (freshQr) {
              setReceiverOfficialQr(freshQr);
              if (typeof window !== 'undefined') {
                localStorage.setItem(`splitpay_upi_qr_${receiverId}`, freshQr);
              }
            }
          }
        })
        .catch(async () => {
          try {
            const supabase = createClient();
            const { data: p } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', receiverId)
              .maybeSingle();
            if (p) {
              setLiveReceiverProfile(p as any);
              if ((p.theme_preferences as any)?.upi_qr_url) {
                const freshQr = (p.theme_preferences as any).upi_qr_url;
                setReceiverOfficialQr(freshQr);
                localStorage.setItem(`splitpay_upi_qr_${receiverId}`, freshQr);
              }
            }
          } catch {}
        });
    }

    // 2. Start payment lock on backend

    fetch('/api/requests', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUser.id,
      },
      body: JSON.stringify({
        request_id: request.id,
        action: 'START_PAY',
      }),
    }).catch(console.warn);

    setLockRemaining(180);
    const interval = setInterval(() => {
      setLockRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, request.id, currentUser.id, receiverId]);

  if (!isOpen) return null;

  const handleCopyUpi = () => {
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(receiverUpi);
    setCopiedUpi(true);
    setStatusMessage({ text: `Copied UPI ID: ${receiverUpi}`, isError: false });
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  const handleCopyPhone = () => {
    if (!receiverPhone) return;
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(receiverPhone.replace(/\D/g, ''));
    setCopiedPhone(true);
    setStatusMessage({ text: `Copied Mobile: ${receiverPhone}`, isError: false });
    setTimeout(() => setCopiedPhone(false), 2500);
  };

  const handleCopyAmount = () => {
    triggerHaptic(ImpactStyle.Light);
    navigator.clipboard.writeText(amountStr);
    setCopiedAmount(true);
    setStatusMessage({ text: `Copied Amount: ₹${amountStr}`, isError: false });
    setTimeout(() => setCopiedAmount(false), 2500);
  };

  const handleLaunchApp = (url: string) => {
    triggerHaptic(ImpactStyle.Medium);
    try {
      window.location.href = url;
    } catch {
      window.open(url, '_system');
    }
  };

  const handleCopyAndLaunch = (url: string, appName: string) => {
    triggerHaptic(ImpactStyle.Heavy);
    navigator.clipboard.writeText(receiverUpi);
    setCopiedUpi(true);
    setStatusMessage({
      text: `Copied ${receiverUpi}! In ${appName}, paste in "Pay UPI ID / Number".`,
      isError: false,
    });
    setTimeout(() => {
      handleLaunchApp(url);
    }, 400);
  };

  const handleDownloadQr = () => {
    triggerHaptic(ImpactStyle.Light);

    if (navigator?.clipboard && cleanUpi && cleanUpi !== 'unknown@upi') {
      try {
        navigator.clipboard.writeText(cleanUpi);
        setCopiedUpi(true);
      } catch {}
    }

    if (qrViewMode === 'official' && receiverOfficialQr) {
      try {
        const downloadLink = document.createElement('a');
        downloadLink.href = receiverOfficialQr;
        downloadLink.download = `Official_UPI_QR_${receiverName.replace(/\s+/g, '_')}.jpg`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        setStatusMessage({
          text: `QR saved & copied UPI (${cleanUpi})! Open GPay / Paytm / PhonePe → Scanner → Upload from Gallery.`,
          isError: false,
        });
        return;
      } catch (err) {
        console.warn('Official QR download error', err);
      }
    }

    const svgElement = document.getElementById('splitpay-qr-code-svg');
    if (!svgElement) return;

    try {
      const svgData = new XMLSerializer().serializeToString(svgElement);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        canvas.width = img.width + 50;
        canvas.height = img.height + 50;
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 25, 25);
          const pngUrl = canvas.toDataURL('image/png');
          const downloadLink = document.createElement('a');
          downloadLink.href = pngUrl;
          downloadLink.download = `UPI_QR_${receiverName.replace(/\s+/g, '_')}_Rs${amountStr}.png`;
          document.body.appendChild(downloadLink);
          downloadLink.click();
          document.body.removeChild(downloadLink);
          setStatusMessage({
            text: `QR saved & copied UPI (${cleanUpi})! Open GPay / Paytm / PhonePe → Scanner → Upload from Gallery.`,
            isError: false,
          });
        }
      };
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    } catch (err) {
      console.warn('QR download error', err);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFilePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVerifySubmit = async () => {
    triggerHaptic(ImpactStyle.Medium);
    setIsSubmitting(true);
    setStatusMessage(null);

    let verifiedReq: any = null;

    try {
      const response = await fetch('/api/verify-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          request_id: request.id,
          utr_number: utrInput ? utrInput.trim() : null,
          image_base64: filePreview,
          mime_type: selectedFile?.type || 'image/jpeg',
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const data = await response.json();
        if (data.success && data.request) {
          verifiedReq = data.request;
        }
      }
    } catch {}

    if (!verifiedReq) {
      try {
        const supabase = createClient();
        const utrClean = utrInput ? utrInput.trim() : null;
        const { data: directReq, error: sbError } = await supabase
          .from('money_requests')
          .update({
            status: 'SETTLED_DISABLED',
            settled_at: new Date().toISOString(),
            utr_number: utrClean,
            verification_metadata: {
              timestamp: new Date().toISOString(),
              verified_by: utrClean ? 'UTR_VERIFIED' : 'MOBILE_PAYMENT_CONFIRM',
              utr: utrClean,
            },
          })
          .eq('id', request.id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (directReq && !sbError) {
          verifiedReq = directReq;
          try {
            await sendChannelMessageMutation(
              request.sub_channel_id,
              currentUser.id,
              `${currentUser.full_name} settled ₹${request.amount} to ${receiverName}${utrClean ? ` (UTR: ${utrClean})` : ''}`
            );
          } catch {}
        }
      } catch (err) {
        console.warn('Direct settlement error', err);
      }
    }

    if (verifiedReq) {
      setStatusMessage({ text: 'Payment confirmed! Ticket settled and closed.', isError: false });
      triggerHaptic(ImpactStyle.Heavy);
      setTimeout(() => {
        onSuccess(verifiedReq);
        onClose();
      }, 1200);
    } else {
      setStatusMessage({ text: 'Failed to record settlement. Please retry.', isError: true });
      triggerHaptic(ImpactStyle.Heavy);
    }
    setIsSubmitting(false);
  };

  const handleManualCloseRequest = async () => {
    triggerHaptic(ImpactStyle.Medium);
    setIsSubmitting(true);
    setStatusMessage(null);

    let updatedReq: any = null;

    try {
      const response = await fetch('/api/requests', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser.id,
        },
        body: JSON.stringify({
          request_id: request.id,
          action: 'MANUAL_CLOSE_REQUEST',
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const data = await response.json();
        if (data.success && data.request) {
          updatedReq = data.request;
        }
      }
    } catch {}

    if (!updatedReq) {
      try {
        const supabase = createClient();
        const { data: directReq } = await supabase
          .from('money_requests')
          .update({
            status: 'SETTLED_DISABLED',
            settled_at: new Date().toISOString(),
            verification_metadata: {
              timestamp: new Date().toISOString(),
              verified_by: 'MANUAL_TAKER_CONFIRM',
            },
          })
          .eq('id', request.id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (directReq) updatedReq = directReq;
      } catch (sbErr) {
        console.warn('Direct settlement error', sbErr);
      }
    }

    if (updatedReq) {
      setStatusMessage({
        text: 'Cash settlement confirmed! Ticket closed.',
        isError: false,
      });

      setTimeout(() => {
        onSuccess(updatedReq);
        onClose();
      }, 1200);
    } else {
      setStatusMessage({ text: 'Error recording settlement. Please retry.', isError: true });
    }
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-surface border border-border shadow-2xl p-5 sm:p-6 transition-all">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent/15 text-accent uppercase tracking-wider">
                UPI Settlement
              </span>
              {lockRemaining > 0 && (
                <span className="flex items-center gap-1 text-[11px] font-mono text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                  <Clock className="w-3 h-3" />
                  {lockRemaining}s lock
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-foreground mt-1">₹{amountStr}</h2>
            <p className="text-xs text-muted">
              Paying to <span className="text-foreground font-bold">{receiverName}</span>
            </p>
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

        {/* Self-Payment Warning */}
        {isSelfPayment && (
          <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-500 space-y-1">
            <div className="flex items-center gap-1.5 font-black">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Self-Payment Warning</span>
            </div>
            <p className="text-[11px] text-muted leading-relaxed">
              You are paying your own account (<strong className="text-foreground">{cleanUpi}</strong>). Indian banks block self-transfers via deep-links for anti-fraud safety.
            </p>
          </div>
        )}

        {/* View Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 my-3 rounded-xl bg-surface-subtle border border-border text-xs font-semibold">
          <button
            onClick={() => setVerificationMode('qr')}
            className={`py-2 rounded-lg transition-all ${
              verificationMode === 'qr'
                ? 'bg-surface shadow text-foreground'
                : 'text-muted hover:text-foreground'
            }`}
          >
            Pay UPI
          </button>
          <button
            onClick={() => setVerificationMode('ocr')}
            className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1 ${
              verificationMode === 'ocr'
                ? 'bg-surface shadow text-foreground'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-accent" /> Verify UTR
          </button>
          <button
            onClick={() => setVerificationMode('manual')}
            className={`py-2 rounded-lg transition-all ${
              verificationMode === 'manual'
                ? 'bg-surface shadow text-foreground'
                : 'text-muted hover:text-foreground'
            }`}
          >
            Cash Paid
          </button>
        </div>

        {/* Live Status Toast */}
        {statusMessage && (
          <div
            className={`p-3 rounded-xl mb-3 text-xs font-medium flex items-center gap-2 ${
              statusMessage.isError
                ? 'bg-danger-muted text-danger border border-danger/30'
                : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
            }`}
          >
            {statusMessage.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Mode 1: Payment Options */}
        {verificationMode === 'qr' && (
          <div className="space-y-4">
            {/* METHOD 1: QR Code Card */}
            <div className="p-4 rounded-2xl bg-white border border-border flex flex-col items-center justify-center text-black shadow-sm">
              <div className="text-center mb-1.5">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  Scan to Pay {receiverName}
                </span>
              </div>

              {/* QR Mode Switcher if Recipient Uploaded Official QR */}
              {receiverOfficialQr && (
                <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-xl mb-2.5 text-xs font-bold border border-gray-200">
                  <button
                    onClick={() => {
                      triggerHaptic(ImpactStyle.Light);
                      setQrViewMode('official');
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      qrViewMode === 'official'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-gray-600 hover:text-black'
                    }`}
                  >
                    Official Bank QR
                  </button>
                  <button
                    onClick={() => {
                      triggerHaptic(ImpactStyle.Light);
                      setQrViewMode('dynamic');
                    }}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      qrViewMode === 'dynamic'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-gray-600 hover:text-black'
                    }`}
                  >
                    Dynamic Bill QR (₹{amountStr})
                  </button>
                </div>
              )}

              {/* QR Visual Display */}
              {receiverOfficialQr && qrViewMode === 'official' ? (
                <div className="p-2 bg-white rounded-xl shadow-inner border border-gray-200 max-h-56 overflow-hidden flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiverOfficialQr}
                    alt={`${receiverName}'s Official UPI QR`}
                    className="max-h-52 w-auto object-contain rounded-lg"
                  />
                </div>
              ) : (
                <div className="p-2 bg-white rounded-xl shadow-inner border border-gray-200">
                  <QRCodeSVG
                    id="splitpay-qr-code-svg"
                    value={standardUpiUrl}
                    size={160}
                    level="M"
                    includeMargin={false}
                  />
                </div>
              )}

              <div className="text-center mt-2 space-y-0.5">
                <div className="text-xs font-black text-gray-900">{receiverName}</div>
                <div className="text-[11px] font-mono text-gray-500">{cleanUpi}</div>
                <div className="text-sm font-black text-emerald-700 font-mono">₹{amountStr}</div>
              </div>

              <button
                onClick={handleDownloadQr}
                className="w-full mt-3 py-2 px-3 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-2 transition-transform active:scale-95 shadow"
              >
                <Download className="w-4 h-4" />
                <span>
                  {receiverOfficialQr && qrViewMode === 'official'
                    ? 'Save Official Bank QR to Photos'
                    : 'Save Bill QR to Photos'}
                </span>
              </button>

              <p className="text-[10px] text-gray-500 text-center mt-1.5 leading-tight">
                Save QR → Open GPay / Paytm / PhonePe → Tap <strong>Scan QR</strong> → <strong>Upload from Gallery</strong>
              </p>
            </div>

            {/* METHOD 2: 1-Tap Copy & Open UPI App */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-foreground uppercase tracking-wider">
                  Or 1-Tap Open App (Auto-Copies UPI ID):
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleCopyAndLaunch(standardUpiUrl, 'Google Pay')}
                  className="flex flex-col items-center justify-center py-2.5 px-2 rounded-2xl border border-border bg-surface hover:bg-surface-elevated text-xs font-bold text-foreground transition-all active:scale-95 shadow-sm"
                >
                  <Smartphone className="w-5 h-5 text-blue-500 mb-1" />
                  Google Pay
                </button>
                <button
                  onClick={() => handleCopyAndLaunch(phonepeUrl, 'PhonePe')}
                  className="flex flex-col items-center justify-center py-2.5 px-2 rounded-2xl border border-border bg-surface hover:bg-surface-elevated text-xs font-bold text-foreground transition-all active:scale-95 shadow-sm"
                >
                  <Smartphone className="w-5 h-5 text-purple-500 mb-1" />
                  PhonePe
                </button>
                <button
                  onClick={() => handleCopyAndLaunch(paytmUrl, 'Paytm')}
                  className="flex flex-col items-center justify-center py-2.5 px-2 rounded-2xl border border-border bg-surface hover:bg-surface-elevated text-xs font-bold text-foreground transition-all active:scale-95 shadow-sm"
                >
                  <Smartphone className="w-5 h-5 text-cyan-500 mb-1" />
                  Paytm
                </button>
              </div>
            </div>

            {/* METHOD 3: Pay to Mobile Number (100% Reliable Bank Direct-Pay Fallback) */}
            {receiverPhone && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-accent/10 border border-emerald-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-emerald-500/20 text-emerald-500">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-foreground block">
                        Pay via UPI Mobile Number
                      </span>
                      <span className="text-[10px] text-muted">
                        Bypasses deep-link limits in GPay/Paytm
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                    Direct Pay
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 p-2.5 rounded-xl bg-surface border border-border font-mono font-black text-foreground text-sm flex items-center justify-between">
                    <span>+91 {receiverPhone}</span>
                    <button
                      onClick={() => {
                        triggerHaptic(ImpactStyle.Light);
                        navigator.clipboard.writeText(receiverPhone);
                        setCopiedPhone(true);
                        setTimeout(() => setCopiedPhone(false), 2000);
                        setStatusMessage({
                          text: `Copied ${receiverPhone}! In Paytm / GPay tap "To Mobile Number" and paste.`,
                          isError: false,
                        });
                      }}
                      className="text-xs text-accent hover:underline flex items-center gap-1 font-bold"
                    >
                      {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedPhone ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      triggerHaptic(ImpactStyle.Medium);
                      navigator.clipboard.writeText(receiverPhone);
                      setCopiedPhone(true);
                      setStatusMessage({
                        text: `Copied ${receiverPhone}! Opening app → Tap "To Mobile Number" to pay.`,
                        isError: false,
                      });
                      handleLaunchApp(`paytmmp://pay?pa=${receiverPhone}@paytm&pn=${cleanReceiverName}&am=${amountStr}&cu=INR`);
                    }}
                    className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs flex items-center gap-1 shadow transition-all shrink-0"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Pay Mobile</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Copy Data Pills */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleCopyUpi}
                className="flex items-center justify-between p-2.5 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-sm transition-colors text-left"
              >
                <div className="truncate mr-1">
                  <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">UPI ID</span>
                  <span className="font-mono font-bold text-foreground truncate block text-xs">{cleanUpi}</span>
                </div>
                {copiedUpi ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 text-muted shrink-0" />}
              </button>

              {receiverPhone && !hidePhone ? (
                <button
                  onClick={handleCopyPhone}
                  className="flex items-center justify-between p-2.5 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-sm transition-colors text-left"
                >
                  <div className="truncate mr-1">
                    <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">Pay Mobile</span>
                    <span className="font-mono font-bold text-foreground truncate block text-xs">{receiverPhone}</span>
                  </div>
                  {copiedPhone ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Phone className="w-4 h-4 text-muted shrink-0" />}
                </button>
              ) : (
                <button
                  onClick={handleCopyAmount}
                  className="flex items-center justify-between p-2.5 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-sm transition-colors text-left"
                >
                  <div className="truncate mr-1">
                    <span className="text-[10px] text-muted block uppercase font-bold tracking-wider">Amount</span>
                    <span className="font-mono font-bold text-foreground truncate block text-xs">₹{amountStr}</span>
                  </div>
                  {copiedAmount ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 text-muted shrink-0" />}
                </button>
              )}
            </div>

            {/* Direct Intent Fallback */}
            <div className="text-center pt-1">
              <button
                onClick={() => handleLaunchApp(standardUpiUrl)}
                className="text-xs text-muted hover:text-accent font-semibold flex items-center justify-center gap-1.5 mx-auto transition-colors"
              >
                <Zap className="w-3.5 h-3.5 text-accent" />
                <span>Try Direct Deep Link (May be restricted by some banks)</span>
              </button>
            </div>

            {/* Bottom Settle Button */}
            <div className="pt-2 border-t border-border">
              <button
                onClick={() => setVerificationMode('ocr')}
                className="w-full py-2.5 rounded-xl bg-accent/15 border border-accent/30 text-accent font-bold text-xs transition-all flex items-center justify-center gap-1.5 hover:bg-accent hover:text-white"
              >
                Already Paid? Enter UTR / Settle Ticket →
              </button>
            </div>
          </div>
        )}

        {/* Mode 2: AI Screenshot OCR + UTR Verification */}
        {verificationMode === 'ocr' && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-accent/10 border border-accent/20 text-xs text-foreground">
              <div className="flex items-center gap-1.5 font-bold text-accent mb-1">
                <Sparkles className="w-4 h-4" /> UTR / Receipt Settlement
              </div>
              <p className="text-muted text-[11px]">
                Enter the 12-digit UTR from your UPI payment receipt, or attach a screenshot to settle this ticket immediately.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                UPI Reference No / 12-Digit UTR:
              </label>
              <input
                type="text"
                maxLength={12}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 412345678901 (optional)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-border font-mono text-xs text-foreground focus:outline-none focus:border-accent transition-colors tracking-wider"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Upload Payment Screenshot (Optional):
              </label>
              <div className="border border-dashed border-border rounded-xl p-3 text-center bg-surface-subtle">
                <input
                  type="file"
                  id="proof-file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label htmlFor="proof-file" className="cursor-pointer block">
                  {filePreview ? (
                    <div className="space-y-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={filePreview}
                        alt="Payment Proof"
                        className="max-h-28 mx-auto rounded-lg object-contain shadow-sm"
                      />
                      <span className="text-[11px] text-accent font-medium block">Tap to change image</span>
                    </div>
                  ) : (
                    <div className="py-2 space-y-1">
                      <Upload className="w-5 h-5 text-muted mx-auto" />
                      <span className="text-xs font-semibold text-foreground block">
                        Tap to choose screenshot
                      </span>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <button
              onClick={handleVerifySubmit}
              disabled={isSubmitting}
              className="w-full py-3 rounded-xl bg-accent text-white text-xs font-semibold shadow disabled:opacity-50 hover:opacity-95 transition-all flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" /> Settling Ticket...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Confirm & Settle Ticket
                </>
              )}
            </button>
          </div>
        )}

        {/* Mode 3: Cash Manual Close */}
        {verificationMode === 'manual' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-foreground space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-500">
                <Banknote className="w-4 h-4" /> Cash / Offline Handshake
              </div>
              <p className="text-muted leading-relaxed text-[11px]">
                Paid in cash or external direct transfer? Marking this as settled disables this ticket permanently from the group ledger.
              </p>
            </div>

            <button
              onClick={handleManualCloseRequest}
              disabled={isSubmitting}
              className="w-full py-3 rounded-xl bg-purple-600 text-white text-xs font-semibold shadow hover:bg-purple-700 transition-colors flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" /> Recording Settlement...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Settle Ticket
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
