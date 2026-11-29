// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌‌​​‌​‌​​‌‌‌​​‌​​​​‌‌​​‌​​​​​​‌​​​‌​‌​‌​​‌‌‌​​‌​​​‌‌‌​‌​​‌​​‌​‌​​‌‌‌​​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍
import { createClient } from '@/lib/supabase/client';
import { Profile, Group, SubChannel, MoneyRequest, ChannelMessage } from '@/types/database';
import { calculateSimplifiedDebts, MemberBalance, SimplifiedTransfer } from '@/lib/debt-simplifier';
import { Capacitor } from '@capacitor/core';

async function fetchWithTimeout(url: string, options: RequestInit = {}, ms: number = 1800): Promise<Response> {
  // If running inside native Capacitor (Android/iOS standalone APK), local Next.js API routes are not bundled.
  // Immediately bypass to direct Supabase Cloud without any delay.
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    throw new Error('Capacitor native platform: skipping API route and using direct Supabase Cloud');
  }

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    if (!response.ok) {
      throw new Error(`API HTTP error ${response.status}`);
    }
    return response;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

/**
 * 1. User Profile Sync
 */
export async function syncUserProfile(userId: string): Promise<Profile | null> {
  // Try local API route
  try {
    const res = await fetchWithTimeout(`/api/profile?userId=${userId}`);
    const data = await res.json();
    if (data.success && data.profile) {
      localStorage.setItem('splitpay_user_profile', JSON.stringify(data.profile));
      return data.profile;
    }
  } catch {
    // API route unreachable (Standalone Capacitor APK)
  }

  // Direct Supabase Cloud Query
  try {
    const supabase = createClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profile) {
      localStorage.setItem('splitpay_user_profile', JSON.stringify(profile));
      return profile as Profile;
    }
  } catch (err) {
    console.warn('[syncUserProfile Error]', err);
  }

  // Offline Fallback: Return cached profile from phone device storage
  try {
    const cached = localStorage.getItem('splitpay_user_profile');
    if (cached) return JSON.parse(cached) as Profile;
  } catch {}

  return null;
}

/**
 * 2. User Groups Sync
 */
export async function syncUserGroups(userId: string): Promise<Group[]> {
  // Try local API route
  try {
    const res = await fetchWithTimeout('/api/groups', {
      headers: { 'x-user-id': userId },
    });
    const data = await res.json();
    if (data.success && data.groups) {
      localStorage.setItem('splitpay_user_groups', JSON.stringify(data.groups));
      return data.groups;
    }
  } catch {
    // API route unreachable (Standalone Capacitor APK)
  }

  // Direct Supabase Cloud Query
  try {
    const supabase = createClient();

    // A. Query groups where user is in group_members
    const { data: memberships } = await supabase
      .from('group_members')
      .select('group_id, role, group:groups(*)')
      .eq('user_id', userId);

    const groups: any[] =
      memberships
        ?.map((m: any) => (m.group ? { ...m.group, user_role: m.role } : null))
        .filter(Boolean) || [];

    // B. Query groups created by this user
    const { data: createdGroups } = await supabase
      .from('groups')
      .select('*')
      .eq('created_by', userId)
      .order('created_at', { ascending: false });

    if (createdGroups && createdGroups.length > 0) {
      createdGroups.forEach((cg: any) => {
        if (!groups.some((g) => g.id === cg.id)) {
          groups.push({ ...cg, user_role: 'admin' });
        }
      });
    }

    // Always sort all groups: newest / most recently active first
    groups.sort(
      (a, b) =>
        new Date(b.created_at || b.updated_at || 0).getTime() -
        new Date(a.created_at || a.updated_at || 0).getTime()
    );

    if (groups.length > 0) {
      localStorage.setItem('splitpay_user_groups', JSON.stringify(groups));
    }

    return groups as Group[];
  } catch (err) {
    console.warn('[syncUserGroups Error]', err);
  }

  // Offline Fallback: Return cached groups from phone device storage
  try {
    const cached = localStorage.getItem('splitpay_user_groups');
    if (cached) return JSON.parse(cached) as Group[];
  } catch {}

  return [];
}

