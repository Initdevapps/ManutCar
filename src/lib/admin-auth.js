// Autenticacao dedicada do Super-Admin (/api/admin/*):
// TOTP 6 digitos (RFC 6238, HMAC-SHA1) + fallback ADMIN_SECRET + JWT super_admin (8h).

import { deriveKey } from './auth.js';
import { json } from './http.js';

const ADMIN_TOKEN_TTL_SECONDS = 60 * 60 * 8;
const TOTP_STEP_SECONDS = 30;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function decodeBase32(input) {
  if (typeof input !== 'string') return null;
  const clean = input.toUpperCase().replace(/[\s=-]+/g, '');
  if (!clean) return null;

  let bits = 0;
  let value = 0;
  const output = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return new Uint8Array(output);
}

export async function generateTotpForCounter(secretBytes, counter) {
  const msg = new Uint8Array(8);
  let c = Math.floor(counter);
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff;
    c = Math.floor(c / 256);
  }

  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotp(code, base32Secret, windowSteps = 1) {
  if (typeof code !== 'string' || typeof base32Secret !== 'string') return false;
  const cleanCode = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const secretBytes = decodeBase32(base32Secret);
  if (!secretBytes || secretBytes.length === 0) return false;

  const currentStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);
  const inputBytes = encoder.encode(cleanCode);

  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const expected = await generateTotpForCounter(secretBytes, currentStep + offset);
    if (timingSafeEqualBytes(inputBytes, encoder.encode(expected))) {
      return true;
    }
  }

  return false;
}

export function verifyAdminSecret(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string') return false;
  const a = input.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  return timingSafeEqualBytes(encoder.encode(a), encoder.encode(b));
}

export async function signAdminToken(jwtSecret) {
  const key = await deriveKey(jwtSecret);
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ADMIN_TOKEN_TTL_SECONDS;
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = { role: 'super_admin', iat: now, exp };

  const signingInput = `${encodeSeg(header)}.${encodeSeg(payload)}`;
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const token = `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;

  return { token, expiraEm: new Date(exp * 1000).toISOString() };
}

export async function verifyAdminToken(token, jwtSecret) {
  if (typeof token !== 'string' || !jwtSecret) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;

  let header;
  let payload;
  let sig;
  try {
    header = JSON.parse(decoder.decode(fromBase64Url(parts[0])));
    payload = JSON.parse(decoder.decode(fromBase64Url(parts[1])));
    sig = fromBase64Url(parts[2]);
  } catch (_) {
    return null;
  }

  if (!header || header.alg !== 'HS256' || !payload || payload.role !== 'super_admin') {
    return null;
  }

  try {
    const key = await deriveKey(jwtSecret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sig,
      encoder.encode(`${parts[0]}.${parts[1]}`)
    );
    if (!valid) return null;
  } catch (_) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
  if (typeof payload.iat !== 'number' || payload.iat > now + 60) return null;

  return { role: 'super_admin', exp: payload.exp };
}

export async function adminAuthMiddleware(request, env) {
  if (!env?.JWT_SECRET) {
    return json({ error: 'Configuracao de autenticacao ausente' }, 500);
  }

  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return json({ error: 'Token Super-Admin ausente' }, 401, { 'www-authenticate': 'Bearer' });
  }

  const sessao = await verifyAdminToken(match[1], env.JWT_SECRET);
  if (!sessao) {
    return json({ error: 'Sessao Super-Admin invalida ou expirada' }, 401, {
      'www-authenticate': 'Bearer'
    });
  }

  return sessao;
}

function timingSafeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function encodeSeg(obj) {
  return toBase64Url(encoder.encode(JSON.stringify(obj)));
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(val) {
  const norm = val.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
