'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { BottomNav } from '@/components/BottomNav';
import { RemindersModal } from '@/components/RemindersModal';
import { FriendsDirectoryModal } from '@/components/FriendsDirectoryModal';
import { ProfileDrawer } from '@/components/ProfileDrawer';
import { ThemeCustomizer } from '@/components/ThemeCustomizer';
import { QuickCalculator } from '@/components/QuickCalculator';
import { FinGeniAssistant } from '@/components/FinGeniAssistant';
import { PaymentModal } from '@/components/PaymentModal';
import { NotificationWatcher } from '@/components/NotificationWatcher';
import { Profile, Group, MoneyRequest, NotificationItem } from '@/types/database';
import { useTheme } from '@/context/ThemeContext';
import { createClient } from '@/lib/supabase/client';
import {
  Users,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle,
  Clock,
  ChevronRight,
  Check,
  X,
  CreditCard,
  Hash,
  Sparkles,
  ShieldAlert,
  RotateCw,
  Bell,
  Scale,
  AlertCircle,
} from 'lucide-react';
import { ImpactStyle } from '@capacitor/haptics';
import {
  syncUserProfile,
  syncUserGroups,
  syncSubChannelsForGroup,
  syncUserPendingAndOwedRequests,
  createNewGroupMutation,
  addMemberByCodeMutation,
  updateRequestStatusMutation,
} from '@/lib/api-sync';
import { sendPaymentReminderMutation } from '@/lib/notifications';

