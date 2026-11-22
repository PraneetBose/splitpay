import { NextRequest, NextResponse } from 'next/server';
import { profileUpdateSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') || req.nextUrl.searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'User ID is required' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, profile });
  } catch (err) {
    console.error('[Profile GET Error]', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch profile' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'User ID is required' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 1. Handle partial theme preference update
    if (json.theme_preferences && !json.full_name) {
      const { data: updated, error } = await supabaseAdmin
        .from('profiles')
        .update({
          theme_preferences: json.theme_preferences,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select()
        .maybeSingle();

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, profile: updated });
    }

    // 2. Full profile validation
    const parsed = profileUpdateSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Check if profile exists
    const { data: existing } = await supabaseAdmin
      .from('profiles')
      .select('id, profile_code')
      .eq('id', userId)
      .maybeSingle();

    if (existing) {
      // Update
      const { data: updated, error: updateError } = await supabaseAdmin
        .from('profiles')
        .update({
          full_name: parsed.data.full_name,
          username: parsed.data.username || null,
          primary_upi_id: parsed.data.primary_upi_id,
          backup_upi_id: parsed.data.backup_upi_id || null,
          bank_nickname: parsed.data.bank_nickname || null,
          bio: parsed.data.bio || null,
          phone: parsed.data.phone || null,
          hide_phone: parsed.data.hide_phone,
          avatar_url: parsed.data.avatar_url || null,
          ...(parsed.data.theme_preferences ? { theme_preferences: parsed.data.theme_preferences } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select()
        .single();

      if (updateError) {
        return NextResponse.json({ success: false, error: updateError.message }, { status: 400 });
      }

      return NextResponse.json({ success: true, profile: updated });
    } else {
      // Create new profile (DB trigger will auto-assign PRN-XXXX code if not provided)
      const { data: inserted, error: insertError } = await supabaseAdmin
        .from('profiles')
        .insert({
          id: userId,
          full_name: parsed.data.full_name,
          username: parsed.data.username || null,
          primary_upi_id: parsed.data.primary_upi_id,
          backup_upi_id: parsed.data.backup_upi_id || null,
          bank_nickname: parsed.data.bank_nickname || null,
          bio: parsed.data.bio || null,
          phone: parsed.data.phone || null,
          hide_phone: parsed.data.hide_phone,
          avatar_url: parsed.data.avatar_url || null,
          theme_preferences: parsed.data.theme_preferences || {
            theme: 'material-you',
            mode: 'system',
            accent: '#6750A4',
            radius: 'pill',
            glass: 'subtle',
            font: 'sans',
            density: 'comfortable',
            haptics: true,
          },
        })
        .select()
        .single();

      if (insertError) {
        return NextResponse.json({ success: false, error: insertError.message }, { status: 400 });
      }

      return NextResponse.json({ success: true, profile: inserted });
    }
  } catch (err) {
    console.error('[Profile POST Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

