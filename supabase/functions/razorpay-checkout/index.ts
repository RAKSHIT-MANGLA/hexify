import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  corsHeaders,
  jsonResponse,
  getSupabaseAdmin,
  getRazorpayCredentials,
} from '../_shared/razorpay.ts';
import { createOrderHandler } from './createOrder.ts';
import { verifyPaymentHandler, paymentStatusHandler } from './verifyPayment.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return jsonResponse({ error: 'Please log in to complete your purchase.', code: 'AUTH_REQUIRED' }, 401);
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !authData?.user) {
      return jsonResponse({ error: 'Your session is invalid or expired. Please log in again.', code: 'INVALID_SESSION' }, 401);
    }

    const user = authData.user;
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('status')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.status === 'Blocked') {
      return jsonResponse({ error: 'Your account is suspended and cannot place orders.', code: 'ACCOUNT_BLOCKED' }, 403);
    }

    const { keyId, keySecret } = await getRazorpayCredentials(supabaseAdmin);
    if (!keyId || !keySecret) {
      return jsonResponse(
        {
          error: 'Razorpay credentials are missing on the server. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Supabase Edge Function secrets.',
          code: 'MISSING_RAZORPAY_CREDENTIALS',
        },
        503
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body?.action || '');

    if (action === 'create-order') {
      return await createOrderHandler(supabaseAdmin, user, body, keyId, keySecret);
    }
    if (action === 'verify-payment') {
      return await verifyPaymentHandler(supabaseAdmin, user, body, keyId, keySecret);
    }
    if (action === 'payment-status') {
      return await paymentStatusHandler(supabaseAdmin, user, body, keyId, keySecret);
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    console.error('razorpay-checkout error:', err);
    const message = err instanceof Error ? err.message : 'Unexpected payment gateway error.';
    return jsonResponse({ error: message }, 500);
  }
});
