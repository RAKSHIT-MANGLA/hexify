import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2';
import { jsonResponse, fetchRazorpayJson } from '../_shared/razorpay.ts';

interface CartItemInput {
  id: number | string;
  quantity: number;
}

interface ShippingInput {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

function normalizeShipping(raw: Record<string, unknown> = {}): ShippingInput {
  return {
    fullName: String(raw.fullName || '').trim(),
    email: String(raw.email || '').trim().toLowerCase(),
    phone: String(raw.phone || '').trim(),
    address: String(raw.address || '').trim(),
    city: String(raw.city || '').trim(),
    state: String(raw.state || '').trim(),
    zipCode: String(raw.zipCode || '').trim(),
    country: String(raw.country || '').trim(),
  };
}

function validateShipping(s: ShippingInput): string | null {
  if (!s.fullName || s.fullName.length < 2) return 'Full name is required.';
  if (!s.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) return 'Valid email address is required.';
  if (!s.phone || s.phone.replace(/\D/g, '').length < 7) return 'Valid phone number is required.';
  if (!s.address || !s.city || !s.state || !s.zipCode || !s.country) {
    return 'Complete delivery address (street, city, state, PIN/ZIP code, country) is required.';
  }
  return null;
}

export async function createOrderHandler(
  supabaseAdmin: SupabaseClient,
  user: User,
  body: Record<string, unknown>,
  keyId: string,
  keySecret: string
): Promise<Response> {
  const rawItems = Array.isArray(body?.items) ? (body.items as CartItemInput[]) : [];
  if (rawItems.length === 0) return jsonResponse({ error: 'Your cart is empty.' }, 400);

  const shipping = normalizeShipping((body?.shippingInfo || {}) as Record<string, unknown>);
  const shippingErr = validateShipping(shipping);
  if (shippingErr) return jsonResponse({ error: shippingErr }, 400);

  const qtyByProductId = new Map<number, number>();
  for (const item of rawItems) {
    const productId = Number(item?.id);
    const qty = Number(item?.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
      return jsonResponse({ error: 'Invalid product ID or quantity in cart.' }, 400);
    }
    qtyByProductId.set(productId, (qtyByProductId.get(productId) || 0) + qty);
  }

  const { data: dbProducts, error: prodError } = await supabaseAdmin
    .from('products')
    .select('id, name, price, stock, image, category')
    .in('id', Array.from(qtyByProductId.keys()));

  if (prodError) return jsonResponse({ error: 'Unable to load authoritative catalog pricing.' }, 500);

  const productMap = new Map((dbProducts || []).map((p) => [Number(p.id), p]));
  const authoritativeItems: Array<{
    id: number; name: string; category: string; price: number; quantity: number; image: string; lineTotalUsd: number;
  }> = [];

  let subtotalUsd = 0;
  for (const [productId, quantity] of qtyByProductId.entries()) {
    const product = productMap.get(productId);
    if (!product) return jsonResponse({ error: `Product #${productId} is no longer available.` }, 400);
    if (Number(product.stock) < quantity) {
      return jsonResponse({ error: `Only ${product.stock} unit(s) of ${product.name} left in stock.` }, 400);
    }
    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return jsonResponse({ error: `Invalid catalog price for ${product.name}.` }, 400);
    }
    const lineTotalUsd = Number((unitPrice * quantity).toFixed(2));
    subtotalUsd = Number((subtotalUsd + lineTotalUsd).toFixed(2));
    authoritativeItems.push({
      id: productId, name: product.name, category: product.category || '', price: unitPrice, quantity, image: product.image || '', lineTotalUsd,
    });
  }

  let verifiedDiscountCode = '';
  let discountAmountUsd = 0;
  const requestedCode = String(body?.discountCode || '').trim().toUpperCase();

  if (requestedCode) {
    const { data: discount, error: discErr } = await supabaseAdmin
      .from('discounts')
      .select('*')
      .ilike('code', requestedCode)
      .maybeSingle();

    if (discErr) return jsonResponse({ error: 'Unable to validate discount code.' }, 500);
    if (!discount || discount.status !== 'Active') {
      return jsonResponse({ error: `Promo code "${requestedCode}" is invalid or inactive.` }, 400);
    }
    if (discount.expires_at && new Date(discount.expires_at) <= new Date()) {
      return jsonResponse({ error: `Promo code ${discount.code} has expired.` }, 400);
    }
    if (discount.usage_limit !== null && Number(discount.uses) >= Number(discount.usage_limit)) {
      return jsonResponse({ error: `Promo code ${discount.code} has reached its redemption limit.` }, 400);
    }
    if (subtotalUsd < Number(discount.min_order || 0)) {
      return jsonResponse({ error: `Minimum order of $${Number(discount.min_order).toFixed(2)} required for ${discount.code}.` }, 400);
    }

    verifiedDiscountCode = discount.code;
    const val = Number(discount.discount_value || 0);
    if (discount.discount_type === 'Percentage') {
      discountAmountUsd = Number(Math.min(subtotalUsd, subtotalUsd * (val / 100)).toFixed(2));
    } else if (discount.discount_type === 'Flat') {
      discountAmountUsd = Number(Math.min(subtotalUsd, val).toFixed(2));
    }
  }

  const totalUsd = Number(Math.max(0, subtotalUsd - discountAmountUsd).toFixed(2));
  const exchangeRate = Math.max(1, Number(Deno.env.get('USD_TO_INR_RATE') || 85));
  const amountInr = Number((totalUsd * exchangeRate).toFixed(2));
  const amountPaise = Math.round(amountInr * 100);
  if (amountPaise < 100) return jsonResponse({ error: 'Payable total must be at least ₹1.00 INR for Razorpay checkout.' }, 400);

  const receipt = `hx_${user.id.replace(/-/g, '').slice(0, 8)}_${Date.now()}`.slice(0, 40);
  const rzpOrder = await fetchRazorpayJson<RazorpayOrderResponse>('/orders', keyId, keySecret, {
    method: 'POST',
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
      notes: {
        user_id: user.id,
        customer_email: shipping.email,
        subtotal_usd: String(subtotalUsd),
        discount_code: verifiedDiscountCode || 'NONE',
        total_usd: String(totalUsd),
      },
    }),
  });

  const { data: sessionRow, error: sessionErr } = await supabaseAdmin
    .from('payment_sessions')
    .insert({
      user_id: user.id,
      receipt,
      razorpay_order_id: rzpOrder.id,
      items: authoritativeItems,
      shipping_info: shipping,
      subtotal_usd: subtotalUsd,
      discount_code: verifiedDiscountCode,
      discount_amount_usd: discountAmountUsd,
      total_usd: totalUsd,
      currency: 'INR',
      exchange_rate: exchangeRate,
      amount_inr: amountInr,
      amount_paise: amountPaise,
      status: 'created',
    })
    .select('id, razorpay_order_id, receipt')
    .single();

  if (sessionErr) return jsonResponse({ error: sessionErr.message || 'Could not initialize payment session.' }, 500);

  return jsonResponse({
    sessionId: sessionRow.id,
    razorpayOrderId: rzpOrder.id,
    keyId,
    amount: amountPaise,
    currency: 'INR',
    exchangeRate,
    amountInr,
    subtotalUsd,
    discountCode: verifiedDiscountCode,
    discountAmountUsd,
    totalUsd,
    items: authoritativeItems,
    receipt,
  });
}
