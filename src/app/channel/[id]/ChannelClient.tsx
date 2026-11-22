'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { BottomNav } from '@/components/BottomNav';
import { RemindersModal } from '@/components/RemindersModal';
import { FriendsDirectoryModal } from '@/components/FriendsDirectoryModal';
import { ProfileDrawer } from '@/components/ProfileDrawer';
import { ThemeCustomizer } from '@/components/ThemeCustomizer';
import { PaymentModal } from '@/components/PaymentModal';
import { BillScannerModal } from '@/components/BillScannerModal';
import { GroupChatBox } from '@/components/GroupChatBox';
import { QuickCalculator, CalculatorTriggerButton } from '@/components/QuickCalculator';
import { createClient } from '@/lib/supabase/client';
import {
  syncChannelLedger,
  syncUserProfile,
  createMoneyRequestMutation,
  addMemberByCodeMutation,
  updateRequestStatusMutation,
} from '@/lib/api-sync';
import {
  Profile,
  SubChannel,
  Group,
  MoneyRequest,
} from '@/types/database';
import { MemberBalance, SimplifiedTransfer } from '@/lib/debt-simplifier';
import { exportSubChannelCsv, triggerPrintStatement } from '@/lib/export';
import { useTheme } from '@/context/ThemeContext';
import { sendPaymentReminderMutation } from '@/lib/notifications';
import { NotificationWatcher } from '@/components/NotificationWatcher';
import {
  ArrowLeft,
  Hash,
  Lock,
  Unlock,
  Download,
  Printer,
  Sparkles,
  Plus,
  Check,
  X,
  CreditCard,
  ShieldCheck,
  Clock,
  ArrowRight,
  TrendingUp,
  Receipt,
  Users,
  UserPlus,
  Zap,
  Copy,
  AlertCircle,
  MessageSquare,
  RotateCw,
  Bell,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Scale,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';

function getContrastTextColor(hex?: string): string {
  if (!hex || !hex.startsWith('#')) return '#FFFFFF';
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 155 ? '#000000' : '#FFFFFF';
}

function getAvatarBackground(name: string, index: number): string {
  const gradients = [
    'linear-gradient(135deg, #881337 0%, #BE123C 100%)', // Crimson Ruby
    'linear-gradient(135deg, #064E3B 0%, #0D9488 100%)', // Emerald Teal
    'linear-gradient(135deg, #7C2D12 0%, #EA580C 100%)', // Tangerine Coral
    'linear-gradient(135deg, #1E1B4B 0%, #4F46E5 100%)', // Indigo Iris
    'linear-gradient(135deg, #0F172A 0%, #2563EB 100%)', // Slate Royal Blue
    'linear-gradient(135deg, #581C87 0%, #9333EA 100%)', // Purple Violet
    'linear-gradient(135deg, #134E4A 0%, #0EA5E9 100%)', // Ocean Cyan
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash + index) % gradients.length;
  return gradients[idx];
}

export default function SubChannelLedgerPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const channelId = ((params?.id as string) || searchParams?.get('id') || '') as string;
  const router = useRouter();
  const { preferences, triggerHaptic } = useTheme();
  const activeTabTextColor = getContrastTextColor(preferences.accent);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [channel, setChannel] = useState<SubChannel & { group?: Group } | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [requests, setRequests] = useState<MoneyRequest[]>([]);
  const [memberBalances, setMemberBalances] = useState<MemberBalance[]>([]);
  const [simplifiedTransfers, setSimplifiedTransfers] = useState<SimplifiedTransfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const initialTab = (searchParams?.get('tab') as 'chat' | 'tickets' | 'balances') || 'chat';
  const [activeTab, setActiveTab] = useState<'chat' | 'tickets' | 'balances'>(initialTab);
  const [balanceSubView, setBalanceSubView] = useState<'members' | 'transfers'>('members');
  const [expandedMemberIds, setExpandedMemberIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const tab = searchParams?.get('tab') as 'chat' | 'tickets' | 'balances' | null;
    if (tab && (tab === 'chat' || tab === 'tickets' || tab === 'balances')) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const toggleMemberExpanded = (memberId: string) => {
    triggerHaptic(ImpactStyle.Light);
    setExpandedMemberIds((prev) => ({
      ...prev,
      [memberId]: !prev[memberId],
    }));
  };

  // Request creation modal
  const [createReqOpen, setCreateReqOpen] = useState(false);
  const [selectedBorrowerId, setSelectedBorrowerId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('Food & Dining');
  const [noteInput, setNoteInput] = useState('');
  const [reqError, setReqError] = useState<string | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);

  // Modern Bottom Nav & Modals
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [remindedMap, setRemindedMap] = useState<Record<string, boolean>>({});

  const handleSendReminder = async (req: MoneyRequest) => {
    if (!profile || !req.payer_id) return;
    triggerHaptic(ImpactStyle.Heavy);
    setRemindedMap((prev) => ({ ...prev, [req.id]: true }));

    await sendPaymentReminderMutation({
      requestId: req.id,
      payerId: req.payer_id,
      requesterName: profile.full_name || 'Your friend',
      amount: req.amount,
      note: req.note || req.category,
    });

    setTimeout(() => {
      setRemindedMap((prev) => ({ ...prev, [req.id]: false }));
    }, 30000);
  };

  // Add Member Modal
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [targetMemberInput, setTargetMemberInput] = useState('');
  const [addMemberStatus, setAddMemberStatus] = useState<string | null>(null);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Bill Scanner Modal
  const [billScannerOpen, setBillScannerOpen] = useState(false);

  // Payment Modal
  const [activePayRequest, setActivePayRequest] = useState<MoneyRequest | null>(null);

  // Fetch Sub-Channel Data
  const loadChannelData = useCallback(async (userId?: string) => {
    try {
      const data = await syncChannelLedger(channelId);
      if (data && data.channel) {
        setChannel(data.channel);
        setMembers(data.members || []);
        setRequests(data.requests || []);
        setMemberBalances(data.memberBalances || []);
        setSimplifiedTransfers(data.simplifiedTransfers || []);
      }
    } catch (e) {
      console.warn('Failed to load channel ledger', e);
    } finally {
      setIsLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    const userId = localStorage.getItem('splitpay_user_id');
    if (!userId) {
      router.push('/login');
      return;
    }

    // Load Profile
    syncUserProfile(userId).then((p) => {
      if (p) setProfile(p);
    });

    loadChannelData(userId);

    // 1. Auto-sync interval (every 3.5 seconds for instant multi-user updates)
    const interval = setInterval(() => {
      loadChannelData(userId);
    }, 3500);

    // 2. Window focus & visibility change (instant sync on app resume)
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadChannelData(userId);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // 3. Supabase Realtime Subscription for instantaneous ticket & member state synchronization
    const supabase = createClient();
    const channelSubscription = supabase
      .channel(`sub_channel_events_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'money_requests',
          filter: `sub_channel_id=eq.${channelId}`,
        },
        () => {
          loadChannelData(userId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
        },
        () => {
          loadChannelData(userId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sub_channels',
          filter: `id=eq.${channelId}`,
        },
        () => {
          loadChannelData(userId);
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(channelSubscription);
    };
  }, [channelId, router, loadChannelData]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedBorrowerId || !amountInput) return;
    triggerHaptic(ImpactStyle.Medium);
    setReqError(null);

    const amountNum = parseFloat(amountInput);
    if (isNaN(amountNum) || amountNum <= 0) {
      setReqError('Please enter a valid amount greater than ₹0');
      return;
    }

    try {
      const res = await createMoneyRequestMutation({
        sub_channel_id: channelId,
        requester_id: profile.id,
        payer_id: selectedBorrowerId,
        amount: amountNum,
        category: categoryInput,
        note: noteInput.trim() || null,
      });

      if (!res.success) {
        throw new Error(res.error || 'Failed to create request');
      }

      triggerHaptic(ImpactStyle.Heavy);
      setCreateReqOpen(false);
      setAmountInput('');
      setNoteInput('');
      setSelectedBorrowerId('');
      loadChannelData(profile.id);
    } catch (err: any) {
      setReqError(err.message || 'Error creating request');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !channel?.group_id || !targetMemberInput.trim()) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsAddingMember(true);
    setAddMemberStatus(null);

    try {
      const res = await addMemberByCodeMutation(
        channel.group_id,
        targetMemberInput.trim(),
        profile.id
      );

      if (!res.success) {
        throw new Error(res.error || 'Failed to add member');
      }

      triggerHaptic(ImpactStyle.Heavy);
      setAddMemberStatus(`Success: ${res.message}`);
      setTargetMemberInput('');
      loadChannelData(profile.id);
      setTimeout(() => {
        setAddMemberOpen(false);
        setAddMemberStatus(null);
      }, 1200);
    } catch (err: any) {
      setAddMemberStatus(`Error: ${err.message}`);
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleCopyInviteLink = () => {
    triggerHaptic(ImpactStyle.Light);
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleApprove = async (requestId: string) => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    // Optimistic UI update
    setRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'APPROVED_ACTIVE' } : r))
    );
    try {
      const res = await updateRequestStatusMutation(requestId, 'APPROVE', profile.id);
      if (res.success) {
        triggerHaptic(ImpactStyle.Heavy);
        loadChannelData(profile.id);
      }
    } catch (e) {
      console.warn('Approve error', e);
      loadChannelData(profile.id);
    }
  };

  const handleDeny = async (requestId: string) => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    // Optimistic UI update
    setRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'DENIED', deny_reason: 'Declined' } : r))
    );
    try {
      const res = await updateRequestStatusMutation(requestId, 'DENY', profile.id, {
        deny_reason: 'Declined by borrower',
      });
      if (res.success) {
        triggerHaptic(ImpactStyle.Heavy);
        loadChannelData(profile.id);
      }
    } catch (e) {
      console.warn('Deny error', e);
      loadChannelData(profile.id);
    }
  };

  const handleConfirmManualClose = async (requestId: string) => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    // Optimistic UI update
    setRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'SETTLED_DISABLED' } : r))
    );
    try {
      const res = await updateRequestStatusMutation(requestId, 'CONFIRM', profile.id);
      if (res.success) {
        triggerHaptic(ImpactStyle.Heavy);
        loadChannelData(profile.id);
      }
    } catch (e) {
      console.warn('Confirm settlement error', e);
      loadChannelData(profile.id);
    }
  };

  const handleToggleArchive = async () => {
    if (!channel) return;
    triggerHaptic(ImpactStyle.Medium);
    const updatedStatus = !channel.is_archived;
    const confirmed = confirm(
      updatedStatus
        ? 'Lock & archive this sub-channel? No further requests can be created.'
        : 'Reopen this sub-channel for active expenses?'
    );
    if (!confirmed) return;

    try {
      const res = await fetch('/api/sub-channels', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel_id: channel.id,
          is_archived: updatedStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setChannel((prev: any) => ({ ...prev, is_archived: updatedStatus }));
        return;
      }
    } catch {}

    try {
      const supabase = createClient();
      await supabase
        .from('sub_channels')
        .update({ is_archived: updatedStatus })
        .eq('id', channel.id);
      setChannel((prev: any) => ({ ...prev, is_archived: updatedStatus }));
    } catch (e) {
      console.warn(e);
    }
  };

  const getStatusBadge = (req: MoneyRequest) => {
    switch (req.status) {
      case 'PENDING_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <Clock className="w-3 h-3" /> Awaiting Borrower Approval
          </span>
        );
      case 'APPROVED_ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/10 text-blue-500 border border-blue-500/20">
            <CreditCard className="w-3 h-3" /> Active Ticket — Ready to Pay
          </span>
        );
      case 'DENIED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 text-red-500 border border-red-500/20">
            <X className="w-3 h-3" /> Declined by Borrower
          </span>
        );
      case 'MANUAL_APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-500 border border-purple-500/20">
            <ShieldCheck className="w-3 h-3" /> Cash Paid — Confirm Handshake
          </span>
        );
      case 'SETTLED_DISABLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <Check className="w-3 h-3" /> Settled & Disabled {req.utr_number ? `(UTR: ${req.utr_number})` : ''}
          </span>
        );
      default:
        return null;
    }
  };

  const eligibleBorrowers = members.filter((m) => m.id !== profile?.id);

  return (
    <div className="min-h-screen bg-background text-foreground pb-52 sm:pb-56">
      <Navbar profile={profile} />

      <main className="max-w-6xl mx-auto px-4 pt-4 sm:pt-6 space-y-5">
        {/* Navigation Bar Back */}
        <div className="flex items-center justify-between no-print">
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              router.push('/');
            }}
            className="flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                const uid = localStorage.getItem('splitpay_user_id');
                if (uid) loadChannelData(uid);
              }}
              title="Instant Live Sync"
              className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl border border-border bg-surface-subtle hover:bg-surface-elevated text-xs font-semibold text-foreground flex items-center gap-1 transition-colors active:scale-95"
            >
              <RotateCw className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              onClick={() => {
                if (channel) exportSubChannelCsv(channel.name, requests);
              }}
              title="Export CSV Statement"
              className="px-3 py-1.5 rounded-xl border border-border bg-surface-subtle hover:bg-surface-elevated text-xs font-semibold text-foreground flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-muted" /> CSV
            </button>
            <button
              onClick={triggerPrintStatement}
              title="Printable PDF Summary"
              className="px-3 py-1.5 rounded-xl border border-border bg-surface-subtle hover:bg-surface-elevated text-xs font-semibold text-foreground flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-muted" /> PDF
            </button>
          </div>
        </div>

        {/* Channel Header Banner */}
        <div className="p-6 rounded-3xl glass-panel border border-border shadow-apple flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-accent/10 text-accent font-bold">
                {channel?.group?.name || 'Master Group'}
              </span>
              {channel?.is_archived && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Archived & Locked
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-foreground flex items-center gap-1.5">
              <Hash className="w-7 h-7 text-accent" />
              {channel?.name}
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-1">
              {channel?.description || 'Sub-channel ledger with isolated balances'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto no-print">
            {/* Add Member Button in Channel Header */}
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                setAddMemberOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-foreground text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4 text-accent" />
              Add Member
            </button>

            <button
              onClick={() => setBillScannerOpen(true)}
              className="px-3.5 py-2.5 rounded-2xl border border-accent/30 bg-accent/10 hover:bg-accent/20 text-accent text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> AI Bill Scanner
            </button>

            {!channel?.is_archived && (
              <button
                onClick={() => setCreateReqOpen(true)}
                className="px-4 py-2.5 rounded-2xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 transition-all flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Request Money
              </button>
            )}

            <button
              onClick={handleToggleArchive}
              title={channel?.is_archived ? 'Unlock Channel' : 'Archive & Lock Channel'}
              className="p-2.5 rounded-2xl border border-border bg-surface-subtle hover:bg-surface-elevated text-muted hover:text-foreground"
            >
              {channel?.is_archived ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Group Members Bar — Streamlined Horizontal Row */}
        <div className="p-2.5 sm:p-3.5 rounded-2xl bg-surface border border-border shadow-xs flex items-center justify-between gap-2 overflow-hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider shrink-0 flex items-center gap-1 mr-1">
              <Users className="w-3.5 h-3.5 text-accent" />
              Members ({members.length}):
            </span>

            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-subtle border border-border text-[11px] shrink-0"
              >
                <div className="w-4 h-4 rounded-full bg-accent text-white font-bold text-[9px] flex items-center justify-center shrink-0">
                  {m.full_name ? m.full_name.charAt(0).toUpperCase() : 'U'}
                </div>
                <span className="font-semibold text-foreground truncate max-w-[100px]">
                  {m.full_name} {m.id === profile?.id ? '(You)' : ''}
                </span>
                <span className="text-[9px] font-mono text-muted bg-surface px-1 py-0.2 rounded border border-border/60">
                  {m.profile_code}
                </span>
              </div>
            ))}
          </div>

          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setAddMemberOpen(true);
            }}
            className="px-2.5 py-1 rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 text-accent text-[11px] font-bold flex items-center gap-1 shrink-0 transition-all active:scale-95"
          >
            <UserPlus className="w-3 h-3" />
            <span>Add</span>
          </button>
        </div>

        {/* Interactive Navigation Tabs: Magnified & Perfectly Balanced 3-Column Grid */}
        <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-surface border border-border shadow-md no-print">
          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setActiveTab('chat');
            }}
            className={`py-3 px-2 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'chat'
                ? 'shadow-md scale-[1.02]'
                : 'text-muted hover:text-foreground hover:bg-surface-subtle'
            }`}
            style={
              activeTab === 'chat'
                ? {
                    backgroundColor: preferences.accent,
                    color: activeTabTextColor,
                  }
                : undefined
            }
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">Chat</span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0"
              style={
                activeTab === 'chat'
                  ? {
                      backgroundColor:
                        activeTabTextColor === '#000000'
                          ? 'rgba(0, 0, 0, 0.15)'
                          : 'rgba(255, 255, 255, 0.25)',
                      color: activeTabTextColor,
                    }
                  : {
                      backgroundColor: 'rgba(16, 185, 129, 0.15)',
                      color: '#10B981',
                    }
              }
            >
              Live
            </span>
          </button>

          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setActiveTab('tickets');
            }}
            className={`py-3 px-2 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'tickets'
                ? 'shadow-md scale-[1.02]'
                : 'text-muted hover:text-foreground hover:bg-surface-subtle'
            }`}
            style={
              activeTab === 'tickets'
                ? {
                    backgroundColor: preferences.accent,
                    color: activeTabTextColor,
                  }
                : undefined
            }
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span className="truncate">Tickets</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0 ${
                activeTab === 'tickets' ? '' : 'bg-surface-elevated text-muted'
              }`}
              style={
                activeTab === 'tickets'
                  ? {
                      backgroundColor:
                        activeTabTextColor === '#000000'
                          ? 'rgba(0, 0, 0, 0.15)'
                          : 'rgba(255, 255, 255, 0.25)',
                      color: activeTabTextColor,
                    }
                  : undefined
              }
            >
              {requests.length}
            </span>
          </button>

          <button
            onClick={() => {
              triggerHaptic(ImpactStyle.Light);
              setActiveTab('balances');
            }}
            className={`py-3 px-2 sm:px-5 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-2 ${
              activeTab === 'balances'
                ? 'shadow-md scale-[1.02]'
                : 'text-muted hover:text-foreground hover:bg-surface-subtle'
            }`}
            style={
              activeTab === 'balances'
                ? {
                    backgroundColor: preferences.accent,
                    color: activeTabTextColor,
                  }
                : undefined
            }
          >
            <Scale className="w-4 h-4 shrink-0" />
            <span className="truncate">Balances</span>
            {simplifiedTransfers.length > 0 && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0 ${
                  activeTab === 'balances' ? '' : 'bg-emerald-500/20 text-emerald-400'
                }`}
                style={
                  activeTab === 'balances'
                    ? {
                        backgroundColor:
                          activeTabTextColor === '#000000'
                            ? 'rgba(0, 0, 0, 0.15)'
                            : 'rgba(255, 255, 255, 0.25)',
                        color: activeTabTextColor,
                      }
                    : undefined
                }
              >
                {simplifiedTransfers.length}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: GROUP CHAT & AUDIT FEED (10-DAY RETENTION) */}
        {activeTab === 'chat' && profile && (
          <GroupChatBox
            channelId={channelId}
            channelName={channel?.name || 'general'}
            currentProfile={profile}
            requests={requests}
            members={members}
            onRequestMoneyClick={() => setCreateReqOpen(true)}
            onScanBillClick={() => setBillScannerOpen(true)}
          />
        )}

        {/* TAB 2: EXPENSE TICKETS */}
        {activeTab === 'tickets' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-foreground">Targeted Expense Tickets</h2>
              <span className="text-xs text-muted font-medium">{requests.length} requests in #{channel?.name}</span>
            </div>

            {requests.length === 0 ? (
              <div className="p-10 rounded-3xl border border-dashed border-border bg-surface-subtle text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-accent/10 text-accent mx-auto flex items-center justify-center">
                  <Receipt className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-foreground">No payment tickets yet</h3>
                <p className="text-xs text-muted max-w-sm mx-auto">
                  Target a specific group member with an amount and note, or snap a bill to auto-split.
                </p>
                {!channel?.is_archived && (
                  <button
                    onClick={() => setCreateReqOpen(true)}
                    className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-semibold shadow hover:opacity-95"
                  >
                    Create Targeted Request
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => {
                  const isBorrower = profile?.id === req.payer_id;
                  const isCreditor = profile?.id === req.requester_id;

                  return (
                    <div
                      key={req.id}
                      className="p-4 sm:p-5 rounded-3xl bg-surface border border-border shadow-sm hover:shadow-apple transition-all space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-surface-subtle border border-border flex items-center justify-center font-bold text-accent text-base shrink-0">
                            ₹
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-extrabold text-foreground font-mono">
                                ₹{Number(req.amount).toFixed(2)}
                              </span>
                              <span className="text-xs text-muted font-medium">• {req.category}</span>
                            </div>
                            <p className="text-xs text-foreground font-medium mt-0.5">
                              {req.requester?.full_name} requested from{' '}
                              <span className="font-bold text-foreground">{req.payer?.full_name}</span>
                              {req.note ? `: "${req.note}"` : ''}
                            </p>
                          </div>
                        </div>

                        {/* State Machine Status Badge */}
                        <div className="shrink-0">{getStatusBadge(req)}</div>
                      </div>

                      {/* Action Gate based on Role and Status */}
                      <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 no-print">
                        <span className="text-[11px] text-muted">
                          Created {new Date(req.created_at).toLocaleDateString()} at{' '}
                          {new Date(req.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>

                        <div className="flex items-center gap-2">
                          {/* Borrower Actions when PENDING_APPROVAL */}
                          {isBorrower && req.status === 'PENDING_APPROVAL' && (
                            <>
                              <button
                                onClick={() => handleDeny(req.id)}
                                className="px-3 py-1.5 rounded-xl border border-danger/30 bg-danger-muted text-danger text-xs font-semibold hover:bg-danger/20 transition-colors"
                              >
                                Deny
                              </button>
                              <button
                                onClick={() => handleApprove(req.id)}
                                className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow hover:bg-emerald-700 transition-colors"
                              >
                                Approve
                              </button>
                            </>
                          )}

                          {/* Borrower Actions when APPROVED_ACTIVE: Launch UPI Payment Modal */}
                          {isBorrower && req.status === 'APPROVED_ACTIVE' && (
                            <button
                              onClick={() => {
                                triggerHaptic(ImpactStyle.Medium);
                                setActivePayRequest(req);
                              }}
                              className="px-4 py-1.5 rounded-xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 transition-all flex items-center gap-1.5"
                            >
                              <CreditCard className="w-3.5 h-3.5" /> Pay Now via UPI
                            </button>
                          )}

                          {/* Creditor/Requester Action: Bell Reminder Icon once Accepted (APPROVED_ACTIVE) */}
                          {isCreditor && req.status === 'APPROVED_ACTIVE' && (
                            <button
                              onClick={() => handleSendReminder(req)}
                              disabled={remindedMap[req.id]}
                              className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95 shadow-sm ${
                                remindedMap[req.id]
                                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                                  : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-500 hover:border-amber-500'
                              }`}
                              title={`Send payment reminder notification to ${req.payer?.full_name || 'borrower'}`}
                            >
                              <Bell className={`w-3.5 h-3.5 ${remindedMap[req.id] ? '' : 'animate-bounce'}`} />
                              <span>{remindedMap[req.id] ? 'Reminder Sent!' : 'Remind to Pay'}</span>
                            </button>
                          )}

                          {/* Creditor Actions when MANUAL_APPROVED: Confirm cash receipt */}
                          {isCreditor && req.status === 'MANUAL_APPROVED' && (
                            <button
                              onClick={() => handleConfirmManualClose(req.id)}
                              className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow hover:bg-emerald-700 transition-all flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" /> Confirm Cash Receipt & Lock
                            </button>
                          )}

                          {/* Settled ticket info */}
                          {req.status === 'SETTLED_DISABLED' && (
                            <div className="flex items-center gap-1 text-[11px] text-muted">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Settled & Permanent Locked</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SPLITWISE-STYLE BALANCES & DEBT SIMPLIFIER */}
        {activeTab === 'balances' && (
          <div className="space-y-4">
            {/* Top View Selector & Summary */}
            <div className="flex items-center justify-between gap-3 p-4 rounded-3xl bg-surface border border-border shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-2xl bg-emerald-500/10 text-emerald-500">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-foreground">Balances</h3>
                  <p className="text-[11px] text-muted">
                    {members.length} member{members.length === 1 ? '' : 's'} • {simplifiedTransfers.length} simplified transfer{simplifiedTransfers.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              {/* Sub-view switcher */}
              <div className="flex items-center p-1 bg-surface-subtle border border-border rounded-xl text-xs font-bold">
                <button
                  onClick={() => {
                    triggerHaptic(ImpactStyle.Light);
                    setBalanceSubView('members');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    balanceSubView === 'members'
                      ? 'bg-surface text-foreground shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  By Member
                </button>
                <button
                  onClick={() => {
                    triggerHaptic(ImpactStyle.Light);
                    setBalanceSubView('transfers');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    balanceSubView === 'transfers'
                      ? 'bg-surface text-foreground shadow-sm'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  Direct Transfers
                </button>
              </div>
            </div>

            {/* VIEW 1: Splitwise Member Balances (Matches native Splitwise screenshot) */}
            {balanceSubView === 'members' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-surface border border-border shadow-sm divide-y divide-border/60 overflow-hidden">
                  {(() => {
                    const allGroupMemberBalances = members.map((m) => {
                      const found = memberBalances.find((b) => b.userId === m.id);
                      return (
                        found || {
                          userId: m.id,
                          name: m.full_name,
                          profileCode: m.profile_code,
                          upiId: m.primary_upi_id,
                          avatarUrl: m.avatar_url,
                          netAmount: 0,
                        }
                      );
                    }).sort((a, b) => {
                      if (profile?.id && a.userId === profile.id) return -1;
                      if (profile?.id && b.userId === profile.id) return 1;
                      const aAbs = Math.abs(a.netAmount);
                      const bAbs = Math.abs(b.netAmount);
                      if (aAbs > 0.01 && bAbs <= 0.01) return -1;
                      if (bAbs > 0.01 && aAbs <= 0.01) return 1;
                      if (aAbs > 0.01 && bAbs > 0.01) return bAbs - aAbs;
                      return a.name.localeCompare(b.name);
                    });

                    return allGroupMemberBalances.map((b, idx) => {
                      const isExpanded = Boolean(expandedMemberIds[b.userId]);
                      const isSettled = Math.abs(b.netAmount) < 0.01;
                      const isDebtor = b.netAmount < -0.01;
                      const isCreditor = b.netAmount > 0.01;
                      const isMe = Boolean(profile?.id && profile.id === b.userId);

                      const userOwesTransfers = simplifiedTransfers.filter((st) => st.fromUserId === b.userId);
                      const userGetsBackTransfers = simplifiedTransfers.filter((st) => st.toUserId === b.userId);

                      return (
                        <div key={b.userId} className="p-4 transition-colors hover:bg-surface-subtle/40">
                          <div
                            onClick={() => toggleMemberExpanded(b.userId)}
                            className="flex items-center justify-between cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              {/* Splitwise Geometric Avatar */}
                              <div
                                className="w-11 h-11 rounded-full flex items-center justify-center text-white font-black text-sm shadow-inner shrink-0 overflow-hidden"
                                style={{
                                  background: b.avatarUrl ? 'transparent' : getAvatarBackground(b.name, idx),
                                }}
                              >
                                {b.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={b.avatarUrl} alt={b.name} className="w-full h-full object-cover" />
                                ) : (
                                  b.name.slice(0, 2).toUpperCase()
                                )}
                              </div>

                              {/* Member Status Line */}
                              <div className="min-w-0">
                                <div className="text-sm sm:text-base font-bold text-foreground truncate">
                                  {b.name} {isMe && <span className="text-xs font-normal text-muted">(You)</span>}
                                </div>
                                <div className="text-xs mt-0.5 font-medium">
                                  {isSettled ? (
                                    <span className="text-muted">is settled up</span>
                                  ) : isDebtor ? (
                                    <span>
                                      <span className="text-foreground">owes </span>
                                      <span className="text-amber-500 font-extrabold font-mono">
                                        ₹{Math.abs(b.netAmount).toFixed(2)}
                                      </span>
                                      <span className="text-foreground"> in total</span>
                                    </span>
                                  ) : (
                                    <span>
                                      <span className="text-foreground">gets back </span>
                                      <span className="text-emerald-500 font-extrabold font-mono">
                                        ₹{b.netAmount.toFixed(2)}
                                      </span>
                                      <span className="text-foreground"> in total</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Chevron Toggle */}
                            <div className="p-1 text-muted">
                              <ChevronDown
                                className={`w-5 h-5 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180 text-foreground' : ''
                                }`}
                              />
                            </div>
                          </div>

                          {/* Accordion Details */}
                          {isExpanded && (
                            <div className="mt-3.5 pt-3.5 border-t border-border/50 pl-14 pr-1 space-y-2.5 animate-fade-in">
                              {isSettled ? (
                                <p className="text-xs text-muted font-medium flex items-center gap-1.5 py-1">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  All debts are settled! No pending balances.
                                </p>
                              ) : (
                                <>
                                  {/* Debts this member owes */}
                                  {userOwesTransfers.map((st, i) => {
                                    const iAmDebtor = Boolean(profile?.id && st.fromUserId === profile.id);
                                    const iAmCreditor = Boolean(profile?.id && st.toUserId === profile.id);
                                    const targetReceiver = members.find((m) => m.id === st.toUserId);

                                    return (
                                      <div
                                        key={`owe-${i}`}
                                        className="p-3 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between gap-3 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-muted">
                                            {isMe ? 'You owe' : `${b.name} owes`}{' '}
                                            <strong className="text-foreground">{st.toName}</strong>
                                          </div>
                                          <div className="font-mono font-black text-amber-500 text-sm mt-0.5">
                                            ₹{st.amount.toFixed(2)}
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {iAmDebtor && profile && (
                                            <button
                                              onClick={() => {
                                                triggerHaptic(ImpactStyle.Medium);
                                                const recipient = targetReceiver || {
                                                  id: st.toUserId,
                                                  full_name: st.toName,
                                                  profile_code: st.toProfileCode,
                                                  primary_upi_id: st.toUpiId || '',
                                                };
                                                setActivePayRequest({
                                                  id: `settle-${st.fromUserId}-${st.toUserId}-${Date.now()}`,
                                                  sub_channel_id: channelId,
                                                  requester_id: st.toUserId,
                                                  payer_id: profile.id,
                                                  amount: st.amount,
                                                  status: 'APPROVED_ACTIVE',
                                                  note: `Settling debt to ${st.toName}`,
                                                  category: 'Settlement',
                                                  deny_reason: null,
                                                  is_paying_lock: null,
                                                  utr_number: null,
                                                  payment_proof_url: null,
                                                  verification_metadata: {},
                                                  settled_at: null,
                                                  created_at: new Date().toISOString(),
                                                  updated_at: new Date().toISOString(),
                                                  requester: recipient as any,
                                                  payer: profile as any,
                                                });
                                              }}
                                              className="px-3 py-1.5 rounded-xl bg-accent hover:brightness-110 active:scale-95 text-accent-foreground font-black text-xs flex items-center gap-1 transition-all shadow"
                                            >
                                              <Zap className="w-3.5 h-3.5 fill-current" />
                                              <span>Settle</span>
                                            </button>
                                          )}

                                          {iAmCreditor && (
                                            <button
                                              onClick={() => {
                                                triggerHaptic(ImpactStyle.Light);
                                                const targetReq = requests.find(
                                                  (r) => r.payer_id === st.fromUserId && r.status === 'APPROVED_ACTIVE'
                                                );
                                                if (targetReq) handleSendReminder(targetReq);
                                                else alert(`Reminder sent to ${st.fromName}!`);
                                              }}
                                              className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-500 font-bold text-xs flex items-center gap-1 transition-all"
                                            >
                                              <Bell className="w-3.5 h-3.5" />
                                              <span>Remind</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}

                                  {/* Debts owed to this member */}
                                  {userGetsBackTransfers.map((st, i) => {
                                    const iAmDebtor = Boolean(profile?.id && st.fromUserId === profile.id);
                                    const targetReceiver = members.find((m) => m.id === st.toUserId);

                                    return (
                                      <div
                                        key={`back-${i}`}
                                        className="p-3 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between gap-3 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-muted">
                                            {isMe ? 'You get back' : `${b.name} gets back`}{' '}
                                            <span className="text-muted">from </span>
                                            <strong className="text-foreground">{st.fromName}</strong>
                                          </div>
                                          <div className="font-mono font-black text-emerald-500 text-sm mt-0.5">
                                            ₹{st.amount.toFixed(2)}
                                          </div>
                                        </div>

                                        {iAmDebtor && profile && (
                                          <button
                                            onClick={() => {
                                              triggerHaptic(ImpactStyle.Medium);
                                              const recipient = targetReceiver || {
                                                id: st.toUserId,
                                                full_name: st.toName,
                                                profile_code: st.toProfileCode,
                                                primary_upi_id: st.toUpiId || '',
                                              };
                                              setActivePayRequest({
                                                id: `settle-${st.fromUserId}-${st.toUserId}-${Date.now()}`,
                                                sub_channel_id: channelId,
                                                requester_id: st.toUserId,
                                                payer_id: profile.id,
                                                amount: st.amount,
                                                status: 'APPROVED_ACTIVE',
                                                note: `Settling debt to ${st.toName}`,
                                                category: 'Settlement',
                                                deny_reason: null,
                                                is_paying_lock: null,
                                                utr_number: null,
                                                payment_proof_url: null,
                                                verification_metadata: {},
                                                settled_at: null,
                                                created_at: new Date().toISOString(),
                                                updated_at: new Date().toISOString(),
                                                requester: recipient as any,
                                                payer: profile as any,
                                              });
                                            }}
                                            className="px-3 py-1.5 rounded-xl bg-accent hover:brightness-110 active:scale-95 text-accent-foreground font-black text-xs flex items-center gap-1 transition-all shadow"
                                          >
                                            <Zap className="w-3.5 h-3.5 fill-current" />
                                            <span>Settle</span>
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Splitwise Bottom Banner */}
                <div className="flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-surface-subtle border border-border text-xs text-muted font-medium mx-auto max-w-fit shadow-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Simplify debts is turned on in this group.</span>
                </div>
              </div>
            )}

            {/* VIEW 2: Direct Simplified Transfers Graph */}
            {balanceSubView === 'transfers' && (
              <div className="space-y-4">
                {simplifiedTransfers.length > 0 ? (
                  <div className="p-5 rounded-3xl bg-surface border border-border shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-500">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-foreground">Smart Debt Simplifier</h3>
                          <p className="text-[11px] text-muted">
                            Minimizes transfers across all members down to{' '}
                            <span className="font-bold text-foreground">{simplifiedTransfers.length} direct transfers</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                      {simplifiedTransfers.map((st, i) => {
                        const isMyDebt = Boolean(profile?.id && st.fromUserId === profile.id);
                        const receiverProfile = members.find((m) => m.id === st.toUserId);

                        return (
                          <div
                            key={i}
                            className={`p-3 rounded-2xl border text-xs flex items-center justify-between transition-all ${
                              isMyDebt
                                ? 'bg-accent/10 border-accent/40 shadow-sm'
                                : 'bg-surface-subtle border-border'
                            }`}
                          >
                            <div className="truncate mr-2 min-w-0">
                              <span className="font-bold text-foreground block truncate">
                                {isMyDebt ? 'You' : st.fromName}
                              </span>
                              <span className="text-[10px] text-muted font-mono">{st.fromProfileCode}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-accent font-bold font-mono shrink-0 px-1">
                              <ArrowRight className="w-3.5 h-3.5" />
                              <span>₹{st.amount.toFixed(2)}</span>
                            </div>
                            <div className="flex items-center gap-2 truncate ml-2">
                              <div className="text-right truncate min-w-0">
                                <span className="font-bold text-foreground block truncate">{st.toName}</span>
                                <span className="text-[10px] text-muted font-mono">{st.toProfileCode}</span>
                              </div>
                              {isMyDebt && profile && (
                                <button
                                  onClick={() => {
                                    triggerHaptic(ImpactStyle.Medium);
                                    const targetRecipient = receiverProfile || {
                                      id: st.toUserId,
                                      full_name: st.toName,
                                      profile_code: st.toProfileCode,
                                      primary_upi_id: st.toUpiId || '',
                                    };
                                    setActivePayRequest({
                                      id: `settle-${st.fromUserId}-${st.toUserId}-${Date.now()}`,
                                      sub_channel_id: channelId,
                                      requester_id: st.toUserId,
                                      payer_id: profile.id,
                                      amount: st.amount,
                                      status: 'APPROVED_ACTIVE',
                                      note: `Settling debt to ${st.toName}`,
                                      category: 'Settlement',
                                      deny_reason: null,
                                      is_paying_lock: null,
                                      utr_number: null,
                                      payment_proof_url: null,
                                      verification_metadata: {},
                                      settled_at: null,
                                      created_at: new Date().toISOString(),
                                      updated_at: new Date().toISOString(),
                                      requester: targetRecipient as any,
                                      payer: profile as any,
                                    });
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-accent hover:brightness-110 active:scale-95 text-accent-foreground font-black text-[11px] flex items-center gap-1 transition-all shadow shrink-0"
                                >
                                  <Zap className="w-3 h-3 fill-current" />
                                  <span>Pay</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-10 rounded-3xl border border-dashed border-border bg-surface-subtle text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 mx-auto flex items-center justify-center">
                      <TrendingUp className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground">All Balances Settled</h3>
                    <p className="text-xs text-muted max-w-sm mx-auto">
                      No pending debts across group members in this sub-channel!
                    </p>
                  </div>
                )}

                {/* Splitwise Bottom Banner */}
                <div className="flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-surface-subtle border border-border text-xs text-muted font-medium mx-auto max-w-fit shadow-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Simplify debts is turned on in this group.</span>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Add Member Modal */}
      {addMemberOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in no-print">
          <div className="w-full max-w-md rounded-3xl bg-surface border border-border p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-accent/10 text-accent">
                  <UserPlus className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-foreground text-base">Add Friends to {channel?.group?.name}</h3>
              </div>
              <button
                onClick={() => {
                  setAddMemberOpen(false);
                  setAddMemberStatus(null);
                }}
                className="p-1.5 rounded-full hover:bg-surface-subtle text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addMemberStatus && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                  addMemberStatus.startsWith('Success')
                    ? 'bg-success-muted text-success border-success/30'
                    : 'bg-danger-muted text-danger border-danger/30'
                }`}
              >
                {addMemberStatus.startsWith('Success') ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{addMemberStatus}</span>
              </div>
            )}

            {/* Input Form for Friends */}
            <form onSubmit={handleAddMember} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Profile Code, Email, or Username
                </label>
                <input
                  type="text"
                  required
                  value={targetMemberInput}
                  onChange={(e) => setTargetMemberInput(e.target.value)}
                  placeholder="e.g. PRN-ROHN, rohan@example.com, or rohan_s"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <button
                type="submit"
                disabled={isAddingMember || !targetMemberInput.trim()}
                className="w-full py-2.5 rounded-xl bg-surface-elevated border border-border hover:bg-surface-subtle text-foreground text-xs font-bold transition-all disabled:opacity-50"
              >
                Add Friend to Group
              </button>
            </form>

            {/* Copy Invite Link */}
            <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
              <span className="text-muted">Share invite link:</span>
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="font-bold text-accent hover:underline flex items-center gap-1"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied!' : 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Targeted Request Modal */}
      {createReqOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in no-print">
          <div className="w-full max-w-md rounded-3xl bg-surface border border-border p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-foreground text-base">Create Targeted Request</h3>
              <button
                onClick={() => setCreateReqOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-subtle text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reqError && (
              <div className="p-3 rounded-xl bg-danger-muted text-danger border border-danger/30 text-xs font-medium">
                {reqError}
              </div>
            )}

            {eligibleBorrowers.length === 0 ? (
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center space-y-3">
                <Users className="w-8 h-8 text-amber-500 mx-auto" />
                <h4 className="text-sm font-bold text-foreground">You are the only member in this group!</h4>
                <p className="text-xs text-muted">
                  To request money, you need at least one friend in this group. You can add real friends with their Profile Code or add 3 test roommates with 1 tap.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCreateReqOpen(false);
                    setAddMemberOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95"
                >
                  <UserPlus className="w-3.5 h-3.5 inline mr-1.5" />
                  + Add Members to Group
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateRequest} className="space-y-3.5">
                {/* Borrower Selection */}
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Select Borrower (Targeted Member)
                  </label>
                  <select
                    required
                    value={selectedBorrowerId}
                    onChange={(e) => setSelectedBorrowerId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    <option value="">Choose a group member...</option>
                    {eligibleBorrowers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.profile_code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Amount */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-foreground">Amount (₹)</label>
                    <CalculatorTriggerButton
                      onClick={() => setCalcOpen(true)}
                      label="Calc"
                      size="sm"
                    />
                  </div>
                  <div className="flex items-center rounded-xl border border-border bg-surface-subtle focus-within:ring-2 focus-within:ring-accent overflow-hidden">
                    <span className="px-3 py-2.5 text-xs font-bold text-muted bg-surface-elevated border-r border-border">
                      ₹
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="e.g. 450.00"
                      className="w-full px-3 py-2.5 text-sm font-bold bg-transparent border-0 focus:outline-none text-foreground font-mono"
                    />
                  </div>
                </div>

                {/* Category */}
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">Category</label>
                  <select
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-surface-subtle text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                  >
                    <option value="Food & Dining">Food & Dining</option>
                    <option value="Travel & Taxi">Travel & Taxi</option>
                    <option value="Groceries">Groceries</option>
                    <option value="Hostel / Rent">Hostel / Rent</option>
                    <option value="Entertainment">Entertainment</option>
                    <option value="General">General</option>
                  </select>
                </div>

                {/* Note */}
                <div>
                  <label className="text-xs font-semibold text-foreground mb-1 block">
                    Note / Item Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="e.g. Butter Naan & Paneer split"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-surface-subtle text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!selectedBorrowerId || !amountInput}
                  className="w-full py-3 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 disabled:opacity-50 transition-all"
                >
                  Create Request & Send to Group
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {activePayRequest && profile && (
        <PaymentModal
          request={activePayRequest}
          currentUser={profile}
          isOpen={Boolean(activePayRequest)}
          onClose={() => setActivePayRequest(null)}
          onSuccess={() => {
            if (profile) loadChannelData(profile.id);
          }}
        />
      )}

      {/* AI Itemized Bill Scanner Modal */}
      {billScannerOpen && profile && (
        <BillScannerModal
          subChannelId={channelId}
          members={members}
          currentUserId={profile.id}
          isOpen={billScannerOpen}
          onClose={() => setBillScannerOpen(false)}
          onRequestsCreated={() => {
            loadChannelData(profile.id);
          }}
        />
      )}

      {/* Fingertip Quick Split Calculator for Request Creation */}
      <QuickCalculator
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        initialValue={amountInput}
        onApplyResult={(val) => {
          setAmountInput(val.toString());
        }}
        title="Split & Expense Calculator"
      />

      {/* Curved Modern Bottom Navigation Bar */}
      <BottomNav
        profile={profile}
        onOpenFriends={() => setFriendsOpen(true)}
        onOpenRemind={() => setRemindersOpen(true)}
        onOpenCalc={() => setCalcOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        pendingCount={
          requests.filter(
            (r) =>
              (r.requester_id === profile?.id || r.payer_id === profile?.id) &&
              (r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED_ACTIVE')
          ).length
        }
      />

      {/* Reminders & Pending Settlements Modal */}
      {profile && (
        <RemindersModal
          isOpen={remindersOpen}
          onClose={() => setRemindersOpen(false)}
          currentUserId={profile.id}
          currentUserProfile={profile}
          onOpenPay={(req) => {
            setRemindersOpen(false);
            setActivePayRequest(req);
          }}
          onRequestUpdated={() => {
            if (profile?.id) loadChannelData(profile.id);
          }}
        />
      )}

      {/* Friends & UPI Directory Modal */}
      {profile && (
        <FriendsDirectoryModal
          isOpen={friendsOpen}
          onClose={() => setFriendsOpen(false)}
          currentUserId={profile.id}
        />
      )}

      {/* Profile & Settings Drawer */}
      <ProfileDrawer
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        onOpenTheme={() => {
          setProfileOpen(false);
          setThemeOpen(true);
        }}
        onOpenCalc={() => {
          setProfileOpen(false);
          setCalcOpen(true);
        }}
        onProfileUpdated={(updated) => setProfile(updated)}
      />

      {/* Theme Studio Modal */}
      <ThemeCustomizer
        isOpen={themeOpen}
        onClose={() => setThemeOpen(false)}
      />

      {/* Global Push & In-App Pop-up Notification Watcher */}
      <NotificationWatcher currentUserId={profile?.id} />
    </div>
  );
}
