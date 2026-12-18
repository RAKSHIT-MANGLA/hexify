import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  let secretKey = '';

  const secretKeysJson = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeysJson) {
    try {
      const parsed = JSON.parse(secretKeysJson);
      secretKey = parsed['default'] || Object.values(parsed)[0] || '';
    } catch {
      // Fallback below
    }
  }
  if (!secretKey) {
    secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  }

  if (!url || !secretKey) {
    throw new Error('Supabase server credentials are not configured.');
  }

  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getRazorpayCredentials(supabaseAdmin?: SupabaseClient) {
  let keyId = (Deno.env.get('RAZORPAY_KEY_ID') ?? '').trim();
  let keySecret = (Deno.env.get('RAZORPAY_KEY_SECRET') ?? '').trim();
  let webhookSecret = (Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '').trim();

  if ((!keyId || !keySecret || !webhookSecret) && supabaseAdmin) {
    const { data, error } = await supabaseAdmin.rpc('get_razorpay_config');
    if (!error && data) {
      if (!keyId) keyId = String(data.key_id || '').trim();
      if (!keySecret) keySecret = String(data.key_secret || '').trim();
      if (!webhookSecret) webhookSecret = String(data.webhook_secret || '').trim();
    }
  }

  return { keyId, keySecret, webhookSecret };
}

export function razorpayAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${btoa(`${keyId}:${keySecret}`)}`;
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = (a || '').trim().toLowerCase();
  const cleanB = (b || '').trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  let mismatch = 0;
  for (let i = 0; i < cleanA.length; i++) {
    mismatch |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function fetchRazorpayJson<T>(
  path: string,
  keyId: string,
  keySecret: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: razorpayAuthHeader(keyId, keySecret),
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.description || data?.error?.reason || `Razorpay API error (${res.status})`;
    const err = new Error(msg) as Error & { status?: number; razorpayError?: unknown };
    err.status = res.status;
    err.razorpayError = data?.error;
    throw err;
  }
  return data as T;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