export default function DashboardPage() {
  const router = useRouter();
  const { triggerHaptic } = useTheme();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [pendingRequests, setPendingRequests] = useState<MoneyRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [targetProfileCode, setTargetProfileCode] = useState('');
  const [addMemberStatus, setAddMemberStatus] = useState<string | null>(null);

  // Active payment modal
  const [activePayRequest, setActivePayRequest] = useState<MoneyRequest | null>(null);

  // Notifications modal
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [openingGroupId, setOpeningGroupId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Bottom Navigation modals
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [remindedMap, setRemindedMap] = useState<Record<string, boolean>>({});

  const refreshAll = useCallback(
    async (userId: string, manual = false) => {
      if (manual) {
        setIsRefreshing(true);
        triggerHaptic(ImpactStyle.Light);
      }
      try {
        const [p, grps, pending] = await Promise.all([
          syncUserProfile(userId),
          syncUserGroups(userId),
          syncUserPendingAndOwedRequests(userId),
        ]);
        if (p) setProfile(p);
        if (grps) setGroups(grps);
        if (pending) setPendingRequests(pending);
      } catch (e) {
        console.warn('Dashboard sync error', e);
      } finally {
        setIsLoading(false);
        if (manual) {
          setTimeout(() => setIsRefreshing(false), 500);
        }
      }
    },
    [triggerHaptic]
  );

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

  useEffect(() => {
    const userId = localStorage.getItem('splitpay_user_id');
    if (!userId) {
      router.push('/login');
      return;
    }

    // Load cached profile immediately for instantaneous daily opening
    const cachedProfile = localStorage.getItem('splitpay_user_profile');
    if (cachedProfile) {
      try {
        setProfile(JSON.parse(cachedProfile));
      } catch {}
    }

    const cachedGroups = localStorage.getItem('splitpay_user_groups');
    if (cachedGroups) {
      try {
        setGroups(JSON.parse(cachedGroups));
      } catch {}
    }

    // Initial sync
    refreshAll(userId, false);

    // 1. Auto-sync interval (every 4 seconds for instant cross-device updates)
    const interval = setInterval(() => {
      refreshAll(userId, false);
    }, 4000);

    // 2. Window focus & visibility change (instant sync on app resume)
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        refreshAll(userId, false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // 3. Supabase Realtime Subscription for instantaneous membership updates
    const supabase = createClient();
    const groupMemberSub = supabase
      .channel(`dashboard_realtime_${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
        },
        () => {
          refreshAll(userId, false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'groups',
        },
        () => {
          refreshAll(userId, false);
        }
      )
      .subscribe();

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(groupMemberSub);
    };
  }, [router, refreshAll]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || !profile) return;
    triggerHaptic(ImpactStyle.Medium);
    setIsCreatingGroup(true);
    setCreateGroupError(null);

    try {
      const res = await createNewGroupMutation(newGroupName.trim(), newGroupDesc.trim() || null, profile.id);
      if (res.success && res.group) {
        setGroups((prev) => [res.group, ...prev]);
        setCreateGroupOpen(false);
        setNewGroupName('');
        setNewGroupDesc('');
        triggerHaptic(ImpactStyle.Heavy);
        await refreshAll(profile.id);
        if (res.group.default_channel_id) {
          router.push(`/channel?id=${res.group.default_channel_id}`);
        }
      } else {
        setCreateGroupError(res.error || 'Failed to create group. Please try again.');
        triggerHaptic(ImpactStyle.Heavy);
      }
    } catch (err: any) {
      console.error(err);
      setCreateGroupError(err.message || 'Error creating group');
      triggerHaptic(ImpactStyle.Heavy);
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleAddMemberByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProfileCode.trim() || !selectedGroupId || !profile) return;
    triggerHaptic(ImpactStyle.Medium);
    setAddMemberStatus(null);

    try {
      const res = await addMemberByCodeMutation(selectedGroupId, targetProfileCode.trim(), profile.id);
      if (res.success) {
        setAddMemberStatus(res.message || 'Member added successfully');
        triggerHaptic(ImpactStyle.Heavy);
        setTimeout(() => {
          setAddMemberOpen(false);
          setTargetProfileCode('');
          setAddMemberStatus(null);
        }, 1200);
      } else {
        setAddMemberStatus(`Error: ${res.error}`);
        triggerHaptic(ImpactStyle.Heavy);
      }
    } catch (err: any) {
      setAddMemberStatus(err.message || 'Failed to add member');
    }
  };

  const handleApproveRequest = async (requestId: string) => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    try {
      const res = await updateRequestStatusMutation(requestId, 'APPROVE', profile.id);
      if (res.success && res.request) {
        setPendingRequests((prev) =>
          prev.map((r) => (r.id === requestId ? res.request : r))
        );
        triggerHaptic(ImpactStyle.Heavy);
      }
    } catch (err) {
      console.warn(err);
    }
  };

  const handleDenyRequest = async (requestId: string) => {
    if (!profile) return;
    triggerHaptic(ImpactStyle.Medium);
    try {
      const res = await updateRequestStatusMutation(requestId, 'DENY', profile.id);
      if (res.success) {
        setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
      }
    } catch (err) {
      console.warn(err);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-52">
      <Navbar
        profile={profile}
        unreadCount={notifications.filter((n) => !n.is_read).length}
        onNotificationsClick={() => setNotifDrawerOpen(true)}
      />

      <main className="max-w-6xl mx-auto px-4 pt-4 sm:pt-6 space-y-6">
        {/* Welcome & Identity Hero */}
        <div className="p-6 sm:p-7 rounded-3xl glass-panel border border-border shadow-apple flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-accent/15 text-accent uppercase tracking-wider">
                SplitPay Workspace
              </span>
              {profile?.profile_code && (
                <span className="text-xs font-mono font-bold text-foreground bg-surface-subtle px-2.5 py-1 rounded-full border border-border">
                  {profile.profile_code}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-foreground tracking-tight">
              Hello, {profile?.full_name ? profile.full_name.split(' ')[0] : 'there'}
            </h1>
            <p className="text-sm sm:text-base text-muted font-medium">
              UPI Handle:{' '}
              <span className="font-mono font-bold text-foreground">
                {profile?.primary_upi_id || 'Not set'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={() => {
                triggerHaptic(ImpactStyle.Light);
                setCreateGroupOpen(true);
              }}
              className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-accent text-white text-sm font-extrabold shadow-lg hover:opacity-95 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              New Master Group
            </button>
          </div>
        </div>

        {/* Pending Settlements & Reminders Banner */}
        {pendingRequests.length > 0 && (
          <div className="p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-md space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-amber-500/15 text-amber-500">
                  <Bell className="w-4 h-4 animate-bounce" />
                </div>
                <h3 className="font-extrabold text-foreground text-sm sm:text-base">
                  Pending Settlements & Reminders
                </h3>
              </div>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                {pendingRequests.length} Active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingRequests.map((req) => {
                const isRequester = req.requester_id === profile?.id;
                const isPayer = req.payer_id === profile?.id;
                const counterPartyName = isRequester
                  ? req.payer?.full_name || 'Borrower'
                  : req.requester?.full_name || 'Lender';

                return (
                  <div
                    key={req.id}
                    className="p-3.5 sm:p-4 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="font-extrabold text-foreground text-sm truncate">
                          {counterPartyName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                            req.status === 'APPROVED_ACTIVE'
                              ? 'bg-blue-500/15 text-blue-500 border-blue-500/30'
                              : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                          }`}
                        >
                          {req.status === 'APPROVED_ACTIVE' ? 'Accepted — Ready to Pay' : 'Awaiting Approval'}
                        </span>
                      </div>
                      <p className="text-xs text-muted truncate">
                        {isRequester ? 'You asked' : 'Asked you'} ₹{Number(req.amount).toFixed(2)} for &ldquo;{req.note || req.category}&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Payer Actions */}
                      {isPayer && req.status === 'PENDING_APPROVAL' && (
                        <>
                          <button
                            onClick={() => handleDenyRequest(req.id)}
                            className="px-2.5 py-1.5 rounded-xl border border-danger/30 text-danger text-xs font-bold hover:bg-danger/10 transition-colors"
                          >
                            Deny
                          </button>
                          <button
                            onClick={() => handleApproveRequest(req.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow hover:bg-emerald-700 transition-colors"
                          >
                            Approve
                          </button>
                        </>
                      )}

                      {isPayer && req.status === 'APPROVED_ACTIVE' && (
                        <button
                          onClick={() => setActivePayRequest(req)}
                          className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold shadow-md hover:opacity-95 transition-all flex items-center gap-1.5 active:scale-95"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Pay ₹{req.amount}</span>
                        </button>
                      )}

                      {/* Requester Action: ONLY WHEN ACCEPTED (APPROVED_ACTIVE), THE BELL ICON APPEARS */}
                      {isRequester && req.status === 'APPROVED_ACTIVE' && (
                        <button
                          onClick={() => handleSendReminder(req)}
                          disabled={remindedMap[req.id]}
                          className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all shadow-sm active:scale-95 ${
                            remindedMap[req.id]
                              ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                              : 'bg-amber-500 text-black hover:bg-amber-400 border-amber-400'
                          }`}
                          title={`Send notification reminder to ${counterPartyName}`}
                        >
                          <Bell className={`w-3.5 h-3.5 ${remindedMap[req.id] ? '' : 'animate-bounce'}`} />
                          <span>{remindedMap[req.id] ? 'Sent!' : 'Remind'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Master Groups Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-foreground">Master Groups & Sub-Channels</h2>
              <p className="text-xs sm:text-sm text-muted font-medium">Scoped expense ledgers with isolated balances</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const uid = localStorage.getItem('splitpay_user_id');
                  if (uid) refreshAll(uid, true);
                }}
                title="Instant Live Sync"
                className="px-3 py-1.5 rounded-full border border-border bg-surface-subtle hover:bg-surface-elevated text-xs font-bold text-muted hover:text-foreground flex items-center gap-1.5 transition-all active:scale-95"
              >
                <RotateCw className={`w-3.5 h-3.5 text-emerald-500 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Syncing...' : 'Live Sync'}</span>
              </button>
              <button
                onClick={() => setCreateGroupOpen(true)}
                className="text-xs sm:text-sm font-bold text-accent hover:underline flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Create Group
              </button>
            </div>
          </div>

          {groups.length === 0 && !isLoading ? (
            <div className="p-8 sm:p-10 rounded-3xl border border-dashed border-border bg-surface-subtle text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-accent/10 text-accent mx-auto flex items-center justify-center">
                <Users className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">No groups yet</h3>
                <p className="text-xs sm:text-sm text-muted max-w-sm mx-auto mt-1">
                  Create a permanent master group (e.g. &ldquo;Hostel Room 302&rdquo; or &ldquo;Puri Trip&rdquo;) and add friends instantly using their Constant Profile Code.
                </p>
              </div>
              <button
                onClick={() => setCreateGroupOpen(true)}
                className="px-5 py-2.5 rounded-2xl bg-accent text-white text-xs sm:text-sm font-bold shadow hover:opacity-95"
              >
                Create Your First Group
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {groups.map((group) => (
                <div
                  key={group.id}
                  className="p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-sm hover:shadow-apple hover:border-accent/30 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-accent/20 to-purple-500/20 text-accent font-black flex items-center justify-center text-base border border-border">
                        {group.name.charAt(0).toUpperCase()}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedGroupId(group.id);
                          setAddMemberOpen(true);
                        }}
                        title="Add Member by Code"
                        className="px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-elevated border border-border text-xs font-bold text-muted hover:text-foreground flex items-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <Plus className="w-3.5 h-3.5 text-accent stroke-[2.5]" />
                        Add Member
                      </button>
                    </div>

                    <h3 className="font-black text-foreground text-lg sm:text-xl tracking-tight">{group.name}</h3>
                    <p className="text-xs sm:text-sm text-muted line-clamp-2 mt-1 font-medium">
                      {group.description || 'General expenses and ledger'}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-border flex items-center justify-between gap-2">
                    <button
                      disabled={openingGroupId === group.id}
                      onClick={async (e) => {
                        e.stopPropagation();
                        triggerHaptic(ImpactStyle.Light);
                        setOpeningGroupId(group.id);
                        try {
                          const channels = await syncSubChannelsForGroup(group.id);
                          if (channels && channels.length > 0) {
                            router.push(`/channel?id=${channels[0].id}&tab=balances`);
                          } else {
                            alert('No sub-channel found for this group.');
                            setOpeningGroupId(null);
                          }
                        } catch (err) {
                          console.warn('Failed to open balances', err);
                          setOpeningGroupId(null);
                        }
                      }}
                      className="px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-elevated border border-border text-xs font-bold text-foreground flex items-center gap-1.5 active:scale-95 transition-all"
                    >
                      <Scale className="w-3.5 h-3.5 text-accent" />
                      <span>Balances</span>
                    </button>

                    <button
                      disabled={openingGroupId === group.id}
                      onClick={async () => {
                        triggerHaptic(ImpactStyle.Light);
                        setOpeningGroupId(group.id);
                        try {
                          const channels = await syncSubChannelsForGroup(group.id);
                          if (channels && channels.length > 0) {
                            router.push(`/channel?id=${channels[0].id}`);
                          } else {
                            alert('No sub-channel found for this group.');
                            setOpeningGroupId(null);
                          }
                        } catch (err) {
                          console.warn('Failed to open ledger', err);
                          setOpeningGroupId(null);
                        }
                      }}
                      className="text-xs sm:text-sm font-extrabold text-accent hover:underline flex items-center gap-1 disabled:opacity-50"
                    >
                      {openingGroupId === group.id ? (
                        <span>Opening...</span>
                      ) : (
                        <>
                          <span>Open Ledger</span>
                          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Create Group Modal */}
      {createGroupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-surface border border-border p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-foreground text-base">Create Master Group</h3>
              <button
                onClick={() => setCreateGroupOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-subtle text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="space-y-3">
              {createGroupError && (
                <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createGroupError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">Group Name</label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Hostel Room 302, Puri Trip 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Description (Optional)
                </label>
                <textarea
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="What is this group for?"
                  rows={2}
                  className="w-full px-3.5 py-2 rounded-xl border border-border bg-surface-subtle text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              <button
                type="submit"
                disabled={!newGroupName.trim() || isCreatingGroup}
                className="w-full py-3 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                {isCreatingGroup ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    <span>Creating Group...</span>
                  </>
                ) : (
                  <span>Create Group & Sub-Channels</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Member by Profile Code Modal */}
      {addMemberOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-surface border border-border p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="font-bold text-foreground text-base">Add Member by Profile Code</h3>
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
              <div className="p-3 rounded-xl bg-surface-subtle border border-border text-xs font-medium">
                {addMemberStatus}
              </div>
            )}

            <form onSubmit={handleAddMemberByCode} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground mb-1 block">
                  Profile Code, Email, or Username
                </label>
                <input
                  type="text"
                  required
                  value={targetProfileCode}
                  onChange={(e) => setTargetProfileCode(e.target.value)}
                  placeholder="e.g. PRN-0D3A, friend@example.com, or username"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface-subtle text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent"
                />
                <p className="text-[11px] text-muted mt-1">
                  Enter your friend&apos;s Constant Profile Code (PRN-XXXX), verified email, or username.
                </p>
              </div>

              <button
                type="submit"
                disabled={!targetProfileCode.trim()}
                className="w-full py-3 rounded-xl bg-accent text-white text-xs font-bold shadow hover:opacity-95 disabled:opacity-50 transition-all"
              >
                Add Friend to Group
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal if active */}
      {activePayRequest && profile && (
        <PaymentModal
          request={activePayRequest}
          currentUser={profile}
          isOpen={Boolean(activePayRequest)}
          onClose={() => setActivePayRequest(null)}
          onSuccess={(updated) => {
            setPendingRequests((prev) => prev.filter((r) => r.id !== updated.id));
          }}
        />
      )}

      {/* Modern Curved Bottom Navigation Bar */}
      <BottomNav
        profile={profile}
        onOpenFriends={() => setFriendsOpen(true)}
        onOpenRemind={() => setRemindersOpen(true)}
        onOpenCalc={() => setCalcOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        pendingCount={pendingRequests.length}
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
            const uid = localStorage.getItem('splitpay_user_id');
            if (uid) refreshAll(uid, true);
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

      {/* User Profile & Settings Drawer */}
      <ProfileDrawer
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        onOpenTheme={() => setThemeOpen(true)}
        onOpenCalc={() => setCalcOpen(true)}
        onProfileUpdated={(updated) => setProfile(updated)}
      />

      {/* Theme Studio Drawer Modal */}
      <ThemeCustomizer isOpen={themeOpen} onClose={() => setThemeOpen(false)} />

      {/* Quick Split Calculator */}
      <QuickCalculator isOpen={calcOpen} onClose={() => setCalcOpen(false)} />

      {/* Global Push & In-App Pop-up Notification Watcher */}
      <NotificationWatcher currentUserId={profile?.id} />

      {/* Floating FinGeni Assistant (Round flowing button above Profile section) */}
      <FinGeniAssistant profile={profile} pendingRequests={pendingRequests} />
    </div>
  );
}

