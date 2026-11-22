'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MoneyRequest, Profile } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import {
  syncUserPendingAndOwedRequests,
  updateRequestStatusMutation,
} from '@/lib/api-sync';
import { sendPaymentReminderMutation } from '@/lib/notifications';
import {
  X,
  BellRing,
  RotateCw,
  CreditCard,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';

interface RemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  currentUserProfile?: Profile | null;
  onOpenPay?: (req: MoneyRequest) => void;
  onRequestUpdated?: () => void;
}

export function RemindersModal({
  isOpen,
  onClose,
  currentUserId,
  currentUserProfile,
  onOpenPay,
  onRequestUpdated,
}: RemindersModalProps) {
  const { triggerHaptic } = useTheme();

  const [activeTab, setActiveTab] = useState<'owed_to_me' | 'i_owe'>('owed_to_me');
  const [requests, setRequests] = useState<MoneyRequest[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [remindedMap, setRemindedMap] = useState<Record<string, boolean>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    if (!currentUserId) return;
    setIsLoading(true);
    try {
      const data = await syncUserPendingAndOwedRequests(currentUserId);
      setRequests(data);
    } catch (err) {
      console.warn('[RemindersModal] fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    if (isOpen) {
      fetchRequests();
    }
  }, [isOpen, fetchRequests]);

  if (!isOpen) return null;

  // Filter requests
  const owedToMe = requests.filter((r) => r.requester_id === currentUserId);
  const iOwe = requests.filter((r) => r.payer_id === currentUserId);

  const totalOwedToMe = owedToMe.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
  const totalIOwe = iOwe.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

  const playChime = () => {
    try {
      const audio = new Audio('/notification.wav');
      audio.volume = 0.9;
      audio.play().catch(() => {});
    } catch {}
  };

  const handleSendReminder = async (req: MoneyRequest) => {
    if (!req.payer_id) return;
    triggerHaptic(ImpactStyle.Heavy);
    playChime();

    setRemindedMap((prev) => ({ ...prev, [req.id]: true }));

    const senderName =
      currentUserProfile?.full_name ||
      currentUserProfile?.username ||
      'Your friend';

    await sendPaymentReminderMutation({
      requestId: req.id,
      payerId: req.payer_id,
      requesterName: senderName,
      amount: req.amount,
      note: req.note || req.category,
    });

    setTimeout(() => {
      setRemindedMap((prev) => ({ ...prev, [req.id]: false }));
    }, 20000);
  };

  const handleApprove = async (requestId: string) => {
    triggerHaptic(ImpactStyle.Medium);
    setProcessingId(requestId);
    try {
      const res = await updateRequestStatusMutation(requestId, 'APPROVE', currentUserId);
      if (res.success && res.request) {
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? (res.request as MoneyRequest) : r))
        );
        triggerHaptic(ImpactStyle.Heavy);
        onRequestUpdated?.();
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeny = async (requestId: string) => {
    triggerHaptic(ImpactStyle.Medium);
    setProcessingId(requestId);
    try {
      const res = await updateRequestStatusMutation(requestId, 'DENY', currentUserId);
      if (res.success) {
        setRequests((prev) => prev.filter((r) => r.id !== requestId));
        triggerHaptic(ImpactStyle.Light);
        onRequestUpdated?.();
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg bg-surface border border-border shadow-2xl rounded-t-[32px] sm:rounded-3xl max-h-[88vh] flex flex-col overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-border bg-surface-subtle/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/25">
              <BellRing className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
                Reminders & Settlements
              </h2>
              <p className="text-xs text-muted font-medium">
                1-tap reminder notifications & instant settlements
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                fetchRequests();
              }}
              disabled={isLoading}
              title="Refresh"
              className="p-2 rounded-xl border border-border hover:bg-surface-elevated text-muted hover:text-foreground transition-all active:scale-95"
            >
              <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                onClose();
              }}
              className="p-2 rounded-xl border border-border hover:bg-surface-elevated text-muted hover:text-foreground transition-all active:scale-95"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Balance Summary Pills */}
        <div className="px-5 pt-4 grid grid-cols-2 gap-3">
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
            <div className="flex items-center gap-1.5 text-emerald-500 text-xs font-bold mb-0.5">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>You Are Owed</span>
            </div>
            <p className="text-base sm:text-lg font-black text-foreground font-mono">
              ₹{totalOwedToMe.toFixed(2)}
            </p>
            <p className="text-[10px] text-muted font-medium">
              {owedToMe.length} {owedToMe.length === 1 ? 'request' : 'requests'} pending
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
            <div className="flex items-center gap-1.5 text-amber-500 text-xs font-bold mb-0.5">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>You Owe Others</span>
            </div>
            <p className="text-base sm:text-lg font-black text-foreground font-mono">
              ₹{totalIOwe.toFixed(2)}
            </p>
            <p className="text-[10px] text-muted font-medium">
              {iOwe.length} {iOwe.length === 1 ? 'request' : 'requests'} to settle
            </p>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="px-5 pt-3 pb-2 flex gap-2 border-b border-border/60">
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setActiveTab('owed_to_me');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'owed_to_me'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-surface-subtle text-muted hover:text-foreground'
            }`}
          >
            <span>Remind Debtors</span>
            {owedToMe.length > 0 && (
              <span
                className={`px-1.5 py-0.2 text-[10px] rounded-full font-black ${
                  activeTab === 'owed_to_me'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-500/20 text-emerald-500'
                }`}
              >
                {owedToMe.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setActiveTab('i_owe');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'i_owe'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-surface-subtle text-muted hover:text-foreground'
            }`}
          >
            <span>Pay & Settle</span>
            {iOwe.length > 0 && (
              <span
                className={`px-1.5 py-0.2 text-[10px] rounded-full font-black ${
                  activeTab === 'i_owe'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-500/20 text-amber-500'
                }`}
              >
                {iOwe.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Requests List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {activeTab === 'owed_to_me' && (
            <>
              {owedToMe.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">All Clear!</h3>
                    <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
                      Nobody has accepted requests pending payment right now. When someone accepts your request, you can remind them here with 1 tap.
                    </p>
                  </div>
                </div>
              ) : (
                owedToMe.map((req) => {
                  const counterPartyName = req.payer?.full_name || req.payer?.username || 'Friend';
                  const isAccepted = req.status === 'APPROVED_ACTIVE';
                  const isSent = remindedMap[req.id];

                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl bg-surface-subtle border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:border-accent/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-foreground text-sm truncate">
                            {counterPartyName}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              isAccepted
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                            }`}
                          >
                            {isAccepted ? 'Accepted — Ready to Settle' : 'Awaiting Approval'}
                          </span>
                        </div>

                        <p className="text-xs text-muted truncate">
                          For &ldquo;{req.note || req.category}&rdquo;
                        </p>

                        <div className="text-base font-black text-foreground font-mono">
                          ₹{Number(req.amount).toFixed(2)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        {isAccepted ? (
                          <button
                            onClick={() => handleSendReminder(req)}
                            disabled={isSent}
                            className={`px-4 py-2.5 rounded-xl border text-xs font-black flex items-center gap-2 transition-all shadow-md active:scale-95 ${
                              isSent
                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-500 cursor-default'
                                : 'bg-amber-500 text-black hover:bg-amber-400 border-amber-400 shadow-amber-500/20'
                            }`}
                            title={`Send chime reminder to ${counterPartyName}`}
                          >
                            <BellRing className={`w-4 h-4 ${isSent ? '' : 'animate-bounce'}`} />
                            <span>{isSent ? 'Reminder Sent! ✓' : `Remind ${counterPartyName}`}</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs text-muted font-medium bg-surface/60 px-3 py-1.5 rounded-xl border border-border">
                            <Clock className="w-3.5 h-3.5 text-amber-500" />
                            <span>Awaiting accept</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {activeTab === 'i_owe' && (
            <>
              {iOwe.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">You&apos;re All Settled Up!</h3>
                    <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
                      You have no pending settlement requests from friends right now.
                    </p>
                  </div>
                </div>
              ) : (
                iOwe.map((req) => {
                  const lenderName =
                    req.requester?.full_name || req.requester?.username || 'Lender';
                  const isAccepted = req.status === 'APPROVED_ACTIVE';
                  const isPending = req.status === 'PENDING_APPROVAL';
                  const isBusy = processingId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl bg-surface-subtle border border-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:border-accent/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-foreground text-sm truncate">
                            {lenderName}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              isAccepted
                                ? 'bg-blue-500/15 text-blue-500 border-blue-500/30'
                                : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                            }`}
                          >
                            {isAccepted ? 'Approved — Ready to Pay' : 'Needs Approval'}
                          </span>
                        </div>

                        <p className="text-xs text-muted truncate">
                          Requested for &ldquo;{req.note || req.category}&rdquo;
                        </p>

                        <div className="text-base font-black text-foreground font-mono">
                          ₹{Number(req.amount).toFixed(2)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        {isPending && (
                          <>
                            <button
                              onClick={() => handleDeny(req.id)}
                              disabled={isBusy}
                              className="px-3 py-2 rounded-xl border border-danger/30 text-danger text-xs font-bold hover:bg-danger/10 transition-colors active:scale-95 disabled:opacity-50"
                            >
                              Deny
                            </button>
                            <button
                              onClick={() => handleApprove(req.id)}
                              disabled={isBusy}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition-all active:scale-95 disabled:opacity-50"
                            >
                              Approve
                            </button>
                          </>
                        )}

                        {isAccepted && onOpenPay && (
                          <button
                            onClick={() => {
                              triggerHaptic(ImpactStyle.Heavy);
                              onClose();
                              onOpenPay(req);
                            }}
                            className="px-4 py-2.5 rounded-xl bg-accent hover:opacity-95 text-white text-xs font-black shadow-md shadow-accent/20 transition-all flex items-center gap-1.5 active:scale-95"
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>Pay ₹{req.amount} via UPI</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-border bg-surface-subtle/30 text-center text-[11px] text-muted font-medium">
          Reminders trigger a chime notification & sync to group chat in real time.
        </div>
      </div>
    </div>
  );
}

