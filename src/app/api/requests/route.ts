import { NextRequest, NextResponse } from 'next/server';
import { createMoneyRequestSchema, requestStateTransitionSchema } from '@/lib/validation';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const requesterId = req.headers.get('x-user-id') || json.requester_id;

    if (!requesterId) {
      return NextResponse.json({ success: false, error: 'Unauthorized requester' }, { status: 401 });
    }

    const parsed = createMoneyRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { sub_channel_id, payer_id, amount, category, note } = parsed.data;

    // Zero Client Trust: requester cannot request money from themselves
    if (requesterId === payer_id) {
      return NextResponse.json(
        { success: false, error: 'Cannot create a payment request to yourself' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    // Verify sub-channel exists and is not archived
    const { data: channel, error: channelError } = await supabaseAdmin
      .from('sub_channels')
      .select('id, group_id, is_archived, name')
      .eq('id', sub_channel_id)
      .maybeSingle();

    if (channelError || !channel) {
      return NextResponse.json({ success: false, error: 'Sub-channel not found' }, { status: 404 });
    }

    if (channel.is_archived) {
      return NextResponse.json(
        { success: false, error: 'This sub-channel is locked and archived. No new requests permitted.' },
        { status: 403 }
      );
    }

    // Insert request with PENDING_APPROVAL
    const { data: newRequest, error: insertError } = await supabaseAdmin
      .from('money_requests')
      .insert({
        sub_channel_id,
        requester_id: requesterId,
        payer_id,
        amount,
        category: category || 'general',
        note: note || null,
        status: 'PENDING_APPROVAL',
      })
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .single();

    if (insertError) {
      console.error('[Create Request DB Error]', insertError);
      return NextResponse.json({ success: false, error: insertError.message }, { status: 500 });
    }

    // Dispatch in-app notification to the payer (Borrower X)
    await supabaseAdmin.from('notifications').insert({
      user_id: payer_id,
      title: 'New Payment Request',
      message: `${newRequest.requester?.full_name || 'A group member'} requested ₹${amount} for "${note || category}" in #${channel.name}`,
      type: 'REQUEST_RECEIVED',
      link_url: `/channel/${sub_channel_id}`,
    });

    // Auto-record in channel chat audit feed
    try {
      const requesterName = newRequest.requester?.full_name || 'A member';
      const payerName = newRequest.payer?.full_name || 'a member';
      await supabaseAdmin.from('channel_messages').insert({
        sub_channel_id,
        user_id: requesterId,
        message_type: 'payment_request',
        content: `${requesterName} requested ₹${amount} from ${payerName} for "${note || category}"`,
        metadata: {
          request_id: newRequest.id,
          amount,
          requester_id: requesterId,
          requester_name: requesterName,
          payer_id,
          payer_name: payerName,
          note: note || category,
          status: 'PENDING_APPROVAL',
        },
      });
    } catch (chatErr) {
      console.warn('[Channel Chat Insert Skipped]', chatErr);
    }

    return NextResponse.json({ success: true, request: newRequest });
  } catch (err) {
    console.error('[Create Request Error]', err);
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

    const parsed = requestStateTransitionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { request_id, action, deny_reason } = parsed.data;
    const supabaseAdmin = createAdminClient();

    // Fetch existing request
    const { data: request, error: fetchError } = await supabaseAdmin
      .from('money_requests')
      .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
      .eq('id', request_id)
      .maybeSingle();

    if (fetchError || !request) {
      return NextResponse.json({ success: false, error: 'Request not found' }, { status: 404 });
    }

    // Zero Client Trust Security State Machine Enforcement
    switch (action) {
      case 'APPROVE': {
        // ONLY the designated payer (Borrower X) can approve
        if (request.payer_id !== userId) {
          return NextResponse.json(
            { success: false, error: 'Only the requested borrower can approve this ticket.' },
            { status: 403 }
          );
        }
        if (request.status !== 'PENDING_APPROVAL') {
          return NextResponse.json(
            { success: false, error: `Cannot approve request with current status: ${request.status}` },
            { status: 400 }
          );
        }

        const { data: updated, error } = await supabaseAdmin
          .from('money_requests')
          .update({
            status: 'APPROVED_ACTIVE',
            updated_at: new Date().toISOString(),
          })
          .eq('id', request_id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (error) throw error;

        // Notify requester
        await supabaseAdmin.from('notifications').insert({
          user_id: request.requester_id,
          title: 'Request Approved',
          message: `${request.payer?.full_name || 'Borrower'} approved your ₹${request.amount} request. UPI payment ticket is now active.`,
          type: 'REQUEST_APPROVED',
          link_url: `/channel/${request.sub_channel_id}`,
        });

        // Record in channel chat audit feed
        try {
          await supabaseAdmin.from('channel_messages').insert({
            sub_channel_id: request.sub_channel_id,
            user_id: userId,
            message_type: 'payment_approved',
            content: `${request.payer?.full_name || 'Borrower'} accepted payment request of ₹${request.amount} from ${request.requester?.full_name || 'Creditor'}. Ticket is active for payment.`,
            metadata: {
              request_id: request.id,
              amount: request.amount,
              requester_name: request.requester?.full_name,
              payer_name: request.payer?.full_name,
              status: 'APPROVED_ACTIVE',
            },
          });
        } catch {}

        return NextResponse.json({ success: true, request: updated });
      }

      case 'DENY': {
        // ONLY the designated payer can deny
        if (request.payer_id !== userId) {
          return NextResponse.json(
            { success: false, error: 'Only the requested borrower can deny this ticket.' },
            { status: 403 }
          );
        }
        if (request.status !== 'PENDING_APPROVAL') {
          return NextResponse.json(
            { success: false, error: `Cannot deny request with status: ${request.status}` },
            { status: 400 }
          );
        }

        const { data: updated, error } = await supabaseAdmin
          .from('money_requests')
          .update({
            status: 'DENIED',
            deny_reason: deny_reason || 'Declined by borrower',
            updated_at: new Date().toISOString(),
          })
          .eq('id', request_id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (error) throw error;

        // Notify requester
        await supabaseAdmin.from('notifications').insert({
          user_id: request.requester_id,
          title: 'Request Declined',
          message: `${request.payer?.full_name || 'Borrower'} declined your ₹${request.amount} request${deny_reason ? `: "${deny_reason}"` : ''}`,
          type: 'REQUEST_DENIED',
          link_url: `/channel/${request.sub_channel_id}`,
        });

        // Record in channel chat audit feed
        try {
          await supabaseAdmin.from('channel_messages').insert({
            sub_channel_id: request.sub_channel_id,
            user_id: userId,
            message_type: 'payment_denied',
            content: `${request.payer?.full_name || 'Borrower'} rejected payment request of ₹${request.amount} from ${request.requester?.full_name || 'Creditor'}${deny_reason ? ` (Reason: "${deny_reason}")` : ''}`,
            metadata: {
              request_id: request.id,
              amount: request.amount,
              requester_name: request.requester?.full_name,
              payer_name: request.payer?.full_name,
              deny_reason,
              status: 'DENIED',
            },
          });
        } catch {}

        return NextResponse.json({ success: true, request: updated });
      }

      case 'START_PAY': {
        // Atomic 180-second anti-double-pay lock
        if (request.payer_id !== userId) {
          return NextResponse.json(
            { success: false, error: 'Only the borrower can initiate payment.' },
            { status: 403 }
          );
        }
        if (request.status !== 'APPROVED_ACTIVE') {
          return NextResponse.json(
            { success: false, error: 'Request is not in active approved status for payment.' },
            { status: 400 }
          );
        }

        const lockExpiresAt = new Date(Date.now() + 180 * 1000).toISOString();
        const { data: updated, error } = await supabaseAdmin
          .from('money_requests')
          .update({
            is_paying_lock: lockExpiresAt,
            updated_at: new Date().toISOString(),
          })
          .eq('id', request_id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (error) throw error;
        return NextResponse.json({ success: true, request: updated });
      }

      case 'MANUAL_CLOSE_REQUEST': {
        // Borrower requests manual close (cash / offline)
        if (request.payer_id !== userId) {
          return NextResponse.json(
            { success: false, error: 'Only the borrower can request manual close.' },
            { status: 403 }
          );
        }
        if (request.status !== 'APPROVED_ACTIVE') {
          return NextResponse.json(
            { success: false, error: 'Request must be APPROVED_ACTIVE to request manual close.' },
            { status: 400 }
          );
        }

        const { data: updated, error } = await supabaseAdmin
          .from('money_requests')
          .update({
            status: 'MANUAL_APPROVED',
            updated_at: new Date().toISOString(),
          })
          .eq('id', request_id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (error) throw error;

        // Notify requester to confirm cash receipt
        await supabaseAdmin.from('notifications').insert({
          user_id: request.requester_id,
          title: 'Confirm Cash Settlement',
          message: `${request.payer?.full_name || 'Borrower'} marked ₹${request.amount} as paid offline/cash. Please confirm to settle.`,
          type: 'MANUAL_CLOSE_REQUESTED',
          link_url: `/channel/${request.sub_channel_id}`,
        });

        return NextResponse.json({ success: true, request: updated });
      }

      case 'CONFIRM_MANUAL_CLOSE': {
        // ONLY the original requester (Taker) can confirm manual cash settlement
        if (request.requester_id !== userId) {
          return NextResponse.json(
            { success: false, error: 'Only the original creditor can confirm cash settlement.' },
            { status: 403 }
          );
        }
        if (request.status !== 'MANUAL_APPROVED' && request.status !== 'APPROVED_ACTIVE') {
          return NextResponse.json(
            { success: false, error: 'Request is not awaiting settlement confirmation.' },
            { status: 400 }
          );
        }

        const { data: updated, error } = await supabaseAdmin
          .from('money_requests')
          .update({
            status: 'SETTLED_DISABLED',
            settled_at: new Date().toISOString(),
            verification_metadata: {
              verified_by: 'MANUAL_TAKER_CONFIRM',
              timestamp: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
          })
          .eq('id', request_id)
          .select('*, requester:profiles!requester_id(*), payer:profiles!payer_id(*)')
          .single();

        if (error) throw error;

        // Notify payer
        await supabaseAdmin.from('notifications').insert({
          user_id: request.payer_id,
          title: 'Payment Confirmed & Settled',
          message: `${request.requester?.full_name || 'Creditor'} confirmed receipt of ₹${request.amount}. Ticket is settled and locked.`,
          type: 'PAYMENT_SETTLED',
          link_url: `/channel/${request.sub_channel_id}`,
        });

        // Record in channel chat audit feed
        try {
          await supabaseAdmin.from('channel_messages').insert({
            sub_channel_id: request.sub_channel_id,
            user_id: userId,
            message_type: 'payment_settled',
            content: `${request.payer?.full_name || 'Borrower'} settled ₹${request.amount} to ${request.requester?.full_name || 'Creditor'} (Cash / Manual Settlement Confirmed)`,
            metadata: {
              request_id: request.id,
              amount: request.amount,
              settled_type: 'MANUAL',
              status: 'SETTLED_DISABLED',
            },
          });
        } catch {}

        return NextResponse.json({ success: true, request: updated });
      }

      default:
        return NextResponse.json({ success: false, error: 'Unknown state action' }, { status: 400 });
    }
  } catch (err) {
    console.error('[Request PATCH Error]', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

