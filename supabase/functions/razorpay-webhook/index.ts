import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  jsonResponse,
  getSupabaseAdmin,
  getRazorpayCredentials,
  hmacSha256Hex,
  timingSafeEqualHex,
  sha256Hex,
} from '../_shared/razorpay.ts';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseAdmin = getSupabaseAdmin();

  try {
    const rawBody = await req.text();
    const signatureHeader = (req.headers.get('x-razorpay-signature') ?? '').trim();
    const eventIdHeader = (req.headers.get('x-razorpay-event-id') ?? '').trim();
    const { webhookSecret } = await getRazorpayCredentials(supabaseAdmin);

    if (!webhookSecret) {
      return jsonResponse({ error: 'Webhook secret is not configured.' }, 500);
    }

    const expectedSig = await hmacSha256Hex(webhookSecret, rawBody);
    const signatureValid = timingSafeEqualHex(expectedSig, signatureHeader);

    const payload = JSON.parse(rawBody || '{}');
    const eventType = String(payload?.event || 'unknown');
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    const razorpayOrderId = String(paymentEntity?.order_id || orderEntity?.id || '').trim();
    const razorpayPaymentId = String(paymentEntity?.id || refundEntity?.payment_id || '').trim();
    const eventKey = eventIdHeader || `${eventType}:${razorpayOrderId}:${razorpayPaymentId}:${await sha256Hex(rawBody)}`;

    if (!signatureValid) {
      await supabaseAdmin.from('payment_webhook_events').upsert(
        {
          event_key: `invalid_${await sha256Hex(rawBody)}_${Date.now()}`,
          event_type: eventType,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          signature_valid: false,
          payload,
          processed: false,
          processing_note: 'Rejected invalid X-Razorpay-Signature header',
        },
        { onConflict: 'event_key', ignoreDuplicates: true }
      );
      return jsonResponse({ error: 'Invalid webhook signature' }, 400);
    }

    const { data: existingEvent } = await supabaseAdmin
      .from('payment_webhook_events')
      .select('id, processed')
      .eq('event_key', eventKey)
      .maybeSingle();

    if (existingEvent?.processed) {
      return jsonResponse({ received: true, duplicate: true });
    }

    await supabaseAdmin.from('payment_webhook_events').upsert(
      {
        event_key: eventKey,
        event_type: eventType,
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        signature_valid: true,
        payload,
        processed: false,
      },
      { onConflict: 'event_key' }
    );

    let note = 'Acknowledged';

    if ((eventType === 'payment.captured' || eventType === 'order.paid') && razorpayOrderId && paymentEntity) {
      const { data: session } = await supabaseAdmin
        .from('payment_sessions')
        .select('*')
        .eq('razorpay_order_id', razorpayOrderId)
        .maybeSingle();

      if (!session) {
        note = `No matching payment_session for ${razorpayOrderId}`;
      } else if (
        Number(paymentEntity.amount) !== Number(session.amount_paise) ||
        paymentEntity.currency !== 'INR'
      ) {
        note = `Amount/currency mismatch (${paymentEntity.amount} ${paymentEntity.currency} vs ${session.amount_paise} INR)`;
        await supabaseAdmin
          .from('payment_sessions')
          .update({
            status: 'failed',
            error_code: 'WEBHOOK_AMOUNT_MISMATCH',
            error_description: note,
            updated_at: new Date().toISOString(),
          })
          .eq('id', session.id)
          .neq('status', 'paid');
      } else {
        const paidAtIso = paymentEntity.created_at
          ? new Date(paymentEntity.created_at * 1000).toISOString()
          : new Date().toISOString();

        const { error: confirmErr } = await supabaseAdmin.rpc('confirm_paid_order', {
          p_razorpay_order_id: razorpayOrderId,
          p_razorpay_payment_id: razorpayPaymentId,
          p_razorpay_signature: '',
          p_payment_method: String(paymentEntity.method || ''),
          p_paid_at: paidAtIso,
        });
        if (confirmErr) {
          throw new Error(confirmErr.message);
        }
        note = 'Order confirmed via webhook';
      }
    } else if (eventType === 'payment.failed' && razorpayOrderId) {
      await supabaseAdmin
        .from('payment_sessions')
        .update({
          status: 'failed',
          razorpay_payment_id: razorpayPaymentId || null,
          error_code: String(paymentEntity?.error_code || 'PAYMENT_FAILED'),
          error_description: String(paymentEntity?.error_description || 'Payment failed at Razorpay'),
          updated_at: new Date().toISOString(),
        })
        .eq('razorpay_order_id', razorpayOrderId)
        .neq('status', 'paid');
      note = 'Marked payment session as failed';
    } else if ((eventType === 'refund.processed' || eventType === 'refund.created') && razorpayPaymentId) {
      await supabaseAdmin
        .from('orders')
        .update({ payment_status: 'refunded' })
        .eq('razorpay_payment_id', razorpayPaymentId);
      note = 'Updated order payment_status to refunded';
    }

    await supabaseAdmin
      .from('payment_webhook_events')
      .update({ processed: true, processing_note: note })
      .eq('event_key', eventKey);

    return jsonResponse({ received: true, eventType, note });
  } catch (err) {
    console.error('razorpay-webhook error:', err);
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    return jsonResponse({ error: message }, 500);
  }
});
