// Autenticacao dedicada do Super-Admin (/api/admin/*):
// ADMIN_SECRET + TOTP 6 digitos (RFC 6238, HMAC-SHA1) obrigatorios + JWT super_admin (2h, ADMIN_JWT_SECRET).

import { deriveKey } from './auth.js';
import { json } from './http.js';

const ADMIN_TOKEN_TTL_SECONDS = 60 * 60 * 2;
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

// Comparacao de tamanho fixo: SHA-256 de ambos + XOR constante nos 32 bytes.
export async function timingSafeEqualStr(a, b) {
  const sa = typeof a === 'string' ? a : '';
  const sb = typeof b === 'string' ? b : '';
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(sa)),
    crypto.subtle.digest('SHA-256', encoder.encode(sb))
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < 32; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Retorna o step TOTP que casou (3 janelas, sem early return) ou null.
export async function verifyTotp(code, base32Secret, windowSteps = 1) {
  if (typeof code !== 'string' || typeof base32Secret !== 'string') return null;
  const cleanCode = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return null;

  const secretBytes = decodeBase32(base32Secret);
  if (!secretBytes || secretBytes.length === 0) return null;

  const currentStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);
  let matched = null;

  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const step = currentStep + offset;
    const expected = await generateTotpForCounter(secretBytes, step);
    if (await timingSafeEqualStr(cleanCode, expected)) {
      matched = step;
    }
  }

  return matched;
}

export async function verifyAdminSecret(input, expected) {
  if (typeof input !== 'string' || typeof expected !== 'string') return false;
  const a = input.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  return timingSafeEqualStr(a, b);
}

// Anti-replay: consome o step de forma atomica. true somente se last_step avancou.
export async function consumeTotpStep(database, step) {
  await database
    .prepare('INSERT OR IGNORE INTO admin_totp_state (id, last_step) VALUES (1, 0)')
    .run();
  const res = await database
    .prepare('UPDATE admin_totp_state SET last_step = ? WHERE id = 1 AND last_step < ?')
    .bind(step, step)
    .run();
  return res?.meta?.changes === 1;
}

export async function signAdminToken(adminJwtSecret) {
  const key = await deriveKey(adminJwtSecret);
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ADMIN_TOKEN_TTL_SECONDS;
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = { role: 'super_admin', sub: 'super_admin', aud: 'superadmin', iat: now, exp };

  const signingInput = `${encodeSeg(header)}.${encodeSeg(payload)}`;
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const token = `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;

  return { token, expiraEm: new Date(exp * 1000).toISOString() };
}

export async function verifyAdminToken(token, adminJwtSecret) {
  if (typeof token !== 'string' || !adminJwtSecret) return null;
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

  if (
    !header ||
    header.alg !== 'HS256' ||
    !payload ||
    payload.role !== 'super_admin' ||
    payload.aud !== 'superadmin'
  ) {
    return null;
  }

  try {
    const key = await deriveKey(adminJwtSecret);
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
  if (!env?.ADMIN_JWT_SECRET) {
    return json({ error: 'Configuracao de autenticacao admin ausente' }, 503);
  }

  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return json({ error: 'Token Super-Admin ausente' }, 401, { 'www-authenticate': 'Bearer' });
  }

  const sessao = await verifyAdminToken(match[1], env.ADMIN_JWT_SECRET);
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
