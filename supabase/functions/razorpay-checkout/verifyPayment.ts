import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2';
import {
  jsonResponse,
  hmacSha256Hex,
  timingSafeEqualHex,
  fetchRazorpayJson,
} from '../_shared/razorpay.ts';

interface RazorpayPaymentEntity {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  error_code?: string;
  error_description?: string;
  created_at?: number;
}

interface RazorpayOrderPaymentsResponse {
  items?: RazorpayPaymentEntity[];
}

async function ensureCapturedIfAuthorized(
  payment: RazorpayPaymentEntity,
  expectedAmountPaise: number,
  keyId: string,
  keySecret: string
): Promise<RazorpayPaymentEntity> {
  if (payment.status !== 'authorized') return payment;
  return await fetchRazorpayJson<RazorpayPaymentEntity>(`/payments/${payment.id}/capture`, keyId, keySecret, {
    method: 'POST',
    body: JSON.stringify({ amount: expectedAmountPaise, currency: 'INR' }),
  });
}

async function confirmSessionOrder(
  supabaseAdmin: SupabaseClient,
  razorpayOrderId: string,
  payment: RazorpayPaymentEntity,
  signature: string
) {
  const paidAtIso = payment.created_at ? new Date(payment.created_at * 1000).toISOString() : new Date().toISOString();
  const { data, error } = await supabaseAdmin.rpc('confirm_paid_order', {
    p_razorpay_order_id: razorpayOrderId,
    p_razorpay_payment_id: payment.id,
    p_razorpay_signature: signature,
    p_payment_method: payment.method || '',
    p_paid_at: paidAtIso,
  });
  if (error) throw new Error(error.message || 'Failed to persist confirmed order.');
  return data as { already_confirmed: boolean; order: Record<string, unknown> };
}

export async function verifyPaymentHandler(
  supabaseAdmin: SupabaseClient,
  user: User,
  body: Record<string, unknown>,
  keyId: string,
  keySecret: string
): Promise<Response> {
  const razorpayOrderId = String(body?.razorpay_order_id || '').trim();
  const razorpayPaymentId = String(body?.razorpay_payment_id || '').trim();
  const razorpaySignature = String(body?.razorpay_signature || '').trim();

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return jsonResponse({ error: 'Missing razorpay_order_id, razorpay_payment_id, or razorpay_signature.', code: 'MISSING_FIELDS' }, 400);
  }

  const { data: session, error: sessionErr } = await supabaseAdmin
    .from('payment_sessions')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (sessionErr || !session) return jsonResponse({ error: 'Payment session not found.', code: 'SESSION_NOT_FOUND' }, 404);
  if (session.user_id !== user.id) return jsonResponse({ error: 'Unauthorized: payment order belongs to a different account.', code: 'FORBIDDEN' }, 403);

  if (session.order_id) {
    const { data: existingOrder } = await supabaseAdmin.from('orders').select('*').eq('id', session.order_id).single();
    return jsonResponse({ verified: true, alreadyConfirmed: true, order: existingOrder });
  }

  const expectedSig = await hmacSha256Hex(keySecret, `${razorpayOrderId}|${razorpayPaymentId}`);
  if (!timingSafeEqualHex(expectedSig, razorpaySignature)) {
    await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      error_code: 'INVALID_SIGNATURE',
      error_description: 'Payment signature verification failed.',
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid');
    return jsonResponse({ error: 'Invalid payment signature. Order was NOT confirmed.', code: 'INVALID_SIGNATURE' }, 400);
  }

  let rpPayment: RazorpayPaymentEntity;
  try {
    rpPayment = await fetchRazorpayJson<RazorpayPaymentEntity>(`/payments/${encodeURIComponent(razorpayPaymentId)}`, keyId, keySecret);
  } catch (rpErr) {
    const errMsg = rpErr instanceof Error ? rpErr.message : 'Unable to verify payment with Razorpay.';
    await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      error_code: 'PAYMENT_LOOKUP_FAILED',
      error_description: errMsg,
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid');
    return jsonResponse({ error: errMsg, code: 'PAYMENT_LOOKUP_FAILED' }, 400);
  }
  if (rpPayment.order_id !== razorpayOrderId) {
    await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      error_code: 'ORDER_MISMATCH',
      error_description: 'Payment ID does not match Razorpay order ID.',
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid');
    return jsonResponse({ error: 'Payment does not belong to this order.', code: 'ORDER_MISMATCH' }, 400);
  }

  if (Number(rpPayment.amount) !== Number(session.amount_paise) || rpPayment.currency !== 'INR') {
    await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      error_code: 'AMOUNT_MISMATCH',
      error_description: `Paid amount (${rpPayment.amount} ${rpPayment.currency}) does not match expected (${session.amount_paise} INR).`,
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid');
    return jsonResponse({ error: 'Payment amount mismatch detected.', code: 'AMOUNT_MISMATCH' }, 400);
  }

  rpPayment = await ensureCapturedIfAuthorized(rpPayment, Number(session.amount_paise), keyId, keySecret);
  if (rpPayment.status !== 'captured') {
    await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      razorpay_payment_id: rpPayment.id,
      error_code: rpPayment.error_code || 'PAYMENT_NOT_CAPTURED',
      error_description: rpPayment.error_description || `Payment status is ${rpPayment.status}.`,
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid');
    return jsonResponse({ error: rpPayment.error_description || `Payment was not captured (status: ${rpPayment.status}).`, code: 'PAYMENT_NOT_CAPTURED' }, 400);
  }

  const confirmed = await confirmSessionOrder(supabaseAdmin, razorpayOrderId, rpPayment, razorpaySignature);
  return jsonResponse({ verified: true, alreadyConfirmed: confirmed.already_confirmed, order: confirmed.order });
}

