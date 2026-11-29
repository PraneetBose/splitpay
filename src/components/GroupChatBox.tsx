'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Profile, ChannelMessage, MoneyRequest, MessageType } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { createClient } from '@/lib/supabase/client';
import { syncChannelMessages, sendChannelMessageMutation } from '@/lib/api-sync';
import { ImpactStyle } from '@capacitor/haptics';
import {
  Send,
  MessageSquare,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Copy,
  Check,
  Zap,
  ShieldCheck,
  Calculator as CalcIcon,
  Bell,
} from 'lucide-react';
import { QuickCalculator, CalculatorTriggerButton } from '@/components/QuickCalculator';
import { BatmanLogo } from '@/components/BatmanLogo';
import { sendPaymentReminderMutation } from '@/lib/notifications';

interface GroupChatBoxProps {
  channelId: string;
  channelName: string;
  currentProfile: Profile;
  requests: MoneyRequest[];
  members: Profile[];
  onRequestMoneyClick?: () => void;
  onScanBillClick?: () => void;
}

// Determines optimal text contrast (black vs white) for any background color
function getContrastTextColor(hex?: string): string {
  if (!hex || !hex.startsWith('#')) return '#FFFFFF';
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 155 ? '#000000' : '#FFFFFF';
}

export function GroupChatBox({
  channelId,
  channelName,
  currentProfile,
  requests,
  members,
  onRequestMoneyClick,
  onScanBillClick,
}: GroupChatBoxProps) {
  const { preferences, triggerHaptic } = useTheme();
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [remindedMap, setRemindedMap] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  const handleSendReminder = async (reqId: string, payerId: string, amount: number | string, note?: string) => {
    triggerHaptic(ImpactStyle.Heavy);
    setRemindedMap((prev) => ({ ...prev, [reqId]: true }));

    await sendPaymentReminderMutation({
      requestId: reqId,
      payerId,
      requesterName: currentProfile.full_name || 'Your friend',
      amount,
      note,
    });

    setTimeout(() => {
      setRemindedMap((prev) => ({ ...prev, [reqId]: false }));
    }, 30000);
  };

  const bubbleTextColor = getContrastTextColor(preferences.accent);
  const bubbleMutedColor = bubbleTextColor === '#000000' ? 'rgba(0, 0, 0, 0.65)' : 'rgba(255, 255, 255, 0.7)';

  // Auto-scroll inside chat container only (prevents parent window from jumping)
  const scrollToBottom = (smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  };

  // 1. Fetch channel messages (with automatic direct Supabase fallback)
  const fetchMessages = useCallback(async () => {
    try {
      const msgs = await syncChannelMessages(channelId);
      setMessages(msgs);
      setTableMissing(false);
    } catch (e) {
      console.warn('Failed to fetch messages', e);
    } finally {
      setIsLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    fetchMessages();

    // Supabase Realtime Subscription for instantaneous message streaming
    const supabase = createClient();
    const chatSubscription = supabase
      .channel(`chat_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'channel_messages',
          filter: `sub_channel_id=eq.${channelId}`,
        },
        async (payload: any) => {
          const newMsg = payload.new as ChannelMessage;
          const sender = members.find((m) => m.id === newMsg.user_id);
          const enrichedMsg = {
            ...newMsg,
            user: sender || (newMsg.user_id === currentProfile.id ? currentProfile : undefined),
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === enrichedMsg.id)) return prev;
            return [...prev, enrichedMsg];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(chatSubscription);
    };
  }, [channelId, members, currentProfile, fetchMessages]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 2. Synthesize existing money requests as chronological audit cards
  const mergedFeed = useMemo(() => {
    const existingMessageRequestIds = new Set(
      messages
        .filter((m) => m.metadata?.request_id)
        .map((m) => m.metadata!.request_id)
    );

    const syntheticAuditMessages: ChannelMessage[] = [];
    const tenDaysAgoTime = Date.now() - 10 * 24 * 60 * 60 * 1000;

    requests.forEach((req) => {
      const reqCreatedAt = new Date(req.created_at).getTime();
      if (reqCreatedAt < tenDaysAgoTime) return;

      const requesterName = req.requester?.full_name || 'A member';
      const payerName = req.payer?.full_name || 'a member';

      if (!existingMessageRequestIds.has(req.id)) {
        syntheticAuditMessages.push({
          id: `req-created-${req.id}`,
          sub_channel_id: channelId,
          user_id: req.requester_id,
          message_type: 'payment_request',
          content: `${requesterName} asked ₹${req.amount} from ${payerName} for "${req.note || req.category}"`,
          metadata: {
            request_id: req.id,
            amount: req.amount,
            requester_name: requesterName,
            payer_name: payerName,
            note: req.note || req.category,
            status: req.status,
          },
          created_at: req.created_at,
          user: req.requester,
        });

        if (req.status === 'SETTLED_DISABLED' && req.settled_at) {
          syntheticAuditMessages.push({
            id: `req-settled-${req.id}`,
            sub_channel_id: channelId,
            user_id: req.payer_id,
            message_type: 'payment_settled',
            content: `${payerName} settled ₹${req.amount} to ${requesterName} (Verified & Closed)`,
            metadata: {
              request_id: req.id,
              amount: req.amount,
              requester_name: requesterName,
              payer_name: payerName,
              utr_number: req.utr_number || undefined,
              status: 'SETTLED_DISABLED',
            },
            created_at: req.settled_at || req.updated_at,
            user: req.payer,
          });
        }

        if (req.status === 'DENIED') {
          syntheticAuditMessages.push({
            id: `req-denied-${req.id}`,
            sub_channel_id: channelId,
            user_id: req.payer_id,
            message_type: 'payment_denied',
            content: `${payerName} rejected payment request of ₹${req.amount} from ${requesterName}${req.deny_reason ? ` (Reason: "${req.deny_reason}")` : ''}`,
            metadata: {
              request_id: req.id,
              amount: req.amount,
              requester_name: requesterName,
              payer_name: payerName,
              deny_reason: req.deny_reason || undefined,
              status: 'DENIED',
            },
            created_at: req.updated_at || req.created_at,
            user: req.payer,
          });
        }
      }
    });

    return [...messages, ...syntheticAuditMessages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [messages, requests, channelId]);

  // 3. Send new chat message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    triggerHaptic(ImpactStyle.Light);
    setIsSending(true);

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: ChannelMessage = {
      id: tempId,
      sub_channel_id: channelId,
      user_id: currentProfile.id,
      message_type: 'chat',
      content: trimmed,
      created_at: new Date().toISOString(),
      user: currentProfile,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setInputText('');

    try {
      const res = await sendChannelMessageMutation(channelId, currentProfile.id, trimmed);
      if (res.success && res.message) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...res.message!, user: currentProfile } : m))
        );
      }
    } catch (err) {
      console.warn('Failed to send message', err);
    } finally {
      setIsSending(false);
    }
  };

  const copySqlSnippet = () => {
    triggerHaptic(ImpactStyle.Medium);
    const sql = `CREATE TABLE IF NOT EXISTS public.channel_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sub_channel_id UUID NOT NULL REFERENCES public.sub_channels(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    message_type VARCHAR(30) DEFAULT 'chat' NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_channel_messages_channel ON public.channel_messages(sub_channel_id, created_at DESC);
ALTER TABLE public.channel_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public messages access" ON public.channel_messages FOR ALL USING (true) WITH CHECK (true);
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_messages; EXCEPTION WHEN OTHERS THEN null; END $$;`;

    navigator.clipboard.writeText(sql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const formatMessageTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <>
      <div className="flex flex-col h-[520px] sm:h-[620px] rounded-3xl border border-border bg-surface text-foreground shadow-elevation overflow-hidden transition-colors">
        {/* Chat Header — Streamlined & Clean on Android/Mobile */}
        <div className="flex items-center justify-between px-3.5 sm:px-5 py-2.5 sm:py-3.5 border-b border-border bg-surface-subtle backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div
              className="p-1.5 sm:p-2 rounded-xl border shadow-xs flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${preferences.accent}1A`,
                borderColor: `${preferences.accent}33`,
                color: preferences.accent,
              }}
            >
              {preferences.theme === 'dark-knight' ? (
                <BatmanLogo className="w-4 h-3 sm:w-5 sm:h-3.5" variant="oval" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs sm:text-sm font-extrabold text-foreground">
                  #{channelName} Live Feed
                </h3>
                <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold border border-emerald-500/30">
                  Live
                </span>
              </div>
              <p className="hidden sm:flex text-[11px] text-muted items-center gap-1 font-medium">
                <Clock className="w-3 h-3 opacity-70" />
                Messages saved up to 10 days
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Quick Fingertip Calculator Trigger */}
            <CalculatorTriggerButton
              onClick={() => setCalcOpen(true)}
              label="Calc"
              size="sm"
            />

            {onRequestMoneyClick && (
              <button
                onClick={onRequestMoneyClick}
                className="hidden sm:flex text-xs px-3 py-1.5 rounded-xl bg-surface-elevated hover:bg-surface text-foreground border border-border shadow-xs items-center gap-1.5 font-bold transition-all active:scale-95"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Ask ₹</span>
              </button>
            )}
            {onScanBillClick && (
              <button
                onClick={onScanBillClick}
                className="hidden sm:flex text-xs px-3 py-1.5 rounded-xl bg-surface-elevated hover:bg-surface text-foreground border border-border shadow-xs items-center gap-1.5 font-bold transition-all active:scale-95"
              >
                <span>🧾 Bill</span>
              </button>
            )}
          </div>
        </div>

        {/* Supabase Table Missing Notice */}
        {tableMissing && (
          <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-500 shrink-0" />
              <span className="font-medium">
                To persist chat history across browsers in Supabase, run the 1-click SQL table creation.
              </span>
            </div>
            <button
              onClick={copySqlSnippet}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 font-mono font-bold text-[11px] flex items-center gap-1 transition shrink-0 border border-amber-500/30"
            >
              {copiedSql ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              {copiedSql ? 'Copied!' : 'Copy SQL'}
            </button>
          </div>
        )}

        {/* Messages Scroll Area (Theme-aware soothing background) */}
        <div
          ref={chatContainerRef}
          className="flex-1 overflow-y-auto p-4 space-y-3.5 scroll-smooth bg-surface-subtle backdrop-blur-sm"
        >
          {isLoading ? (
            <div className="flex items-center justify-center h-full text-muted text-xs font-medium">
              Loading chat & event stream...
            </div>
          ) : mergedFeed.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center p-6 text-muted">
              <div className="w-12 h-12 rounded-2xl bg-surface-elevated border border-border shadow-xs flex items-center justify-center mb-2.5">
                <MessageSquare className="w-6 h-6 text-accent opacity-80" />
              </div>
              <p className="text-sm font-extrabold text-foreground">No messages or requests yet</p>
              <p className="text-xs text-muted mt-1 max-w-xs">
                Say hello to your group, ask for an expense split, or scan a restaurant bill!
              </p>
            </div>
          ) : (
            mergedFeed.map((item) => {
              const isSelf = item.user_id === currentProfile.id;
              const senderName = item.user?.full_name || (isSelf ? 'You' : 'Member');
              const senderInitial = (senderName[0] || 'U').toUpperCase();

              // 1. PAYMENT REQUEST EVENT (Smaller text audit card with crisp dual-mode contrast)
              if (item.message_type === 'payment_request') {
                const meta = item.metadata || {};
                const note = meta.note || 'General expense';
                const amount = meta.amount;
                const reqName = meta.requester_name || senderName;
                const payName = meta.payer_name || 'Member';

                return (
                  <div key={item.id} className="flex justify-center my-2">
                    <div className="max-w-md w-full px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-foreground shadow-xs flex items-start gap-2.5">
                      <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">
                        <Zap className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] leading-relaxed font-medium">
                          <span className="font-extrabold text-amber-700 dark:text-amber-300">{reqName}</span> asked{' '}
                          <span className="font-black text-foreground">₹{amount}</span> from{' '}
                          <span className="font-extrabold text-amber-700 dark:text-amber-300">{payName}</span> for{' '}
                          <span className="italic text-muted">&ldquo;{note}&rdquo;</span>
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono font-black border border-amber-500/30">
                            PENDING
                          </span>
                          <span className="text-[10px] text-muted">
                            {formatMessageTime(item.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // 2. PAYMENT SETTLED EVENT (Green for accept / settled)
              if (item.message_type === 'payment_settled' || item.message_type === 'payment_approved') {
                const meta = item.metadata || {};
                const isSettled = item.message_type === 'payment_settled';

                return (
                  <div key={item.id} className="flex justify-center my-2">
                    <div className="max-w-md w-full px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-foreground shadow-xs flex items-start gap-2.5">
                      <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] leading-relaxed font-semibold">
                          {item.content}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono font-black border border-emerald-500/30 flex items-center gap-0.5">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            {isSettled ? 'SETTLED' : 'ACCEPTED'}
                          </span>
                          {meta.utr_number && (
                            <span className="text-[9px] text-muted font-mono">
                              UTR #{meta.utr_number}
                            </span>
                          )}
                          <span className="text-[10px] text-muted">
                            {formatMessageTime(item.created_at)}
                          </span>

                          {/* Requester Action: Bell Reminder Icon on Accepted Event */}
                          {item.message_type === 'payment_approved' &&
                            (meta.requester_id === currentProfile.id ||
                              requests.some(
                                (r) => r.id === meta.request_id && r.requester_id === currentProfile.id
                              )) && (
                              <button
                                onClick={() => {
                                  const targetReq = requests.find((r) => r.id === meta.request_id);
                                  const pId = meta.payer_id || targetReq?.payer_id;
                                  const amt = meta.amount || targetReq?.amount || 0;
                                  if (pId && meta.request_id) {
                                    handleSendReminder(meta.request_id, pId, amt, meta.note);
                                  }
                                }}
                                disabled={Boolean(meta.request_id && remindedMap[meta.request_id])}
                                className={`ml-auto px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-all flex items-center gap-1 active:scale-95 ${
                                  meta.request_id && remindedMap[meta.request_id]
                                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                                    : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-500 hover:border-amber-500'
                                }`}
                              >
                                <Bell
                                  className={`w-3 h-3 ${
                                    meta.request_id && remindedMap[meta.request_id] ? '' : 'animate-bounce'
                                  }`}
                                />
                                <span>
                                  {meta.request_id && remindedMap[meta.request_id] ? 'Sent!' : 'Remind'}
                                </span>
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // 3. PAYMENT REJECTED EVENT (Red for reject)
              if (item.message_type === 'payment_denied') {
                return (
                  <div key={item.id} className="flex justify-center my-2">
                    <div className="max-w-md w-full px-3.5 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-foreground shadow-xs flex items-start gap-2.5">
                      <div className="p-1.5 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0">
                        <XCircle className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] leading-relaxed font-semibold">
                          {item.content}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-700 dark:text-rose-300 font-mono font-black border border-rose-500/30">
                            DECLINED
                          </span>
                          <span className="text-[10px] text-muted">
                            {formatMessageTime(item.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // 4. NORMAL CHAT MESSAGE (Theme-aware styling with high-contrast text)
              return (
                <div
                  key={item.id}
                  className={`flex items-end gap-2.5 ${isSelf ? 'justify-end' : 'justify-start'}`}
                >
                  {!isSelf && (
                    <div className="w-7 h-7 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-xs font-extrabold text-foreground shrink-0 shadow-xs">
                      {senderInitial}
                    </div>
                  )}

                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm transition-all ${
                      isSelf
                        ? 'rounded-br-xs shadow-md'
                        : 'bg-surface-card text-foreground border border-border/80 rounded-bl-xs'
                    }`}
                    style={
                      isSelf
                        ? {
                            backgroundColor: preferences.accent || '#6750A4',
                            color: bubbleTextColor,
                          }
                        : {}
                    }
                  >
                    {!isSelf && (
                      <div className="flex items-center gap-1.5 mb-1">
                        <span
                          className="text-xs font-black tracking-tight"
                          style={{ color: preferences.accent }}
                        >
                          {senderName}
                        </span>
                        {item.user?.profile_code && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-surface-subtle border border-border text-muted font-mono font-semibold">
                            {item.user.profile_code}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words font-medium">
                      {item.content}
                    </p>

                    <div
                      className="flex items-center gap-1 justify-end mt-1 text-[10px] font-mono font-medium"
                      style={isSelf ? { color: bubbleMutedColor } : undefined}
                    >
                      {!isSelf && <span className="text-muted">{formatMessageTime(item.created_at)}</span>}
                      {isSelf && <span>{formatMessageTime(item.created_at)}</span>}
                    </div>
                  </div>

                  {isSelf && (
                    <div
                      className="w-7 h-7 rounded-full border border-border flex items-center justify-center text-xs font-extrabold shrink-0 shadow-sm"
                      style={{
                        backgroundColor: preferences.accent || '#6750A4',
                        color: bubbleTextColor,
                      }}
                    >
                      {senderInitial}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Form Bar */}
        <form
          onSubmit={handleSendMessage}
          className="p-3 border-t border-border bg-surface-subtle backdrop-blur-md flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Message #${channelName}...`}
            className="flex-1 px-4 py-2.5 text-sm rounded-xl bg-surface-elevated border border-border text-foreground placeholder-muted focus:outline-none focus:ring-2 focus:ring-accent/40 shadow-xs"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            className="p-2.5 rounded-xl font-black transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-105 active:scale-95 shrink-0 flex items-center justify-center shadow-md"
            style={{
              backgroundColor: preferences.accent || '#6750A4',
              color: bubbleTextColor,
            }}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Fingertip Quick Calculator Modal */}
      <QuickCalculator
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        onApplyResult={(val) => {
          setInputText((prev) => (prev ? `${prev} ₹${val}` : `₹${val}`));
        }}
      />
    </>
  );
}
