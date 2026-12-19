// Autenticacao: JWT HS256 via Web Crypto, hash de senha com PBKDF2/SHA-256
// e middleware de sessao com isolamento por conta_id.

export const JWT_ALG = 'HS256';
export const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
export const PBKDF2_ITERATIONS = 100_000;
export const HASH_ALG = 'SHA-256';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function deriveKey(secret) {
  if (typeof secret !== 'string' || secret.trim() === '') {
    throw new Error('JWT_SECRET ausente');
  }

  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: HASH_ALG },
    false,
    ['sign', 'verify']
  );
}

export async function signToken(payload, secret) {
  const key = await deriveKey(secret);
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS };

  const header = { alg: JWT_ALG, typ: 'JWT' };
  const signingInput = `${encodeSegment(header)}.${encodeSegment(body)}`;
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));

  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyToken(token, secret) {
  if (typeof token !== 'string') {
    return null;
  }

  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerPart, payloadPart, signaturePart] = parts;

  let header;
  let payload;
  let signature;

  try {
    header = JSON.parse(decoder.decode(fromBase64Url(headerPart)));
    payload = JSON.parse(decoder.decode(fromBase64Url(payloadPart)));
    signature = fromBase64Url(signaturePart);
  } catch (err) {
    return null;
  }

  if (!header || header.alg !== JWT_ALG || !payload || signature.length === 0) {
    return null;
  }

  let valid = false;
  try {
    const key = await deriveKey(secret);
    valid = await crypto.subtle.verify(
      'HMAC',
      key,
      signature,
      encoder.encode(`${headerPart}.${payloadPart}`)
    );
  } catch (err) {
    return null;
  }

  if (!valid) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    return null;
  }
  if (typeof payload.iat !== 'number' || payload.iat > now + 60) {
    return null;
  }

  const contaId = payload.conta_id;
  const userId = payload.user_id;

  if (
    typeof contaId !== 'string' ||
    contaId === '' ||
    typeof userId !== 'string' ||
    userId === ''
  ) {
    return null;
  }

  const papel =
    typeof payload.papel === 'string' && payload.papel !== '' ? payload.papel : 'operador';

  return { contaId, userId, papel };
}

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('senha invalida');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);

  return `${toBase64(salt)}:${toBase64(hash)}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') {
    return false;
  }

  const parts = stored.split(':');
  if (parts.length !== 2) {
    return false;
  }

  let salt;
  let expected;

  try {
    salt = fromBase64(parts[0]);
    expected = fromBase64(parts[1]);
  } catch (err) {
    return false;
  }

  if (salt.length === 0 || expected.length === 0) {
    return false;
  }

  const actual = await derivePasswordHash(password, salt, PBKDF2_ITERATIONS);
  return timingSafeEqual(actual, expected);
}

export async function authMiddleware(request, env, ctx) {
  const secret = env && env.JWT_SECRET;

  if (!secret) {
    return jsonResponse({ error: 'Configuracao de autenticacao ausente' }, 500);
  }

  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());

  if (!match) {
    return jsonResponse(
      { error: 'Token ausente' },
      401,
      { 'www-authenticate': 'Bearer' }
    );
  }

  const session = await verifyToken(match[1].trim(), secret);

  if (!session) {
    return jsonResponse(
      { error: 'Token invalido ou expirado' },
      401,
      { 'www-authenticate': 'Bearer' }
    );
  }

  if (ctx && typeof ctx === 'object') {
    try {
      ctx.contaId = session.contaId;
      ctx.userId = session.userId;
      ctx.papel = session.papel;
    } catch (err) {
      console.warn('Nao foi possivel anexar a sessao ao ctx:', err);
    }
  }

  return session;
}

async function derivePasswordHash(password, salt, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: HASH_ALG },
    keyMaterial,
    256
  );

  return new Uint8Array(bits);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }

  return diff === 0;
}

function encodeSegment(value) {
  return toBase64Url(encoder.encode(JSON.stringify(value)));
}

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBase64Url(bytes) {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const remainder = normalized.length % 4;
  const padding = remainder === 0 ? '' : '='.repeat(4 - remainder);
  return fromBase64(normalized + padding);
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extraHeaders }
  });
}