/**
 * 3. Fetch Sub-Channels for a Group (used for "Open Ledger")
 */
export async function syncSubChannelsForGroup(groupId: string): Promise<SubChannel[]> {
  try {
    const res = await fetchWithTimeout(`/api/sub-channels?groupId=${groupId}`);
    const data = await res.json();
    if (data.success && data.channels && data.channels.length > 0) {
      return data.channels;
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Query
  try {
    const supabase = createClient();
    let { data: channels } = await supabase
      .from('sub_channels')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: true });

    if (!channels || channels.length === 0) {
      // Auto-create default '#general' subchannel if missing
      const { data: newCh } = await supabase
        .from('sub_channels')
        .insert({
          group_id: groupId,
          name: 'general',
          description: 'Main general expenses ledger',
        })
        .select()
        .single();

      if (newCh) channels = [newCh];
    }

    if (channels && channels.length > 0) {
      localStorage.setItem(`splitpay_subchannels_${groupId}`, JSON.stringify(channels));
    }

    return (channels || []) as SubChannel[];
  } catch (err) {
    console.warn('[syncSubChannelsForGroup Error]', err);
  }

  // Offline Fallback: Return cached subchannels from device storage
  try {
    const cached = localStorage.getItem(`splitpay_subchannels_${groupId}`);
    if (cached) return JSON.parse(cached) as SubChannel[];
  } catch {}

  return [];
}

/**
 * 4. Fetch Full Sub-Channel Ledger (Channel, Members, Requests, Debt Balances)
 */
