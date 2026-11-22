import { NextRequest, NextResponse } from 'next/server';
import { createGroupSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const userId = req.headers.get('x-user-id') || req.nextUrl.searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const supabaseAdmin = createAdminClient();

    // Fetch groups where user is a member
    const { data: memberships, error: memberError } = await supabaseAdmin
      .from('group_members')
      .select('group_id, role, group:groups(*)')
      .eq('user_id', userId);

    if (memberError) {
      return NextResponse.json({ success: false, error: memberError.message }, { status: 500 });
    }

    const groups = memberships?.map((m: any) => ({
      ...m.group,
      user_role: m.role,
    })) || [];

    return NextResponse.json({ success: true, groups });
  } catch (err) {
    console.error('[Groups GET Error]', err);
    return NextResponse.json({ success: false, error: 'Failed to fetch groups' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const parsed = createGroupSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, description, avatar_url } = parsed.data;
    const supabaseAdmin = createAdminClient();

    // 1. Create group
    const { data: group, error: groupError } = await supabaseAdmin
      .from('groups')
      .insert({
        name,
        description: description || null,
        avatar_url: avatar_url || null,
        created_by: userId,
      })
      .select()
      .single();

    if (groupError) {
      return NextResponse.json({ success: false, error: groupError.message }, { status: 500 });
    }

    // 2. Add creator as admin
    await supabaseAdmin.from('group_members').insert({
      group_id: group.id,
      user_id: userId,
      role: 'admin',
    });

    // 3. Create default '#general' sub-channel
    const { data: defaultChannel } = await supabaseAdmin
      .from('sub_channels')
      .insert({
        group_id: group.id,
        name: 'general',
        description: 'Main general expenses',
        created_by: userId,
      })
      .select()
      .single();

    return NextResponse.json({
      success: true,
      group: {
        ...group,
        default_channel_id: defaultChannel?.id,
      },
    });
  } catch (err) {
    console.error('[Group POST Error]', err);
    return NextResponse.json({ success: false, error: 'Failed to create group' }, { status: 500 });
  }
}

// Add member by Constant Profile Code (PRN-XXXX) or Add Demo Roommates
export async function PUT(req: NextRequest) {
  try {
    const json = await req.json();
    const userId = req.headers.get('x-user-id') || json.userId;

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized user' }, { status: 401 });
    }

    const { group_id, profile_code, action } = json;
    const supabaseAdmin = createAdminClient();

    if (!group_id) {
      return NextResponse.json({ success: false, error: 'Group ID is required' }, { status: 400 });
    }

    // Feature: 1-Click Add Demo Roommates for instant testing without 3 physical phones
    if (action === 'ADD_DEMO_MEMBERS') {
      const demoUsers = [
        {
          id: '11111111-1111-4111-a111-111111111111',
          full_name: 'Rohan Sharma',
          username: 'rohan_sharma',
          profile_code: 'PRN-ROHN',
          primary_upi_id: 'rohan@okhdfcbank',
          bio: 'Hostel Room 302 Roommate',
        },
        {
          id: '22222222-2222-4222-a222-222222222222',
          full_name: 'Ananya Patel',
          username: 'ananya_p',
          profile_code: 'PRN-ANNY',
          primary_upi_id: 'ananya@okaxis',
          bio: 'Flat 401 Roommate',
        },
        {
          id: '33333333-3333-4333-a333-333333333333',
          full_name: 'Kabir Verma',
          username: 'kabir_v',
          profile_code: 'PRN-KABR',
          primary_upi_id: 'kabir@paytm',
          bio: 'Trip Coordinator',
        },
      ];

      for (const dUser of demoUsers) {
        // 1. Create or upsert demo profile
        await supabaseAdmin.from('profiles').upsert(
          {
            id: dUser.id,
            full_name: dUser.full_name,
            username: dUser.username,
            profile_code: dUser.profile_code,
            primary_upi_id: dUser.primary_upi_id,
            bio: dUser.bio,
            hide_phone: true,
          },
          { onConflict: 'id' }
        );

        // 2. Add to group
        await supabaseAdmin.from('group_members').upsert(
          {
            group_id,
            user_id: dUser.id,
            role: 'member',
          },
          { onConflict: 'group_id,user_id' }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Added 3 demo friends (Rohan, Ananya, Kabir) to group!',
      });
    }

    // Add Member by Profile Code (or Username or Email)
    if (!profile_code) {
      return NextResponse.json({ success: false, error: 'Profile code is required' }, { status: 400 });
    }

    const cleanCode = profile_code.trim().toUpperCase();
    const cleanWithPrefix = cleanCode.startsWith('PRN-') ? cleanCode : `PRN-${cleanCode}`;
    const cleanLower = profile_code.trim().toLowerCase();

    // Lookup user by Profile Code OR email OR username
    const { data: targetProfile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, profile_code, avatar_url, primary_upi_id')
      .or(`profile_code.eq.${cleanCode},profile_code.eq.${cleanWithPrefix},email.eq.${cleanLower},username.eq.${cleanLower}`)
      .maybeSingle();

    if (profileError || !targetProfile) {
      return NextResponse.json(
        { success: false, error: `No user found with Code/Email/Username "${profile_code}"` },
        { status: 404 }
      );
    }

    // Check if user is already a member
    const { data: existingMember } = await supabaseAdmin
      .from('group_members')
      .select('id')
      .eq('group_id', group_id)
      .eq('user_id', targetProfile.id)
      .maybeSingle();

    if (existingMember) {
      return NextResponse.json(
        { success: false, error: `${targetProfile.full_name} is already a member of this group.` },
        { status: 409 }
      );
    }

    // Insert new member
    const { error: insertError } = await supabaseAdmin
      .from('group_members')
      .insert({
        group_id,
        user_id: targetProfile.id,
        role: 'member',
      });

    if (insertError) {
      return NextResponse.json({ success: false, error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `${targetProfile.full_name} (${targetProfile.profile_code}) added to group.`,
      member: targetProfile,
    });
  } catch (err) {
    console.error('[Add Member Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
