import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const channelId = searchParams.get('channelId');

    if (!channelId) {
      return NextResponse.json({ success: false, error: 'Channel ID is required' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 10-day retention window
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();

    // Best-effort cleanup of records older than 10 days
    try {
      await supabaseAdmin
        .from('channel_messages')
        .delete()
        .lt('created_at', tenDaysAgo);
    } catch {
      // Ignore cleanup error if table does not exist
    }

    // Query messages within the 10-day window
    const { data: messages, error } = await supabaseAdmin
      .from('channel_messages')
      .select('*, user:profiles!user_id(id, full_name, username, avatar_url, profile_code)')
      .eq('sub_channel_id', channelId)
      .gte('created_at', tenDaysAgo)
      .order('created_at', { ascending: true });

    if (error) {
      // If table has not been created yet in Supabase
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        error.message?.includes('schema cache') ||
        error.message?.includes('does not exist')
      ) {
        return NextResponse.json({
          success: true,
          messages: [],
          tableMissing: true,
        });
      }

      console.error('[Get Channel Messages DB Error]', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      messages: messages || [],
      tableMissing: false,
    });
  } catch (err: any) {
    console.error('[Get Channel Messages Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const { sub_channel_id, content, user_id, message_type = 'chat', metadata = {} } = json;

    if (!sub_channel_id) {
      return NextResponse.json({ success: false, error: 'sub_channel_id is required' }, { status: 400 });
    }

    if (!content || !content.trim()) {
      return NextResponse.json({ success: false, error: 'Message content cannot be empty' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    const { data: message, error } = await supabaseAdmin
      .from('channel_messages')
      .insert({
        sub_channel_id,
        user_id: user_id || null,
        message_type,
        content: content.trim(),
        metadata,
      })
      .select('*, user:profiles!user_id(id, full_name, username, avatar_url, profile_code)')
      .single();

    if (error) {
      if (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        error.message?.includes('schema cache') ||
        error.message?.includes('does not exist')
      ) {
        return NextResponse.json({
          success: false,
          tableMissing: true,
          error: 'channel_messages table needs to be created in Supabase SQL Editor.',
        }, { status: 503 });
      }

      console.error('[Insert Message DB Error]', error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message });
  } catch (err: any) {
    console.error('[Insert Message Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

