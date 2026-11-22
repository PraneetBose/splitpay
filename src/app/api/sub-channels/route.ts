import { NextRequest, NextResponse } from 'next/server';
import { createSubChannelSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';
import { calculateSimplifiedDebts } from '@/lib/debt-simplifier';

export async function GET(req: NextRequest) {
  try {
    const channelId = req.nextUrl.searchParams.get('channelId');
    const groupId = req.nextUrl.searchParams.get('groupId');
    const supabaseAdmin = createAdminClient();

    if (channelId) {
      // 1. Fetch channel
      const { data: channel, error: chError } = await supabaseAdmin
        .from('sub_channels')
        .select('*, group:groups(*)')
        .eq('id', channelId)
        .single();

      if (chError || !channel) {
        return NextResponse.json({ success: false, error: 'Sub-channel not found' }, { status: 404 });
      }

      // 2. Fetch all members in this group
      const { data: membersData, error: memError } = await supabaseAdmin
        .from('group_members')
        .select('role, user:profiles(*)')
        .eq('group_id', channel.group_id);

      if (memError) {
        return NextResponse.json({ success: false, error: memError.message }, { status: 500 });
      }

      const members = membersData?.map((m: any) => m.user).filter(Boolean) || [];

      // 3. Fetch all money requests in this sub-channel
      const { data: requests, error: reqError } = await supabaseAdmin
        .from('money_requests')
        .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
        .eq('sub_channel_id', channelId)
        .order('created_at', { ascending: false });

      if (reqError) {
        return NextResponse.json({ success: false, error: reqError.message }, { status: 500 });
      }

      // 4. Calculate simplified debts and balances
      const { memberBalances, simplifiedTransfers } = calculateSimplifiedDebts(members, requests || []);

      return NextResponse.json({
        success: true,
        channel,
        members,
        requests: requests || [],
        memberBalances,
        simplifiedTransfers,
      });
    }

    if (groupId) {
      let { data: channels, error } = await supabaseAdmin
        .from('sub_channels')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: true });

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      if (!channels || channels.length === 0) {
        // Auto-seed default #general channel so "Open Ledger" always opens smoothly
        const { data: newCh } = await supabaseAdmin
          .from('sub_channels')
          .insert({
            group_id: groupId,
            name: 'general',
            description: 'Main general expenses ledger',
          })
          .select()
          .single();
        if (newCh) {
          channels = [newCh];
        }
      }

      return NextResponse.json({ success: true, channels: channels || [] });
    }

    return NextResponse.json({ success: false, error: 'groupId or channelId query param required' }, { status: 400 });
  } catch (err) {
    console.error('[Sub-Channel GET Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const parsed = createSubChannelSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { group_id, name, description } = parsed.data;
    const supabaseAdmin = createAdminClient();

    const { data: newChannel, error } = await supabaseAdmin
      .from('sub_channels')
      .insert({
        group_id,
        name: name.toLowerCase(),
        description: description || null,
        created_by: userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, channel: newChannel });
  } catch (err) {
    console.error('[Sub-Channel POST Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// Archive or Unarchive sub-channel
export async function PATCH(req: NextRequest) {
  try {
    const json = await req.json();
    const { channel_id, is_archived } = json;

    if (!channel_id || typeof is_archived !== 'boolean') {
      return NextResponse.json({ success: false, error: 'channel_id and is_archived required' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();
    const { data: updated, error } = await supabaseAdmin
      .from('sub_channels')
      .update({ is_archived, updated_at: new Date().toISOString() })
      .eq('id', channel_id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, channel: updated });
  } catch (err) {
    console.error('[Sub-Channel PATCH Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

