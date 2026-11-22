import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') || req.nextUrl.searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const supabaseAdmin = createAdminClient();

    const { data: notifications, error } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, notifications: notifications || [] });
  } catch (err) {
    console.error('[Notifications GET Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const { notification_id, mark_all_read } = json;
    const supabaseAdmin = createAdminClient();

    if (mark_all_read) {
      const { error } = await supabaseAdmin
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId)
        .eq('is_read', false);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, message: 'All notifications marked as read' });
    }

    if (notification_id) {
      const { data: updated, error } = await supabaseAdmin
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notification_id)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, notification: updated });
    }

    return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
  } catch (err) {
    console.error('[Notifications PATCH Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const { user_id, title, message, type, link_url } = json;

    if (!user_id || !title || !message) {
      return NextResponse.json(
        { success: false, error: 'user_id, title, and message are required' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();
    const { data: notif, error } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id,
        title,
        message,
        type: type || 'PAYMENT_REMINDER',
        link_url: link_url || null,
        is_read: false,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, notification: notif });
  } catch (err: any) {
    console.error('[Notifications POST Error]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