export async function paymentStatusHandler(
  supabaseAdmin: SupabaseClient,
  user: User,
  body: Record<string, unknown>,
  keyId: string,
  keySecret: string
): Promise<Response> {
  const razorpayOrderId = String(body?.razorpay_order_id || '').trim();
  const statusIntent = String(body?.statusIntent || 'check');
  const clientErrCode = String(body?.errorCode || '').slice(0, 100);
  const clientErrDesc = String(body?.errorDescription || '').slice(0, 500);
  const clientPaymentId = String(body?.razorpayPaymentId || '').trim();

  if (!razorpayOrderId) return jsonResponse({ error: 'razorpay_order_id is required.' }, 400);

  const { data: session, error: sessionErr } = await supabaseAdmin
    .from('payment_sessions')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (sessionErr || !session) return jsonResponse({ error: 'Payment session not found.' }, 404);
  if (session.user_id !== user.id) return jsonResponse({ error: 'Unauthorized' }, 403);

  if (session.order_id) {
    const { data: existingOrder } = await supabaseAdmin.from('orders').select('*').eq('id', session.order_id).single();
    return jsonResponse({ status: 'paid', recovered: true, order: existingOrder, session });
  }

  const rzpPayments = await fetchRazorpayJson<RazorpayOrderPaymentsResponse>(`/orders/${encodeURIComponent(razorpayOrderId)}/payments`, keyId, keySecret);
  const candidates = rzpPayments?.items || [];
  let matchingPaid = candidates.find(
    (p) => (p.status === 'captured' || p.status === 'authorized') && Number(p.amount) === Number(session.amount_paise) && p.currency === 'INR'
  );

  if (matchingPaid) {
    matchingPaid = await ensureCapturedIfAuthorized(matchingPaid, Number(session.amount_paise), keyId, keySecret);
    if (matchingPaid.status === 'captured') {
      const confirmed = await confirmSessionOrder(supabaseAdmin, razorpayOrderId, matchingPaid, '');
      return jsonResponse({ status: 'paid', recovered: true, order: confirmed.order });
    }
  }

  const latestFailed = candidates.find((p) => p.status === 'failed');
  if (statusIntent === 'failed' || latestFailed) {
    const nextDesc = clientErrDesc || latestFailed?.error_description || 'Payment failed at gateway.';
    const nextCode = clientErrCode || latestFailed?.error_code || 'PAYMENT_FAILED';
    const { data: updated } = await supabaseAdmin.from('payment_sessions').update({
      status: 'failed',
      razorpay_payment_id: clientPaymentId || latestFailed?.id || session.razorpay_payment_id,
      error_code: nextCode,
      error_description: nextDesc,
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid').select('*').single();
    return jsonResponse({ status: 'failed', errorCode: nextCode, errorDescription: nextDesc, session: updated || session });
  }

  if (statusIntent === 'cancelled') {
    const { data: updated } = await supabaseAdmin.from('payment_sessions').update({
      status: 'cancelled',
      error_code: clientErrCode || 'CHECKOUT_DISMISSED',
      error_description: clientErrDesc || 'Customer closed or cancelled checkout before payment completed.',
      updated_at: new Date().toISOString(),
    }).eq('id', session.id).neq('status', 'paid').select('*').single();
    return jsonResponse({ status: 'cancelled', errorDescription: 'Checkout was cancelled before completing payment.', session: updated || session });
  }

  return jsonResponse({ status: session.status, session });
}