export async function syncChannelLedger(channelId: string): Promise<{
  channel: (SubChannel & { group?: Group }) | null;
  members: Profile[];
  requests: MoneyRequest[];
  memberBalances: MemberBalance[];
  simplifiedTransfers: SimplifiedTransfer[];
}> {
  try {
    const res = await fetchWithTimeout(`/api/sub-channels?channelId=${channelId}`);
    const data = await res.json();
    if (data.success && data.channel) {
      return {
        channel: data.channel,
        members: data.members || [],
        requests: data.requests || [],
        memberBalances: data.memberBalances || [],
        simplifiedTransfers: data.simplifiedTransfers || [],
      };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Fallback
  try {
    const supabase = createClient();

    // 1. Fetch channel & group
    const { data: channel } = await supabase
      .from('sub_channels')
      .select('*, group:groups(*)')
      .eq('id', channelId)
      .single();

    if (!channel) {
      return { channel: null, members: [], requests: [], memberBalances: [], simplifiedTransfers: [] };
    }

    // 2. Fetch all members in this group
    const { data: membersData } = await supabase
      .from('group_members')
      .select('role, user:profiles(*)')
      .eq('group_id', channel.group_id);

    let members: Profile[] = membersData?.map((m: any) => m.user).filter(Boolean) || [];

    // Ensure channel / group creator is always present in members list
    const creatorId = channel.created_by || channel.group?.created_by;
    if (creatorId && !members.some((m) => m.id === creatorId)) {
      const { data: creatorProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', creatorId)
        .maybeSingle();

      if (creatorProfile) {
        members.push(creatorProfile as Profile);
        try {
          await supabase.from('group_members').insert({
            group_id: channel.group_id,
            user_id: creatorId,
            role: 'admin',
          });
        } catch {}
      }
    }

    // 3. Fetch all money requests in this sub-channel
    const { data: requests } = await supabase
      .from('money_requests')
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .eq('sub_channel_id', channelId)
      .order('created_at', { ascending: false });

    // 4. Calculate simplified debts
    const { memberBalances, simplifiedTransfers } = calculateSimplifiedDebts(
      members,
      (requests || []) as any
    );

    const result = {
      channel: channel as any,
      members,
      requests: (requests || []) as MoneyRequest[],
      memberBalances,
      simplifiedTransfers,
    };

    // Store full ledger in phone device storage for offline reading
    try {
      localStorage.setItem(`splitpay_ledger_${channelId}`, JSON.stringify(result));
    } catch {}

    return result;
  } catch (err) {
    console.warn('[syncChannelLedger Error]', err);
  }

  // Offline Fallback: Return cached full ledger from phone device storage
  try {
    const cached = localStorage.getItem(`splitpay_ledger_${channelId}`);
    if (cached) return JSON.parse(cached);
  } catch {}

  return { channel: null, members: [], requests: [], memberBalances: [], simplifiedTransfers: [] };
}

/**
 * 5. Create Group Mutation
 */
export async function createNewGroupMutation(
  name: string,
  description: string | null,
  userId: string
): Promise<{ success: boolean; group?: any; error?: string }> {
  try {
    const res = await fetchWithTimeout('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
      body: JSON.stringify({ name, description }),
    });
    const data = await res.json();
    if (data.success && data.group) {
      return { success: true, group: data.group };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    const { data: group, error: grpErr } = await supabase
      .from('groups')
      .insert({
        name,
        description: description || null,
        created_by: userId,
      })
      .select()
      .single();

    if (grpErr || !group) {
      return { success: false, error: grpErr?.message || 'Failed to create group' };
    }

    // Add creator as admin
    await supabase.from('group_members').insert({
      group_id: group.id,
      user_id: userId,
      role: 'admin',
    });

    // Create default '#general' sub-channel
    const { data: defaultChannel } = await supabase
      .from('sub_channels')
      .insert({
        group_id: group.id,
        name: 'general',
        description: 'Main general expenses',
        created_by: userId,
      })
      .select()
      .single();

    return {
      success: true,
      group: {
        ...group,
        default_channel_id: defaultChannel?.id,
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Group creation error' };
  }
}

/**
 * 6. Add Member by Constant Profile Code Mutation
 */
export async function addMemberByCodeMutation(
  groupId: string,
  profileCode: string,
  currentUserId: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetchWithTimeout('/api/groups', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-user-id': currentUserId },
      body: JSON.stringify({ group_id: groupId, profile_code: profileCode }),
    });
    const data = await res.json();
    if (data.success) {
      return { success: true, message: data.message };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    const cleanInput = profileCode.trim();
    const cleanUpper = cleanInput.toUpperCase();
    const cleanWithPrefix = cleanUpper.startsWith('PRN-') ? cleanUpper : `PRN-${cleanUpper}`;

    // Lookup user by Profile Code OR email OR username
    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('*')
      .or(
        `profile_code.eq.${cleanUpper},profile_code.eq.${cleanWithPrefix},email.eq.${cleanInput.toLowerCase()},username.eq.${cleanInput.toLowerCase()}`
      )
      .maybeSingle();

    if (!targetProfile) {
      return {
        success: false,
        error: `No user found with Code, Email, or Username "${profileCode}"`,
      };
    }

    // Check if user is already a member
    const { data: existingMember } = await supabase
      .from('group_members')
      .select('id')
      .eq('group_id', groupId)
      .eq('user_id', targetProfile.id)
      .maybeSingle();

    if (existingMember) {
      return {
        success: true,
        message: `${targetProfile.full_name} is already a member of this group!`,
      };
    }

    const { error: insError } = await supabase.from('group_members').insert({
      group_id: groupId,
      user_id: targetProfile.id,
      role: 'member',
    });

    if (insError && !insError.message.includes('duplicate')) {
      return { success: false, error: insError.message };
    }

    // Trigger instant notification to the newly added member
    try {
      const { data: grp } = await supabase.from('groups').select('name').eq('id', groupId).maybeSingle();
      const { data: actor } = await supabase.from('profiles').select('full_name').eq('id', currentUserId).maybeSingle();
      await supabase.from('notifications').insert({
        user_id: targetProfile.id,
        title: 'Added to Group',
        body: `${actor?.full_name || 'A friend'} added you to "${grp?.name || 'Group'}"`,
        type: 'MEMBER_ADDED',
        link_url: `/`,
      });
    } catch {}

    return { success: true, message: `${targetProfile.full_name} added successfully!` };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to add member' };
  }
}

/**
 * 7. Create Money Request Mutation
 */
export async function createMoneyRequestMutation(payload: {
  sub_channel_id: string;
  requester_id: string;
  payer_id: string;
  amount: number;
  category: string;
  note?: string | null;
}): Promise<{ success: boolean; request?: any; error?: string }> {
  try {
    const res = await fetchWithTimeout('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': payload.requester_id },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data.success && data.request) {
      return { success: true, request: data.request };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    const { data: newReq, error: reqErr } = await supabase
      .from('money_requests')
      .insert({
        sub_channel_id: payload.sub_channel_id,
        requester_id: payload.requester_id,
        payer_id: payload.payer_id,
        amount: payload.amount,
        category: payload.category,
        note: payload.note || null,
        status: 'PENDING_APPROVAL',
      })
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .single();

    if (reqErr || !newReq) {
      return { success: false, error: reqErr?.message || 'Failed to create request' };
    }

    return { success: true, request: newReq };
  } catch (err: any) {
    return { success: false, error: err.message || 'Request creation error' };
  }
}

/**
 * 8. Update Money Request Status Mutation (Approve, Deny, Settle)
 */
export async function syncUserPendingAndOwedRequests(userId: string): Promise<MoneyRequest[]> {
  try {
    const supabase = createClient();
    const { data: reqs } = await supabase
      .from('money_requests')
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .or(`payer_id.eq.${userId},requester_id.eq.${userId}`)
      .in('status', ['PENDING_APPROVAL', 'APPROVED_ACTIVE'])
      .order('created_at', { ascending: false });

    if (reqs && reqs.length > 0) {
      try {
        localStorage.setItem(`splitpay_pending_requests_${userId}`, JSON.stringify(reqs));
      } catch {}
      return reqs as MoneyRequest[];
    }
  } catch (err) {
    console.warn('[syncUserPendingAndOwedRequests Error]', err);
  }

  try {
    const cached = localStorage.getItem(`splitpay_pending_requests_${userId}`);
    if (cached) return JSON.parse(cached);
  } catch {}

  return [];
}

export async function updateRequestStatusMutation(
  requestId: string,
  action: 'APPROVE' | 'DENY' | 'LOCK_PAYING' | 'SETTLE' | 'CONFIRM',
  userId: string,
  extra?: { deny_reason?: string }
): Promise<{ success: boolean; request?: any; error?: string }> {
  try {
    const res = await fetchWithTimeout('/api/requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
      body: JSON.stringify({ request_id: requestId, action, ...extra }),
    });
    const data = await res.json();
    if (data.success && data.request) {
      return { success: true, request: data.request };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    let updateFields: any = { updated_at: new Date().toISOString() };

    if (action === 'APPROVE') {
      updateFields.status = 'APPROVED_ACTIVE';
    } else if (action === 'DENY') {
      updateFields.status = 'DENIED';
      updateFields.deny_reason = extra?.deny_reason || null;
    } else if (action === 'SETTLE' || action === 'CONFIRM') {
      updateFields.status = 'SETTLED_DISABLED';
      updateFields.settled_at = new Date().toISOString();
    }

    const { data: updatedReq, error } = await supabase
      .from('money_requests')
      .update(updateFields)
      .eq('id', requestId)
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .single();

    if (error || !updatedReq) {
      return { success: false, error: error?.message || 'Failed to update request' };
    }

    // In-app notification for the counterpart
    try {
      const targetUserId = userId === updatedReq.payer_id ? updatedReq.requester_id : updatedReq.payer_id;
      if (targetUserId) {
        let notifTitle = 'Request Updated';
        let notifBody = '';
        let notifType = 'REQUEST_APPROVED';

        if (action === 'APPROVE') {
          notifTitle = 'Request Approved';
          notifBody = `${updatedReq.payer?.full_name || 'Member'} approved your request of ₹${updatedReq.amount}`;
          notifType = 'REQUEST_APPROVED';
        } else if (action === 'DENY') {
          notifTitle = 'Request Declined';
          notifBody = `${updatedReq.payer?.full_name || 'Member'} declined your request of ₹${updatedReq.amount}`;
          notifType = 'REQUEST_DENIED';
        } else if (action === 'SETTLE' || action === 'CONFIRM') {
          notifTitle = 'Payment Settled';
          notifBody = `Payment of ₹${updatedReq.amount} settled & ticket disabled`;
          notifType = 'PAYMENT_SETTLED';
        }

        await supabase.from('notifications').insert({
          user_id: targetUserId,
          title: notifTitle,
          body: notifBody,
          type: notifType,
          link_url: `/channel?id=${updatedReq.sub_channel_id}`,
        });
      }
    } catch {}

    return { success: true, request: updatedReq };
  } catch (err: any) {
    return { success: false, error: err.message || 'Status update error' };
  }
}

/**
 * 9. Sync Channel Messages
 */
export async function syncChannelMessages(channelId: string): Promise<ChannelMessage[]> {
  try {
    const res = await fetchWithTimeout(`/api/messages?channelId=${channelId}`);
    const data = await res.json();
    if (data.success && data.messages) {
      return data.messages;
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Query
  try {
    const supabase = createClient();
    const { data: msgs } = await supabase
      .from('channel_messages')
      .select('*, user:profiles(*)')
      .eq('sub_channel_id', channelId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (msgs && msgs.length > 0) {
      try {
        localStorage.setItem(`splitpay_chat_${channelId}`, JSON.stringify(msgs));
      } catch {}
    }

    return (msgs || []) as ChannelMessage[];
  } catch (err) {
    console.warn('[syncChannelMessages Error]', err);
  }

  // Offline Fallback: Return cached messages from phone device storage
  try {
    const cached = localStorage.getItem(`splitpay_chat_${channelId}`);
    if (cached) return JSON.parse(cached) as ChannelMessage[];
  } catch {}

  return [];
}

/**
 * 10. Send Channel Message Mutation
 */
export async function sendChannelMessageMutation(
  channelId: string,
  userId: string,
  content: string
): Promise<{ success: boolean; message?: ChannelMessage; error?: string }> {
  try {
    const res = await fetchWithTimeout('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sub_channel_id: channelId,
        user_id: userId,
        content,
        message_type: 'chat',
      }),
    });
    const data = await res.json();
    if (data.success && data.message) {
      return { success: true, message: data.message };
    }
  } catch {
    // API route unreachable
  }

  // Direct Supabase Cloud Mutation
  try {
    const supabase = createClient();
    const { data: newMsg, error } = await supabase
      .from('channel_messages')
      .insert({
        sub_channel_id: channelId,
        user_id: userId,
        content,
        message_type: 'chat',
      })
      .select('*, user:profiles(*)')
      .single();

    if (error || !newMsg) {
      return { success: false, error: error?.message || 'Failed to post message' };
    }

    return { success: true, message: newMsg as ChannelMessage };
  } catch (err: any) {
    return { success: false, error: err.message || 'Message dispatch error' };
  }
}

/**
 * 11. Fetch All Friends for a User across all shared groups
 */
export async function syncUserFriends(
  userId: string
): Promise<(Profile & { sharedGroups?: string[] })[]> {
  try {
    const supabase = createClient();
    const { data: myMemberships } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', userId);

    const groupIds = myMemberships?.map((m: any) => m.group_id).filter(Boolean) || [];

    const { data: myCreatedGroups } = await supabase
      .from('groups')
      .select('id')
      .eq('created_by', userId);

    const allGroupIds = Array.from(
      new Set([...groupIds, ...(myCreatedGroups?.map((g: any) => g.id) || [])])
    );

    if (allGroupIds.length === 0) return [];

    const { data: allMemberships } = await supabase
      .from('group_members')
      .select('user_id, group_id, user:profiles(*), group:groups(name)')
      .in('group_id', allGroupIds);

    const friendsMap = new Map<string, Profile & { sharedGroups?: string[] }>();

    allMemberships?.forEach((m: any) => {
      if (m.user && m.user.id !== userId) {
        const existing = friendsMap.get(m.user.id);
        const groupName = m.group?.name || 'Group';
        if (existing) {
          if (existing.sharedGroups && !existing.sharedGroups.includes(groupName)) {
            existing.sharedGroups.push(groupName);
          }
        } else {
          friendsMap.set(m.user.id, {
            ...m.user,
            sharedGroups: [groupName],
          });
        }
      }
    });

    return Array.from(friendsMap.values());
  } catch (err) {
    console.warn('[syncUserFriends Error]', err);
    return [];
  }
}


